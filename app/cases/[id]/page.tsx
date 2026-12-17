import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchCase, fetchTransferMethods, imageUrl, SITE_URL } from "@/lib/api";
import { egp, pct } from "@/lib/format";
import { CASE_TYPE_LABEL } from "@/lib/types";
import { VillageSun } from "@/components/brand";
import DonateFlow from "@/components/donate-flow";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const c = await fetchCase(id);
  if (!c) return { title: "حالة" };
  const img = imageUrl(c.defaultImageUrl) ?? `${SITE_URL}/c/${c.id}/image`;
  const desc = `${c.description} المتبقي ${egp(Math.max(0, c.remainingToPledge))} من ${egp(c.targetAmount)}. مفيش نسبة بتتاخد من تبرعك.`;
  return {
    title: c.title,
    description: desc,
    openGraph: { title: `${c.title} | واصل`, description: desc, type: "article", images: [{ url: img }] },
    twitter: { card: "summary_large_image", title: c.title, description: desc, images: [img] },
  };
}

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [c, methods] = await Promise.all([fetchCase(id), fetchTransferMethods()]);
  if (!c) notFound();
  const img = imageUrl(c.defaultImageUrl);
  const gallery = c.attachmentUrls.map(imageUrl).filter(Boolean) as string[];
  const covered = c.remainingToPledge <= 0;
  return (
    <div className="wrap">
      <section>
        <p><Link href="/cases">← كل الحالات</Link></p>
        <div className="badges" style={{ margin: "10px 0" }}>
          {c.isUrgent && <span className="badge urgent">عاجلة</span>}
          <span className="badge">{CASE_TYPE_LABEL[c.caseType] ?? "مساعدة مالية"}</span>
          {covered && <span className="badge done">اكتملت التعهدات</span>}
        </div>
        <h2 style={{ fontSize: 32 }}>{c.title}</h2>
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="case-hero" src={img} alt="" />
        ) : (
          <VillageSun className="case-hero" />
        )}
        {gallery.length > 1 && (
          <div className="gallery">
            {gallery.map((g) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={g} src={g} alt="" loading="lazy" />
            ))}
          </div>
        )}
        <div className="prose" style={{ marginTop: 20 }}>
          <p>{c.description}</p>
          <p>الحالة اتحققت ميدانيًا من باحث اللجنة واعتمدها الحكيم قبل النشر، والتسليم بيتم بإثبات من غير ما تظهر هوية الأسرة.</p>
        </div>
        <div className="panel wide" style={{ margin: "20px 0" }}>
          <div className="progress"><i style={{ width: `${pct(c)}%` }} /></div>
          <div className="amounts" style={{ marginTop: 10, fontSize: 16 }}>
            <span>اتجمع <b>{egp(c.collectedAmount)}</b></span>
            <span>تعهدات قيد التأكيد <b>{egp(c.pledgedAmount)}</b></span>
            <span>المتبقي <b>{egp(Math.max(0, c.remainingToPledge))}</b></span>
            <span>الهدف <b>{egp(c.targetAmount)}</b></span>
            <span>{c.donorsCount} متبرع</span>
          </div>
        </div>
        {covered ? (
          <div className="notice ok">الحالة دي اكتملت تعهداتها ومقفولة للتبرع دلوقتي. لو الحكيم أكد التعهدات هتتقفل نهائيًا، ولو رفض تعهد هتفتح تاني. شوف <Link href="/cases">حالات تانية محتاجة</Link> أو اعمل <Link href="/donate">تبرع عام</Link>.</div>
        ) : (
          <DonateFlow waselCase={c} methods={methods} />
        )}
        <div className="panel wide" style={{ margin: "20px 0", textAlign: "center" }}>
          <p style={{ margin: "0 0 12px" }}>تقدر تتبرع من هنا على طول، أو تنزّل تطبيق واصل وتتابع تبرعك منه.</p>
          <a className="btn btn-ghost" href="/download/wasel.apk">نزّل تطبيق واصل</a>
        </div>
      </section>
    </div>
  );
}

