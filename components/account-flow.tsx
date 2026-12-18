"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { logout } from "@/lib/client";
import { GuestGate, ProfileCard, useProfile, useSupportWhatsApp } from "./account-shared";
import { fetchResearchTasksCount, isResearcherRole } from "@/lib/researcher";
import { isHakimRole } from "@/lib/hakim";
import { fetchHakimQueueCounts } from "@/lib/hakim-donations";

function Row({ href, icon, title, sub, danger, count }: {
  href: string; icon: string; title: string; sub: string; danger?: boolean;
  count?: number | null;
}) {
  return (
    <Link className={`account-row ${danger ? "danger" : ""}`} href={href}>
      <span className="account-row-icon" aria-hidden="true">{icon}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>{title}</b>
        <small>{sub}</small>
      </span>
      {count != null && count > 0 && <span className="notif-count">{count}</span>}
      <span className="account-row-arrow" aria-hidden="true">‹</span>
    </Link>
  );
}

export default function AccountFlow() {
  const { status } = useAuth();
  const { profile, state, reload } = useProfile();
  const wa = useSupportWhatsApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [tasksCount, setTasksCount] = useState<number | null>(null);
  const [donationsCount, setDonationsCount] = useState<number | null>(null);
  const researcher = isResearcherRole(profile?.role);
  const hakim = isHakimRole(profile?.role);
  useEffect(() => {
    if (researcher)
      void fetchResearchTasksCount().then((n) => { if (n !== null) setTasksCount(n); });
    if (hakim)
      void fetchHakimQueueCounts().then((c) => {
        if (c.newCases !== null) setTasksCount(c.newCases);
        if (c.pendingDonations !== null || c.pendingPledges !== null)
          setDonationsCount((c.pendingDonations ?? 0)
            + (c.pendingPledges ?? 0));
      });
  }, [researcher, hakim]);

  if (status === "loading") return <div className="panel">بنحمّل حسابك…</div>;
  if (status === "guest") return <GuestGate returnTo="/account" />;
  if (state === "loading") return <div className="panel">بنحمّل حسابك…</div>;
  if (state === "error" || !profile) return (
    <div className="panel">
      <div className="notice err">ما قدرناش نحمّل حسابك دلوقتي. جرّب تاني.</div>
      <button className="btn btn-primary" style={{ width: "100%" }} onClick={() => void reload()}>
        حاول تاني
      </button>
    </div>
  );

  return (
    <div className="account-wrap">
      <ProfileCard profile={profile} />
      {(researcher || hakim) && (
        <>
          <h3 className="account-group">شغلي</h3>
          <div className="account-list">
            {hakim && (
              <Row href="/hakim/cases" icon="✓" title="المراجعة"
                sub="حالات بانتظار قرارك" count={tasksCount} />
            )}
            {hakim && (
              <Row href="/hakim/donations" icon="🎁" title="التبرعات"
                sub="تبرعات وتعهدات بانتظار قرارك" count={donationsCount} />
            )}
            {researcher && (
              <Row href="/researcher" icon="🧭" title="مهامي"
                sub="حالات مطلوب بحثها ميدانيا" count={tasksCount} />
            )}
            <Row href="/my" icon="🌱" title="أثري" sub="تبرعاتك وطلباتك إنت" />
          </div>
        </>
      )}
      <h3 className="account-group">حسابك</h3>
      <div className="account-list">
        <Row href="/account/profile" icon="👤" title="الملف الشخصي" sub="بياناتك وحالة توثيق الهوية" />
        <Row href="/my" icon="🌱" title="أثري" sub="تبرعاتك وأكواد التتبع" />
        <Row href="/my?tab=requests" icon="🤲" title="طلباتي" sub="حالات المساعدة اللي قدمتها وحالة كل طلب" />
        <Row href="/notifications" icon="🔔" title="الإشعارات" sub="تنبيهات حسابك وتحديثاتك" />
        <Row href="/updates" icon="🌱" title="تحديثاتك" sub="كل ما تغيّر على مساهماتك وطلباتك" />
        <Row href="/notifications/preferences" icon="⏰" title="تفضيلات الإشعارات" sub="اختر ما يصلك ومتى، على حسابك" />
        <Row href="/account/change-password" icon="🔑" title="تغيير كلمة السر" sub="حدّث كلمة سر حسابك" />
        <Row href="/account/delete" icon="🗑" title="طلب حذف الحساب"
          sub="إيقاف فوري وحذف نهائي بعد 30 يومًا" danger />
      </div>
      <h3 className="account-group">عن التطبيق</h3>
      <div className="account-list">
        <Row href="/privacy" icon="📄" title="الخصوصية والشروط" sub="كيفية استخدام بياناتك وشروط الاستخدام" />
        {wa && (
          <a className="account-row" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
            <span className="account-row-icon" aria-hidden="true">💬</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b>تواصل معنا</b>
              <small>تواصل معنا عبر واتساب عند الحاجة إلى المساعدة</small>
            </span>
            <span className="account-row-arrow" aria-hidden="true">‹</span>
          </a>
        )}
        <Row href="/terms" icon="ℹ️" title="عن واصل" sub="كيفية عمل واصل وطريقة المساهمة" />
      </div>
      <button className="btn btn-ghost" style={{ width: "100%", marginTop: 18 }} disabled={busy}
        onClick={async () => {
          setBusy(true);
          try { await logout(); router.replace("/"); router.refresh(); }
          finally { setBusy(false); }
        }}>
        {busy ? "استنى…" : "تسجيل الخروج"}
      </button>
    </div>
  );
}
