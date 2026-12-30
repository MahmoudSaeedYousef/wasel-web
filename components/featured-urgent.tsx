"use client";

// «حملة الأسبوع» حية زي كارت الحالة: حدث يخصها يعيد جلبها من
// الباك إند مباشرة بصمت مجمّعًا، فأرقامها (تعهدات قيد التأكيد،
// مؤكد وصل، المتبقي) تتحدث في وقتها. قبل كده كانت مكوّن خادم
// بيتحدث بإعادة جلب الصفحة، وجلب الخادم مخزّن 60 ثانية فالأرقام
// كانت ممكن تفضل قديمة لحد دقيقة بعد التبرع أو التأكيد.

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/client";
import { imageUrl, sanitizePublicCase } from "@/lib/api";
import { useDebouncedRefresh } from "@/lib/realtime";
import { CASE_REFRESH_EVENTS } from "@/lib/realtime-logic";
import { confirmedShare, itemTotals, progressShares } from "@/lib/format";
import type { WaselCase } from "@/lib/types";
import { VillageSun } from "./brand";
import { CaseAmounts } from "./case-card";

export default function FeaturedUrgent({ c: initial }: { c: WaselCase }) {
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
      <article className={`home-featured ${flash ? "live-card-flash" : ""}`}>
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
