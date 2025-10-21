import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";
import fs from "fs";
import { spawn } from "child_process";
import mongoose from "mongoose";
import dotenv from "dotenv";
import moment from "moment-timezone";
import crypto from "crypto";

// Cargar variables de entorno
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Función para obtener fecha local (Colombia UTC-5)
function getFechaLocal() {
  // Usar moment-timezone para obtener la hora exacta de Colombia
  const fechaColombia = moment().tz('America/Bogota');
  return fechaColombia.toDate(); // Convertir a objeto Date nativo
}
const app = express();
const PORT = process.env.PORT || 3000;
const AULA_ID = process.env.AULA_ID || "AULA_DEFAULT";
const ASISTENCIA_DELAY_HORAS = parseInt(process.env.ASISTENCIA_DELAY_HORAS) || 2;

// --- Conexión MongoDB ---
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/faceDB";

const userSchema = new mongoose.Schema({
  documento: { type: String, unique: true },
  nombre: String,
  apellido: String,
  correo: String,
  facultad: String,
  carrera: String,
  descriptor: [Number]
});
const User = mongoose.model("User", userSchema);

// Esquema de Asistencia
const asistenciaSchema = new mongoose.Schema({
  aulaId: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  documento: { type: String, required: true },
  nombre: { type: String, required: true },
  apellido: { type: String, required: true },
  fechaHora: { type: Date, default: Date.now },
  // Índice compuesto para optimizar consultas de delay
}, {
  timestamps: true
});

// Índice para optimizar consultas de asistencia por aula y usuario
asistenciaSchema.index({ aulaId: 1, userId: 1, fechaHora: -1 });
asistenciaSchema.index({ documento: 1, aulaId: 1, fechaHora: -1 });

const Asistencia = mongoose.model("Asistencia", asistenciaSchema);

// Esquema de Admin
const adminSchema = new mongoose.Schema({
  username: { type: String, unique: true, required: true },
  password: { type: String, required: true }, // Hasheada con crypto
  createdAt: { type: Date, default: Date.now }
});

const Admin = mongoose.model("Admin", adminSchema);

// Tokens de sesión en memoria (en producción usar Redis)
const activeSessions = new Map();

// Funciones de autenticación
function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function verifyToken(token) {
  const session = activeSessions.get(token);
  if (!session) return null;
  
  // Verificar si el token ha expirado (24 horas)
  const expirationTime = 24 * 60 * 60 * 1000;
  if (Date.now() - session.createdAt > expirationTime) {
    activeSessions.delete(token);
    return null;
  }
  
  return session;
}

// Middleware para verificar autenticación de admin
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No autorizado' });
  }
  
  const token = authHeader.substring(7);
  const session = verifyToken(token);
  
  if (!session) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
  
  req.admin = session.admin;
  next();
}

// Crear admin por defecto si no existe
async function createDefaultAdmin() {
  try {
    const adminCount = await Admin.countDocuments();
    if (adminCount === 0) {
      const defaultAdmin = new Admin({
        username: process.env.ADMIN_USERNAME || 'admin',
        password: hashPassword(process.env.ADMIN_PASSWORD || 'admin123')
      });
      await defaultAdmin.save();
      console.log('🔑 Admin por defecto creado');
      console.log(`   Usuario: ${defaultAdmin.username}`);
      console.log(`   Contraseña: ${process.env.ADMIN_PASSWORD || 'admin123'}`);
      console.log('   ⚠️  CAMBIA LA CONTRASEÑA EN PRODUCCIÓN');
    }
  } catch (error) {
    console.error('Error creando admin por defecto:', error);
  }
}

// Llamar después de conectar a MongoDB
mongoose.connect(MONGO_URI)
  .then(() => {
    console.log("✅ Conectado a MongoDB");
    createDefaultAdmin();
  })
  .catch(err => console.error("❌ Error MongoDB:", err));

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use("/models", express.static(path.join(__dirname, "public/models")));

// Multer para buffer en memoria
const upload = multer({ storage: multer.memoryStorage() });

// Función para registrar asistencia con delay
async function registrarAsistencia(user) {
  try {
    const ahora = getFechaLocal(); // Usar fecha local de Colombia
    const delayMs = ASISTENCIA_DELAY_HORAS * 60 * 60 * 1000; // Convertir horas a milisegundos
    const tiempoMinimo = new Date(ahora.getTime() - delayMs);
    
    // Buscar si ya existe una asistencia reciente en esta aula
    const asistenciaReciente = await Asistencia.findOne({
      userId: user._id,
      aulaId: AULA_ID,
      fechaHora: { $gte: tiempoMinimo }
    }).sort({ fechaHora: -1 });
    
    if (asistenciaReciente) {
      const tiempoRestante = Math.ceil((asistenciaReciente.fechaHora.getTime() + delayMs - ahora.getTime()) / (1000 * 60));
      console.log(`⏱️ Asistencia ya registrada para ${user.nombre} ${user.apellido} en ${AULA_ID}. Tiempo restante: ${tiempoRestante} minutos`);
      return {
        registrado: false,
        motivo: "delay",
        tiempoRestante: tiempoRestante,
        ultimaAsistencia: asistenciaReciente.fechaHora
      };
    }
    
    // Registrar nueva asistencia
    const nuevaAsistencia = new Asistencia({
      aulaId: AULA_ID,
      userId: user._id,
      documento: user.documento,
      nombre: user.nombre,
      apellido: user.apellido,
      fechaHora: ahora
    });
    
    await nuevaAsistencia.save();
    
    console.log(`✅ Asistencia registrada: ${user.nombre} ${user.apellido} en ${AULA_ID} - ${ahora.toLocaleString('es-CO', { timeZone: 'America/Bogota' })}`);
    
    return {
      registrado: true,
      asistencia: nuevaAsistencia
    };
    
  } catch (error) {
    console.error("Error registrando asistencia:", error);
    return {
      registrado: false,
      motivo: "error",
      error: error.message
    };
  }
}

// El procesamiento de descriptores faciales se hace completamente con Python

// Guardar imagen
function saveImage(buffer, filePath) {
  fs.writeFileSync(filePath, buffer);
}

// Función para ejecutar el extractor de descriptores en Python
function extractFaceDescriptors(directoryPath) {
  return new Promise((resolve, reject) => {
    const pythonScript = path.join(__dirname, "face_descriptor_extractor.py");
    
    // Ejecutar el script de Python
    const pythonProcess = spawn("python", [pythonScript, directoryPath]);
    
    let stdout = "";
    let stderr = "";
    
    pythonProcess.stdout.on("data", (data) => {
      stdout += data.toString();
    });
    
    pythonProcess.stderr.on("data", (data) => {
      stderr += data.toString();
    });
    
    pythonProcess.on("close", (code) => {
      if (code === 0) {
        try {
          const result = JSON.parse(stdout);
          if (result.success) {
            resolve(result);
          } else {
            reject(new Error(result.error || "Error procesando imágenes"));
          }
        } catch (err) {
          reject(new Error("Error parseando resultado de Python: " + err.message));
        }
      } else {
        reject(new Error(`Script Python falló con código ${code}: ${stderr}`));
      }
    });
    
    pythonProcess.on("error", (err) => {
      reject(new Error("Error ejecutando Python: " + err.message));
    });
  });
}

// Endpoint: validar documento
app.post("/check-user", async (req, res) => {
  const { documento } = req.body;
  if (!documento) return res.status(400).json({ error: "Falta documento" });

  try {
    const exists = await User.exists({ documento });
    res.json({ exists: !!exists });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Endpoint: registrar usuario con imágenes
app.post("/register-user", upload.array("images"), async (req, res) => {
  const { documento, nombre, apellido, correo, facultad, carrera } = req.body;
  if (!documento || !nombre || !apellido) 
    return res.status(400).json({ success: false, error: "Datos incompletos" });

  const dir = path.join(__dirname, "dataset", documento);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  // Guardar imágenes
  req.files.forEach((file, idx) => {
    const filename = `${idx + 1}.jpg`;
    saveImage(file.buffer, path.join(dir, filename));
  });

  try {
    // Usar Python para extraer descriptores
    console.log(`🐍 Procesando imágenes con Python para usuario: ${documento}`);
    const result = await extractFaceDescriptors(dir);
    
    console.log(`🧩 Descriptores procesados: ${result.descriptors_count} imágenes`);
    
    if (!result.average_descriptor) {
      return res.status(400).json({ success: false, error: "No se pudo generar descriptor promedio" });
    }
    
    const avgDescriptor = result.average_descriptor;

    // Guardar usuario en MongoDB
    const newUser = new User({ documento, nombre, apellido, correo, facultad, carrera, descriptor: avgDescriptor });
    await newUser.save();
    
    // Limpiar directorio de imágenes después del procesamiento exitoso
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`🗑️ Directorio limpiado: ${dir}`);
    
    res.json({ success: true });
    
  } catch (err) {
    console.error("Error procesando usuario:", err);
    
    // Limpiar directorio en caso de error también
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
      console.log(`🗑️ Directorio limpiado después de error: ${dir}`);
    }
    
    res.status(500).json({ success: false, error: err.message || "Error procesando registro" });
  }
});


// Endpoint: identificar usuario con imagen base64
app.post("/identify-user", async (req, res) => {
  try {
    const { imageData } = req.body;
    if (!imageData) return res.json({ found: false, error: "No se proporcionó imagen" });

    // Obtener todos los usuarios de la base de datos (sin cache)
    const users = await User.find({}).lean();
    
    if (users.length === 0) {
      return res.json({ found: false, error: "No hay usuarios registrados" });
    }

    // Crear archivos temporales para evitar ENAMETOOLONG
    const tempDir = path.join(__dirname, "temp");
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    
    const timestamp = Date.now();
    const usersFile = path.join(tempDir, `users_${timestamp}.json`);
    const imageFile = path.join(tempDir, `image_${timestamp}.txt`);
    
    // Escribir datos a archivos temporales
    fs.writeFileSync(usersFile, JSON.stringify(users));
    fs.writeFileSync(imageFile, imageData);
    
    // Ejecutar script de Python para identificación
    const pythonScript = path.join(__dirname, "face_identifier.py");
    
    const pythonProcess = spawn("python", [
      pythonScript,
      "--users-file", usersFile,
      "--image-file", imageFile,
      "--threshold", "0.65"  // Threshold más estricto para identificación más rápida y precisa
    ]);
    
    let stdout = "";
    let stderr = "";
    
    pythonProcess.stdout.on("data", (data) => {
      stdout += data.toString();
    });
    
    pythonProcess.stderr.on("data", (data) => {
      stderr += data.toString();
    });
    
    pythonProcess.on("close", async (code) => {
      // Limpiar archivos temporales
      try {
        fs.unlinkSync(usersFile);
        fs.unlinkSync(imageFile);
      } catch (cleanupErr) {
        console.error("Error limpiando archivos temporales:", cleanupErr);
      }
      
      if (code === 0) {
        try {
          const result = JSON.parse(stdout);
          
          if (result.success && result.found) {
            console.log(`✅ Usuario identificado: ${result.user.nombre} ${result.user.apellido} (distancia: ${result.distance})`);
            
            // Buscar el usuario completo en la base de datos
            const userCompleto = await User.findOne({ documento: result.user.documento });
            
            if (userCompleto) {
              // Registrar asistencia
              const resultadoAsistencia = await registrarAsistencia(userCompleto);
              
              res.json({
                found: true,
                nombre: result.user.nombre,
                apellido: result.user.apellido,
                distance: result.distance,
                aula: AULA_ID,
                asistencia: resultadoAsistencia
              });
            } else {
              res.json({
                found: true,
                nombre: result.user.nombre,
                apellido: result.user.apellido,
                distance: result.distance,
                error: "Usuario no encontrado en BD para asistencia"
              });
            }
          } else if (result.success && !result.found) {
            console.log("❌ No se encontró coincidencia");
            res.json({ found: false });
          } else {
            console.error("Error en identificación:", result.error);
            res.json({ found: false, error: result.error });
          }
          
        } catch (err) {
          console.error("Error parseando resultado Python:", err);
          res.status(500).json({ found: false, error: "Error procesando identificación" });
        }
      } else {
        console.error(`Script Python falló con código ${code}:`, stderr);
        res.status(500).json({ found: false, error: "Error ejecutando identificación" });
      }
    });
    
    pythonProcess.on("error", (err) => {
      // Limpiar archivos temporales en caso de error
      try {
        fs.unlinkSync(usersFile);
        fs.unlinkSync(imageFile);
      } catch (cleanupErr) {
        console.error("Error limpiando archivos temporales:", cleanupErr);
      }
      
      console.error("Error ejecutando Python:", err);
      res.status(500).json({ found: false, error: "Error del sistema" });
    });

  } catch (err) {
    console.error("Error en endpoint identify-user:", err);
    res.status(500).json({ found: false, error: err.message });
  }
});

// Endpoint: consultar asistencias del aula actual (SOLO ADMIN)
app.get("/asistencias", requireAuth, async (req, res) => {
  try {
    const { fecha, documento, limite = 50 } = req.query;
    
    let query = { aulaId: AULA_ID };
    
    // Filtrar por fecha si se proporciona
    if (fecha) {
      // Crear fecha en zona horaria de Colombia (UTC-5)
      // El input viene como "2025-09-25" (YYYY-MM-DD)
      const [year, month, day] = fecha.split('-').map(Number);
      
      // Crear fecha usando moment-timezone para Colombia
      const fechaInicioColombia = moment.tz(`${year}-${month}-${day}`, 'YYYY-M-D', 'America/Bogota');
      const fechaFinColombia = fechaInicioColombia.clone().add(1, 'day');
      
      query.fechaHora = {
        $gte: fechaInicioColombia.toDate(),
        $lt: fechaFinColombia.toDate()
      };
      
      console.log(`📅 Filtro de fecha: ${fecha}`);
      console.log(`   Inicio: ${fechaInicioColombia.format('YYYY-MM-DD HH:mm:ss')} (Colombia)`);
      console.log(`   Fin: ${fechaFinColombia.format('YYYY-MM-DD HH:mm:ss')} (Colombia)`);
    }
    
    // Filtrar por documento si se proporciona
    if (documento) {
      query.documento = documento;
    }
    
    const asistencias = await Asistencia.find(query)
      .sort({ fechaHora: -1 })
      .limit(parseInt(limite));
    
    res.json({
      aula: AULA_ID,
      total: asistencias.length,
      asistencias: asistencias
    });
    
  } catch (error) {
    console.error("Error consultando asistencias:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint: estadísticas de asistencia (SOLO ADMIN)
app.get("/asistencias/stats", requireAuth, async (req, res) => {
  try {
    const hoyLocal = getFechaLocal();
    const hoy = new Date(hoyLocal);
    hoy.setHours(0, 0, 0, 0);
    const manana = new Date(hoy);
    manana.setDate(manana.getDate() + 1);
    
    const [totalHoy, totalGeneral, usuariosUnicos] = await Promise.all([
      Asistencia.countDocuments({
        aulaId: AULA_ID,
        fechaHora: { $gte: hoy, $lt: manana }
      }),
      Asistencia.countDocuments({ aulaId: AULA_ID }),
      Asistencia.distinct("userId", { aulaId: AULA_ID })
    ]);
    
    res.json({
      aula: AULA_ID,
      asistenciasHoy: totalHoy,
      asistenciasTotal: totalGeneral,
      usuariosUnicos: usuariosUnicos.length,
      delayHoras: ASISTENCIA_DELAY_HORAS
    });
    
  } catch (error) {
    console.error("Error en estadísticas:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para verificar fechas (debug - solo en desarrollo)
app.get("/debug/fecha", (req, res) => {
  // En producción, comentar o eliminar este endpoint
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ error: 'Not found' });
  }
  
  const ahoraUTC = new Date();
  const ahoraLocal = getFechaLocal();
  const momentColombia = moment().tz('America/Bogota');
  
  res.json({
    fechaUTC: ahoraUTC.toISOString(),
    fechaUTCFormateada: ahoraUTC.toLocaleString('es-CO'),
    fechaLocal: ahoraLocal.toISOString(),
    fechaLocalFormateada: ahoraLocal.toLocaleString('es-CO'),
    momentColombia: momentColombia.format('YYYY-MM-DD HH:mm:ss'),
    momentColombiaISO: momentColombia.toISOString(),
    timezone: 'America/Bogota (UTC-5)',
    offsetServidor: ahoraUTC.getTimezoneOffset(),
    diferencia: `${(ahoraUTC.getTime() - ahoraLocal.getTime()) / (1000 * 60 * 60)} horas`
  });
});

// ========== ENDPOINTS DE ADMINISTRACIÓN ==========

// Login de administrador
app.post("/api/admin/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    
    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Usuario y contraseña requeridos' });
    }
    
    // Buscar admin
    const admin = await Admin.findOne({ username });
    
    if (!admin || admin.password !== hashPassword(password)) {
      return res.status(401).json({ success: false, message: 'Usuario o contraseña incorrectos' });
    }
    
    // Generar token
    const token = generateToken();
    activeSessions.set(token, {
      admin: { username: admin.username, id: admin._id },
      createdAt: Date.now()
    });
    
    res.json({ 
      success: true, 
      token,
      username: admin.username
    });
  } catch (error) {
    console.error('Error en login:', error);
    res.status(500).json({ success: false, message: 'Error del servidor' });
  }
});

// Verificar token
app.get("/api/admin/verify", (req, res) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.json({ valid: false });
  }
  
  const token = authHeader.substring(7);
  const session = verifyToken(token);
  
  if (!session) {
    return res.json({ valid: false });
  }
  
  res.json({ 
    valid: true, 
    username: session.admin.username 
  });
});

// Obtener todos los usuarios (solo admin)
app.get("/api/admin/users", requireAuth, async (req, res) => {
  try {
    const users = await User.find({}).select('-__v').lean();
    
    res.json({ 
      success: true, 
      users: users.map(user => ({
        ...user,
        descriptor: user.descriptor ? 'registrado' : null
      }))
    });
  } catch (error) {
    console.error('Error obteniendo usuarios:', error);
    res.status(500).json({ success: false, message: 'Error al obtener usuarios' });
  }
});

// Eliminar usuario (solo admin)
app.delete("/api/admin/users/:documento", requireAuth, async (req, res) => {
  try {
    const { documento } = req.params;
    
    // Eliminar usuario
    const user = await User.findOneAndDelete({ documento });
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
    }
    
    // Eliminar asistencias relacionadas
    await Asistencia.deleteMany({ documento });
    
    console.log(`🗑️ Usuario eliminado: ${user.nombre} ${user.apellido} (${documento})`);
    
    res.json({ 
      success: true, 
      message: 'Usuario eliminado exitosamente',
      user: { 
        nombre: user.nombre, 
        apellido: user.apellido,
        documento: user.documento 
      }
    });
  } catch (error) {
    console.error('Error eliminando usuario:', error);
    res.status(500).json({ success: false, message: 'Error al eliminar usuario' });
  }
});

// Obtener estadísticas (solo admin)
app.get("/api/admin/stats", requireAuth, async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    
    // Asistencias de hoy
    const hoy = getFechaLocal();
    const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const finHoy = new Date(inicioHoy);
    finHoy.setDate(finHoy.getDate() + 1);
    
    const todayAttendance = await Asistencia.countDocuments({
      aulaId: AULA_ID,
      fechaHora: { $gte: inicioHoy, $lt: finHoy }
    });
    
    // Asistencias de esta semana
    const inicioSemana = new Date(hoy);
    inicioSemana.setDate(hoy.getDate() - hoy.getDay());
    inicioSemana.setHours(0, 0, 0, 0);
    
    const weekAttendance = await Asistencia.countDocuments({
      aulaId: AULA_ID,
      fechaHora: { $gte: inicioSemana }
    });
    
    // Usuarios activos (con al menos una asistencia)
    const activeUsers = await Asistencia.distinct('userId', { aulaId: AULA_ID });
    
    res.json({
      success: true,
      totalUsers,
      todayAttendance,
      weekAttendance,
      activeUsers: activeUsers.length
    });
  } catch (error) {
    console.error('Error obteniendo estadísticas:', error);
    res.status(500).json({ success: false, message: 'Error al obtener estadísticas' });
  }
});

// Cerrar sesión (opcional, el token simplemente dejará de usarse en el cliente)
app.post("/api/admin/logout", requireAuth, (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader.substring(7);
  
  activeSessions.delete(token);
  
  res.json({ success: true, message: 'Sesión cerrada' });
});

app.listen(PORT, () => {
  console.log(`🚀 Servidor en http://localhost:${PORT}`);
  console.log(`🏫 Aula configurada: ${AULA_ID}`);
  console.log(`⏱️ Delay de asistencia: ${ASISTENCIA_DELAY_HORAS} horas`);
  console.log(`🕐 Zona horaria: America/Bogota (UTC-5)`);
  
  // Mostrar fecha actual al iniciar
  const fechaLocal = getFechaLocal();
  console.log(`📅 Fecha y hora local: ${fechaLocal.toLocaleString('es-CO', { timeZone: 'America/Bogota' })}`);
});
