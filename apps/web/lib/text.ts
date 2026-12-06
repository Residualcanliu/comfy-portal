/** Map1e 不输出 emoji：prompt 要求 + 输出侧硬剥离。 */
export function stripEmoji(text: string): string {
  return text.replace(/\p{Extended_Pictographic}/gu, "");
}
