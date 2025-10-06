@echo off
echo ========================================
echo   INSTALADOR DE PYTHON COMPATIBLE
echo ========================================
echo.
echo Este proyecto requiere Python 3.9, 3.10 o 3.11 para funcionar correctamente.
echo Tu versión actual de Python puede ser incompatible.
echo.

REM Verificar versión actual
python --version >nul 2>&1
if errorlevel 1 (
    echo Python no está instalado.
) else (
    for /f "tokens=2" %%i in ('python --version 2^>^&1') do set CURRENT_VERSION=%%i
    echo Versión actual de Python: %CURRENT_VERSION%
)

echo.
echo Opciones recomendadas:
echo.
echo 1. Instalar Python 3.11 (RECOMENDADO)
echo    - Más estable y compatible con las dependencias
echo    - Descarga desde: https://www.python.org/downloads/release/python-3118/
echo.
echo 2. Instalar Python 3.10
echo    - También compatible y estable
echo    - Descarga desde: https://www.python.org/downloads/release/python-31011/
echo.
echo 3. Instalar Python 3.9
echo    - Versión más antigua pero muy estable
echo    - Descarga desde: https://www.python.org/downloads/release/python-3913/
echo.
echo IMPORTANTE: Durante la instalación:
echo - Marca "Add Python to PATH"
echo - Selecciona "Install for all users" si es posible
echo.
echo ¿Desea abrir la página de descargas de Python 3.11? (s/n)
set /p OPEN_DOWNLOAD=
if /i "%OPEN_DOWNLOAD%"=="s" (
    start https://www.python.org/downloads/release/python-3118/
    echo.
    echo Página de descarga abierta en tu navegador.
    echo Después de instalar Python 3.11, ejecuta setup_python.bat
)

echo.
echo Alternativa: Usar pyenv-win para manejar múltiples versiones
echo - Instalar pyenv-win: https://github.com/pyenv-win/pyenv-win
echo - Instalar Python 3.11: pyenv install 3.11.8
echo - Usar Python 3.11 en este proyecto: pyenv local 3.11.8
echo.
pause