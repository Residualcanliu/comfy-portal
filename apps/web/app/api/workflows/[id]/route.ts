import { NextResponse } from "next/server";

import { getWorkflow } from "@/lib/workflows";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const wf = getWorkflow(id);
  if (!wf) {
    return NextResponse.json({ error: "工作流不存在" }, { status: 404 });
  }
  return NextResponse.json({
    id: wf.id,
    name: wf.name,
    description: wf.description,
    slots: wf.slots,
  });
}
