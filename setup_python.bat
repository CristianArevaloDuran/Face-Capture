@echo off
echo Instalando dependencias de Python para el procesamiento facial...
echo.

REM Verificar si Python está instalado
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python no está instalado o no está en el PATH
    echo Por favor instale Python 3.8 o superior desde https://python.org
    pause
    exit /b 1
)

echo Python encontrado. Instalando dependencias...
echo.

REM Instalar dependencias
pip install -r requirements.txt

if errorlevel 1 (
    echo.
    echo ERROR: No se pudieron instalar las dependencias de Python
    echo.
    echo Si tienes problemas con dlib, intenta:
    echo 1. Instalar Visual Studio Build Tools
    echo 2. Usar conda en lugar de pip: conda install -c conda-forge dlib
    echo 3. O usar una versión precompilada: pip install dlib-binary
    pause
    exit /b 1
)

echo.
echo ¡Instalación completada exitosamente!
echo.
echo Para ejecutar el servidor:
echo npm start
echo.
echo o manualmente:
echo node server.js
echo.
pause