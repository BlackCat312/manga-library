@echo off
chcp 65001 >nul
title MANGA LIBRARY + MANGA SHELF
cd /d "%~dp0"

start "MANGA LIBRARY site" cmd /k "start.bat"
start "MANGA SHELF mobile" cmd /k "start-mobile.bat"

echo.
echo Запускаются сайт и мобильное приложение.
echo Сайт откроется на http://127.0.0.1:5000, приложение — на 4173 или следующем свободном порту.
echo Для входа используйте общие аккаунты: reader / reader123 или admin / admin123.
echo.
