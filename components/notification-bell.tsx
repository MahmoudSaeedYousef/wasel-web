"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useRealtime } from "@/lib/realtime";

// جرس الهيدر: المسجل يشوف شارة غير المقروء (فوق 99 تبقى 99+،
// وصفر يعني لا شارة)، والزائر يروح لتسجيل الدخول ويرجع لنفس الصفحة.
export default function NotificationBell() {
  const { status } = useAuth();
  const { unreadCount } = useRealtime();
  const pathname = usePathname() ?? "/";
  const href = status === "authenticated"
    ? "/notifications"
    : `/login?returnTo=${encodeURIComponent(pathname)}`;
  return (
    <Link className="bell" href={href} aria-label={
      unreadCount > 0 ? `الإشعارات، ${unreadCount} غير مقروءة` : "الإشعارات"
    }>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        aria-hidden="true">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {status === "authenticated" && unreadCount > 0 && (
        <span className="bell-badge">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
