@echo off
setlocal
cd /d "%~dp0"
if not exist .env.local (
 echo Copiez votre fichier .env.local V5, V6, V7, V8 ou V9 et verifiez DB_NAME avant de continuer.
 pause
 exit /b 1
)
call npm ci || goto erreur
call npm run migrate || goto erreur
call npm test || goto erreur
call npm run build || goto erreur
call npm start || goto erreur
exit /b 0
:erreur
echo Arret sur erreur. Consultez le message ci-dessus.
pause
exit /b 1
