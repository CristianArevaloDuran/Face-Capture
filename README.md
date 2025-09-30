# Sistema de Reconocimiento Facial con Control de Asistencias

Este proyecto implementa un sistema completo de reconocimiento facial con control automático de asistencias por aulas. Combina un frontend web con JavaScript y un backend de Node.js que utiliza Python para el procesamiento de descriptores faciales, mejorando significativamente la velocidad y precisión del reconocimiento facial.

## Características

- **Frontend**: HTML5, JavaScript, Face-API.js (solo para detección)
- **Backend**: Node.js + Express + MongoDB
- **Procesamiento Facial**: Python con face_recognition library
- **Base de Datos**: MongoDB para almacenar usuarios y descriptores

## Requisitos del Sistema

### Software Necesario
1. **Node.js** (versión 14 o superior)
2. **Python** (versión 3.8 o superior)
3. **MongoDB** (local o remoto)
4. **Visual Studio Build Tools** (para compilar dlib en Windows)

### Dependencias Python
Las dependencias se instalan automáticamente con el script de setup:
- face-recognition==1.3.0
- Pillow==10.0.1
- numpy==1.24.3
- dlib==19.24.2
- cmake==3.27.7

## Instalación

### 1. Instalar Dependencias de Node.js
```bash
npm install
```

### 2. Configurar Python
Ejecutar el script de instalación de Python:
```bash
setup_python.bat
```

O manualmente:
```bash
pip install -r requirements.txt
```

**Nota para Windows**: Si tienes problemas instalando `dlib`, puedes:
- Instalar Visual Studio Build Tools
- Usar conda: `conda install -c conda-forge dlib`
- Usar versión precompilada: `pip install dlib-binary`

### 3. Configurar MongoDB
Asegúrate de que MongoDB esté ejecutándose en `mongodb://localhost:27017/faceDB`

## Estructura del Proyecto

```
.
├── server.js                          # Servidor principal Node.js
├── face_descriptor_extractor.py       # Script Python para extraer descriptores
├── face_identifier.py                 # Script Python para identificación
├── requirements.txt                   # Dependencias Python
├── setup_python.bat                   # Script de instalación Python
├── cleanup.bat                        # Script de limpieza
├── test_python_setup.py               # Test de configuración Python
├── package.json                       # Dependencias Node.js (solo las esenciales)
├── public/
│   ├── index.html                     # Página de registro
│   ├── identify.html                  # Página de identificación
│   ├── script.js                      # Lógica del registro
│   └── models/                        # Modelos Face-API.js (solo para detección frontend)
├── temp/                              # Archivos temporales (se limpian automáticamente)
└── dataset/                           # Imágenes temporales (se limpian automáticamente)
```

## Uso

### 1. Ejecutar el Servidor
```bash
node server.js
```

El servidor estará disponible en `http://localhost:3000`

### 2. Registrar Usuario
1. Ve a `http://localhost:3000`
2. Ingresa el número de documento
3. Completa los datos personales
4. Sigue las instrucciones para capturar imágenes faciales en diferentes ángulos
5. El sistema procesará las imágenes con Python y guardará el descriptor promedio

### 3. Identificar Usuario
1. Ve a `http://localhost:3000/identify.html`
2. Permite acceso a la cámara
3. Coloca tu rostro frente a la cámara
4. El sistema identificará automáticamente al usuario

## Flujo de Procesamiento

### Registro de Usuario
1. **Frontend**: Captura imágenes en diferentes ángulos usando Face-API.js
2. **Backend**: Recibe imágenes y datos del usuario
3. **Python**: Procesa imágenes y extrae descriptores faciales con face_recognition
4. **Backend**: Calcula descriptor promedio y guarda en MongoDB
5. **Limpieza**: Elimina imágenes temporales automáticamente

### Identificación de Usuario
1. **Frontend**: Captura imagen de la cámara
2. **Backend**: Recibe imagen en base64
3. **Python**: Extrae descriptor de la imagen
4. **Python**: Compara con descriptores en la base de datos
5. **Backend**: Retorna resultado de la identificación

## Ventajas del Enfoque Híbrido

### ✅ Ventajas
- **Velocidad**: Python es mucho más rápido para procesamiento de imágenes
- **Precisión**: face_recognition library es más precisa que Face-API.js
- **Escalabilidad**: Mejor manejo de múltiples usuarios simultáneos
- **Flexibilidad**: Fácil ajuste de parámetros y algoritmos
- **Memoria**: Menor uso de memoria al procesar en backend

### 🔄 Cambios Principales
- Reemplazado `worker.js` con scripts Python
- Eliminado procesamiento intensivo del frontend
- Mejorado flujo de identificación con imágenes base64
- Agregado limpieza automática de archivos temporales

## Configuración Avanzada

### Ajustar Umbral de Reconocimiento
En `server.js` y `face_identifier.py`, puedes ajustar el valor `threshold`:
- **0.4**: Muy estricto (menos falsos positivos, más falsos negativos)
- **0.6**: Balanceado (recomendado)
- **0.8**: Más permisivo (más falsos positivos, menos falsos negativos)

### Optimización de Rendimiento
- El sistema procesa múltiples imágenes en paralelo durante el registro
- La identificación usa throttling para evitar sobrecarga
- Las imágenes temporales se eliminan automáticamente

## Solución de Problemas

### Error: "python no reconocido"
- Asegúrate de que Python esté instalado y en el PATH
- En Windows, marca "Add to PATH" durante la instalación

### Error compilando dlib
- Instala Visual Studio Build Tools
- O usa: `pip install dlib-binary`
- O usa conda: `conda install -c conda-forge dlib`

### Error de conexión MongoDB
- Verifica que MongoDB esté ejecutándose
- Ajusta la URI en `server.js` si es necesario

### Imágenes no se procesan
- Verifica que las imágenes tengan rostros visibles
- Ajusta la iluminación y ángulo de la cámara
- Revisa los logs del servidor para errores específicos

## API Endpoints

### POST /check-user
Verifica si un documento ya está registrado
```json
{
  "documento": "12345678"
}
```

### POST /register-user
Registra un nuevo usuario con imágenes
- Multipart form con campos: documento, nombre, apellido, correo, facultad, carrera
- Array de imágenes en campo "images"

### POST /identify-user
Identifica usuario desde imagen base64
```json
{
  "imageData": "data:image/jpeg;base64,..."
}
```

## Licencia

MIT License