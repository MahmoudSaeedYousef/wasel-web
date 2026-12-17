import Link from "next/link";
import type { WaselCase } from "@/lib/types";
import { imageUrl } from "@/lib/api";
import { egp, pct } from "@/lib/format";
import { CASE_TYPE_LABEL } from "@/lib/types";
import { VillageSun } from "./brand";

export default function CaseCard({ c }: { c: WaselCase }) {
  const img = imageUrl(c.defaultImageUrl);
  const p = pct(c);
  const covered = c.remainingToPledge <= 0;
  return (
    <article className="card">
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="thumb" src={img} alt="" loading="lazy" />
      ) : (
        <VillageSun className="thumb" />
      )}
      <div className="card-body">
        <div className="badges">
          {c.isUrgent && <span className="badge urgent">عاجلة</span>}
          <span className="badge">{CASE_TYPE_LABEL[c.caseType] ?? "مساعدة مالية"}</span>
          {covered && <span className="badge done">اكتملت التعهدات</span>}
        </div>
        <h3><Link href={`/cases/${c.id}`}>{c.title}</Link></h3>
        <p className="story">{c.description}</p>
        <div className="progress"><i style={{ width: `${p}%` }} /></div>
        <div className="amounts">
          <span>اتجمع <b>{egp(c.collectedAmount + c.pledgedAmount)}</b></span>
          <span>المتبقي <b>{egp(Math.max(0, c.remainingToPledge))}</b></span>
          <span>{p}%</span>
        </div>
        {covered ? (
          <Link className="btn btn-ghost" href={`/cases/${c.id}`}>شوف التفاصيل</Link>
        ) : (
          <Link className="btn btn-primary" href={`/cases/${c.id}#donate`}>تبرع الآن</Link>
        )}
      </div>
    </article>
  );
}
