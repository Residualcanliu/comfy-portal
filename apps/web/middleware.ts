import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const DEFAULT_ALLOWED_HOSTS = "comfyportal.cc.cd,www.comfyportal.cc.cd";

function allowedHosts(): Set<string> {
  return new Set(
    (process.env.ALLOWED_HOSTS ?? DEFAULT_ALLOWED_HOSTS)
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function middleware(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const isLocal = host === "localhost" || host === "127.0.0.1";

  // 只允许自定义域名访问；直接访问 *.vercel.app 会绕过 Cloudflare Access，
  // 也意味着 cf-connecting-ip 可被伪造，所以在这里直接拒绝。
  if (!isLocal && !allowedHosts().has(host)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const response = NextResponse.next();
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
