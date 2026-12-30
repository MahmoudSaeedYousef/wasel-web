import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { Logo } from "@/components/brand";
import { fetchSettings, SITE_URL } from "@/lib/api";
import { AuthProvider } from "@/lib/auth";
import HeaderAuth from "@/components/header-auth";
import { HeaderAddCaseLink } from "@/components/add-case-gate";
import BottomNav from "@/components/bottom-nav";
import DeletionGuard from "@/components/deletion-guard";
import { RealtimeProvider } from "@/lib/realtime";
import NotificationBell from "@/components/notification-bell";
import Onboarding from "@/components/onboarding";
import { ServiceWorkerRegister } from "@/components/pwa-install";
import { ShareApp } from "@/components/share-actions";
import CloudflareAnalytics from "@/components/cloudflare-analytics";
import PublicLive from "@/components/public-live";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "واصل — تبرعك يوصل وتشوف إثبات وصوله", template: "%s | واصل" },
  description: "واصل يربط أسر القرية المحتاجة بالمتبرعين، بحالات موثقة من لجنة زكاة زاوية البقلي. مفيش نسبة بتتاخد من تبرعك.",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
  manifest: "/manifest.webmanifest",
  openGraph: { siteName: "واصل", locale: "ar_EG", type: "website", images: [{ url: "/wasel-logo.png", width: 400, height: 400, alt: "واصل" }] },
};

// عدّ زيارات إجمالي مجهول عبر Cloudflare Web Analytics (من غير كوكيز).
// التوكن عام وليس سرًا، ويأتي من إعدادات Cloudflare بعد إنشاء الموقع هناك.
// لو المتغير فاضي لا يُحمَّل أي سكربت عدّ، فالموقع يعمل عادي قبل التفعيل.
const CF_ANALYTICS_TOKEN = process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await fetchSettings();
  const wa = settings?.supportWhatsAppNumber;
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Baloo+Bhaijaan+2:wght@700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AuthProvider>
        <RealtimeProvider>
        {/* إعداد عام اتغير: الهيدر والفوتر يتحدثوا في كل الصفحات */}
        <PublicLive />
        <header className="site">
          <div className="wrap topbar">
            <Link className="brand" href="/">
              <Logo />
              <span><span className="name">واصل</span><span className="sub">{settings?.villageName ?? "زاوية البقلي"}</span></span>
            </Link>
            <nav className="main">
              <Link href="/cases">الحالات</Link>
              <Link href="/donate">تبرع عام</Link>
              <Link href="/track">تابع تبرعك</Link>
              {/* المرحلة الأولى: المدخل للباحث والحكيم بس (lib/phase-one) */}
              <HeaderAddCaseLink />
              <Link href="/my">أثري</Link>
            </nav>
            <div className="header-actions">
              {/* مدخل التتبع في هيدر الموبايل جنب الجرس (زي التطبيق):
                  الضيف صاحب الكود يوصله من غير ما ينزل للفوتر.
                  على الشاشات الكبيرة الرابط موجود في التنقل الرئيسي */}
              <Link className="bell track-link" href="/track" aria-label="تابع تبرعك">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  aria-hidden="true">
                  <path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21Z" />
                  <path d="M9 8h6M9 12h6" />
                </svg>
              </Link>
              <NotificationBell />
              <HeaderAuth />
            </div>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site">
          <div className="wrap">
            <div><b style={{ color: "#fff" }}>واصل</b> — تحت إشراف {settings?.committeeName ?? "لجنة زكاة زاوية البقلي"}</div>
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
              <Link href="/how-it-works">كيف يعمل واصل؟</Link>
              <Link href="/legal">الخصوصية والشروط</Link>
              <Link href="/favorites">حالاتي المحفوظة</Link>
              <Link href="/settings">الإعدادات</Link>
              <ShareApp />
              {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">كلمنا واتساب</a>}
              <Link href="/track">تابع تبرعك</Link>
            </div>
          </div>
        </footer>
        <BottomNav />
        <Onboarding />
        <ServiceWorkerRegister />
        <DeletionGuard />
        </RealtimeProvider>
        </AuthProvider>
        {/* البيكون محروس بعلامة استثناء المالك (lib/analytics-optout):
            ?analytics=off يحفظها فلا يُشغَّل البيكون، و ?analytics=on يمسحها */}
        {CF_ANALYTICS_TOKEN && <CloudflareAnalytics token={CF_ANALYTICS_TOKEN} />}
      </body>
    </html>
  );
}
