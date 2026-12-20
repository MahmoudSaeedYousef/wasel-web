"use client";

// بطاقة الحالة حية: حدث يخصها يعيد جلبها بصمت مجمّعًا،
// والأرقام تتحدث في مكانها مع ومضة على اللي اتغير.

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/client";
import { sanitizePublicCase } from "@/lib/api";
import { useDebouncedRefresh } from "@/lib/realtime";
import { CASE_REFRESH_EVENTS } from "@/lib/realtime-logic";
import Link from "next/link";
import type { WaselCase } from "@/lib/types";
import { imageUrl } from "@/lib/api";
import {
  egp, confirmedShare, pledgedShare, progressShares, itemTotals,
} from "@/lib/format";
import { TwoToneProgress } from "./progress-bar";
import { CASE_TYPE_LABEL } from "@/lib/types";
import { VillageSun } from "./brand";
import FavoriteButton from "./favorite-button";

export function CaseAmounts({ c }: { c: WaselCase }) {
  // الحالة العينية تقدمها بالكميات مش بالفلوس: نفس شريط المالي بلونين
  // (TwoToneProgress) ونفس الليجند والأرقام، بس الأساسي هو اللي اتسلّم
  // والفاتح هو المحجوز بتعهدات مقبولة مستنية التسليم. المعلّق ما
  // بيحرّكش الشريط، لأنه ما بيحجزش كمية قبل قبول الحكيم.
  if (c.caseType === "PhysicalItem" && (c.items?.length ?? 0) > 0) {
    const t = itemTotals(c.items ?? []);
    const { confirmedPct, reservedPct } =
      progressShares(t.delivered, t.reserved, t.target);
    return (
      <>
        <TwoToneProgress confirmedPct={confirmedPct} pledgedPct={reservedPct} />
        <div className="legend">
          <span><i className="c" />اتسلّم فعلًا</span>
          <span><i className="p" />محجوز ومستني التسليم</span>
        </div>
        <div className="amounts">
          <div className="amt">اتسلّم<b>{t.delivered}</b></div>
          <div className="amt pledge">محجوز<b>{t.reserved}</b></div>
          <div className="amt">المتبقي<b>{t.remaining}</b></div>
        </div>
      </>
    );
  }
  return (
    <>
      <TwoToneProgress confirmedPct={confirmedShare(c)}
        pledgedPct={pledgedShare(c)} />
      <div className="legend">
        <span><i className="c" />مؤكد وصل فعلًا</span>
        <span><i className="p" />تعهدات مستنية تأكيد الحكيم</span>
      </div>
      <div className="amounts">
        <div className="amt">مؤكد وصل<b>{egp(c.collectedAmount)}</b></div>
        <div className="amt pledge">تعهدات قيد التأكيد<b>{egp(c.pledgedAmount)}</b></div>
        <div className="amt">المتبقي<b>{egp(Math.max(0, c.remainingToPledge))}</b></div>
      </div>
    </>
  );
}

export default function CaseCard({ c: initial }: { c: WaselCase }) {
  const [c, setC] = useState(initial);
  const [flash, setFlash] = useState(false);
  const cRef = useRef(c);
  cRef.current = c;
  useEffect(() => { setC(initial); }, [initial]);
  const refresh = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/cases/${initial.id}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.data) return;
      const next = sanitizePublicCase(body.data as WaselCase);
      if (JSON.stringify(next) === JSON.stringify(cRef.current)) return;
      setC(next);
      setFlash(true);
      setTimeout(() => setFlash(false), 1600);
    } catch { /* الأرقام القديمة أفضل من فراغ */ }
  }, [initial.id]);
  useDebouncedRefresh(() => { void refresh(); }, (e) =>
    e.caseId === initial.id && CASE_REFRESH_EVENTS.has(e.eventType));
  const img = imageUrl(c.defaultImageUrl);
  // اكتمال العينية بالكميات المحجوزة المقبولة، مش بمتبقي الفلوس
  // (هدفها المالي صفر أصلًا فكان بيبان مكتملة دايمًا).
  const covered = c.caseType === "PhysicalItem" && (c.items?.length ?? 0) > 0
    ? itemTotals(c.items ?? []).remaining <= 0
    : c.remainingToPledge <= 0;
  return (
    <article className={`card ${flash ? "live-card-flash" : ""}`}>
      <div className="card-media">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="thumb" src={img} alt="" loading="lazy" />
        ) : (
          <VillageSun className="thumb" />
        )}
        <FavoriteButton caseId={c.id} />
      </div>
      <div className="card-body">
        <div className="badges">
          {c.isUrgent && <span className="badge urgent">عاجلة</span>}
          <span className="badge">{CASE_TYPE_LABEL[c.caseType] ?? "مساعدة مالية"}</span>
          {covered && <span className="badge done">اكتملت التعهدات</span>}
        </div>
        <h3><Link href={`/cases/${c.id}`}>{c.title}</Link></h3>
        <p className="story">{c.description}</p>
        <CaseAmounts c={c} />
        {covered ? (
          <Link className="btn btn-ghost" href={`/cases/${c.id}`}>شوف التفاصيل</Link>
        ) : (
          <Link className="btn btn-primary" href={`/cases/${c.id}#donate`}>تبرع الآن</Link>
        )}
      </div>
    </article>
  );
}
