/**
 * 业务范围守卫：Map1e AI 只做图像生成 / ComfyUI / 视觉创作。
 * 这里只拦「明确在要代码、文章、翻译、解题」的请求；模糊请求交给 system prompt。
 */

const STRONG_CODE_ACTION =
  /(帮我|请|给我|你能|能不能|可以)\s*(写|实现|编写|做一个)\s*(代码|程序|脚本|函数|算法|排序|爬虫)/i;

const CODE_WITH_LANGUAGE =
  /(用|使用)\s*(python|java|javascript|typescript|c\+\+|sql|html|css|go|golang|rust)\s*(写|实现|生成|做)/i;

const WRITE_CODE =
  /写(一|个|段)?\s*(python|java|javascript|typescript|c\+\+|sql|html|css|go|golang|rust)\b/i;

const TEXT_ACTION =
  /(帮我|请|给我|你能|能不能|可以)\s*(写|生成)\s*(一|篇|段|个|首|句)?.{0,8}(文章|作文|论文|文案|报告|邮件|故事|小说|诗|演讲稿|歌词|总结|摘要|大纲)/i;

const POEM = /写(一首|一句)?诗/;
const TRANSLATE = /翻译(成|一下)|润色(一下)?(文章|段落|文案)/;
const MATH = /解(一下)?(方程|数学题)|求(导|积分)|证明题/;

const NON_IMAGE_TOPICS =
  /python|java|javascript|typescript|c\+\+|sql|html|css|golang|rust|编程|代码|程序|脚本|算法|冒泡排序|快速排序|链表|递归|leetcode|作文|文章|论文|翻译|数学题|方程|积分|邮件|故事|小说|诗|网页|网站|前端|后端|爬虫/i;

// 出现这些词说明用户是在描述画面，而不是在要文本/代码
const IMAGE_CUES =
  /画|图|图像|画面|插画|摄影|照片|渲染|构图|光线|色彩|风格|提示词|工作流|模型|采样|步数|cfg|sdxl|flux|comfyui|分辨率|seeds?|赛博朋克|写实|动漫|水墨|油画|电影感|代码雨/i;

export function isOutOfScope(message: string): boolean {
  if (STRONG_CODE_ACTION.test(message)) return true;
  if (CODE_WITH_LANGUAGE.test(message)) return true;
  if (WRITE_CODE.test(message)) return true;
  if (TEXT_ACTION.test(message)) return true;
  if (POEM.test(message)) return true;
  if (TRANSLATE.test(message)) return true;
  if (MATH.test(message)) return true;
  if (NON_IMAGE_TOPICS.test(message) && !IMAGE_CUES.test(message)) return true;
  return false;
}
