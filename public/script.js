(async () => {
  // ---- ELEMENTOS ----
  const step1 = document.getElementById("step1");
  const step2 = document.getElementById("step2");
  const step3 = document.getElementById("step3");

  const docInput = document.getElementById("documento");
  const btnNextDoc = document.getElementById("btnNextDoc");
  const docMessage = document.getElementById("docMessage");

  const nombreInput = document.getElementById("nombre");
  const apellidoInput = document.getElementById("apellido");
  const correoInput = document.getElementById("correo");
  const facultadInput = document.getElementById("facultad");
  const carreraInput = document.getElementById("carrera");
  const btnNextData = document.getElementById("btnNextData");
  const dataMessage = document.getElementById("dataMessage");

  const video = document.getElementById("video");
  const statusEl = document.getElementById("indicacion");
  const finalMessage = document.getElementById("finalMessage");
  const btnSubmit = document.getElementById("btnSubmit");
  const captureMessage = document.getElementById("captureMessage");
  const progressRing = document.querySelector(".progress-ring");
  const progressSteps = document.querySelectorAll(".progress-step");

  // ---- VARIABLES ----
  const captureSteps = ["frontal", "izquierda", "derecha", "arriba", "abajo"];
  let currentStep = 0;
  let captureCooldown = false;
  let collectedImages = [];
  let userData = {};
  let captureProgress = 0;

  // ---- FUNCIONES DE PROGRESO ----
  function updateProgressRing(percentage) {
    const degrees = (percentage / 100) * 360;
    progressRing.style.background = `conic-gradient(#0f0 0deg, #0f0 ${degrees}deg, rgba(255,255,255,0.1) ${degrees}deg, rgba(255,255,255,0.1) 360deg)`;
    
    // Agregar efecto de brillo cuando está completo
    if (percentage === 100) {
      progressRing.style.boxShadow = "0 0 20px #0f0, inset 0 0 20px rgba(0,255,0,0.2)";
    } else {
      progressRing.style.boxShadow = "none";
    }
  }

  function updateProgressSteps() {
    progressSteps.forEach((step, index) => {
      step.classList.remove('current', 'completed');
      if (index < currentStep) {
        step.classList.add('completed');
      } else if (index === currentStep) {
        step.classList.add('current');
      }
    });
  }

  // ---- PASO 1: VALIDAR DOCUMENTO ----
  btnNextDoc.addEventListener("click", async () => {
    const documento = docInput.value.trim();
    if (!documento) {
      docMessage.textContent = "Ingrese un documento válido";
      return;
    }
    docMessage.textContent = "Validando...";
    try {
      const res = await fetch("/check-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documento })
      });
      const data = await res.json();
      if (data.exists) {
        docMessage.textContent = "❌ Usuario ya registrado";
      } else {
        docMessage.textContent = "";
        step1.style.display = "none";
        step2.style.display = "block";
        userData.documento = documento;
      }
    } catch (err) {
      docMessage.textContent = "Error al validar documento";
      console.error(err);
    }
  });

  // ---- PASO 2: DATOS PERSONALES ----
  btnNextData.addEventListener("click", () => {
    const nombre = nombreInput.value.trim();
    const apellido = apellidoInput.value.trim();
    const correo = correoInput.value.trim();
    const facultad = facultadInput.value.trim();
    const carrera = carreraInput.value.trim();

    if (!nombre || !apellido || !correo || !facultad || !carrera) {
      dataMessage.textContent = "Complete todos los campos";
      return;
    }

    dataMessage.textContent = "";
    userData = { ...userData, nombre, apellido, correo, facultad, carrera };
    step2.style.display = "none";
    step3.style.display = "block";

    startCameraAndCapture();
  });

  // ---- FUNCIONES FACE-API ----
  async function waitFaceApi(timeout = 8000) {
    const start = Date.now();
    while (typeof window.faceapi === "undefined") {
      if (Date.now() - start > timeout) throw new Error("faceapi no cargó (timeout)");
      await new Promise(r => setTimeout(r, 100));
    }
  }

  function getCentro(points) {
    const sum = points.reduce((a, b) => ({ x: a.x + b.x, y: a.y + b.y }), { x: 0, y: 0 });
    return { x: sum.x / points.length, y: sum.y / points.length };
  }

  function detectarAngulo(landmarks) {
    const noseArr = landmarks.getNose();
    const leftEyeArr = landmarks.getLeftEye();
    const rightEyeArr = landmarks.getRightEye();
    if (!noseArr || noseArr.length < 4 || !leftEyeArr.length || !rightEyeArr.length) return null;

    const nose = noseArr[3];
    const leftEye = getCentro(leftEyeArr);
    const rightEye = getCentro(rightEyeArr);
    const eyeCenter = { x: (leftEye.x + rightEye.x)/2, y: (leftEye.y + rightEye.y)/2 };

    const dx = nose.x - eyeCenter.x;
    const dy = nose.y - eyeCenter.y;
    const eyeDist = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y);
    const expectedDy = eyeDist*0.4;
    const adjDy = dy - expectedDy;
    const TH_X = eyeDist*0.25;
    const TH_Y = eyeDist*0.25;

    if (Math.abs(dx) < TH_X && Math.abs(adjDy) < TH_Y) return "frontal";
    if (dx > TH_X) return "derecha";
    if (dx < -TH_X) return "izquierda";
    if (adjDy > TH_Y) return "abajo";
    if (adjDy < -TH_Y) return "arriba";
    return null;
  }

  async function capturarVarias(angle, cantidad=5, delay=500) {
    if (captureCooldown) return;
    captureCooldown = true;

    statusEl.textContent = `📸 Capturando ${angle.toUpperCase()}... (0/${cantidad})`;

    for(let i=0;i<cantidad;i++){
      const tmpCanvas = document.createElement("canvas");
      tmpCanvas.width = video.videoWidth;
      tmpCanvas.height = video.videoHeight;
      const tmpCtx = tmpCanvas.getContext("2d");
      tmpCtx.drawImage(video,0,0,video.videoWidth, video.videoHeight);
      const dataUrl = tmpCanvas.toDataURL("image/jpeg",0.9);
      collectedImages.push({ angle, index:i+1, dataUrl });
      
      // Actualizar progreso durante la captura
      const captureProgressInStep = ((i + 1) / cantidad) * 100;
      const totalProgress = ((currentStep * cantidad + i + 1) / (captureSteps.length * cantidad)) * 100;
      
      statusEl.textContent = `📸 Capturando ${angle.toUpperCase()}... (${i+1}/${cantidad})`;
      updateProgressRing(totalProgress);
      
      console.log(`📸 Capturada ${angle} (${i+1}/${cantidad})`);
      await new Promise(r=>setTimeout(r, delay));
    }

    currentStep++;
    captureCooldown = false;
    
    // Actualizar indicadores de pasos
    updateProgressSteps();

    if(currentStep < captureSteps.length){
      statusEl.textContent = `✅ ${angle.toUpperCase()} completado. Coloca la cara en posición: ${captureSteps[currentStep].toUpperCase()}`;
    } else {
      statusEl.textContent = "✅ Todas las capturas completas.";
      updateProgressRing(100);
      finalMessage.style.display = "block";
      btnSubmit.style.display = "block";
    }
  }

  function dataURItoBlob(dataURI){
    const byteString = atob(dataURI.split(",")[1]);
    const mimeString = dataURI.split(",")[0].split(":")[1].split(";")[0];
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for(let i=0;i<byteString.length;i++) ia[i]=byteString.charCodeAt(i);
    return new Blob([ab],{type:mimeString});
  }

  // ---- START CAMERA & LOOP ----
  async function startCameraAndCapture() {
    try {
      await waitFaceApi();
      statusEl.textContent = "Cargando modelos...";
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
        faceapi.nets.faceLandmark68Net.loadFromUri("/models")
      ]);
      statusEl.textContent = "Modelos cargados. Iniciando cámara...";

      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      video.srcObject = stream;

      await new Promise(resolve => {
        video.onloadedmetadata = () => {
          video.width = video.videoWidth;
          video.height = video.videoHeight;
          video.play();
          resolve();
        };
      });

      statusEl.textContent = `Mira hacia: ${captureSteps[currentStep].toUpperCase()}`;
      
      // Inicializar progreso
      updateProgressRing(0);
      updateProgressSteps();
      
      startDetectionLoop();

    } catch(err) {
      captureMessage.textContent = "Error iniciando cámara o modelos";
      console.error(err);
    }
  }

  function startDetectionLoop() {
    const detectorOptions = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });

    const loop = async () => {
      if (video.paused || video.ended) return;
      const detection = await faceapi.detectSingleFace(video, detectorOptions).withFaceLandmarks();

      if (detection && detection.landmarks) {
        const angulo = detectarAngulo(detection.landmarks);
        const objetivo = captureSteps[currentStep];

        // Actualizar status visual
        if (angulo === objetivo) {
          statusEl.style.color = "#0f0";
          statusEl.textContent = `✅ Perfecto, mantén la posición`;
        } else {
          statusEl.style.color = "#ff0";
          statusEl.textContent = `Mira hacia: ${objetivo.toUpperCase()}`;
        }

        if (angulo && angulo === objetivo && !captureCooldown) {
          capturarVarias(objetivo, 5, 500);
        }
      } else {
        statusEl.style.color = "#f00";
        statusEl.textContent = "Acerca tu rostro a la cámara";
      }

      requestAnimationFrame(loop);
    };

    loop();
  }

  // ---- ENVÍO FINAL ----
  btnSubmit.addEventListener("click", async () => {
    btnSubmit.disabled = true;
    captureMessage.textContent = "📦 Preparando datos...";
    
    const formData = new FormData();
    Object.entries(userData).forEach(([k,v])=>formData.append(k,v));

    // Mostrar progreso de preparación de imágenes
    captureMessage.textContent = `📦 Preparando imágenes (${collectedImages.length} fotos)...`;
    
    collectedImages.forEach((img, idx)=>{
      const blob = dataURItoBlob(img.dataUrl);
      formData.append("images", blob, `${img.angle}_${img.index}.jpg`);
    });

    try {
      captureMessage.textContent = "🚀 Enviando al servidor...";
      const res = await fetch("/register-user", { method:"POST", body:formData });
      
      captureMessage.textContent = "🔍 Procesando con Python...";
      const data = await res.json();
      
      if(data.success){
        captureMessage.textContent = "✅ ¡Registro exitoso!";
        statusEl.textContent = "🎉 Usuario registrado correctamente";
        
        // Animación de éxito en el progress-ring
        progressRing.style.background = "conic-gradient(#0f0 0deg, #0f0 360deg)";
        progressRing.style.boxShadow = "0 0 30px #0f0, inset 0 0 30px rgba(0,255,0,0.3)";
        progressRing.style.animation = "successPulse 2s ease-in-out infinite";
        
      } else {
        captureMessage.textContent = "❌ Error al registrar usuario";
        btnSubmit.disabled = false;
      }
    } catch(err){
      console.error(err);
      captureMessage.textContent = "❌ Error al conectar con el servidor";
      btnSubmit.disabled = false;
    }
  });

})();
