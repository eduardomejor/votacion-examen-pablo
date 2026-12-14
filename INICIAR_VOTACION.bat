@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ====================================================================
echo   INICIANDO VOTACION TEMPORAL: EXAMEN DE PABLO
echo ====================================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] No se encontro Node.js en este ordenador.
  pause
  exit /b 1
)

echo 1. Arrancando el servidor local en el puerto 3000...
start "Servidor Votacion - Examen de Pablo" cmd /k "chcp 65001 >nul & node server.js"

timeout /t 2 /nobreak >nul

echo 2. Abriendo tu panel de control privado (http://localhost:3000/admin)...
start "" "http://localhost:3000/admin"

echo.
echo 3. Creando enlace publico temporal (HTTPS) para el grupo de clase...
echo    - Copia el enlace https://... que aparecera abajo y pasalo al grupo.
echo    - Las respuestas se guardan al instante en la carpeta "respuestas".
echo    - Cuando termine la votacion, cierra esta ventana y la del servidor.
echo ====================================================================
echo.

if exist "%~dp0cloudflared.exe" (
  echo Usando Cloudflare Tunnel local...
  "%~dp0cloudflared.exe" tunnel --url http://127.0.0.1:3000
  goto :end
)

where cloudflared >nul 2>&1
if not errorlevel 1 (
  echo Usando Cloudflare Tunnel...
  cloudflared tunnel --url http://127.0.0.1:3000
  goto :end
)

echo Conectando con serveo.net via SSH (sin instalaciones extra)...
echo.
ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:127.0.0.1:3000 serveo.net

:end
echo.
echo El tunel publico se ha cerrado.
pause
