"use client";
import { useEffect, useState } from "react";
import type { WaselCase } from "@/lib/types";
import { egp } from "@/lib/format";
import { apiFetch } from "@/lib/client";

// حسم الفائض بعقد الباك إند:
// POST /api/donations/surplus/redirect { donationId?, paymentCode?, targetCaseId }
// POST /api/donations/surplus/refund-request { donationId?, paymentCode? }
// التحويل محتاج حالة هدف يختارها المتبرع صراحة، مفيش تحويل صامت.
export default function SurplusChoice({
  code, donationId, amount, intendedCaseId,
}: {
  code: string;
  donationId?: string | null;
  amount?: number | null;
  intendedCaseId?: string | null;
}) {
  const [cases, setCases] = useState<WaselCase[] | null>(null);
  const [targetId, setTargetId] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch("/api/cases?pageNumber=1&pageSize=60");
        const body = await res.json().catch(() => ({}));
        const list: WaselCase[] = Array.isArray(body?.data) ? body.data : [];
        // الحالة الهدف لازم تكون مفتوحة والمتبقي عليها يكفي المبلغ كله
        setCases(list.filter((c) =>
          c.id !== intendedCaseId &&
          c.remainingToPledge > 0 &&
          (amount == null || c.remainingToPledge >= amount)));
      } catch { setCases([]); }
    })();
  }, [amount, intendedCaseId]);

  async function choose(kind: "redirect" | "refund") {
    if (kind === "redirect" && !targetId) { setError("اختار الحالة اللي يتحول لها المبلغ الأول."); return; }
    setBusy(true); setError(null);
    try {
      const res = await apiFetch(
        kind === "redirect" ? "/api/donations/surplus/redirect" : "/api/donations/surplus/refund-request",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            donationId: donationId ?? null,
            paymentCode: code,
            ...(kind === "redirect" ? { targetCaseId: targetId } : {}),
          }),
        });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.isSuccess !== false) {
        const title = body?.data?.caseTitle;
        setDone(kind === "redirect"
          ? `تمام، اختيارك اتسجل: المبلغ اتحول${title ? ` لحالة «${title}»` : " للحالة اللي اخترتها"} بنفس كود المتابعة، والدفع مؤقت لحد ما الحكيم يأكده.`
          : "تمام، طلب الاسترداد اتسجل عند الحكيم، وهيتواصل معاك لإتمام الاسترجاع بره الموقع. كودك هو مرجعك.");
      } else {
        setError(body?.message || "ما قدرناش نسجل اختيارك دلوقتي. كود المتابعة محفوظ، جرّب تاني أو كلمنا واتساب بالكود.");
      }
    } catch { setError("الاتصال قطع. كود المتابعة محفوظ، جرّب تاني."); }
    finally { setBusy(false); }
  }

  if (done) return <div className="notice ok">{done}</div>;
  return (
    <div>
      <div className="field">
        <label htmlFor="surplus-target">حوّله لحالة مفتوحة تختارها</label>
        <select id="surplus-target" value={targetId} onChange={(e) => setTargetId(e.target.value)} disabled={!cases?.length}>
          <option value="">{cases === null ? "بنجيب الحالات المفتوحة…" : cases.length ? "اختار حالة" : "مفيش حالة مفتوحة يكفيها المتبقي دلوقتي"}</option>
          {(cases ?? []).map((c) => (
            <option key={c.id} value={c.id}>{c.title} — المتبقي {egp(c.remainingToPledge)}</option>
          ))}
        </select>
      </div>
      {error && <div className="notice err">{error}</div>}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button className="btn btn-primary" disabled={busy || !targetId} onClick={() => choose("redirect")}>حوّله للحالة دي</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => choose("refund")}>اطلب استرداده</button>
      </div>
    </div>
  );
}
