import { withSafetyNegative } from "./prompt";
import type { WorkflowDef } from "./workflows";

export function normalizeParams(
  wf: WorkflowDef,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const slot of wf.slots) {
    let value: unknown = input[slot.key] ?? slot.default;

    if (slot.type === "int") {
      value = Math.trunc(Number(value));
    } else if (slot.type === "float") {
      value = Number(value);
    } else {
      value = value == null ? "" : String(value);
    }

    if (typeof value === "number") {
      let num = value;
      if (!Number.isFinite(num)) {
        num = typeof slot.default === "number" ? slot.default : 0;
      }
      const min = typeof slot.min === "number" ? slot.min : null;
      const max = typeof slot.max === "number" ? slot.max : null;
      if (min != null) num = Math.max(min, num);
      if (max != null) num = Math.min(max, num);
      value = num;
    }

    out[slot.key] = value;
  }

  out.negative_prompt = withSafetyNegative(String(out.negative_prompt ?? ""));
  return out;
}

export function isWorkerOnline(lastSeen: Date | string | null | undefined): boolean {
  if (!lastSeen) return false;
  const ts = lastSeen instanceof Date ? lastSeen.getTime() : Date.parse(lastSeen);
  return Number.isFinite(ts) && Date.now() - ts < 60_000;
}
