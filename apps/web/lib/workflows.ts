import workflows from "../../../packages/shared/workflows.json";

export interface WorkflowSlot {
  key: string;
  node: string;
  input: string;
  type: string;
  required?: boolean;
  label: string;
  min?: number;
  max?: number;
  default?: unknown;
}

export interface WorkflowDef {
  id: string;
  name: string;
  description: string;
  prompt_api: Record<string, unknown>;
  slots: WorkflowSlot[];
  model_refs: string[];
}

export const WORKFLOWS = workflows as WorkflowDef[];

export function getWorkflow(id: string): WorkflowDef | undefined {
  return WORKFLOWS.find((w) => w.id === id);
}

/** 给 DeepSeek 的紧凑目录：不暴露 prompt_api 和模型路径。 */
export function workflowCatalogForAgent() {
  return WORKFLOWS.map((w) => ({
    id: w.id,
    name: w.name,
    description: w.description,
    slots: w.slots.map((s) => ({
      key: s.key,
      type: s.type,
      label: s.label,
      min: s.min,
      max: s.max,
      default: s.default,
      required: Boolean(s.required),
    })),
  }));
}
