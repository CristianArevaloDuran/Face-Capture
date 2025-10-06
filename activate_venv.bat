@echo off
echo Activando entorno virtual de Python...

if not exist "venv\" (
    echo ERROR: No se encontró el entorno virtual
    echo Ejecute primero setup_python.bat para crear el entorno virtual
    pause
    exit /b 1
)

if not exist "venv\Scripts\activate.bat" (
    echo ERROR: El entorno virtual está corrupto
    echo Ejecute setup_python.bat para recrear el entorno virtual
    pause
    exit /b 1
)

call venv\Scripts\activate.bat
echo.
echo Entorno virtual activado exitosamente!
echo.
echo Ahora puede ejecutar:
echo   npm start        (para iniciar el servidor completo)
echo   node server.js   (para iniciar solo el servidor Node.js)
echo   python face_descriptor_extractor.py   (para usar scripts de Python)
echo.
cmd /k