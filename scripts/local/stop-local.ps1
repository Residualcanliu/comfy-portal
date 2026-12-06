param()
$ErrorActionPreference = "Stop"

$Run = Join-Path $PSScriptRoot "run"

foreach ($name in @("worker", "comfyui")) {
    $pidFile = Join-Path $Run "$name.pid"
    if (Test-Path $pidFile) {
        $procId = Get-Content $pidFile | Select-Object -First 1
        if ($procId) {
            Write-Host "Stopping $name (PID $procId)..."
            & taskkill /PID $procId /T /F | Out-Null
        }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
}

# Fallback: stop worker processes that have no PID file
$workerProc = Get-CimInstance Win32_Process | Where-Object {
    $_.Name -like "python*" -and $_.CommandLine -like "*worker.main*"
}
foreach ($p in $workerProc) {
    Write-Host "Stopping unregistered worker (PID $($p.ProcessId))..."
    & taskkill /PID $p.ProcessId /T /F | Out-Null
}

Write-Host "Done."
