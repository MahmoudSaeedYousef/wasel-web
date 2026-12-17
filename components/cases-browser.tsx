"use client";
import { useMemo, useState } from "react";
import type { WaselCase } from "@/lib/types";
import CaseCard from "./case-card";

export default function CasesBrowser({ cases }: { cases: WaselCase[] }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [state, setState] = useState("open");
  const filtered = useMemo(() => cases.filter((c) => {
    if (type !== "all" && c.caseType !== type) return false;
    if (state === "open" && c.remainingToPledge <= 0) return false;
    if (state === "urgent" && !c.isUrgent) return false;
    if (q && !(c.title + c.description).includes(q)) return false;
    return true;
  }), [cases, q, type, state]);
  return (
    <>
      <div className="filters">
        <input type="search" placeholder="دوّر في الحالات…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
        {([["open", "مفتوحة للتبرع"], ["urgent", "عاجلة"], ["all", "الكل"]] as const).map(([v, label]) => (
          <button key={v} className={`chip ${state === v ? "sel" : ""}`} onClick={() => setState(v)}>{label}</button>
        ))}
        {([["all", "كل الأنواع"], ["Monetary", "مساعدة مالية"], ["PhysicalItem", "تبرع عيني"], ["HospitalityType", "حالة طبية"], ["DebtType", "غارمات"]] as const).map(([v, label]) => (
          <button key={v} className={`chip ${type === v ? "sel" : ""}`} onClick={() => setType(v)}>{label}</button>
        ))}
      </div>
      {filtered.length ? (
        <div className="cards">{filtered.map((c) => <CaseCard key={c.id} c={c} />)}</div>
      ) : (
        <div className="notice info">مفيش حالات مطابقة لاختيارك دلوقتي.</div>
      )}
    </>
  );
}
