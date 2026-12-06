param([switch]$WithWeb)
$ErrorActionPreference = "Stop"
$env:PYTHONUTF8 = "1"

$Root = Resolve-Path (Join-Path $PSScriptRoot "../..")
$ComfyDir = "D:\Comfy-Desktop\ComfyUI-Installs\ALL\ComfyUI"
$Venv = Join-Path $Root ".venv\Scripts"
$Logs = Join-Path $Root "logs"
$Run = Join-Path $PSScriptRoot "run"
New-Item -ItemType Directory -Force -Path $Logs, $Run | Out-Null

function Test-Comfy {
    curl.exe -s -o NUL -m 2 http://127.0.0.1:8188/system_stats | Out-Null
    return $LASTEXITCODE -eq 0
}

if (-not (Test-Comfy)) {
    Write-Host "Starting ComfyUI..."
    $comfyExe = Join-Path $ComfyDir ".venv\Scripts\python.exe"
    $comfyArgs = @("main.py", "--listen", "127.0.0.1", "--port", "8188")
    $comfyOut = Join-Path $Logs "comfyui.out.log"
    $comfyErr = Join-Path $Logs "comfyui.err.log"
    $comfy = Start-Process -FilePath $comfyExe -ArgumentList $comfyArgs -WorkingDirectory $ComfyDir -WindowStyle Minimized -RedirectStandardOutput $comfyOut -RedirectStandardError $comfyErr -PassThru
    $comfy.Id | Set-Content (Join-Path $Run "comfyui.pid")
} else {
    Write-Host "ComfyUI already running."
}

Write-Host "Waiting for ComfyUI..."
$ready = $false
for ($i = 0; $i -lt 60; $i++) {
    if (Test-Comfy) { $ready = $true; break }
    Start-Sleep -Seconds 2
}
if (-not $ready) {
    Write-Host "ComfyUI not ready after 120s. See logs/comfyui.err.log" -ForegroundColor Red
    exit 1
}

$workerProc = Get-CimInstance Win32_Process | Where-Object {
    $_.Name -like "python*" -and $_.CommandLine -like "*worker.main*"
}
if (-not $workerProc) {
    Write-Host "Starting worker..."
    $workerExe = Join-Path $Venv "python.exe"
    $workerArgs = @("-m", "worker.main")
    $workerOut = Join-Path $Logs "worker.out.log"
    $workerErr = Join-Path $Logs "worker.err.log"
    $worker = Start-Process -FilePath $workerExe -ArgumentList $workerArgs -WorkingDirectory (Join-Path $Root "apps\worker") -WindowStyle Minimized -RedirectStandardOutput $workerOut -RedirectStandardError $workerErr -PassThru
    $worker.Id | Set-Content (Join-Path $Run "worker.pid")
} else {
    Write-Host "Worker already running."
}

if ($WithWeb) {
    Write-Host "Starting web dev server at http://localhost:3001 ..."
    $webDir = Join-Path $Root "apps\web"
    Start-Process -FilePath "cmd.exe" -ArgumentList @("/c", "npx next dev --turbopack --port 3001") -WorkingDirectory $webDir -WindowStyle Minimized
}

Write-Host ""
& (Join-Path $Venv "python.exe") (Join-Path $PSScriptRoot "status.py")
