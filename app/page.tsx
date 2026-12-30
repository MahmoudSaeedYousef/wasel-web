import Link from "next/link";
import { fetchCasesPage, fetchSettings, fetchStats } from "@/lib/api";
import { scanOpenCases } from "@/lib/cases-scan";
import CaseCard, { CaseAmounts } from "@/components/case-card";
import { VillageSun } from "@/components/brand";
import HomeBanner from "@/components/home-banner";
import HomeImpact from "@/components/home-impact";
import LiveStats from "@/components/live-stats";
import HomeLive from "@/components/home-live";
import { imageUrl } from "@/lib/api";
import { confirmedShare, itemTotals, progressShares } from "@/lib/format";
import type { WaselCase } from "@/lib/types";

// أيقونات خطية بنفس السمك واللون (روح Lucide) بدل الإيموجي،
// بمسارات المعاينة المعتمدة حرفيًا ومن غير أي مكتبة إضافية.
const iconProps = {
  viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

// إخفاء مؤقت بقرار محمود 2026-12-30: قسم إحصائيات القرية
// («نبض القرية في مكان واحد» في التطبيق) مخفي من الرئيسية مبدئيًا.
// الكود زي ما هو تحت، والرجوع بتغيير الثابت ده لـ true بس.
// ملحوظة: قسم «خير وصل لأهله» مش موجود على الويب أصلًا.
const SHOW_HOME_VILLAGE_STATS = false;

const DONATION_TYPES = [
  ["ZakatMal", "زكاة مال",
    <svg key="i" {...iconProps}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>],
  ["ZakatFitr", "زكاة فطر",
    <svg key="i" {...iconProps}><path d="M12 22V9" /><path d="M12 9C12 5.5 9.5 3 5.5 3c0 4 2.5 6.5 6.5 6Z" /><path d="M12 13c0-3.5 2.5-6 6.5-6 0 4-2.5 6.5-6.5 6Z" /></svg>],
  ["Sadaqa", "صدقة جارية",
    <svg key="i" {...iconProps}><path d="M12 3.5s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11Z" /></svg>],
  ["Feeding", "إطعام",
    <svg key="i" {...iconProps}><path d="M4 12h16a8 8 0 0 1-16 0Z" /><path d="M8 8c0-1.5 1-1.5 1-3M13 8c0-1.5 1-1.5 1-3" /></svg>],
  ["KaffaratYameen", "كفارة يمين",
    <svg key="i" {...iconProps}><path d="M12 20.5S4 15.5 4 9.8A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8 3.8c0 5.7-8 10.7-8 10.7Z" /></svg>],
  ["PlatformOperations", "تشغيل المنصة",
    <svg key="i" {...iconProps}><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" /></svg>],
] as const;

// «حملة الأسبوع» (زي رئيسية التطبيق): أهم حالة عاجلة مفتوحة
// في كارت كبير، والقسم يختفي خالص لو مفيش عاجلة مفتوحة.
function FeaturedUrgent({ c }: { c: WaselCase }) {
  const img = imageUrl(c.defaultImageUrl);
  // العينية نسبتها باللي اتسلّم من الكميات، زي المؤكد في المالي.
  const inKind = c.caseType === "PhysicalItem" && (c.items?.length ?? 0) > 0;
  const totals = inKind ? itemTotals(c.items ?? []) : null;
  const pct = totals
    ? Math.round(progressShares(totals.delivered, totals.reserved, totals.target).confirmedPct)
    : Math.round(confirmedShare(c));
  const noDonationsYet = totals
    ? totals.delivered <= 0 && totals.reserved <= 0
    : c.donorsCount <= 0 && c.collectedAmount <= 0 && c.pledgedAmount <= 0;
  return (
    <section className="home-sec home-featured-sec">
      <article className="home-featured">
        <div className="home-featured-media">
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="thumb" src={img} alt="" loading="lazy" />
          ) : (
            <VillageSun className="thumb" />
          )}
          {/* زي التطبيق: «حملة الأسبوع» شيب جوه البانر نفسه، مش عنوان فوقه */}
          <div className="home-featured-tags">
            <span className="badge home-featured-chip">⚡ حملة الأسبوع</span>
            <span className="badge urgent home-featured-urgent">عاجلة</span>
          </div>
        </div>
        <div className="home-featured-body">
          <h3><Link href={`/cases/${c.id}`}>{c.title}</Link></h3>
          <p className="home-featured-pct">
            {noDonationsYet ? (inKind ? "كن أول من يتعهد" : "كن أول من يتبرع") : `اكتمل ${pct}٪ من الهدف`}
          </p>
          <CaseAmounts c={c} />
          <Link className="btn btn-primary" href={`/cases/${c.id}#donate`}>تبرع الآن</Link>
        </div>
      </article>
    </section>
  );
}

export default async function Home() {
  const [scan, urgentScan, publishedPage, urgentPage, stats, settings] = await Promise.all([
    // سبعة عشان الحالة المميزة تتشال من الشبكة ويفضل ستة بلا تكرار
    scanOpenCases(
      (page, pageSize) => fetchCasesPage({ statuses: "Published", page, pageSize }),
      { page: 1, skip: 0 }, 7),
    scanOpenCases(
      (page, pageSize) => fetchCasesPage({ statuses: "Published", urgent: true, page, pageSize }),
      { page: 1, skip: 0 }, 1),
    fetchCasesPage({ statuses: "Published", page: 1, pageSize: 1 }),
    fetchCasesPage({ statuses: "Published", urgent: true, page: 1, pageSize: 1 }),
    fetchStats(),
    // نفس طلب الإعدادات اللي الـlayout بيجيبه ومُخزن 60 ثانية، من غير طلب إضافي فعلي
    fetchSettings(),
  ]);
  const featured = urgentScan.items[0] ?? null;
  // المفتوحة للتبرع الأول دايمًا؛ المكتملة تعهداتها بديل بس لو مفيش مفتوحة،
  // والحالة المميزة ما تتكررش في الشبكة تحتها
  const openShown = scan.items.filter((c) => c.id !== featured?.id).slice(0, 6);
  const shown = openShown.length ? openShown
    : scan.coveredSeen.filter((c) => c.id !== featured?.id).slice(0, 6);
  // عطل الجلب يخفي الرقم بدل ما يعرض صفرًا كاذبًا
  const runningCount = publishedPage.error ? null : publishedPage.totalCount;
  const urgentCount = urgentPage.error ? null : urgentPage.totalCount;
  return (
    <div className="wrap">
      <HomeLive />
      <HomeBanner />
      <div className="hero">
        <div>
          <div className="hero-eyebrow">{settings?.committeeName ?? "لجنة زكاة زاوية البقلي"}</div>
          <h1>تبرعك يوصل لأسرة في القرية، <span className="gold">وتشوف إثبات وصوله</span></h1>
          <p>كل حالة بيتحقق منها باحث من اللجنة بنفسه، وبيعتمدها الحكيم قبل ما تتنشر.</p>
          <div className="hero-cta">
            <Link className="btn btn-primary" href="/cases">شوف الحالات واتبرع</Link>
            <Link className="btn btn-ghost" href="/how-it-works">كيف يعمل واصل؟</Link>
          </div>
        </div>
        <div className="hero-art"><VillageSun /></div>
      </div>

      <HomeImpact />

      {featured && <FeaturedUrgent c={featured} />}

      {SHOW_HOME_VILLAGE_STATS && stats && (
        <section style={{ paddingTop: 0 }}>
          <LiveStats initial={stats} runningCount={runningCount} urgentCount={urgentCount} />
        </section>
      )}

      {/* قرار محمود 2026-12-28: على الحجم الصغير الرئيسية تركز على
          حملة الأسبوع بس وباقي الحالات في صفحة الحالات، والكبير
          بالشبكة زي ما هو. بلا حملة الشبكة تفضل ظاهرة في الحجمين. */}
      <section className={`home-sec${featured ? " home-cases-sec-focus" : ""}`}>
        <h2>حالات مستنية مساعدتك</h2>
        <p className="section-sub">المفتوحة للتبرع بتظهر الأول دايمًا. اختار حالة واتبرع من هنا على طول.</p>
        {shown.length ? (
          <div className="cards">{shown.map((c) => <CaseCard key={c.id} c={c} />)}</div>
        ) : scan.error ? (
          <div className="notice err"><b>في مشكلة مؤقتة في تحميل الحالات.</b> ده مش معناه إن مفيش حالات، حدّث الصفحة بعد شوية أو شوف <Link href="/cases">صفحة الحالات</Link>.</div>
        ) : (
          <div className="notice info">مفيش حالات منشورة دلوقتي. تقدر تعمل تبرع عام وهيروح لأكتر حالة محتاجة.</div>
        )}
        <p className="home-cases-all"><Link className="btn btn-ghost" href="/cases">كل الحالات</Link></p>
      </section>

      <section className="home-sec home-sec-tight">
        <h2>تبرع</h2>
        <p className="section-sub">اختار نوع التبرع اللي يناسبك، وكل نوع بيروح لبنده الصح.</p>
        <div className="home-types">
          {DONATION_TYPES.map(([purpose, label, icon]) => (
            <Link key={purpose} className="home-tile" href={`/donate?purpose=${purpose}`}>
              {icon}{label}
            </Link>
          ))}
          <Link className="home-tile" href="/donate">
            <svg {...iconProps}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg>
            كل أنواع التبرع
          </Link>
          <Link className="home-tile" href="/favorites">
            <svg {...iconProps}><path d="M6.5 3.5h11V21L12 16.8 6.5 21Z" /></svg>
            حالاتي المحفوظة
          </Link>
        </div>
      </section>

      <section id="how" className="home-sec home-sec-tight">
        <h2>إزاي بيشتغل؟</h2>
        <div className="home-steps">
          <div className="home-step"><div className="num">1</div><div><h3>اختار الحالة والمبلغ</h3><p>تصفح من غير حساب، واختار تصنيف تبرعك: صدقة، زكاة مال، أو غيره.</p></div></div>
          <div className="home-step"><div className="num">2</div><div><h3>حوّل بره الموقع</h3><p>اختار وسيلة التحويل زي إنستاباي أو فودافون كاش، وحوّل من تطبيقك.</p></div></div>
          <div className="home-step"><div className="num">3</div><div><h3>ارفع الإيصال</h3><p>صوّر الإيصال وارفعه هنا، وهتاخد كود متابعة على طول.</p></div></div>
          <div className="home-step"><div className="num">4</div><div><h3>تابع لحد التسليم</h3><p>بالكود تشوف تأكيد الحكيم وتسليم المساعدة وإثباته.</p></div></div>
        </div>
      </section>

      <section className="home-band-sec">
        <div className="donate-band">
          <div>
            <h2>تبرع عام</h2>
            <p>مش لازم تختار حالة بعينها. تبرعك بيروح لأكتر حالة محتاجة حسب تصنيفه، ومفيش نسبة بتتاخد منه.</p>
          </div>
          <div>
            <Link className="btn" href="/donate">ابدأ التبرع</Link>
            <p className="small">من غير حساب. هتاخد كود متابعة بعد رفع الإيصال.</p>
          </div>
        </div>
      </section>
    </div>
  );
}

