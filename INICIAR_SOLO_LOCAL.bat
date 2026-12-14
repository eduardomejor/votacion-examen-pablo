@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Iniciando servidor de votacion (solo local en http://localhost:3000)...
node server.js
pause
