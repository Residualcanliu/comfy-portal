import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { unlockIp } from "@/lib/generation-key";

export async function DELETE(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const ip = new URL(req.url).searchParams.get("ip")?.trim();
  if (!ip) {
    return NextResponse.json({ error: "缺少 ip" }, { status: 400 });
  }
  await unlockIp(ip);
  return new NextResponse(null, { status: 204 });
}
