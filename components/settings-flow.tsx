"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { apiFetch, logout } from "@/lib/client";
import { useSupportWhatsApp } from "./account-shared";
import { FeedbackRow } from "./feedback-flow";
import { ShareApp } from "./share-actions";
import { useDebouncedRefresh } from "@/lib/realtime";
import PwaInstall from "./pwa-install";

// إعدادات الويب الجامعة بعربي فاتح ثابت (قرار محمود): إشعارات داخل
// الموقع وتفضيلاتها، حساب، معلومات، تثبيت ومشاركة. لا لغة ولا داكن.
export default function SettingsFlow() {
  const { status } = useAuth();
  const wa = useSupportWhatsApp();
  const router = useRouter();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [prefs, setPrefs] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadPrefs = useCallback(() => {
    if (status !== "authenticated") return;
    apiFetch("/api/notifications/preferences").then((r) => r.json())
      .then((b) => {
        if (b?.data) { setPrefs(b.data); setEnabled(!!b.data.enabled); }
      }).catch(() => {});
  }, [status]);
  useEffect(() => { loadPrefs(); }, [loadPrefs]);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") loadPrefs();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loadPrefs]);
  // تفضيلات اتغيرت من جهاز تاني، وإعادة الاتصال شبكة أمان
  useDebouncedRefresh(loadPrefs,
    (e) => e.eventType === "NotificationPreferencesChanged");
  const toggle = async (v: boolean) => {
    if (!prefs || busy) return;
    setBusy(true); setError(null);
    const prev = enabled;
    setEnabled(v);
    try {
      const res = await apiFetch("/api/notifications/preferences", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...prefs, enabled: v }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.isSuccess === false) throw new Error();
      if (body?.data) { setPrefs(body.data); setEnabled(!!body.data.enabled); }
    } catch {
      setEnabled(prev);
      setError("ما اتحفظش الاختيار، جرّب تاني.");
    } finally { setBusy(false); }
  };
  const row = (href: string, icon: string, title: string, sub: string) => (
    <Link className="account-row" href={href}>
      <span className="account-row-icon" aria-hidden="true">{icon}</span>
      <span style={{ flex: 1, minWidth: 0 }}><b>{title}</b><small>{sub}</small></span>
      <span className="account-row-arrow" aria-hidden="true">‹</span>
    </Link>
  );
  return (
    <div className="account-wrap">
      <h3 className="account-group">التنبيهات والبيانات</h3>
      {error && <div className="notice err" role="alert">{error}</div>}
      <div className="account-list">
        <div className="account-row">
          <span className="account-row-icon" aria-hidden="true">🔔</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>الإشعارات داخل الموقع</b>
            <small>تنبيهات الحالات الجديدة والتحديثات وانت فاتح الموقع</small>
          </span>
          {status === "authenticated" && enabled !== null ? (
            <button type="button" role="switch" aria-checked={enabled}
              aria-label="الإشعارات داخل الموقع"
              className={`switch ${enabled ? "on" : ""}`} disabled={busy}
              onClick={() => void toggle(!enabled)}><span /></button>
          ) : (
            <Link href="/login?returnTo=%2Fsettings">سجّل دخول</Link>
          )}
        </div>
        {status === "authenticated" && row("/notifications", "🔔",
          "الإشعارات", "تنبيهات حسابك وتحديثاتك")}
        {row("/notifications/preferences", "⏰", "تفضيلات الإشعارات",
          "تصنيفات وساعات هدوء وملخص")}
        {row("/favorites", "♥", "حالاتي المحفوظة",
          "المفضلة محفوظة على هذا الجهاز فقط")}
      </div>
      <h3 className="account-group">حسابك</h3>
      <div className="account-list">
        {status === "authenticated" ? (
          <>
            {row("/account/profile", "👤", "الملف الشخصي", "بياناتك وحالة توثيق الهوية")}
            {row("/account/change-password", "🔑", "تغيير كلمة السر", "حدّث كلمة سر حسابك")}
            {row("/account/delete", "🗑", "طلب حذف الحساب",
              "إيقاف فوري وحذف نهائي بعد 30 يومًا")}
          </>
        ) : (
          row("/login?returnTo=%2Fsettings", "👤", "تسجيل الدخول",
            "ادخل عشان تتابع أثرك وطلباتك")
        )}
      </div>
      <h3 className="account-group">معلومات</h3>
      <div className="account-list">
        {row("/how-it-works", "ℹ️", "كيف يعمل واصل؟", "المراحل وكيف يصل تبرعك والأسئلة")}
        {row("/legal", "📄", "الخصوصية والشروط", "النص الكامل ببحث وتبويبات")}
        {wa && (
          <a className="account-row" href={`https://wa.me/${wa}`}
            target="_blank" rel="noreferrer">
            <span className="account-row-icon" aria-hidden="true">💬</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b>تواصل معنا عبر واتساب</b>
              <small>لأي سؤال أو شكوى</small>
            </span>
            <span className="account-row-arrow" aria-hidden="true">‹</span>
          </a>
        )}
        <FeedbackRow />
        <div className="account-row">
          <span className="account-row-icon" aria-hidden="true">📱</span>
          <span style={{ flex: 1, minWidth: 0 }}><PwaInstall /></span>
        </div>
        <div className="account-row">
          <span className="account-row-icon" aria-hidden="true">↗</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <ShareApp />
            <small>برابط الموقع، لأي حد</small>
          </span>
        </div>
        <div className="account-row">
          <span className="account-row-icon" aria-hidden="true">و</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>الإصدار</b><small>نسخة الويب</small>
          </span>
        </div>
      </div>
      {status === "authenticated" && (
        <button className="btn btn-ghost" style={{ width: "100%", marginTop: 18 }}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try { await logout(); router.replace("/"); router.refresh(); }
            finally { setBusy(false); }
          }}>
          {busy ? "استنى…" : "تسجيل الخروج"}
        </button>
      )}
    </div>
  );
}
