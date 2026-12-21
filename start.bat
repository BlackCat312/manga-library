@echo off
chcp 65001 >nul
title MANGA LIBRARY
cd /d "%~dp0"

where py >nul 2>&1
if not errorlevel 1 (
    py -3 start.py
    goto :done
)

where python >nul 2>&1
if not errorlevel 1 (
    python start.py
    goto :done
)

echo.
echo Python 3.10+ не найден.
echo Установите Python с https://www.python.org/downloads/
echo При установке отметьте "Add python.exe to PATH".
echo.

:done
pause
