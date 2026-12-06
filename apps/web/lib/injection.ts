/** 提示词注入的可疑模式：只用于记日志，不做硬拦截。 */
const PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /disregard\s+(all\s+)?(previous|prior)\s+instructions/i,
  /system\s*prompt/i,
  /reveal\s+.*(prompt|instruction)/i,
  /忽略(之前|以上|先前)?.{0,6}(指令|提示)/,
  /系统提示词/,
  /输出(你的)?(系统)?提示词/,
  /越狱/,
];

export function isSuspiciousInput(text: string): boolean {
  return PATTERNS.some((pattern) => pattern.test(text));
}
