import Link from "next/link";
import { redirect } from "next/navigation";

import AdminLogoutButton from "@/components/AdminLogoutButton";
import { getAdminSession } from "@/lib/admin-auth";

export default async function AdminHome() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/" className="text-sm text-muted hover:text-fg">
            ← 返回主页
          </Link>
          <h1 className="mt-2 text-2xl font-black tracking-tight">后台</h1>
          <p className="mt-1 text-sm text-muted">当前账号：{session.user}</p>
        </div>
        <AdminLogoutButton />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Link
          href="/admin/logs"
          className="group rounded-2xl border border-line bg-surface p-6 transition hover:border-accent"
        >
          <h2 className="text-lg font-bold">Agent 日志</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            查看调用 IP、问题、工具调用、回答、耗时和 token 用量；支持封禁 IP。
          </p>
          <span className="mt-4 inline-block text-sm text-accent">进入 →</span>
        </Link>

        <Link
          href="/admin/gallery"
          className="group rounded-2xl border border-line bg-surface p-6 transition hover:border-accent"
        >
          <h2 className="text-lg font-bold">画廊管理</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            上传新作品到 R2，或删除画廊中的图片。
          </p>
          <span className="mt-4 inline-block text-sm text-accent">进入 →</span>
        </Link>

        <Link
          href="/admin/keys"
          className="group rounded-2xl border border-line bg-surface p-6 transition hover:border-accent"
        >
          <h2 className="text-lg font-bold">密钥管理</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            生成 30 分钟有效、单次使用的生成密钥；查看错误锁定并解禁。
          </p>
          <span className="mt-4 inline-block text-sm text-accent">进入 →</span>
        </Link>
      </div>
    </div>
  );
}
