"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DonationQueueStatus, TransferMethod, WaselCase } from "@/lib/types";
import { PURPOSE_LABEL } from "@/lib/types";
import { egp } from "@/lib/format";
import { apiFetch, getToken } from "@/lib/client";
import SurplusChoice from "./surplus-choice";

// قيم DonationPurpose الحقيقية. تشغيل المنصة للتبرع العام بس.
const CASE_PURPOSES = ["Sadaqa", "ZakatMal", "ZakatFitr", "Feeding", "KaffaratYameen"] as const;
const GENERAL_PURPOSES = [...CASE_PURPOSES, "PlatformOperations"] as const;
const KIND_LABEL: Record<string, string> = { InstaPay: "إنستاباي", VodafoneCash: "فودافون كاش" };

type Result = { code: string; surplus: boolean; donationId?: string | null; amount: number };

export default function DonateFlow({ waselCase, methods }: { waselCase?: WaselCase; methods: TransferMethod[] }) {
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState<string>("Sadaqa");
  const [methodId, setMethodId] = useState(methods[0]?.id ?? "");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateWait, setRateWait] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [queue, setQueue] = useState<DonationQueueStatus | null>(null);
  const [queueBusy, setQueueBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [paidMode, setPaidMode] = useState(false);
  const submitting = useRef(false);
  const idempotencyKey = useRef<string | null>(null);

  useEffect(() => { setLoggedIn(!!getToken()); }, []);
  const method = methods.find((m) => m.id === methodId);
  const remaining = queue?.remainingAmount ?? waselCase?.remainingToPledge ?? Infinity;
  const amt = Number(amount);
  const purposes = waselCase ? CASE_PURPOSES : GENERAL_PURPOSES;

  // ── طابور الدفع: /api/cases/{id}/donation-queue ──
  // الرد DonationQueueStatusDto مباشرة، والخطأ {code,message,status}.
  const applyQueue = useCallback((body: unknown) => {
    const status = (body as { status?: DonationQueueStatus })?.status ?? (body as DonationQueueStatus);
    if (status && typeof status === "object" && "queueRequired" in status) setQueue(status);
    return status as DonationQueueStatus;
  }, []);

  const fetchQueue = useCallback(async () => {
    if (!waselCase) return;
    try {
      const res = await apiFetch(`/api/cases/${waselCase.id}/donation-queue`);
      applyQueue(await res.json().catch(() => null));
    } catch { /* الحالة اللي عندنا تفضل زي ما هي */ }
  }, [waselCase, applyQueue]);

  useEffect(() => { fetchQueue(); }, [fetchQueue]);

  const joined = !!queue?.queueEntryId && ["active", "waiting"].includes(queue.state);
  // نبض كل 10 ثواني طول ما إحنا في الطابور (الانقطاع 90 ثانية بيطلّعك)،
  // ومتابعة خفيفة للحالة قبل الدخول عشان عدد اللي قدامك يفضل حي.
  useEffect(() => {
    if (!waselCase || result) return;
    const tick = async () => {
      if (joined && queue?.queueEntryId) {
        try {
          const res = await apiFetch(`/api/cases/${waselCase.id}/donation-queue/${queue.queueEntryId}/heartbeat`, { method: "POST" });
          applyQueue(await res.json().catch(() => null));
        } catch { /* هنحاول في النبضة الجاية */ }
      } else if (queue?.queueRequired) {
        fetchQueue();
      }
    };
    const t = setInterval(tick, joined ? 10_000 : 15_000);
    return () => clearInterval(t);
  }, [waselCase, joined, queue?.queueEntryId, queue?.queueRequired, result, applyQueue, fetchQueue]);

  // عدّاد الدور من expiresAtUtc
  useEffect(() => {
    if (!queue?.isActive || !queue.expiresAtUtc) { setSecondsLeft(null); return; }
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((new Date(queue.expiresAtUtc!).getTime() - Date.now()) / 1000)));
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [queue?.isActive, queue?.expiresAtUtc]);

  async function joinQueue() {
    if (!waselCase) return;
    setQueueBusy(true); setError(null);
    try {
      const res = await apiFetch(`/api/cases/${waselCase.id}/donation-queue`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
      applyQueue(await res.json().catch(() => null));
    } catch { setError("الاتصال قطع، جرّب تدخل الطابور تاني."); }
    finally { setQueueBusy(false); }
  }

  async function leaveQueue() {
    if (!waselCase || !queue?.queueEntryId) return;
    setQueueBusy(true);
    try {
      const res = await apiFetch(`/api/cases/${waselCase.id}/donation-queue/${queue.queueEntryId}`, { method: "DELETE" });
      applyQueue(await res.json().catch(() => null));
    } catch { /* الخروج هيبان في المتابعة الجاية */ }
    finally { setQueueBusy(false); }
  }

  const locked = !!queue?.queueRequired && !queue.isActive && !result && !paidMode;
  const queueState = queue?.state;

  async function submit(paidAlready: boolean) {
    if (submitting.current) return;
    setError(null); setRateWait(null);
    if (!amt || amt <= 0) { setError("اكتب مبلغ التبرع الأول."); return; }
    if (waselCase && amt > remaining && !paidAlready) {
      setError(`المبلغ أكبر من المتبقي على الحالة (${egp(remaining)}). قلّل المبلغ، أو لو حوّلت فعلًا دوس «أتممت الدفع بالفعل» تحت.`);
      return;
    }
    if (!methodId) { setError("اختار وسيلة التحويل."); return; }
    if (!receipt) { setError("ارفع صورة الإيصال عشان نسجل تبرعك."); return; }
    submitting.current = true; setBusy(true);
    idempotencyKey.current ??= crypto.randomUUID();
    try {
      const form = new FormData();
      form.set("amount", String(amt));
      form.set("purpose", purpose);
      form.set("transferMethodId", methodId);
      if (waselCase) form.set("caseId", waselCase.id);
      if (queue?.queueEntryId) form.set("queueEntryId", queue.queueEntryId);
      // من غير alreadyPaid=true الباك إند بيرفض اللي مش دوره بـNOT_YOUR_TURN
      // بدل ما يسجل الدفعة فائض بكود.
      form.set("alreadyPaid", paidAlready ? "true" : "false");
      form.set("receipt", receipt);
      // الضيف: /guest للحالة والعام. المسجل: / للحالة و/fund للعام.
      const path = !loggedIn
        ? "/api/donations/guest"
        : waselCase ? "/api/donations" : "/api/donations/fund";
      const res = await apiFetch(path, {
        method: "POST", body: form,
        headers: { "Idempotency-Key": idempotencyKey.current },
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) {
        const retry = Number(res.headers.get("Retry-After") ?? body?.retryAfterSeconds ?? 0);
        setRateWait(retry > 0 ? retry : null);
        setError("rate");
        return;
      }
      // الضيف: data.{referenceCode,trackingCode,isSurplus,needsDonorChoice,id}
      // المسجل: data هو معرّف التبرع، وباقي الحقول على جسم الرد نفسه.
      const data = body?.data && typeof body.data === "object" ? body.data : {};
      const code = data.trackingCode ?? data.referenceCode ?? data.paymentCode
        ?? body?.trackingCode ?? body?.referenceCode ?? body?.paymentCode;
      if (code && body?.isSuccess !== false) {
        const surplus = data.isSurplus === true || data.needsDonorChoice === true
          || body?.isSurplus === true || body?.needsDonorChoice === true
          || data.outcome === "AwaitingDonorChoice" || body?.outcome === "AwaitingDonorChoice";
        setResult({
          code, surplus, amount: amt,
          donationId: data.id ?? (typeof body?.data === "string" ? body.data : null),
        });
        return;
      }
      const errCode = body?.errors?.[0];
      if (errCode === "NOT_YOUR_TURN" || errCode === "QUEUE_ENTRY_INVALID") fetchQueue();
      setError(body?.message || "حصلت مشكلة في تسجيل التبرع. المبلغ والإيصال محفوظين هنا، جرّب تاني.");
    } catch {
      setError("الاتصال قطع. المبلغ والإيصال محفوظين هنا زي ما هم، جرّب تاني.");
    } finally { submitting.current = false; setBusy(false); }
  }

  if (result) {
    return (
      <div className="panel" id="donate">
        <h2>{result.surplus ? "تبرعك اتسجل، وفيه اختيار ليك" : "تبرعك اتسجل، جزاك الله خيرًا"}</h2>
        {result.surplus ? (
          <p>حد تاني كمّل المبلغ المتبقي على الحالة قبل ما تبرعك يتسجل، فمبلغك بقى فائض. ما ضاعش: اختار يتحول لحالة مشابهة أو تطلب استرداده، واختيارك بيتسجل على نفس الكود.</p>
        ) : (
          <p>الدفع مؤقت لحد ما الحكيم يراجع الإيصال ويأكده. احفظ كود المتابعة ده، بيه تقدر تتابع تبرعك لحد التسليم.</p>
        )}
        <div className="code-big">{result.code}</div>
        {result.surplus && (
          <SurplusChoice code={result.code} donationId={result.donationId} amount={result.amount} intendedCaseId={waselCase?.id} />
        )}
        <p style={{ marginTop: 16 }}><a className="btn btn-ghost" href={`/track?code=${result.code}`}>تابع تبرعك بالكود</a></p>
      </div>
    );
  }

  return (
    <div className="panel" id="donate">
      <h2>{waselCase ? "تبرع للحالة دي" : "تبرع عام"}</h2>
      <p className="section-sub" style={{ marginBottom: 14 }}>
        {waselCase ? <>المتبقي على الحالة <b>{egp(Math.max(0, remaining))}</b>. </> : "تبرعك بيروح لأكتر حالة محتاجة حسب تصنيفه. "}
        مفيش نسبة بتتاخد من تبرعك{loggedIn ? "" : "، وتقدر تتبرع من غير حساب"}.
      </p>

      {waselCase && queue?.queueRequired && (
        <div className="notice warn">
          {queueState === "active" ? (
            <>دورك دلوقتي: عندك {secondsLeft !== null ? <b>{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}</b> : "3 دقايق"} تكمل فيهم التحويل ورفع الإيصال. لو الوقت خلص، مكانك بيروح للي بعدك.</>
          ) : queueState === "waiting" ? (
            <>انت في طابور الدفع{queue.position ? <>، رقمك <b>{queue.position}</b></> : null}
              {queue.peopleAhead > 0 ? <> وفي <b>{queue.peopleAhead}</b> قدامك</> : null}.
              كل خطوات الدفع مقفولة لحد ما ييجي دورك، وسيب الصفحة دي مفتوحة. الخروج من الطابور بيضيّع مكانك.</>
          ) : queueState === "expired" ? (
            <>مهلة الدفع انتهت. تقدر تحاول الدفع مرة أخرى من آخر الطابور، أو لو أتممت الدفع بالفعل سجّل دفعتك بالإيصال من تحت.</>
          ) : queueState === "awaiting_confirmation" ? (
            <>الحالة اكتملت بالتعهدات ومستنية تأكيد الحكيم. الدفع مؤقت، ولو التعهد اترفض الحالة هتتفتح تاني وممكن يبقى لك فرصة.</>
          ) : queueState === "case_completed" ? (
            <>الحالة دي اكتملت. تقدر تكمل على حالة تانية{queue.suggestedCaseTitle ? <> زي «{queue.suggestedCaseTitle}»</> : null}.</>
          ) : (
            <>الحالة قربت تكتمل، فالدفع عليها بالدور: كل متبرع له 3 دقايق يكمل فيهم
              {queue.peopleAhead > 0 || queue.queueLength > 0 ? <>، وفي <b>{queue.queueLength}</b> في الطابور دلوقتي</> : null}.
              ادخل الطابور عشان يتحجز دورك، وخطوات الدفع بتتفتح لما ييجي دورك.</>
          )}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
            {!joined && queueState !== "case_completed" && queueState !== "awaiting_confirmation" && (
              <button className="btn btn-primary" disabled={queueBusy} onClick={joinQueue}>
                {queueBusy ? "استنى…" : queueState === "expired" || queueState === "left" ? "حاول الدفع مرة أخرى" : "ادخل طابور الدفع"}
              </button>
            )}
            {joined && (
              <button className="btn btn-ghost" disabled={queueBusy} onClick={leaveQueue}>اخرج من الطابور</button>
            )}
            {queue.suggestedCaseId && (queueState === "case_completed" || queueState === "awaiting_confirmation") && (
              <a className="btn btn-primary" href={`/cases/${queue.suggestedCaseId}#donate`}>شوف الحالة المقترحة</a>
            )}
          </div>
        </div>
      )}

      {error === "rate" ? (
        <div className="notice warn">
          <b>استنى شوية قبل ما تحاول تاني.</b><br />
          وصلنا لعدد المحاولات المسموح بيه في وقت قصير، وده إجراء حماية عشان التبرعات تتسجل صح. ما اتخصمش منك حاجة، والمبلغ والإيصال اللي اخترتهم محفوظين هنا زي ما هم.
          {rateWait ? <> تقدر تحاول تاني بعد حوالي {Math.ceil(rateWait / 60)} دقيقة.</> : null}
          <br />لو كنت حوّلت فعلًا أو محتاج مساعدة عشان تكمل، كلمنا واتساب وهنساعدك على طول.
        </div>
      ) : error ? <div className="notice err">{error}</div> : null}

      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="field">
          <label htmlFor="amount">المبلغ بالجنيه</label>
          <div className="chips">
            {[50, 100, 200, 500].map((v) => (
              <button key={v} type="button" className={`chip ${amt === v ? "sel" : ""}`} onClick={() => setAmount(String(v))}>{v}</button>
            ))}
          </div>
          <input id="amount" inputMode="numeric" type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="أو اكتب مبلغ تاني" />
        </div>

        <div className="field">
          <label>تصنيف تبرعك: {PURPOSE_LABEL[purpose]}</label>
          <div className="chips">
            {purposes.map((v) => (
              <button key={v} type="button" className={`chip ${purpose === v ? "sel" : ""}`} onClick={() => setPurpose(v)}>{PURPOSE_LABEL[v]}</button>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="method">وسيلة التحويل</label>
          <select id="method" value={methodId} onChange={(e) => setMethodId(e.target.value)}>
            {methods.map((m) => <option key={m.id} value={m.id}>{KIND_LABEL[m.kind] ?? m.kind}</option>)}
          </select>
          {method && (
            <div className="notice info">
              حوّل {amt > 0 ? <b>{egp(amt)}</b> : "المبلغ"} على {KIND_LABEL[method.kind] ?? method.kind}: <b dir="ltr">{method.number}</b>
              {method.recipientName ? <> باسم {method.recipientName}</> : null}
              {method.noteInstruction ? <><br />{method.noteInstruction}</> : null}
              <br />رسوم التحويل على المرسل، وبعد التحويل ارفع الإيصال هنا.
            </div>
          )}
        </div>

        <div className="field">
          <label htmlFor="receipt">صورة الإيصال</label>
          <input id="receipt" type="file" accept="image/*" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
        </div>

        <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy || (paidMode && !!queue?.queueRequired && !queue.isActive)} onClick={() => submit(false)}>
          {busy ? "بيتسجل…" : "أكد التبرع وارفع الإيصال"}
        </button>
      </fieldset>
      {waselCase && (
        <>
          {locked && (
            <p style={{ fontSize: 14, color: "#5B6B70", marginTop: 12 }}>
              لو حوّلت فعلًا قبل ما تعرف إن الدفع بالدور، سجّل دفعتك من هنا بالإيصال، وهتاخد كود متابعة وتختار تحويلها لحالة مشابهة أو استردادها لو الحالة اكتملت.
            </p>
          )}
          <button className="btn btn-ghost" style={{ width: "100%", marginTop: 10 }} disabled={busy}
            onClick={() => (locked ? setPaidMode(true) : submit(true))}>
            {locked ? "أتممت الدفع بالفعل" : paidMode ? "سجّل دفعتك بالإيصال" : "أتممت الدفع بالفعل"}
          </button>
          {paidMode && locked === false && queue?.queueRequired && !queue.isActive && (
            <p style={{ fontSize: 14, color: "#5B6B70", marginTop: 8 }}>اكتب المبلغ اللي حوّلته وارفع الإيصال، وبعدين دوس «سجّل دفعتك بالإيصال».</p>
          )}
        </>
      )}
      <p style={{ fontSize: 14, color: "#5B6B70", marginTop: 12 }}>بعد التأكيد هتاخد كود متابعة على طول، حتى لو الحالة اكتملت قبل تبرعك.</p>
    </div>
  );
}
