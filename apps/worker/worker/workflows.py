"""共享工作流定义与 prompt 注入（TS/Python 共用一份 JSON）。"""

from __future__ import annotations

import copy
import json
import random
from pathlib import Path
from typing import Any

_ROOT = Path(__file__).resolve().parents[3]
_WORKFLOWS_PATH = _ROOT / "packages/shared/workflows.json"
_SAFETY_PATH = _ROOT / "packages/shared/prompt-safety.json"

WORKFLOWS: list[dict[str, Any]] = json.loads(
    _WORKFLOWS_PATH.read_text(encoding="utf-8")
)
SAFETY_NEGATIVE: str = json.loads(
    _SAFETY_PATH.read_text(encoding="utf-8")
)["safety_negative"]


def get_workflow(workflow_id: str) -> dict[str, Any] | None:
    return next((w for w in WORKFLOWS if w["id"] == workflow_id), None)


def resolve_prompt_api(
    prompt_api: dict[str, Any],
    slots: list[dict[str, Any]],
    params: dict[str, Any],
) -> dict[str, Any]:
    """把任务参数注入 ComfyUI API 图；负面词强制追加安全过滤词。"""
    resolved = copy.deepcopy(prompt_api)

    for slot in slots:
        key = slot.get("key")
        value = params.get(key, slot.get("default"))
        slot_type = slot.get("type")

        if slot_type == "int":
            value = int(value) if value is not None else 0
        elif slot_type == "float":
            value = float(value) if value is not None else 0.0

        if key == "seed" and (value is None or value == -1):
            value = random.randint(0, 2**31 - 1)

        if key == "negative_prompt":
            base = value if isinstance(value, str) else ""
            value = f"{base}, {SAFETY_NEGATIVE}".strip(", ")

        node_id = slot.get("node")
        input_name = slot.get("input")
        if node_id in resolved and "inputs" in resolved[node_id]:
            resolved[node_id]["inputs"][input_name] = value

    return resolved
