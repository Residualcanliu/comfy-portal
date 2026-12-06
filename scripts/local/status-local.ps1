param()
$ErrorActionPreference = "Stop"
$env:PYTHONUTF8 = "1"

$Root = Resolve-Path (Join-Path $PSScriptRoot "../..")
& (Join-Path $Root ".venv\Scripts\python.exe") (Join-Path $PSScriptRoot "status.py")
