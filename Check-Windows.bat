@echo off
cd /d "%~dp0"
docker compose ps
docker compose exec -T api python check_services.py
echo.
echo Optional live test sends a sample prompt to each configured provider.
echo This may consume provider credits or incur charges. No book data is used.
choice /C YN /M "Run live provider tests"
if errorlevel 2 goto finish
if errorlevel 1 docker compose exec -T api python check_services.py --live
:finish
pause
