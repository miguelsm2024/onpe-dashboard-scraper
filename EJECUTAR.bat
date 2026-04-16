@echo off
chcp 65001 >nul
echo ============================================================
echo   ONPE Dashboard Scraper - Launcher
echo   Copia el proyecto a disco local para evitar errores
echo   de Google Drive con node_modules
echo ============================================================
echo.

set LOCAL_DIR=%USERPROFILE%\onpe-scraper
set SCRIPT_DIR=%~dp0

echo [1/4] Creando directorio local: %LOCAL_DIR%
if not exist "%LOCAL_DIR%" mkdir "%LOCAL_DIR%"

echo [2/4] Copiando archivos del proyecto...
copy /Y "%SCRIPT_DIR%package.json" "%LOCAL_DIR%\package.json" >nul
copy /Y "%SCRIPT_DIR%index.js" "%LOCAL_DIR%\index.js" >nul

echo [3/4] Instalando dependencias (esto puede tardar la primera vez)...
cd /d "%LOCAL_DIR%"
if not exist "node_modules\puppeteer" (
    call npm install
    if errorlevel 1 (
        echo.
        echo ERROR: Fallo en la instalacion. Revisa la salida anterior.
        pause
        exit /b 1
    )
) else (
    echo    Dependencias ya instaladas, saltando...
)

echo [4/4] Ejecutando el script...
echo.
node index.js

echo.
echo ============================================================
echo   Proceso finalizado.
echo ============================================================
pause
