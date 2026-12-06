/** 精选 ComfyUI / 本工作站知识。直接注入上下文，不做 RAG。 */
export const AGENT_KNOWLEDGE = `## 工作流怎么选
- SD1.5：最快，适合草稿、快速试构图，默认 768×768。
- SDXL：质量与速度平衡，默认 1024×1024，适合大多数写实和插画。
- FLUX：细节最好、最慢，适合高质量成品和复杂场景。

## 核心参数
- steps：采样步数。SD1.5/SDXL 建议 25–40；FLUX 建议 20–35。越高越慢，收益递减。
- cfg：提示词遵循度。SDXL 建议 5–7；FLUX 建议 3–4；SD1.5 建议 7–8。过高会僵硬或过曝。
- seed：随机种子。-1 表示每次随机；固定值可以复现同一张图。
- width/height：SDXL/FLUX 建议 1024；SD1.5 建议 768。尽量用 64 的倍数。
- negative_prompt：不想要的内容。系统会强制追加安全过滤词，用户无法删除。

## 本机限制
- GPU 是 RTX 4090D 24GB；FLUX fp8 权重约 16GB，单实例已接近吃满。
- 冷启动：SD1.5 约 20 秒，SDXL 约 50 秒，FLUX 约 99 秒。
- 热态：SD1.5 约 6 秒，SDXL 约 7 秒，FLUX 约 38 秒。
- 主机关机时任务会排队，开机后自动执行。

## Prompt 写作建议
- 结构：主体 + 动作/场景 + 构图/视角 + 光线 + 风格 + 质量词。
- 用英文、具体、避免堆砌抽象形容词。
- 示例：a fluffy orange tabby cat lounging on a sunlit windowsill, warm golden afternoon light, shallow depth of field, photorealistic, 8k.

## 常见问题
- 图糊：提高 steps 或分辨率，减少过度复杂的描述，或换 FLUX。
- 构图不对：把主体、位置、视角写清楚，减少互相冲突的描述。
- 颜色脏：降低 CFG，增加光线和色彩描述。
- 手部畸形：负面词加 deformed hands，或换 FLUX/SDXL；本地模型能力有限。
- 想复现某张图：使用相同的 seed、steps、cfg、模型和分辨率。`;
