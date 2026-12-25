@echo off
chcp 65001 >nul
title MANGA SHELF
cd /d "%~dp0"

where py >nul 2>&1
if not errorlevel 1 (
    py -3 start_mobile.py
    goto :done
)

where python >nul 2>&1
if not errorlevel 1 (
    python start_mobile.py
    goto :done
)

echo.
echo Python 3.10+ не найден.
echo Установите Python с https://www.python.org/downloads/
echo При установке отметьте "Add python.exe to PATH".
echo.

:done
pause
