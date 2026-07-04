# Healthcare Platform GUI Server Launcher
# PowerShell script to start the web-based GUI

Write-Host ""
Write-Host "================================================================================" -ForegroundColor Cyan
Write-Host " Healthcare Platform GUI Server" -ForegroundColor Cyan
Write-Host "================================================================================" -ForegroundColor Cyan
Write-Host ""

# Check if Python is installed
try {
    $pythonVersion = python --version 2>&1
    Write-Host "✓ Python found: $pythonVersion" -ForegroundColor Green
} catch {
    Write-Host "✗ Error: Python is not installed or not in PATH" -ForegroundColor Red
    Write-Host "Please install Python 3.7+ from https://www.python.org/" -ForegroundColor Yellow
    Write-Host "Make sure to check 'Add Python to PATH' during installation" -ForegroundColor Yellow
    Write-Host ""
    Read-Host "Press Enter to exit"
    exit 1
}

# Change to GUI directory
Set-Location $PSScriptRoot

Write-Host ""
Write-Host "Starting server..." -ForegroundColor Yellow
Write-Host ""
Write-Host "Open your browser to: http://localhost:8000" -ForegroundColor Green
Write-Host ""
Write-Host "Features:" -ForegroundColor Yellow
Write-Host "  • User Login/Registration"
Write-Host "  • Find Doctors"
Write-Host "  • Book Appointments"
Write-Host "  • Manage Appointments"
Write-Host "  • Leave Reviews"
Write-Host "  • View Profile"
Write-Host ""
Write-Host "Press Ctrl+C to stop the server" -ForegroundColor Yellow
Write-Host ""

# Start Python server
& python server.py
