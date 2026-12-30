"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useRealtime } from "@/lib/realtime";
import {
  ADMIN_INBOX_EVENTS, CASE_STAGE_EVENTS, DONATION_PLEDGE_EVENTS,
  RECONNECTED_EVENT,
} from "@/lib/realtime-logic";
import { fetchCaseReportsNewCount } from "@/lib/case-reports";
import { fetchFeedbackNewCount } from "@/lib/feedback";
import { fetchHakimRequestCounts } from "@/lib/hakim-requests";
import { fetchResearchTasksCount, isResearcherRole } from "@/lib/researcher";
import { isHakimRole } from "@/lib/hakim";
import { fetchHakimBadgeCount } from "@/lib/hakim-donations";
import { useAddCaseAccess } from "@/lib/phase-one";

// شريط تنقل سفلي للموبايل والتابلت الصغير (تحت 860px) بنفس روح بار
// التطبيق: كبسولة عائمة وزر «إضافة» بارز في النص، و«حسابي» خامسًا.
// الباحث له شريط خاص زي التطبيق (قرار محمود): الرئيسية/مهامي بشارة
// عدد/إضافة/الحالات/حسابي، و«أثري» من حسابي. والحكيم كمان (الدفعة 6):
// الرئيسية/المراجعة بشارة مجمعة (حالات جديدة وتبرعات وتعهدات
// معلقة زي التطبيق)/إضافة/الحالات/حسابي. في المرحلة الأولى
// الزائد للباحث والحكيم بس، وغيرهم شريطه أربع خانات (lib/phase-one).
const iconProps = {
  viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round",
} as const;

export default function BottomNav() {
  const pathname = usePathname() ?? "/";
  const { status, user } = useAuth();
  const { subscribe } = useRealtime();
  const researcher = status === "authenticated" && isResearcherRole(user?.role);
  const hakim = status === "authenticated" && isHakimRole(user?.role);
  // المرحلة الأولى: الزائد للباحث والحكيم بس، وما يظهرش لحظة
  // لغير المستحق قبل ما الجلسة تتحل (lib/phase-one).
  const canAddCase = useAddCaseAccess() === "yes";
  const [tasksCount, setTasksCount] = useState<number | null>(null);
  // شارة صندوق الإدارة على «حسابي» للحكيم: بلاغات وشكاوى وطلبات
  // تسجيل واسترداد جديدة، بتتعد من القوائم الفعلية زي شارات
  // صفحة حسابي نفسها، فالحسم من جهاز تاني بينقصها.
  const [inboxCount, setInboxCount] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshCount = useCallback(() => {
    if (researcher)
      void fetchResearchTasksCount().then((n) => { if (n !== null) setTasksCount(n); });
    if (hakim) {
      void fetchHakimBadgeCount().then((n) => { if (n !== null) setTasksCount(n); });
      void Promise.allSettled([
        fetchCaseReportsNewCount(), fetchFeedbackNewCount(),
        fetchHakimRequestCounts(),
      ]).then(([reports, feedback, requests]) => {
        const parts = [
          reports.status === "fulfilled" ? reports.value : null,
          feedback.status === "fulfilled" ? feedback.value : null,
          requests.status === "fulfilled" ? requests.value.registration : null,
          requests.status === "fulfilled" ? requests.value.passwordReset : null,
        ];
        if (parts.some((n) => n !== null))
          setInboxCount(parts.reduce<number>((sum, n) => sum + (n ?? 0), 0));
      });
    }
  }, [researcher, hakim]);

  useEffect(() => { refreshCount(); }, [refreshCount, pathname]);

  // تحديث حي لشارة مهامي: أي تغيير حالة ممكن يدخّل حالة للبحث أو
  // يخرّجها، فبنعيد العد بصمت مجمّع.
  useEffect(() => {
    if (!researcher && !hakim) return;
    return subscribe((e) => {
      if (e.eventType !== RECONNECTED_EVENT
          && !CASE_STAGE_EVENTS.has(e.eventType)
          && !DONATION_PLEDGE_EVENTS.has(e.eventType)
          && !ADMIN_INBOX_EVENTS.has(e.eventType)) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(refreshCount, 600);
    });
  }, [researcher, hakim, subscribe, refreshCount]);

  const home = {
    href: "/", label: "الرئيسية", active: pathname === "/",
    icon: <svg {...iconProps}><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /></svg>,
  };
  const cases = {
    href: "/cases", label: "الحالات", active: pathname.startsWith("/cases"),
    icon: <svg {...iconProps}><path d="M12 20.5S4 15.5 4 9.8A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8 3.8c0 5.7-8 10.7-8 10.7Z" /></svg>,
  };
  const my = {
    href: "/my", label: "أثري", active: pathname === "/my",
    icon: <svg {...iconProps}><path d="M12 21c-4 0-7-2.6-7-6.2C5 10 9 6.5 12 3c3 3.5 7 7 7 11.8C19 18.4 16 21 12 21Z" /><path d="M12 21v-8" /></svg>,
  };
  const tasks = {
    href: "/researcher", label: "مهامي", active: pathname.startsWith("/researcher"),
    icon: <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></svg>,
  };
  const review = {
    href: "/hakim/cases", label: "المراجعة",
    active: pathname.startsWith("/hakim"),
    icon: <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 5-5.5" /></svg>,
  };
  const account = {
    href: "/account", label: "حسابي",
    active: pathname.startsWith("/account") || pathname === "/login" || pathname === "/register",
    icon: <svg {...iconProps}><circle cx="12" cy="8" r="3.6" /><path d="M5 20c1.2-3.4 3.8-5 7-5s5.8 1.6 7 5" /></svg>,
  };
  const render = (t: typeof home, badge?: number | null,
    badgeLabel?: string) => (
    <Link key={t.label} href={t.href} className={`tab ${t.active ? "active" : ""}`}
      aria-current={t.active ? "page" : undefined}>
      <span className="tab-icon">
        {t.icon}
        {badge != null && badge > 0 && (
          <span className="tab-badge" aria-label={badgeLabel
            ?? (hakim ? `${badge} بانتظار مراجعتك` : `${badge} حالة مطلوب بحثها`)}>
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </span>
      {t.label}
    </Link>
  );
  return (
    <nav className="bottomnav" aria-label="التنقل الرئيسي">
      <div className="capsule">
        {render(home)}
        {hakim ? render(review, tasksCount) : researcher ? render(tasks, tasksCount) : render(cases)}
        {canAddCase && (
          <Link href="/create-case" className={`tab create ${pathname === "/create-case" ? "active" : ""}`}
            title="إضافة حالة" aria-current={pathname === "/create-case" ? "page" : undefined}>
            <span className="plus">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
            <span>إضافة</span>
          </Link>
        )}
        {researcher || hakim ? render(cases) : render(my)}
        {render(account, hakim ? inboxCount : null,
          inboxCount ? `${inboxCount} جديد في صندوق الإدارة` : undefined)}
      </div>
    </nav>
  );
}
