"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { WaselCase } from "@/lib/types";
import { egp } from "@/lib/format";
import { buildCasesPath, parseCasesPage } from "@/lib/api";
import { apiFetch } from "@/lib/client";
import { apiErrorMessage, supportWhatsApp, whatsAppLink } from "@/lib/donation-ui";
import { useDebouncedRefresh } from "@/lib/realtime";
import { CASE_REFRESH_EVENTS } from "@/lib/realtime-logic";

// حسم الفائض بعقد الباك إند:
// POST /api/donations/surplus/redirect { donationId?, paymentCode?, targetCaseId }
// POST /api/donations/surplus/refund-request { donationId?, paymentCode? }
// التحويل محتاج حالة هدف يختارها المتبرع صراحة، مفيش تحويل صامت،
// ومفيش مهلة حسم في الباك إند فمش بنعرض مهلة وهمية. طلب الاسترداد
// ما بيقفلش الباب: يقدر يغيّر رأيه وينقل لحد ما الإدارة تنفذ فعلًا.
export default function SurplusChoice({
  code, donationId, amount, intendedCaseId, intendedCaseType, mode = "full", onResolved,
}: {
  code: string;
  donationId?: string | null;
  amount?: number | null;
  intendedCaseId?: string | null;
  intendedCaseType?: string | null;
  mode?: "full" | "redirect-only";
  onResolved?: () => void;
}) {
  const [stage, setStage] = useState<"main" | "choosing" | "redirected" | "refund">(
    mode === "redirect-only" ? "choosing" : "main");
  const [cases, setCases] = useState<WaselCase[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [busy, setBusy] = useState(false);
  const [doneTitle, setDoneTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [whatsApp, setWhatsApp] = useState<string | null>(null);
  const submitting = useRef(false);
  // مفتاح منع تكرار لكل اختيار بعينه: إعادة المحاولة بنفس الاختيار بنفس
  // المفتاح، وتغيير الاختيار مفتاح جديد، وبعد النجاح المفتاح بيتدوّر.
  const choiceKey = useRef<{ signature: string; key: string } | null>(null);

  useEffect(() => { supportWhatsApp().then(setWhatsApp); }, []);

  // حالات مشابهة مفتوحة كالموبايل: مالية منشورة مش مستنية تأكيد
  // اكتمال، المتبقي يكفي المبلغ، مش الحالة الأصلية، والمشابهة
  // والمستعجلة الأول وبعدها الأقرب للاكتمال، حد ٨. بنمسح صفحات
  // الخادم كلها مش أول ٦٠.
  const loadCases = useCallback(async (silent = false) => {
    if (!silent) { setCases(null); setLoadError(false); }
    try {
      let similarityKey = intendedCaseType?.toLowerCase() ?? null;
      if (!similarityKey && intendedCaseId) {
        try {
          const r = await apiFetch(`/api/cases/${intendedCaseId}`);
          const b = await r.json().catch(() => ({}));
          const aid = b?.data?.extraDetails?.aidType;
          similarityKey = (aid ? String(aid) : b?.data?.caseType ?? "")
            .toLowerCase() || null;
        } catch { /* التشابه ترتيب بس، غيابه ما يوقفش الاختيار */ }
      }
      const all: WaselCase[] = [];
      for (let page = 1; page <= 20; page++) {
        const res = await apiFetch(buildCasesPath({ statuses: "Published", page, pageSize: 30 }));
        if (!res.ok) throw new Error("load failed");
        const parsed = parseCasesPage(await res.json().catch(() => null), page);
        all.push(...parsed.cases);
        if (page >= parsed.totalPages || parsed.cases.length === 0) break;
      }
      const eligible = all.filter((c) =>
        c.id !== intendedCaseId
        && c.isPublished !== false
        && !c.isAwaitingConfirmation
        && c.caseType !== "PhysicalItem"
        && c.remainingToPledge > 0
        && (amount == null || c.remainingToPledge >= amount));
      const similar = (c: WaselCase) => !!similarityKey
        && ((c.extraDetails?.aidType
          ? String(c.extraDetails.aidType).toLowerCase()
          : c.caseType?.toLowerCase()) === similarityKey);
      eligible.sort((a, b) =>
        (Number(similar(b)) - Number(similar(a)))
        || (Number(b.isUrgent) - Number(a.isUrgent))
        || (a.remainingToPledge - b.remainingToPledge));
      setCases(eligible.slice(0, 8));
    } catch {
      if (!silent) { setCases([]); setLoadError(true); }
    }
  }, [amount, intendedCaseId, intendedCaseType]);

  useEffect(() => { if (stage === "choosing") void loadCases(); },
    [stage, loadCases]);
  // حالة مشابهة اكتملت أو اتفتحت وانت بتختار: القائمة تتحدث بصمت
  // من غير ما اختيارك الحالي يضيع إلا لو الحالة خرجت من القائمة.
  useDebouncedRefresh(() => {
    if (stage === "choosing") void loadCases(true);
  }, (e) => CASE_REFRESH_EVENTS.has(e.eventType));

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
        setDoneTitle(body?.data?.caseTitle
          ?? cases?.find((c) => c.id === targetId)?.title ?? null);
        setStage(kind === "redirect" ? "redirected" : "refund");
        onResolved?.();
      } else {
        setError(apiErrorMessage(body,
          "ما قدرناش نسجل اختيارك دلوقتي. كود المتابعة محفوظ، جرّب تاني أو كلمنا واتساب بالكود."));
        if (kind === "redirect") void loadCases();
      }
    } catch { setError("الاتصال قطع. كود المتابعة محفوظ، جرّب تاني."); }
    finally { submitting.current = false; setBusy(false); }
  }

  const refundWhatsApp = whatsApp
    ? whatsAppLink(whatsApp,
        `السلام عليكم، سجّل دفعي فائضا على المنصة بكود التتبع ${code}`
        + `${amount ? ` بمبلغ ${egp(amount)}` : ""}، لأن الحالة التي كنت أدفع لها `
        + "اكتملت بدفع سابق. سجّلت طلب استرداد، وأود متابعة حالته.")
    : null;

  if (stage === "redirected") {
    return (
      <div className="notice ok">
        <b>تم التحويل بنجاح</b>
        <br />
        سجّل مبلغك{doneTitle ? <> على حالة «{doneTitle}»</> : " على الحالة اللي اخترتها"}،
        وهو مؤقت حتى تأكيد الحكيم. يظل كود التتبع مرجعك لمتابعة الحالة عند الحاجة.
      </div>
    );
  }
  if (stage === "refund") {
    return (
      <div>
        <div className="notice ok">
          <b>تم تسجيل طلب الاسترداد</b>
          <br />
          سجّلنا طلب الاسترداد على المنصة. اضغط بالأسفل للتواصل مع الإدارة على
          واتساب برسالة جاهزة فيها كود التتبع والمبلغ، واحتفظ بالكود حتى يتم الاسترداد.
        </div>
        {refundWhatsApp && (
          <p style={{ marginTop: 10 }}>
            <a className="btn btn-primary" href={refundWhatsApp} target="_blank" rel="noreferrer">
              تواصل مع الإدارة على واتساب
            </a>
          </p>
        )}
        <p style={{ color: "#3E5A60", marginTop: 12 }}>
          لسه تقدر تغيّر رأيك وتنقل المبلغ لحالة مشابهة لحد ما الإدارة تنفذ الاسترداد فعلًا.
        </p>
        <button type="button" className="btn btn-ghost" style={{ marginTop: 8 }}
          onClick={() => { setError(null); setStage("choosing"); }}>
          نقله إلى حالة أخرى مشابهة
        </button>
      </div>
    );
  }

  return (
    <div>
      {error && <div className="notice err">{error}</div>}
      {stage === "main" && (
        <>
          <h3 style={{ fontSize: 18, margin: "14px 0 8px" }}>كيف تود أن نتصرف بتبرعك؟</h3>
          <button type="button" className="choice-card" disabled={busy}
            onClick={() => setStage("choosing")}>
            <b>نقله إلى حالة أخرى مشابهة</b>
            <small>حالات قريبة ما تزال بانتظار المساهمة</small>
          </button>
          <button type="button" className="choice-card" disabled={busy}
            onClick={() => choose("refund")}>
            <b>{busy ? "بيتسجل…" : "تواصل مع الإدارة للاسترداد"}</b>
            <small>رسالة جاهزة للإرسال تتضمن كود التتبع</small>
          </button>
          <p style={{ color: "#3E5A60", fontWeight: 600 }}>لن يتم توجيه مبلغك دون اختيارك.</p>
        </>
      )}
      {stage === "choosing" && (
        <>
          <h3 style={{ fontSize: 18, margin: "14px 0 4px" }}>اختر حالة مشابهة مفتوحة</h3>
          <p style={{ color: "#3E5A60", fontSize: 15 }}>
            هذه حالات مفتوحة يكفي المتبقي فيها مبلغك. اختر واحدة، ثم أكّد
            التوجيه صراحة؛ لن يتم توجيه المبلغ دون تأكيدك.
          </p>
          {cases === null && <p style={{ marginTop: 10 }}>جارٍ تحميل الحالات المشابهة المفتوحة…</p>}
          {loadError && (
            <div className="notice err">
              <b>ما قدرناش نجيب الحالات المفتوحة دلوقتي.</b> كودك محفوظ واختيارك لسه متاح.{" "}
              <button type="button" className="btn btn-ghost" style={{ padding: "4px 14px" }}
                onClick={() => void loadCases()}>حاول تاني</button>
            </div>
          )}
          {cases !== null && cases.length === 0 && !loadError && (
            <div className="notice warn">
              لا توجد حالة مشابهة مفتوحة يكفي المبلغ المتبقي فيها لتغطية مبلغك
              حاليا. دفعتك مسجلة على المنصة بكود التتبع، ويمكنك التواصل مع
              الإدارة لطلب الاسترداد أو محاولة النقل مرة أخرى بعد قليل.
            </div>
          )}
          {(cases ?? []).map((c) => (
            <label key={c.id} className={`choice-card radio ${targetId === c.id ? "sel" : ""}`}>
              <input type="radio" name="surplus-target" value={c.id}
                checked={targetId === c.id} disabled={busy}
                onChange={() => setTargetId(c.id)} />
              <span>
                <b>{c.title}</b>
                <small>
                  المتبقي: {egp(c.remainingToPledge)}
                  {c.isUrgent ? " • مستعجلة" : ""}
                </small>
              </span>
            </label>
          ))}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
            <button type="button" className="btn btn-primary" disabled={busy || !targetId}
              onClick={() => choose("redirect")}>
              {busy ? "بيتسجل…" : targetId
                ? `أوافق على تحويل ${amount ? egp(amount) : "المبلغ"} إلى حالة «${cases?.find((c) => c.id === targetId)?.title ?? ""}»`
                : "أوافق على التحويل"}
            </button>
            {mode === "full" && (
              <button type="button" className="btn btn-ghost" disabled={busy}
                onClick={() => setStage("main")}>
                رجوع
              </button>
            )}
          </div>
          <p style={{ color: "#5B6B70", fontSize: 14, marginTop: 10 }}>
            بعد التحويل بيبقى المبلغ تعهدًا مؤقتًا حتى تأكيد الحكيم، وبنفس الكود والإيصال.
          </p>
        </>
      )}
    </div>
  );
}
