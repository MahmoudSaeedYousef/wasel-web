"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { WaselCase } from "@/lib/types";
import { egp } from "@/lib/format";
import { buildCasesPath, parseCasesPage } from "@/lib/api";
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
  const [loadError, setLoadError] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  // مفتاح منع تكرار لكل اختيار بعينه: إعادة المحاولة بنفس الاختيار بنفس
  // المفتاح، وتغيير الاختيار مفتاح جديد، وبعد النجاح المفتاح بيتدوّر.
  const choiceKey = useRef<{ signature: string; key: string } | null>(null);

  // الحالات الهدف من كل صفحات الخادم، مش أول 60: بنكمل لحد ما نجمع
  // اختيارات كفاية أو الحالات المفتوحة تخلص.
  const loadCases = useCallback(async () => {
    setCases(null); setLoadError(false);
    const eligible: WaselCase[] = [];
    try {
      for (let page = 1; page <= 20 && eligible.length < 30; page++) {
        const res = await apiFetch(buildCasesPath({ statuses: "Published", page, pageSize: 30 }));
        if (!res.ok) throw new Error("load failed");
        const parsed = parseCasesPage(await res.json().catch(() => null), page);
        for (const c of parsed.cases) {
          // الحالة الهدف لازم تكون مفتوحة والمتبقي عليها يكفي المبلغ كله
          if (c.id !== intendedCaseId && c.remainingToPledge > 0
            && (amount == null || c.remainingToPledge >= amount)) eligible.push(c);
        }
        if (page >= parsed.totalPages || parsed.cases.length === 0) break;
      }
      setCases(eligible.slice(0, 30));
    } catch {
      setCases([]);
      setLoadError(true);
    }
  }, [amount, intendedCaseId]);

  useEffect(() => { loadCases(); }, [loadCases]);

  async function choose(kind: "redirect" | "refund") {
    if (submitting.current) return;
    if (kind === "redirect" && !targetId) { setError("اختار الحالة اللي يتحول لها المبلغ الأول."); return; }
    submitting.current = true;
    setBusy(true); setError(null);
    const signature = `${kind}:${kind === "redirect" ? targetId : ""}`;
    if (choiceKey.current?.signature !== signature) {
      choiceKey.current = { signature, key: crypto.randomUUID() };
    }
    try {
      const res = await apiFetch(
        kind === "redirect" ? "/api/donations/surplus/redirect" : "/api/donations/surplus/refund-request",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": choiceKey.current.key },
          body: JSON.stringify({
            donationId: donationId ?? null,
            paymentCode: code,
            ...(kind === "redirect" ? { targetCaseId: targetId } : {}),
          }),
        });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.isSuccess !== false) {
        choiceKey.current = null;
        const title = body?.data?.caseTitle;
        setDone(kind === "redirect"
          ? `تمام، اختيارك اتسجل: المبلغ اتحول${title ? ` لحالة «${title}»` : " للحالة اللي اخترتها"} بنفس كود المتابعة، والدفع مؤقت لحد ما الحكيم يأكده.`
          : "تمام، طلب الاسترداد اتسجل عند الحكيم، وهيتواصل معاك لإتمام الاسترجاع بره الموقع. كودك هو مرجعك.");
      } else {
        setError(body?.message || "ما قدرناش نسجل اختيارك دلوقتي. كود المتابعة محفوظ، جرّب تاني أو كلمنا واتساب بالكود.");
      }
    } catch { setError("الاتصال قطع. كود المتابعة محفوظ، جرّب تاني."); }
    finally { submitting.current = false; setBusy(false); }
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
      {loadError && (
        <div className="notice err">
          <b>ما قدرناش نجيب الحالات المفتوحة دلوقتي.</b> كودك محفوظ واختيارك لسه متاح.{" "}
          <button className="btn btn-ghost" style={{ padding: "4px 14px" }} onClick={loadCases}>حاول تاني</button>
        </div>
      )}
      {error && <div className="notice err">{error}</div>}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button className="btn btn-primary" disabled={busy || !targetId} onClick={() => choose("redirect")}>
          {busy ? "بيتسجل…" : "حوّله للحالة دي"}
        </button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => choose("refund")}>
          {busy ? "بيتسجل…" : "اطلب استرداده"}
        </button>
      </div>
    </div>
  );
}
