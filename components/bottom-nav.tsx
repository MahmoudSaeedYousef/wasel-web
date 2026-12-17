"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";

// شريط تنقل سفلي للموبايل والتابلت الصغير (تحت 860px) بنفس روح بار
// التطبيق: كبسولة عائمة وزر «إضافة» بارز في النص. «حسابي» بيودي لمدخل
// الحساب الحالي: الدخول للزائر، و«أثري» للمسجل لحد ما صفحة حسابي تيجي.
const iconProps = {
  viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round",
} as const;

export default function BottomNav() {
  const pathname = usePathname() ?? "/";
  const { status } = useAuth();
  const accountHref = status === "authenticated" ? "/my" : "/login";
  const tabs = [
    {
      href: "/", label: "الرئيسية", active: pathname === "/",
      icon: <svg {...iconProps}><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /></svg>,
    },
    {
      href: "/cases", label: "الحالات", active: pathname.startsWith("/cases"),
      icon: <svg {...iconProps}><path d="M12 20.5S4 15.5 4 9.8A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8 3.8c0 5.7-8 10.7-8 10.7Z" /></svg>,
    },
    {
      href: "/my", label: "أثري", active: pathname === "/my",
      icon: <svg {...iconProps}><path d="M12 21c-4 0-7-2.6-7-6.2C5 10 9 6.5 12 3c3 3.5 7 7 7 11.8C19 18.4 16 21 12 21Z" /><path d="M12 21v-8" /></svg>,
    },
    {
      href: accountHref, label: "حسابي",
      active: pathname === "/login" || pathname === "/register",
      icon: <svg {...iconProps}><circle cx="12" cy="8" r="3.6" /><path d="M5 20c1.2-3.4 3.8-5 7-5s5.8 1.6 7 5" /></svg>,
    },
  ];
  const [home, cases, my, account] = tabs;
  const render = (t: (typeof tabs)[number]) => (
    <Link key={t.label} href={t.href} className={`tab ${t.active ? "active" : ""}`}
      aria-current={t.active ? "page" : undefined}>
      {t.icon}{t.label}
    </Link>
  );
  return (
    <nav className="bottomnav" aria-label="التنقل الرئيسي">
      <div className="capsule">
        {render(home)}
        {render(cases)}
        <Link href="/create-case" className={`tab create ${pathname === "/create-case" ? "active" : ""}`}
          title="اطلب مساعدة" aria-current={pathname === "/create-case" ? "page" : undefined}>
          <span className="plus">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
          <span>إضافة</span>
        </Link>
        {render(my)}
        {render(account)}
      </div>
    </nav>
  );
}
