@echo off
echo Configurando entorno virtual de Python para el procesamiento facial...
echo.

set "REQUIRED_PYTHON_VERSION=3.11.9"
set "PYTHON_INSTALL_DIR=python_local"
set "PYTHON_INSTALLER_URL=https://www.python.org/ftp/python/%REQUIRED_PYTHON_VERSION%/python-%REQUIRED_PYTHON_VERSION%-amd64.exe"
set "PYTHON_LOCAL_EXE=%PYTHON_INSTALL_DIR%\python.exe"

REM Verificar si Python está instalado en el sistema
python --version >nul 2>&1
if errorlevel 1 (
    echo Python no está instalado en el sistema.
    goto install_local_python
)

REM Obtener versión de Python del sistema
for /f "tokens=2" %%i in ('python --version 2^>^&1') do set PYTHON_VERSION=%%i
echo Python %PYTHON_VERSION% encontrado en el sistema.

REM Verificar compatibilidad de versión (Python 3.12+ es incompatible)
echo %PYTHON_VERSION% | findstr /r "3\.1[2-9]\." >nul
if %errorlevel%==0 (
    echo.
    echo ADVERTENCIA: Python %PYTHON_VERSION% es incompatible con las dependencias del proyecto
    echo Instalando Python %REQUIRED_PYTHON_VERSION% localmente para este proyecto...
    goto install_local_python
)

REM Verificar si es una versión muy antigua (menor a 3.9)
echo %PYTHON_VERSION% | findstr /r "3\.[0-8]\." >nul
if %errorlevel%==0 (
    echo.
    echo ADVERTENCIA: Python %PYTHON_VERSION% es muy antiguo
    echo Instalando Python %REQUIRED_PYTHON_VERSION% localmente para este proyecto...
    goto install_local_python
)

echo Python %PYTHON_VERSION% es compatible. Usando versión del sistema.
set "PYTHON_EXE=python"
goto check_venv

:install_local_python
echo.
echo Instalando Python %REQUIRED_PYTHON_VERSION% localmente para este proyecto...

REM Verificar si ya está instalado localmente
if exist "%PYTHON_LOCAL_EXE%" (
    echo Python %REQUIRED_PYTHON_VERSION% ya está instalado localmente.
    set "PYTHON_EXE=%PYTHON_LOCAL_EXE%"
    goto check_venv
)

REM Crear directorio para instalación local
if not exist "%PYTHON_INSTALL_DIR%" mkdir "%PYTHON_INSTALL_DIR%"

echo Descargando Python %REQUIRED_PYTHON_VERSION%...
powershell -Command "Invoke-WebRequest -Uri '%PYTHON_INSTALLER_URL%' -OutFile 'python_installer.exe'"

if errorlevel 1 (
    echo ERROR: No se pudo descargar Python
    echo Verifique su conexión a internet
    pause
    exit /b 1
)

echo Instalando Python %REQUIRED_PYTHON_VERSION% localmente...
echo NOTA: Esta instalación es solo para este proyecto y no afectará el Python del sistema.

REM Instalar Python en modo portable/local sin agregar al PATH
python_installer.exe /quiet InstallAllUsers=0 PrependPath=0 Include_test=0 TargetDir="%CD%\%PYTHON_INSTALL_DIR%"

REM Esperar a que termine la instalación
timeout /t 30 /nobreak >nul

REM Verificar instalación
if not exist "%PYTHON_LOCAL_EXE%" (
    echo ERROR: La instalación de Python falló
    echo Intentando instalación interactiva...
    python_installer.exe
    pause
    echo.
    echo Después de instalar Python, presione cualquier tecla para continuar...
    pause
    if not exist "%PYTHON_LOCAL_EXE%" (
        echo ERROR: Python no se instaló correctamente
        pause
        exit /b 1
    )
)

REM Limpiar instalador
del python_installer.exe

echo Python %REQUIRED_PYTHON_VERSION% instalado correctamente.
set "PYTHON_EXE=%PYTHON_LOCAL_EXE%"

:check_venv
echo.

REM Si se instaló Python local, recrear siempre el venv para usar la versión correcta
if exist "%PYTHON_INSTALL_DIR%" (
    if exist "venv\" (
        echo Recreando entorno virtual para usar Python %REQUIRED_PYTHON_VERSION%...
        rmdir /s /q venv
    )
    goto create_venv
)

REM Verificar si ya existe el entorno virtual y si es válido (solo para Python del sistema)
if exist "venv\" (
    if exist "venv\Scripts\activate.bat" (
        echo Entorno virtual existente encontrado. ¿Desea recrearlo? (s/n)
        set /p RECREATE=
        if /i "%RECREATE%"=="s" (
            echo Eliminando entorno virtual existente...
            rmdir /s /q venv
            goto create_venv
        ) else (
            echo Activando entorno virtual existente...
            goto activate_venv
        )
    ) else (
        echo Entorno virtual corrupto encontrado. Recreando...
        rmdir /s /q venv
    )
)

:create_venv
echo Creando entorno virtual con Python %REQUIRED_PYTHON_VERSION%...

REM Intentar primero con venv nativo
"%PYTHON_EXE%" -m venv venv

if errorlevel 1 (
    echo venv nativo falló, intentando con virtualenv...
    
    REM Instalar virtualenv si no está disponible
    "%PYTHON_EXE%" -m pip install virtualenv
    
    if errorlevel 1 (
        echo ERROR: No se pudo instalar virtualenv
        pause
        exit /b 1
    )
    
    REM Usar virtualenv con la opción --python para especificar el ejecutable exacto
    echo Creando entorno virtual con virtualenv especificando Python exacto...
    "%PYTHON_EXE%" -m virtualenv --python="%PYTHON_EXE%" venv
    
    if errorlevel 1 (
        echo ERROR: No se pudo crear el entorno virtual con virtualenv
        pause
        exit /b 1
    )
)

REM Esperar un momento para que se complete la creación
timeout /t 2 /nobreak >nul

:activate_venv
echo Activando entorno virtual...
if not exist "venv\Scripts\activate.bat" (
    echo ERROR: El archivo de activación no existe
    echo Recreando entorno virtual...
    rmdir /s /q venv
    goto create_venv
)

call venv\Scripts\activate.bat

if errorlevel 1 (
    echo ERROR: No se pudo activar el entorno virtual
    echo Intentando recrear el entorno virtual...
    rmdir /s /q venv
    goto create_venv
)

REM Verificar que el entorno virtual usa la versión correcta de Python
echo Verificando versión de Python en el entorno virtual...
for /f "tokens=2" %%i in ('venv\Scripts\python.exe --version 2^>^&1') do set VENV_PYTHON_VERSION=%%i
echo Entorno virtual usando Python %VENV_PYTHON_VERSION%

echo Actualizando pip...
python -m pip install --upgrade pip

echo.
echo Instalando dependencias de Python...
pip install -r requirements.txt

if errorlevel 1 (
    echo.
    echo ERROR: No se pudieron instalar las dependencias de Python con versiones específicas
    echo.
    echo ¿Desea intentar con versiones más flexibles de las dependencias? (s/n)
    set /p TRY_FLEXIBLE=
    if /i "%TRY_FLEXIBLE%"=="s" (
        echo Intentando instalación con versiones flexibles...
        pip install face-recognition dlib pillow numpy cmake
        if errorlevel 1 (
            echo.
            echo ERROR: La instalación flexible también falló
            echo.
            echo Posibles soluciones:
            echo 1. Instalar Visual Studio Build Tools para compilar dependencias nativas
            echo 2. Usar conda en lugar de pip: conda install -c conda-forge dlib face-recognition
            echo 3. Verificar conexión a internet
            pause
            exit /b 1
        ) else (
            echo ¡Instalación exitosa con versiones flexibles!
            goto installation_success
        )
    ) else (
        pause
        exit /b 1
    )
) else (
    echo ¡Dependencias instaladas exitosamente!
)

:installation_success
echo.
echo ¡Instalación completada exitosamente!
echo.
echo IMPORTANTE: Para usar el proyecto, siempre active primero el entorno virtual:
echo   venv\Scripts\activate.bat
echo   (o use activate_venv.bat)
echo.
echo Luego ejecute el servidor:
echo   npm start
echo.
echo o manualmente:
echo   node server.js
echo.
if exist "%PYTHON_INSTALL_DIR%" (
    echo NOTA: Se instaló Python %REQUIRED_PYTHON_VERSION% localmente específicamente para este proyecto
    echo Ubicación: %PYTHON_INSTALL_DIR%\
)
echo El entorno virtual se ha creado en la carpeta 'venv'
pause