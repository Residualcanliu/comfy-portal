@echo off
REM ComfyPortal v2 本地节点：起 ComfyUI → 等 8188 → 起 Postgres worker
REM 用任务计划程序开机运行本脚本；电源设「接通电源永不睡眠」

set PYTHONUTF8=1

REM 1. 起 ComfyUI
start "ComfyUI" cmd /c "cd /d D:\Comfy-Desktop\ComfyUI-Installs\ALL\ComfyUI && .venv\Scripts\python.exe main.py --listen 127.0.0.1 --port 8188"

REM 2. 等 ComfyUI 健康
:wait_health
timeout /t 5 /nobreak >nul
curl -s http://127.0.0.1:8188/system_stats >nul 2>&1
if errorlevel 1 goto wait_health

REM 3. 起 worker（读 apps/worker/.env）
cd /d D:\claudework\work\2026年-09月-02日-ComfyPortal\comfy-portal\apps\worker
set VENV=D:\claudework\work\2026年-09月-02日-ComfyPortal\comfy-portal\.venv\Scripts
start "worker" cmd /c "%VENV%\python.exe -m worker.main"

echo ComfyPortal v2 本地节点已启动（ComfyUI + worker）
