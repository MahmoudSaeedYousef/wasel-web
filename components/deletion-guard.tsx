"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { apiFetch, getToken } from "@/lib/client";

// قفل الشل أثناء طلب الحذف: أي صفحة تانية تودي لشاشة حالة الحذف
// وإلغائه بس، زي التطبيق. الفحص مع كل تنقل للمسجل، ولو الاتصال
// قطع ما نقفلش على المستخدم بالغلط.
export default function DeletionGuard() {
  const { status } = useAuth();
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const checking = useRef(false);

  useEffect(() => {
    if (status !== "authenticated" || pathname === "/account/delete") return;
    if (checking.current) return;
    checking.current = true;
    const tokenAtStart = getToken();
    apiFetch("/api/account/deletion-request")
      .then(async (res) => {
        if (!res.ok) return;
        const body = await res.json().catch(() => ({}));
        if (body?.data?.status && getToken() === tokenAtStart) {
          router.replace("/account/delete");
        }
      })
      .catch(() => {})
      .finally(() => { checking.current = false; });
  }, [status, pathname, router]);

  return null;
}
