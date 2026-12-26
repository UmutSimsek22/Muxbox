# Muxbox Launcher (Windows PowerShell)
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendPython = Join-Path $Root "backend\.venv\Scripts\python.exe"
$FrontendDir = Join-Path $Root "frontend"

if (-not (Test-Path $BackendPython)) {
    Write-Error "Backend sanal ortami bulunamadi: $BackendPython"
    exit 1
}

Write-Host "Muxbox baslatiliyor..." -ForegroundColor Cyan
Write-Host "  Backend : http://127.0.0.1:8000" -ForegroundColor DarkGray
Write-Host "  Frontend: http://localhost:5173" -ForegroundColor DarkGray

$backendProc = Start-Process -FilePath $BackendPython `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory (Join-Path $Root "backend") `
    -PassThru

try {
    Set-Location $FrontendDir
    & npm.cmd run dev
} finally {
    if ($backendProc -and -not $backendProc.HasExited) {
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
