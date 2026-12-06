<p align="center">
  <img src="docs/logo.png" alt="ComfyPortal" width="420" />
</p>

# ComfyPortal

<p align="center">
  <a href="https://github.com/Residualcanliu/comfy-portal/stargazers">
    <img src="https://img.shields.io/github/stars/Residualcanliu/comfy-portal?style=flat-square" alt="GitHub stars" />
  </a>
  <a href="https://github.com/Residualcanliu/comfy-portal/network/members">
    <img src="https://img.shields.io/github/forks/Residualcanliu/comfy-portal?style=flat-square" alt="GitHub forks" />
  </a>
  <img src="https://img.shields.io/github/last-commit/Residualcanliu/comfy-portal?style=flat-square" alt="Last commit" />
  <img src="https://img.shields.io/badge/Next.js-15-black?style=flat-square" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/Python-3.x-3776AB?style=flat-square" alt="Python 3" />
</p>

语言：[English](README_EN.md)   
网站：https://comfyportal.cc.cd/

**ComfyPortal** 是一个自托管的 ComfyUI 图像生成门户，把本地一块 4090D 的出图能力搬到网页上。控制面跑在 Vercel，任务队列和状态放在 Neon，图片存 Cloudflare R2，本地只留一台跑 ComfyUI 的机器；打开网页，用自然语言描述画面，Map1e AI 给出生成计划，确认后排队出图。这次不再需要国内 VPS。

> **说明**：个人技术项目，公开站点用于展示作品。生成需要管理员发放的一次性密钥，不开放注册，也不对外提供公开的生成服务。

![主页](docs/landing.png)

## 主要功能

- **Map1e AI**：首页就是对话框。用自然语言描述画面，Agent 调 DeepSeek 解析成工作流和参数，先返回一张计划卡片（工作流、prompt、步数、CFG、尺寸），点「确认生成」才入队。支持生成 / 优化 / 提问三种模式；提问需要实时信息时会调百度搜索。它只处理图像和 ComfyUI 相关的内容，写代码、写文章、翻译这类请求会直接拒绝。
- **三个预置工作流**：SDXL、FLUX、SD1.5。SDXL 是 1024² 的质量基线，FLUX 细节最好但慢，SD1.5 最快。三个工作流都加了 2 倍超分：SDXL / FLUX 出 2048²，SD1.5 出 1536²；worker 再按 JPEG q92、长边 2048 压缩后上传 R2。
- **一次性密钥**：公开站点不开放注册。要生成图，先在后台生成一个 30 分钟有效、只能用一次的密钥；用户在输入框里填入，校验通过后才能提交。密钥只存 SHA-256，同一 IP 30 分钟内错 2 次会锁 30 分钟，后台可以解禁。
- **主机状态可见**：首页标出 GPU 在不在线。电脑关机时也能提交，任务进队列攒着，开机后 worker 接着跑；生成模式下会先提示「主机当前离线，任务会排队」。
- **画廊和实时统计**：作品按时间展示，首页实时显示任务数、成功率、作品数、平均耗时和最近 14 天的趋势。
- **后台**：`/admin/logs` 看 Agent 调用记录和 IP 封禁，`/admin/gallery` 上传、删除作品，`/admin/keys` 生成密钥和解禁 IP。后台挂在 Cloudflare Access 后面，只允许指定邮箱进。

负面提示词里会强制拼上一串安全过滤词（nudity / violence / gore 等），用户删不掉。

## 安全

- 后台只走 Cloudflare Access，指定邮箱才能进；`*.vercel.app` 被 Host 白名单拦掉，防止绕过 Cloudflare。
- Agent 只处理图像相关请求。越界请求在客户端和服务端都会被拒，系统提示词里也写死了边界。
- 生成需要一次性密钥；密钥只存哈希，不写日志、不进模型上下文。
- 每日额度按 IP 计算，Cloudflare WAF 再挡一层突发请求；每次 Agent 调用写 `agent_apilog`，后台可查。

## 架构

控制面和 GPU 分开：Vercel、Neon、Cloudflare 一直在线上，本地那台只负责跑 ComfyUI。

```mermaid
flowchart LR
    U[浏览器] -->|HTTPS| CF[Cloudflare<br/>DNS / Access / WAF]
    CF --> V[Vercel<br/>Next.js 页面 + API]
    V -->|读写| DB[(Neon PostgreSQL)]
    V -->|对话 / 搜索| AI[DeepSeek + 百度搜索]
    W[本地 4090D<br/>worker] -->|轮询认领 / 写进度| DB
    W -->|提交 / 进度| C[ComfyUI 8188]
    W -->|上传| R[(Cloudflare R2)]
    R -->|img 自定义域| U
```

前端提交 → Vercel 写任务 → 本地 worker 用 `SELECT ... FOR UPDATE SKIP LOCKED` 认领 → ComfyUI 出图并做 2 倍超分，worker 压缩后传 R2 → 前端每 1.5 秒轮询任务状态。worker 只做出站连接，ComfyUI 不暴露公网；任务带 30 分钟租约，worker 崩了会自动回队。

## 技术栈

| 层 | 结构 |
|----|---------|
| 前端 / 控制面 | Next.js 15 (App Router) + TypeScript + Tailwind v4，部署在 Vercel |
| 数据库 | Neon PostgreSQL + Drizzle ORM（`@neondatabase/serverless`） |
| 队列 | PostgreSQL `FOR UPDATE SKIP LOCKED` + 30 分钟租约，不用 Redis |
| GPU 节点 | Python worker + psycopg3 + ComfyUI API / WebSocket |
| Agent | DeepSeek `deepseek-chat` + tool calling；百度 AI Search |
| 存储 | Cloudflare R2，自定义域 `img.comfyportal.cc.cd` |
| 访问控制 | Cloudflare Access（只锁后台）+ WAF + 一次性密钥 |
| 部署 | Vercel + Neon + Cloudflare；本地 `start-local.bat` 起 ComfyUI + worker |

## 目录结构

```
apps/web        # Next.js 页面 + Route Handlers + Drizzle
apps/worker     # Python worker：Postgres 队列、ComfyUI 调用、R2 上传
apps/api        # 旧版 FastAPI，保留作参考，不再部署
packages/shared # workflows.json + prompt-safety.json（TS / Python 共用）
scripts/        # 本地启动 / 停止 / 状态、旧数据迁移
deploy/         # 旧版 Docker / 监控配置，保留作参考
docs/           # README 截图和 logo
```

## 本地开发

```bash
npm install
npm run dev:web
```

worker 和 ComfyUI 用脚本起：

```bat
scripts\local\start-local.bat
```

`apps/worker/.env` 需要填 `DATABASE_URL`、`COMFYUI_URL`、`R2_*`，`WORKER_ID` 默认 `local-4090`。ComfyUI 跑在 `127.0.0.1:8188`，模型放到它对应的 `models/` 目录：

- SDXL：`sd_xl_base_1.0_0.9vae.safetensors`
- FLUX：`flux1-dev-fp8.safetensors`
- SD1.5：`v1-5-pruned_Q8_0.gguf` + `clip_l.safetensors` + `vae-ft-mse-840000-ema-pruned.safetensors`
- 超分：`4x-UltraSharp.pth`

## 部署

前端走 Vercel 的 Git 集成自动部署，生产分支 `v2-serverless`，Root Directory `apps/web`；数据库用 Neon，迁移在 `apps/web/drizzle/`；R2 桶绑定 `img.comfyportal.cc.cd`。环境变量分三处：Vercel、`apps/web/.env.local`、`apps/worker/.env`，改完分别 Redeploy / 重启 worker。

本地 worker 只做出站连接，不需要公网 IP，也不需要端口映射；开机自启动可以挂 Windows 任务计划程序，执行 `scripts\local\start-local.ps1`。

## 已知问题

- **中文 prompt**：SD1.5 / SDXL 的文本编码器是英文训的，中文基本听不懂；FLUX 能懂一点但不全。真正支持中文得上 Qwen-Image。
- **单 worker 单卡**：队列是串行的，一次只跑一张；要并发就多起 worker，`SKIP LOCKED` 本身支持多 worker 抢任务。
- **没有图像级审核**：目前只过滤提示词，公开画廊没有额外的图像审核。
- **公开图片**：画廊和 R2 图片是公开的，方便展示；没有私有作品和账号体系。
- **免费额度**：Vercel、Neon 免费层、Cloudflare 免费版；Neon 长时间不用会冷启动，WAF 免费版只有 1 条规则、10 秒窗口。
- **密钥要手动发**：没有邀请系统，朋友要用得先在后台生成一次性密钥。
