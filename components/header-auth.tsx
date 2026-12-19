"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { logout } from "@/lib/client";

export default function HeaderAuth() {
  const { status, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const [busy, setBusy] = useState(false);

  if (status === "loading") {
    return <span className="btn btn-ghost header-login" aria-hidden="true" style={{ visibility: "hidden" }}>سجّل دخول</span>;
  }
  if (status === "guest") {
    return <Link className="btn btn-ghost header-login" href={`/login?returnTo=${encodeURIComponent(pathname)}`}>سجّل دخول</Link>;
  }

  const firstName = user?.fullName?.trim().split(/\s+/)[0];
  return (
    <div className="header-auth">
      {firstName && <span className="header-user" title={user?.fullName ?? undefined}>أهلًا، {firstName}</span>}
      <Link className="btn btn-ghost header-account" href="/account">حسابي</Link>
      <button
        className="btn btn-ghost"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await logout();
            router.replace("/");
            router.refresh();
          } finally { setBusy(false); }
        }}
      >
        {busy ? "استنى…" : "تسجيل الخروج"}
      </button>
    </div>
  );
}
