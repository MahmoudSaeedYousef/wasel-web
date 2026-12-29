import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchCase, fetchCaseResult, fetchTransferMethods, imageUrl, SITE_URL } from "@/lib/api";
import { egp, itemTotals } from "@/lib/format";
import { CASE_TYPE_LABEL } from "@/lib/types";
import { VillageSun } from "@/components/brand";
import { CaseAmounts } from "@/components/case-card";
import DonateFlow from "@/components/donate-flow";
import StaffGate from "@/components/staff-gate";
import CaseItems from "@/components/case-items";
import OwnerCaseGate, { OwnerCaseFallback, OwnerStripSlot } from "@/components/owner-case-gate";
import LiveCase from "@/components/live-case";
import FavoriteButton from "@/components/favorite-button";
import ImageGallery from "@/components/image-viewer";
import HakimCaseBar from "@/components/hakim-case-bar";
import CaseContributions from "@/components/case-contributions";
import { arabicDate } from "@/lib/account";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const c = await fetchCase(id);
  if (!c) return { title: "حالة" };
  const img = imageUrl(c.defaultImageUrl) ?? `${SITE_URL}/c/${c.id}/image`;
  const totals = c.caseType === "PhysicalItem" && (c.items?.length ?? 0) > 0
    ? itemTotals(c.items ?? []) : null;
  const desc = totals
    ? `${c.description} اتسلّم ${totals.delivered} ومحجوز ${totals.reserved} والمتبقي ${totals.remaining} من ${totals.target}. مفيش نسبة بتتاخد من تبرعك.`
    : `${c.description} المتبقي ${egp(Math.max(0, c.remainingToPledge))} من ${egp(c.targetAmount)}. مفيش نسبة بتتاخد من تبرعك.`;
  return {
    title: c.title,
    description: desc,
    openGraph: { title: `${c.title} | واصل`, description: desc, type: "article", images: [{ url: img }] },
    twitter: { card: "summary_large_image", title: c.title, description: desc, images: [img] },
  };
}

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [result, transfer] = await Promise.all([fetchCaseResult(id), fetchTransferMethods()]);
  if (result.kind === "not-found") notFound();
  if (result.kind === "error") {
    // الحالة غير المنشورة ما بتظهرش في الجلب العام؛ صاحبها يشوفها
    // بمنظوره من OwnerCaseFallback، وغيره يشوف رسالة المشكلة المؤقتة.
    return (
      <div className="wrap">
        <LiveCase caseId={id} />
        <section>
          <HakimCaseBar caseId={id} />
          <OwnerCaseFallback caseId={id} />
        </section>
      </div>
    );
  }
  const c = result.waselCase;
  const img = imageUrl(c.defaultImageUrl);
  const gallery = c.attachmentUrls.map(imageUrl).filter(Boolean) as string[];
  const isInKind = c.caseType === "PhysicalItem" && (c.items?.length ?? 0) > 0;
  const covered = !isInKind && c.remainingToPledge <= 0;
  return (
    <div className="wrap">
      <LiveCase caseId={c.id} />
      <section className="case-page">
        <p className="case-back"><Link href="/cases">← كل الحالات</Link></p>
        <div className="case-hakim"><HakimCaseBar caseId={c.id} /></div>
        <div className="case-head">
          <div className="badges" style={{ margin: "10px 0" }}>
            {c.isUrgent && <span className="badge urgent">عاجلة</span>}
            <span className="badge">{CASE_TYPE_LABEL[c.caseType] ?? "مساعدة مالية"}</span>
            {covered && <span className="badge done">اكتملت التعهدات</span>}
          </div>
          <h2 className="case-title">{c.title}</h2>
          <div className="case-dates">
            <span>اتفتحت الحالة <b>{arabicDate(c.createdAt)}</b></span>
            {c.deadline && <span>موعدها <b>{arabicDate(c.deadline)}</b></span>}
            {c.fulfilledAt && <span>اكتملت <b>{arabicDate(c.fulfilledAt)}</b></span>}
          </div>
        </div>
        <div className="case-media">
          {gallery.length ? (
            <ImageGallery images={gallery} />
          ) : img ? (
            <ImageGallery images={[img]} />
          ) : (
            <VillageSun className="case-hero" />
          )}
        </div>
        <div className="case-actions">
          <FavoriteButton caseId={c.id} withLabel />
        </div>
        <div className="case-owner"><OwnerStripSlot caseId={c.id} /></div>
        <div className="case-story prose">
          <p>{c.description}</p>
          <p>الحالة اتحققت ميدانيًا من باحث اللجنة واعتمدها الحكيم قبل النشر، والتسليم بيتم بإثبات من غير ما تظهر هوية الأسرة.</p>
        </div>
        <aside className="case-side">
          {!isInKind && (
            <div className="panel wide case-amounts">
              <CaseAmounts c={c} />
              <p className="case-goal">
                <span>الهدف <b>{egp(c.targetAmount)}</b></span>
                <span>{c.donorsCount} متبرع</span>
              </p>
            </div>
          )}
          <OwnerCaseGate caseId={c.id}>
          {isInKind ? (
            <CaseItems waselCase={c} />
          ) : (
          <>
          {covered && (
            <div className="notice ok">
              الحالة دي اكتملت تعهداتها ومستنية تأكيد الحكيم، فمش مفتوحة لتبرع جديد دلوقتي.
              لو تعهد اترفض هتفتح تاني. ولو كنت حوّلت فعلًا قبل ما تكتمل، سجّل دفعتك من تحت
              بالإيصال وهتاخد كود متابعة.
            </div>
          )}
          <StaffGate><DonateFlow waselCase={c} methods={transfer.methods} methodsError={transfer.error} /></StaffGate>
          {covered && (
            <p style={{ marginTop: 14, color: "#3E5A60" }}>
              لسه ما حوّلتش؟ شوف <Link href="/cases">حالات تانية محتاجة</Link> أو اعمل <Link href="/donate">تبرع عام</Link>.
            </p>
          )}
          </>
          )}
          </OwnerCaseGate>
        </aside>
        <div className="case-contrib">
          <CaseContributions caseId={c.id} />
        </div>
        <div className="panel wide case-download">
          <p>تقدر تتبرع من هنا على طول، أو تنزّل تطبيق واصل وتتابع تبرعك منه.</p>
          <a className="btn btn-ghost case-download-btn" href="/download/wasel.apk">نزّل تطبيق واصل</a>
        </div>
      </section>
    </div>
  );
}

