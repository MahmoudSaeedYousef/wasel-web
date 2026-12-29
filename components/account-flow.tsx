"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { logout } from "@/lib/client";
import { GuestGate, ProfileCard, useProfile, useSupportWhatsApp } from "./account-shared";
import { fetchResearchTasksCount, isResearcherRole } from "@/lib/researcher";
import { isHakimRole } from "@/lib/hakim";
import { fetchHakimQueueCounts } from "@/lib/hakim-donations";
import { fetchPendingIdentityCount } from "@/lib/hakim-admin";
import { fetchHakimRequestCounts } from "@/lib/hakim-requests";
import { fetchCaseReportsNewCount } from "@/lib/case-reports";
import { fetchFeedbackNewCount } from "@/lib/feedback";
import { FeedbackRow } from "./feedback-flow";
import {
  isRegistrationPending, REGISTRATION_PENDING_MESSAGE,
} from "@/lib/account";
import { useDebouncedRefresh } from "@/lib/realtime";
import {
  ACCOUNT_EVENTS, ADMIN_INBOX_EVENTS, CASE_STAGE_EVENTS,
  DONATION_PLEDGE_EVENTS,
} from "@/lib/realtime-logic";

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
  const [reviewCount, setReviewCount] = useState<number | null>(null);
  const [donationsCount, setDonationsCount] = useState<number | null>(null);
  const [pledgesCount, setPledgesCount] = useState<number | null>(null);
  const [identityCount, setIdentityCount] = useState<number | null>(null);
  const [registrationCount, setRegistrationCount] = useState<number | null>(null);
  const [resetCount, setResetCount] = useState<number | null>(null);
  const [caseReportsCount, setCaseReportsCount] = useState<number | null>(null);
  const [feedbackCount, setFeedbackCount] = useState<number | null>(null);
  const researcher = isResearcherRole(profile?.role);
  const hakim = isHakimRole(profile?.role);
  const loadCounts = useCallback(() => {
    if (researcher)
      void fetchResearchTasksCount().then((n) => { if (n !== null) setTasksCount(n); });
    if (hakim) {
      void fetchPendingIdentityCount().then((n) => {
        if (n !== null) setIdentityCount(n);
      });
      void fetchHakimRequestCounts().then((c) => {
        setRegistrationCount(c.registration);
        setResetCount(c.passwordReset);
      });
      void fetchCaseReportsNewCount().then((n) => {
        if (n !== null) setCaseReportsCount(n);
      });
      void fetchFeedbackNewCount().then((n) => {
        if (n !== null) setFeedbackCount(n);
      });
      void fetchHakimQueueCounts().then((c) => {
        // «شغلي» للحكيم بيظهر بس لو فيه حاجة مستنية مراجعة فعلًا:
        // حالات جديدة أو تبرعات أو تعهدات معلقة.
        if (c.newCases !== null || c.pendingDonations !== null
            || c.pendingPledges !== null)
          setReviewCount((c.newCases ?? 0) + (c.pendingDonations ?? 0)
            + (c.pendingPledges ?? 0));
        setDonationsCount(c.pendingDonations);
        setPledgesCount(c.pendingPledges);
      });
    }
  }, [researcher, hakim]);
  useEffect(() => { loadCounts(); }, [loadCounts]);
  // عدّادات «حسابي» حية: شغل وصل أو اتحسم يعيد العد بصمت،
  // وبلاغ/شكوى/طلب تسجيل/استرداد بأحداثهم النهائية (باك إند #87).
  // الرجوع للتبويب وإعادة الاتصال شبكة أمان.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") loadCounts();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loadCounts]);
  useDebouncedRefresh(loadCounts, (e) =>
    CASE_STAGE_EVENTS.has(e.eventType)
    || DONATION_PLEDGE_EVENTS.has(e.eventType)
    || ACCOUNT_EVENTS.has(e.eventType)
    || ADMIN_INBOX_EVENTS.has(e.eventType));

  if (status === "loading") return <div className="panel">بنحمّل حسابك…</div>;
  if (status === "guest") return (
    <div className="account-wrap">
      <GuestGate returnTo="/account" />
      {/* الشكوى أو الاقتراح للزائر كمان، من غير حساب. */}
      <FeedbackRow standalone />
    </div>
  );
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
      {isRegistrationPending(profile.registrationStatus) && (
        <div className="notice warn" role="status" style={{ marginTop: 16 }}>
          <b>حسابك بانتظار موافقة الحكيم.</b>{" "}
          {REGISTRATION_PENDING_MESSAGE}
        </div>
      )}
      {((hakim && (reviewCount ?? 0) > 0)
        || (researcher && (tasksCount ?? 0) > 0)) && (
        <>
          <h3 className="account-group">شغلي</h3>
          <div className="account-list">
            {hakim && (reviewCount ?? 0) > 0 && (
              <Row href="/hakim/cases" icon="✓" title="المراجعة"
                sub="حالات وتبرعات وتعهدات بانتظار قرارك"
                count={reviewCount} />
            )}
            {researcher && (tasksCount ?? 0) > 0 && (
              <Row href="/researcher" icon="🧭" title="مهامي"
                sub="حالات مطلوب بحثها ميدانيا" count={tasksCount} />
            )}
          </div>
        </>
      )}

      {(hakim || profile.canViewLogs) && (
        <>
          <h3 className="account-group">الإدارة</h3>
          <div className="account-list">
            {hakim && (
              <Row href="/hakim/donations" icon="🎁" title="التبرعات"
                sub="تبرعات بانتظار قرارك وسجلها وتقرير الصناديق"
                count={donationsCount} />
            )}
            {hakim && (
              <Row href="/hakim/donations?tab=pledges" icon="🤲"
                title="التعهدات"
                sub="كل التعهدات العينية وحالة كل تعهد" count={pledgesCount} />
            )}
            {hakim && (
              <Row href="/hakim/admin/registration-requests" icon="📝"
                title="طلبات التسجيل"
                sub="حسابات جديدة بانتظار موافقتك" count={registrationCount} />
            )}
            {hakim && (
              <Row href="/hakim/admin/case-reports" icon="📣"
                title="بلاغات الحالات"
                sub="أسر اتبلّغ عنها وبانتظار تواصلك" count={caseReportsCount} />
            )}
            {hakim && (
              <Row href="/hakim/admin/password-reset-requests" icon="🔑"
                title="طلبات استرداد كلمة السر"
                sub="موافقتك بتطلع رابط تعيين جديد لصاحبه" count={resetCount} />
            )}
            {hakim && (
              <Row href="/hakim/admin/feedback" icon="✉️"
                title="شكاوى واقتراحات"
                sub="رسائل الزوار والمستخدمين للإدارة" count={feedbackCount} />
            )}
            {hakim && (
              <Row href="/hakim/admin/users" icon="👥"
                title="المستخدمون والباحثون"
                sub="تعديل البيانات وتعطيل الحسابات" count={identityCount} />
            )}
            {profile.canViewLogs && (
              <Row href="/hakim/admin/logs" icon="🧾" title="سجل الأخطاء"
                sub="أحدث أخطاء الخادم وتفاصيلها" />
            )}
            {hakim && (
              <Row href="/hakim/admin/settings" icon="⚙️"
                title="إعدادات واصل"
                sub="رقم الدعم وأسماء القرية واللجنة" />
            )}
          </div>
        </>
      )}
      <h3 className="account-group">حسابك</h3>
      <div className="account-list">
        <Row href="/account/profile" icon="👤" title="الملف الشخصي" sub="بياناتك وحالة توثيق الهوية" />
        <Row href="/my" icon="🌱" title="أثري" sub="تبرعاتك وأكواد التتبع" />
        <Row href="/my?tab=requests" icon="🤲" title="طلباتي" sub="حالات المساعدة اللي قدمتها وحالة كل طلب" />
        <Row href="/updates" icon="🌱" title="تحديثاتك" sub="كل ما تغيّر على مساهماتك وطلباتك" />
        <Row href="/favorites" icon="♥" title="حالاتي المحفوظة" sub="المفضلة محفوظة على هذا الجهاز فقط" />
        <Row href="/settings" icon="⚙️" title="الإعدادات" sub="إشعارات داخل الموقع ومعلومات وتثبيت" />
      </div>
      <h3 className="account-group">عن التطبيق</h3>
      <div className="account-list">
        <Row href="/legal" icon="📄" title="الخصوصية والشروط" sub="النص الكامل ببحث وتبويبات" />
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
        <FeedbackRow />
        <Row href="/how-it-works" icon="ℹ️" title="كيف يعمل واصل؟" sub="المراحل وكيف يصل تبرعك والأسئلة" />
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
