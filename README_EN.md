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

[中文](README.md)  
web: https://comfyportal.cc.cd/

**ComfyPortal** is a self-hosted ComfyUI image generation portal that puts a local RTX 4090D behind a web page. The control plane runs on Vercel, the task queue and state live in Neon, images go to Cloudflare R2, and the only machine at home runs ComfyUI. Open the page, describe the image in plain language, review the plan Map1e AI returns, and confirm to queue it. No VPS this time.

> **Note**: Personal technical project. The public site is for showing work. Generation requires a one-time key issued by the admin; there is no sign-up and no public generation service.

![Home page](docs/landing.png)

## Features

- **Map1e AI**: the home page is the chat box. Describe the image in plain language; the agent calls DeepSeek to turn it into a workflow and parameters, then returns a plan card (workflow, prompt, steps, CFG, size). Nothing is queued until you press "Confirm". Three modes: generate / optimize / ask. Ask mode can call Baidu search when it needs current information. It only handles image and ComfyUI topics; code, articles, and translation requests are refused.
- **Three preset workflows**: SDXL, FLUX, and SD1.5. SDXL is the 1024² quality baseline, FLUX has the most detail but is slower, SD1.5 is the fastest. All three run a 2× upscale pass: SDXL / FLUX output 2048², SD1.5 outputs 1536². The worker compresses to JPEG q92, long edge 2048 before uploading to R2.
- **One-time keys**: the public site has no sign-up. To generate, create a key in the admin panel; it is valid for 30 minutes and can be used once. The user enters it in the chat box, and the task is only submitted after validation. Only the SHA-256 hash is stored. Two wrong keys from the same IP within 30 minutes lock that IP for 30 minutes; the admin can unlock it.
- **Visible host status**: the home page shows whether the GPU is online. If the machine is off, tasks still queue and run when the worker comes back. In generate mode the UI says the host is offline and the task will queue.
- **Gallery and live stats**: finished work is listed by time; the home page shows task count, success rate, artwork count, average duration, and a 14-day trend.
- **Admin**: `/admin/logs` for agent calls and IP bans, `/admin/gallery` to upload or delete work, `/admin/keys` to create keys and unlock IPs. The admin area sits behind Cloudflare Access and only the configured email can enter.

A safety filter (nudity / violence / gore, etc.) is forcibly appended to the negative prompt and cannot be removed by the user.

## Security

- The admin area is behind Cloudflare Access; `*.vercel.app` is rejected by the host allowlist so it cannot bypass Cloudflare.
- The agent only handles image requests. Out-of-scope requests are rejected on the client and the server, and the system prompt enforces the same boundary.
- Generation requires a one-time key. Only the hash is stored; keys never enter logs or the model context.
- Daily quotas are counted per IP; Cloudflare WAF adds a burst limit. Every agent call is written to `agent_apilog` and visible in the admin panel.

## Architecture

The control plane and the GPU are separate: Vercel, Neon, and Cloudflare stay online; the local machine only runs ComfyUI.

```mermaid
flowchart LR
    U[Browser] -->|HTTPS| CF[Cloudflare<br/>DNS / Access / WAF]
    CF --> V[Vercel<br/>Next.js pages + API]
    V -->|read / write| DB[(Neon PostgreSQL)]
    V -->|chat / search| AI[DeepSeek + Baidu Search]
    W[Local 4090D<br/>worker] -->|poll / claim / progress| DB
    W -->|submit / progress| C[ComfyUI 8188]
    W -->|upload| R[(Cloudflare R2)]
    R -->|img custom domain| U
```

Submit → Vercel writes the task → the local worker claims it with `SELECT ... FOR UPDATE SKIP LOCKED` → ComfyUI renders and upscales → the worker compresses and uploads to R2 → the frontend polls task status every 1.5 seconds. The worker only makes outbound connections; ComfyUI is not exposed to the public internet. Tasks carry a 30-minute lease, so a crashed worker does not strand them.

## Tech stack

| Layer | What's used |
|-------|-------------|
| Frontend / control plane | Next.js 15 (App Router) + TypeScript + Tailwind v4, on Vercel |
| Database | Neon PostgreSQL + Drizzle ORM (`@neondatabase/serverless`) |
| Queue | PostgreSQL `FOR UPDATE SKIP LOCKED` + 30-minute lease; no Redis |
| GPU node | Python worker + psycopg3 + ComfyUI API / WebSocket |
| Agent | DeepSeek `deepseek-chat` + tool calling; Baidu AI Search |
| Storage | Cloudflare R2, custom domain `img.comfyportal.cc.cd` |
| Access control | Cloudflare Access (admin only) + WAF + one-time keys |
| Deployment | Vercel + Neon + Cloudflare; `start-local.bat` runs ComfyUI + worker |

## Project structure

```
apps/web        # Next.js pages + Route Handlers + Drizzle
apps/worker     # Python worker: Postgres queue, ComfyUI calls, R2 upload
apps/api        # old FastAPI app, kept for reference, no longer deployed
packages/shared # workflows.json + prompt-safety.json (shared by TS / Python)
scripts/        # local start / stop / status, legacy migration
deploy/         # old Docker / monitoring configs, kept for reference
docs/           # README screenshots and logo
```

## Local development

```bash
npm install
npm run dev:web
```

Start ComfyUI and the worker with the script:

```bat
scripts\local\start-local.bat
```

`apps/worker/.env` needs `DATABASE_URL`, `COMFYUI_URL`, and `R2_*`; `WORKER_ID` defaults to `local-4090`. ComfyUI listens on `127.0.0.1:8188`; models go into its `models/` directories:

- SDXL: `sd_xl_base_1.0_0.9vae.safetensors`
- FLUX: `flux1-dev-fp8.safetensors`
- SD1.5: `v1-5-pruned_Q8_0.gguf` + `clip_l.safetensors` + `vae-ft-mse-840000-ema-pruned.safetensors`
- Upscale: `4x-UltraSharp.pth`

## Deployment

The frontend deploys through Vercel's Git integration: production branch `v2-serverless`, root directory `apps/web`. The database is Neon with migrations in `apps/web/drizzle/`; the R2 bucket is bound to `img.comfyportal.cc.cd`. Environment variables live in three places — Vercel, `apps/web/.env.local`, and `apps/worker/.env` — and each needs a redeploy or restart after a change.

The local worker only makes outbound connections: no public IP, no port forwarding. For auto-start, point Windows Task Scheduler at `scripts\local\start-local.ps1`.

## Known issues

- **Chinese prompts**: SD1.5 / SDXL text encoders are English-trained and barely understand Chinese; FLUX gets some of it but not fully. Proper Chinese support needs Qwen-Image.
- **One worker, one GPU**: the queue is serial, one image at a time. To run concurrently, start more workers; `SKIP LOCKED` already supports multiple claimers.
- **No image-level moderation**: only prompt filtering; there is no extra image review on the public gallery.
- **Public images**: the gallery and R2 images are public by design. There are no private works or user accounts.
- **Free tiers**: Vercel, Neon free, Cloudflare free. Neon can cold-start after idle; the free WAF plan allows one rule with a 10-second window.
- **Keys are manual**: there is no invite system; a friend needs a key generated from the admin panel.
