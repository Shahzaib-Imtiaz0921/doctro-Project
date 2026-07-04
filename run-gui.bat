@echo off
REM Healthcare Platform GUI Server Launcher
REM This script starts the web-based GUI for the healthcare platform

echo.
echo ================================================================================
echo  Healthcare Platform GUI Server
echo ================================================================================
echo.

REM Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo Error: Python is not installed or not in PATH
    echo Please install Python 3.7 or higher from https://www.python.org/
    echo Make sure to check "Add Python to PATH" during installation
    echo.
    pause
    exit /b 1
)

REM Navigate to GUI directory
cd /d "%~dp0"

echo Starting server...
echo.
echo Open your browser to: http://localhost:8000
echo.
echo Features:
echo   * User Login/Registration
echo   * Find Doctors
echo   * Book Appointments
echo   * Manage Appointments
echo   * Leave Reviews
echo   * View Profile
echo.
echo Press Ctrl+C to stop the server
echo.

REM Start Python server
python server.py

pause
