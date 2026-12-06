import { NextResponse } from "next/server";

import { WORKFLOWS } from "@/lib/workflows";

export async function GET() {
  return NextResponse.json(
    WORKFLOWS.map((w) => ({
      id: w.id,
      name: w.name,
      description: w.description,
      slots: w.slots,
    })),
  );
}
