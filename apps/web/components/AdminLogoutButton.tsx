"use client";

export default function AdminLogoutButton() {
  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/admin/login";
  }

  return (
    <button
      onClick={logout}
      className="rounded-full border border-line px-3 py-1.5 text-sm text-muted transition hover:text-fg"
    >
      退出登录
    </button>
  );
}
