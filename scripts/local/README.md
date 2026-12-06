# 本地节点启动脚本

- `start-local.bat`：启动 ComfyUI + worker
- `start-local.bat -WithWeb`：同时启动本地 Next dev（http://localhost:3001）
- `stop-local.bat`：停止脚本启动的 ComfyUI / worker
- `status-local.bat`：查看 worker、ComfyUI、队列状态

日志写到仓库根目录的 `logs/`，PID 文件在 `scripts/local/run/`。

ComfyUI 路径写死在 `start-local.ps1` 的 `$ComfyDir`，如果安装位置变了记得改。
