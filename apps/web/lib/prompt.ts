import safety from "../../../packages/shared/prompt-safety.json";

export const SAFETY_NEGATIVE = safety.safety_negative;
const BANNED_PROMPT_WORDS: string[] = safety.banned_prompt_words;

export function checkPrompt(prompt: string): boolean {
  const lowered = prompt.toLowerCase();
  return BANNED_PROMPT_WORDS.some((word) => lowered.includes(word));
}

export function withSafetyNegative(negative: string | undefined): string {
  return [negative?.trim() ?? "", SAFETY_NEGATIVE].filter(Boolean).join(", ");
}
