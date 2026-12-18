import Link from "next/link";
import { fetchCasesPage, fetchStats } from "@/lib/api";
import { scanOpenCases } from "@/lib/cases-scan";
import CaseCard from "@/components/case-card";
import { VillageSun } from "@/components/brand";
import HomeBanner from "@/components/home-banner";
import LiveStats from "@/components/live-stats";

export default async function Home() {
  const [scan, stats] = await Promise.all([
    scanOpenCases(
      (page, pageSize) => fetchCasesPage({ statuses: "Published", page, pageSize }),
      { page: 1, skip: 0 }, 6),
    fetchStats(),
  ]);
  // المفتوحة للتبرع الأول دايمًا؛ المكتملة تعهداتها بديل بس لو مفيش مفتوحة
  const shown = scan.items.length ? scan.items : scan.coveredSeen.slice(0, 6);
  return (
    <div className="wrap">
      <HomeBanner />
      <div className="hero">
        <div>
          <h1>تبرعك يوصل لأسرة في القرية، <span className="gold">وتشوف إثبات وصوله</span></h1>
          <p>كل حالة بيتحقق منها باحث من اللجنة بنفسه، وبيعتمدها الحكيم قبل ما تتنشر. تبرع من المتصفح على طول، من غير ما تنزّل تطبيق.</p>
          <div className="trust"><span className="check">✓</span> مفيش نسبة بتتاخد من تبرعك</div>
          <div className="hero-cta">
            <Link className="btn btn-primary" href="/cases">شوف الحالات واتبرع</Link>
            <Link className="btn btn-ghost" href="/how-it-works">كيف يعمل واصل؟</Link>
          </div>
        </div>
        <div className="hero-art"><VillageSun /></div>
      </div>

      {stats && (
        <section style={{ paddingTop: 0 }}>
          <LiveStats initial={stats} />
        </section>
      )}

      <section>
        <h2>حالات مستنية مساعدتك</h2>
        <p className="section-sub">المفتوحة للتبرع بتظهر الأول دايمًا. اختار حالة واتبرع من هنا على طول.</p>
        {shown.length ? (
          <div className="cards">{shown.map((c) => <CaseCard key={c.id} c={c} />)}</div>
        ) : scan.error ? (
          <div className="notice err"><b>في مشكلة مؤقتة في تحميل الحالات.</b> ده مش معناه إن مفيش حالات، حدّث الصفحة بعد شوية أو شوف <Link href="/cases">صفحة الحالات</Link>.</div>
        ) : (
          <div className="notice info">مفيش حالات منشورة دلوقتي. تقدر تعمل تبرع عام وهيروح لأكتر حالة محتاجة.</div>
        )}
        <p style={{ marginTop: 22 }}><Link className="btn btn-ghost" href="/cases">كل الحالات</Link></p>
      </section>

      <section>
        <h2>تبرع</h2>
        <p className="section-sub">اختار نوع التبرع اللي يناسبك، وكل نوع بيروح لبنده الصح.</p>
        <div className="type-grid">
          {[
            ["ZakatMal", "🌙", "زكاة مال"],
            ["ZakatFitr", "🌾", "زكاة فطر"],
            ["Sadaqa", "💧", "صدقة جارية"],
            ["Feeding", "🍞", "إطعام"],
            ["KaffaratYameen", "🤲", "كفارة يمين"],
            ["PlatformOperations", "⚙️", "تشغيل المنصة"],
          ].map(([purpose, icon, label]) => (
            <Link key={purpose} className="type-tile" href={`/donate?purpose=${purpose}`}>
              <span aria-hidden="true">{icon}</span><b>{label}</b>
            </Link>
          ))}
          <Link className="type-tile" href="/donate">
            <span aria-hidden="true">🎁</span><b>كل أنواع التبرع</b>
          </Link>
          <Link className="type-tile" href="/favorites">
            <span aria-hidden="true">♥</span><b>حالاتي المحفوظة</b>
          </Link>
        </div>
      </section>

      <section id="how">
        <h2>إزاي بيشتغل؟</h2>
        <p className="section-sub">نفس خطوات التطبيق بالظبط، من المتصفح. <Link href="/how-it-works">كيف يعمل واصل؟ بالكامل</Link></p>
        <div className="steps">
          <div className="step"><div className="num">1</div><h3>اختار الحالة والمبلغ</h3><p>تصفح من غير حساب، واختار تصنيف تبرعك: صدقة، زكاة مال، أو غيره.</p></div>
          <div className="step"><div className="num">2</div><h3>حوّل بره الموقع</h3><p>اختار وسيلة التحويل زي إنستاباي أو فودافون كاش، وحوّل من تطبيقك.</p></div>
          <div className="step"><div className="num">3</div><h3>ارفع الإيصال</h3><p>صوّر الإيصال وارفعه هنا، وهتاخد كود متابعة على طول.</p></div>
          <div className="step"><div className="num">4</div><h3>تابع لحد التسليم</h3><p>بالكود تشوف تأكيد الحكيم وتسليم المساعدة وإثباته.</p></div>
        </div>
      </section>

      <section>
        <div className="donate-band">
          <div>
            <h2>تبرع عام</h2>
            <p>مش لازم تختار حالة بعينها. تبرعك بيروح لأكتر حالة محتاجة حسب تصنيفه، ومفيش نسبة بتتاخد منه.</p>
          </div>
          <div>
            <Link className="btn" href="/donate">ابدأ التبرع</Link>
            <p style={{ marginTop: 12, fontSize: 14 }}>من غير حساب. هتاخد كود متابعة بعد رفع الإيصال.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
