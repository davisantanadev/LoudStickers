@echo off
title LoudStickers - Estudio Local
cd /d "%~dp0extension"
echo Iniciando servidor local do LoudStickers em http://127.0.0.1:8765/pages/studio.html ...
echo Pressione Ctrl+C nesta janela para encerrar.
start "" "http://127.0.0.1:8765/pages/studio.html"
python -m http.server 8765 --bind 127.0.0.1
pause
