"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DonationQueueStatus, TransferMethod, WaselCase } from "@/lib/types";
import { PURPOSE_LABEL } from "@/lib/types";
import { egp, safePaymentLink, transferMethodLabel } from "@/lib/format";
import { API_BASE } from "@/lib/api";
import { apiFetch, deviceId, getToken } from "@/lib/client";
import SurplusChoice from "./surplus-choice";
import { useDebouncedRefresh, useRealtime } from "@/lib/realtime";
import { RECONNECTED_EVENT } from "@/lib/realtime-logic";
import { useRouter } from "next/navigation";
import { CopyButton } from "./share-actions";
import ReceiptPicker from "./receipt-picker";
import RateLimitNotice from "./rate-limit-notice";
import {
  apiErrorCode, rateLimitRetrySeconds, whatsAppLink,
} from "@/lib/donation-ui";
import { useAuth } from "@/lib/auth";
import { isRegistrationPending } from "@/lib/account";
import { useSupportWhatsApp } from "./account-shared";

// قيم DonationPurpose الحقيقية. تشغيل المنصة للتبرع العام بس.
const CASE_PURPOSES = ["Sadaqa", "ZakatMal", "ZakatFitr", "Feeding", "KaffaratYameen"] as const;
const GENERAL_PURPOSES = [...CASE_PURPOSES, "PlatformOperations"] as const;

type Result = { code: string; surplus: boolean; donationId?: string | null; amount: number };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function DonateFlow({ waselCase, methods, methodsError, initialPurpose }: {
  waselCase?: WaselCase; methods: TransferMethod[]; methodsError?: boolean;
  initialPurpose?: string;
}) {
  // حالة اكتملت تعهداتها: مفيش تبرع جديد، بس اللي حوّل فعلًا يقدر يسجل
  // دفعته فائضًا بكود من نفس الصفحة — المسار ده ظاهر دايمًا.
  const covered = !!waselCase && waselCase.remainingToPledge <= 0;
  const { user: authUser } = useAuth();
  const router = useRouter();
  const { subscribe } = useRealtime();
  // المنتظر موافقة الحكيم بيتبرع كضيف (قرار 2): نفس مسار الضيف
  // وكود المتابعة، والتبرع باسم الحساب بيفتح بعد الموافقة.
  const [pendingGuestOverride, setPendingGuestOverride] = useState(false);
  const registrationPending = pendingGuestOverride
    || isRegistrationPending(authUser?.registrationStatus);
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState<string>(
    initialPurpose && (GENERAL_PURPOSES as readonly string[]).includes(initialPurpose)
      && !(waselCase && initialPurpose === "PlatformOperations")
      ? initialPurpose : "Sadaqa");
  const [methodId, setMethodId] = useState(methods[0]?.id ?? "");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateWait, setRateWait] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [queue, setQueue] = useState<DonationQueueStatus | null>(null);
  const [queueBusy, setQueueBusy] = useState(false);
  const [queueError, setQueueError] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [activeSecondsLeft, setActiveSecondsLeft] = useState<number | null>(null);
  const [paidMode, setPaidMode] = useState(covered);
  // رقم الدعم حي: بيتجدد لو اتغير والخطوة مفتوحة
  const whatsApp = useSupportWhatsApp();
  const [purposeOpen, setPurposeOpen] = useState(false);
  const purposeWrapRef = useRef<HTMLDivElement | null>(null);
  // قائمة الغرض على الموبايل تتقفل بالضغط براها أو بزر الهروب
  useEffect(() => {
    if (!purposeOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!purposeWrapRef.current?.contains(e.target as Node)) setPurposeOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPurposeOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [purposeOpen]);
  const submitting = useRef(false);
  const joining = useRef(false);
  const idempotencyKey = useRef<string | null>(null);
  const joinedEntryRef = useRef<string | null>(null);
  const resultRef = useRef(false);

  const method = methods.find((m) => m.id === methodId);
  const remaining = queue?.remainingAmount ?? waselCase?.remainingToPledge ?? Infinity;
  const amt = Number(amount);
  const purposes = waselCase ? CASE_PURPOSES : GENERAL_PURPOSES;
  const joined = !!queue?.queueEntryId && ["active", "waiting"].includes(queue.state);
  joinedEntryRef.current = joined ? queue!.queueEntryId : null;
  resultRef.current = !!result;

  // ── طابور الدفع: /api/cases/{id}/donation-queue ──
  // الرد DonationQueueStatusDto مباشرة، والخطأ {code,message,status}.
  const applyQueue = useCallback((body: unknown) => {
    const status = (body as { status?: DonationQueueStatus })?.status ?? (body as DonationQueueStatus);
    if (status && typeof status === "object" && "queueRequired" in status) {
      setQueue(status);
      setQueueError(false);
      return status;
    }
    return null;
  }, []);

  const fetchQueue = useCallback(async () => {
    if (!waselCase) return;
    try {
      const res = await apiFetch(`/api/cases/${waselCase.id}/donation-queue`);
      if (!res.ok || !applyQueue(await res.json().catch(() => null))) setQueueError(true);
    } catch { setQueueError(true); }
  }, [waselCase, applyQueue]);

  useEffect(() => { fetchQueue(); }, [fetchQueue]);

  // حدث الطابور الحي يزوّد الاستطلاع الحالي: الدور بيبان لحظيًا
  // بدل انتظار النبض الجاي، والاستطلاع يفضل شبكة أمان.
  useDebouncedRefresh(() => { void fetchQueue(); }, (e) =>
    !!waselCase && e.caseId === waselCase.id
    && ["DonationQueueChanged", "DonationQueueTurnStarted",
        "DonationPendingCreated", "DonationVerified",
        "DonationRejected", "DonationSuspended",
        "DonationSuspensionReturned", "CaseFulfilled",
        "CaseAwaitingConfirmation", "CaseStatusChanged",
        "PledgeAccepted", "PledgeRejected", "PledgeCancelled",
        "DeliveryConfirmed"].includes(e.eventType));
  // وسائل التحويل من الخادم: حدثها المستقل للعامة والحكيم
  // (TransferMethodsChanged) وإعادة الاتصال بيجددوا الصفحة بصمت،
  // فمحدش يحوّل لرقم اتغير وهو واقف في الخطوة.
  useEffect(() => subscribe((e) => {
    if (e.eventType === RECONNECTED_EVENT
        || e.eventType === "TransferMethodsChanged") router.refresh();
  }), [subscribe, router]);

  // متابعة مستمرة من لحظة فتح الصفحة، مش بس لما الطابور يبقى مطلوب:
  // لو الحالة دخلت آخر 25% وانت واقف، الطابور يظهر والأدوات تتقفل قبل
  // ما تحوّل. نبض كل 10 ثواني طول ما إحنا في الطابور (الانقطاع 90
  // ثانية بيطلّعك)، وفحص كل 15 ثانية قبل الدخول.
  useEffect(() => {
    if (!waselCase || result) return;
    const tick = async () => {
      if (joined && queue?.queueEntryId) {
        try {
          const res = await apiFetch(`/api/cases/${waselCase.id}/donation-queue/${queue.queueEntryId}/heartbeat`, { method: "POST" });
          if (!res.ok || !applyQueue(await res.json().catch(() => null))) setQueueError(true);
        } catch { setQueueError(true); }
      } else {
        fetchQueue();
      }
    };
    const t = setInterval(tick, joined ? 10_000 : 15_000);
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [waselCase, joined, queue?.queueEntryId, result, applyQueue, fetchQueue]);

  // مغادرة الطابور عند قفل الصفحة أو التنقل بعيد، عشان المكان ما يفضلش
  // محجوز على الفاضي. مش عند إخفاء الصفحة: المتبرع بيبدّل لتطبيق التحويل.
  useEffect(() => {
    if (!waselCase) return;
    const leave = () => {
      const entryId = joinedEntryRef.current;
      if (!entryId || resultRef.current) return;
      joinedEntryRef.current = null;
      const headers: Record<string, string> = { "X-Device-Id": deviceId() };
      const token = getToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      fetch(`${API_BASE}/api/cases/${waselCase.id}/donation-queue/${entryId}`, {
        method: "DELETE", headers, keepalive: true,
      }).catch(() => { /* الانقطاع بيطلّعه من الطابور لوحده */ });
    };
    window.addEventListener("pagehide", leave);
    return () => { window.removeEventListener("pagehide", leave); leave(); };
  }, [waselCase]);

  // عدّاد دورك من expiresAtUtc، وعدّاد الدور الحالي للمنتظر من activeExpiresAtUtc
  useEffect(() => {
    const target = queue?.isActive ? queue.expiresAtUtc : null;
    const activeTarget = !queue?.isActive ? queue?.activeExpiresAtUtc : null;
    const update = () => {
      setSecondsLeft(target ? Math.max(0, Math.ceil((new Date(target).getTime() - Date.now()) / 1000)) : null);
      setActiveSecondsLeft(activeTarget ? Math.max(0, Math.ceil((new Date(activeTarget).getTime() - Date.now()) / 1000)) : null);
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [queue?.isActive, queue?.expiresAtUtc, queue?.activeExpiresAtUtc]);

  async function joinQueue() {
    if (!waselCase || joining.current) return;
    joining.current = true;
    setQueueBusy(true); setError(null);
    try {
      const res = await apiFetch(`/api/cases/${waselCase.id}/donation-queue`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
      if (!res.ok || !applyQueue(await res.json().catch(() => null))) {
        setQueueError(true);
        setError("ما قدرناش ندخّلك الطابور دلوقتي، جرّب تاني.");
      }
    } catch {
      setQueueError(true);
      setError("الاتصال قطع، جرّب تدخل الطابور تاني.");
    } finally { joining.current = false; setQueueBusy(false); }
  }

  async function leaveQueue() {
    if (!waselCase || !queue?.queueEntryId || queueBusy) return;
    setQueueBusy(true);
    try {
      const res = await apiFetch(`/api/cases/${waselCase.id}/donation-queue/${queue.queueEntryId}`, { method: "DELETE" });
      if (!res.ok || !applyQueue(await res.json().catch(() => null))) {
        setQueueError(true);
        setError("ما قدرناش نطلّعك من الطابور دلوقتي، مكانك هيتحرر لوحده بعد شوية لو قفلت الصفحة.");
      }
    } catch {
      setQueueError(true);
      setError("الاتصال قطع واحنا بنطلّعك من الطابور، مكانك هيتحرر لوحده بعد شوية لو قفلت الصفحة.");
    } finally { setQueueBusy(false); }
  }

  const locked = !!queue?.queueRequired && !queue.isActive && !result && !paidMode;
  const queueState = queue?.state;
  // «أتممت الدفع بالفعل» يظهر في سياقه بس زي الموبايل (قرار محمود
  // 2026-12-30): الشيت مقفول بالطابور، أو المهلة انتهت، أو الحالة
  // اكتملت/مستنية تأكيد، أو الباك إند سامح بتسجيل الدفع الفعلي، أو
  // المبلغ أكبر من المتبقي. في التدفق العادي ما يظهرش، فالمتبرع اللي
  // لسه ما حوّلش ما يحتارش بين زرين شبه بعض. والوضع نفسه لو مفتوح
  // الزر يفضل عشان «رجوع للتبرع العادي».
  const showPaidToggle = paidMode || locked
    || queue?.canRegisterAlreadyPaid === true
    || queueState === "expired" || queueState === "case_completed"
    || queueState === "awaiting_confirmation"
    || (!!waselCase && amt > remaining);

  async function submit(paidAlready: boolean) {
    if (submitting.current) return;
    setError(null); setRateWait(null);
    if (!amt || amt <= 0) { setError("اكتب مبلغ التبرع الأول."); return; }
    if (waselCase && amt > remaining && !paidAlready) {
      setError(`المبلغ أكبر من المتبقي على الحالة (${egp(remaining)}). قلّل المبلغ، أو لو حوّلت فعلًا دوس «أتممت الدفع بالفعل» تحت.`);
      return;
    }
    if (!methodId) { setError("اختار وسيلة التحويل."); return; }
    if (!receipt) { setError("ارفع الإيصال عشان نسجل تبرعك."); return; }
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
      // الضيف والمنتظر موافقة التسجيل: /guest للحالة والعام.
      // المسجل المعتمد: / للحالة و/fund للعام.
      const path = !getToken() || registrationPending
        ? "/api/donations/guest"
        : waselCase ? "/api/donations" : "/api/donations/fund";
      const res = await apiFetch(path, {
        method: "POST", body: form,
        headers: { "Idempotency-Key": idempotencyKey.current },
      });
      const body = await res.json().catch(() => ({}));
      const retry = rateLimitRetrySeconds(res, body);
      if (retry !== null) {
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
        // العملية اكتملت: مفتاح جديد لأي عملية جاية، عشان ما تتعطلش
        // بمفتاح قديم ولا تتسجل مرتين.
        idempotencyKey.current = null;
        setResult({
          code, surplus, amount: amt,
          donationId: data.id ?? (typeof body?.data === "string" ? body.data : null),
        });
        return;
      }
      const errCode = apiErrorCode(body) ?? body?.errors?.[0];
      if (errCode === "NOT_YOUR_TURN" || errCode === "QUEUE_ENTRY_INVALID") fetchQueue();
      if (errCode === "REGISTRATION_PENDING") {
        setPendingGuestOverride(true);
        setError("حسابك بانتظار موافقة الحكيم، فتبرعك هيتسجل كضيف. "
          + "دوس تأكيد تاني وهيتسجل وتاخد كود متابعة.");
        return;
      }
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
        <p style={{ textAlign: "center" }}>
          <CopyButton text={result.code} label="انسخ كود التتبع" />
        </p>
        {result.surplus && (
          <SurplusChoice code={result.code} donationId={result.donationId} amount={result.amount} intendedCaseId={waselCase?.id} intendedCaseType={waselCase?.caseType} />
        )}
        <p style={{ marginTop: 16 }}><a className="btn btn-ghost" href={`/track?code=${result.code}`}>تابع تبرعك بالكود</a></p>
      </div>
    );
  }

  return (
    <div className="panel" id="donate">
      <h2>{covered ? "حوّلت فعلًا؟ سجّل دفعتك" : waselCase ? "تبرع للحالة دي" : "تبرع عام"}</h2>
      {registrationPending && (
        <div className="notice warn">
          حسابك بانتظار موافقة الحكيم، فتبرعك هيتسجل كضيف وتاخد كود
          متابعة تتابعه بيه. التبرع باسم حسابك بيفتح بعد الموافقة.
        </div>
      )}
      {waselCase && queue?.queueRequired && !covered && (
        <div className="notice warn">
          {queueState === "active" ? (
            <>دورك دلوقتي: عندك {secondsLeft !== null ? <b>{mmss(secondsLeft)}</b> : "3 دقايق"} تكمل فيهم التحويل ورفع الإيصال. لو الوقت خلص، مكانك بيروح للي بعدك.</>
          ) : queueState === "waiting" ? (
            <>
              <b>انت في طابور الدفع.</b> كل خطوات الدفع مقفولة لحد ما ييجي دورك، وسيب الصفحة دي مفتوحة. الخروج من الطابور بيضيّع مكانك.
              <div className="queue-big">
                <div className="q">رقمك في الطابور<b>{queue.position ?? "—"}</b></div>
                <div className="q">قدامك<b>{queue.peopleAhead}</b></div>
                <div className="q time">الدور الحالي بيخلص بعد<b>{activeSecondsLeft !== null ? mmss(activeSecondsLeft) : "—"}</b></div>
              </div>
            </>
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
              <button className="btn btn-ghost" disabled={queueBusy} onClick={leaveQueue}>
                {queueBusy ? "استنى…" : "اخرج من الطابور"}
              </button>
            )}
            {queue.suggestedCaseId && (queueState === "case_completed" || queueState === "awaiting_confirmation") && (
              <a className="btn btn-primary" href={`/cases/${queue.suggestedCaseId}#donate`}>شوف الحالة المقترحة</a>
            )}
          </div>
        </div>
      )}

      {waselCase && queueError && !covered && (
        <div className="notice err">
          <b>الاتصال قطع واحنا بنتابع دورك.</b>{" "}
          {joined ? "مكانك محفوظ، وهنحاول تاني لوحدنا." : "هنحاول تاني لوحدنا، وما تحوّلش لحد ما الحالة تبان قدامك."}{" "}
          <button className="btn btn-ghost" style={{ padding: "4px 14px" }} onClick={fetchQueue}>حاول دلوقتي</button>
        </div>
      )}

      {methodsError && (
        <div className="notice err">
          <b>وسائل التحويل مش ظاهرة دلوقتي</b> بسبب مشكلة مؤقتة. حدّث الصفحة بعد شوية،
          ولو كنت حوّلت فعلًا احتفظ بالإيصال وكلمنا واتساب.
        </div>
      )}

      {error === "rate" ? (
        <RateLimitNotice retrySeconds={rateWait}
          savedText="ما اتخصمش منك حاجة، والمبلغ والإيصال اللي اخترتهم محفوظين هنا زي ما هم." />
      ) : error ? <div className="notice err">{error}</div> : null}

      <fieldset disabled={locked} className={locked ? "locked" : undefined}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="donate-steps">
          <div className="donate-step">
            <span className="step-num" aria-hidden="true">١</span>
            <div className="step-body">
              <h3>{paidMode ? "المبلغ اللي حوّلته والتصنيف" : "المبلغ والتصنيف"}</h3>
              {covered ? (
                <div className="donate-remaining">
                  لو كنت حوّلت قبل ما الحالة تكتمل، دفعتك ما ضاعتش. اكتب المبلغ
                  وارفع الإيصال، وهتاخد كود متابعة وتختار تحويلها لحالة مشابهة
                  أو استردادها.
                </div>
              ) : waselCase ? (
                <div className="donate-remaining">
                  المتبقي على الحالة <b>{egp(Math.max(0, remaining))}</b>
                </div>
              ) : (
                <div className="donate-remaining">
                  تبرعك بيروح لأكتر حالة محتاجة حسب تصنيفه.
                </div>
              )}
              <div className="field">
                <label htmlFor="amount">{paidMode ? "المبلغ اللي حوّلته بالجنيه" : "المبلغ بالجنيه"}</label>
                {!paidMode && (
                  <div className="chips chips-amount">
                    {[50, 100, 200, 500].map((v) => (
                      <button key={v} type="button" className={`chip ${amt === v ? "sel" : ""}`} onClick={() => setAmount(String(v))}>{v}</button>
                    ))}
                  </div>
                )}
                <input id="amount" inputMode="numeric" type="number" min="1" value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={paidMode ? "مثال: 200" : "أو اكتب مبلغ تاني"} />
              </div>
              <div className="field purpose-field">
                {/* الشاشة الكبيرة: كبسولات ظاهرة كلها زي ما هي */}
                <div className="purpose-chips">
                  <label>الغرض من التبرع</label>
                  <div className="chips">
                    {purposes.map((v) => (
                      <button key={v} type="button" className={`chip ${purpose === v ? "sel" : ""}`} onClick={() => setPurpose(v)}>{PURPOSE_LABEL[v]}</button>
                    ))}
                  </div>
                </div>
                {/* الموبايل: سطر واحد، العنوان في جهة والقيمة بشكل رابط
                    وسهم نازل في الجهة المقابلة، وبلا سطر تحتها */}
                <div className="purpose-row">
                  <span className="purpose-label" id="purpose-label">الغرض من التبرع</span>
                  <div className="purpose-menu-wrap" ref={purposeWrapRef}>
                    <button type="button" className="purpose-link" aria-haspopup="listbox"
                      aria-expanded={purposeOpen} aria-labelledby="purpose-label purpose-value"
                      onClick={() => setPurposeOpen(!purposeOpen)}>
                      <span id="purpose-value">{PURPOSE_LABEL[purpose]}</span>
                      <svg className="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                    {purposeOpen && (
                      <div className="purpose-menu" role="listbox" aria-label="اختيارات الغرض من التبرع">
                        {purposes.map((v) => (
                          <button key={v} type="button" role="option" aria-selected={purpose === v}
                            className={purpose === v ? "sel" : ""}
                            onClick={() => { setPurpose(v); setPurposeOpen(false); }}>
                            {PURPOSE_LABEL[v]}
                            {purpose === v && <span className="tick">✓</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="donate-step">
            <span className="step-num" aria-hidden="true">٢</span>
            <div className="step-body">
              <h3>اختر طريقة الدفع</h3>
              {methods.length === 0 && !methodsError ? (
                <div className="notice warn">
                  <b>مفيش وسيلة تحويل ظاهرة دلوقتي.</b><br />
                  كلمنا واتساب وهنبعتلك وسيلة التحويل الرسمية، وما تحوّلش على
                  أي رقم تاني.
                  {whatsApp && (
                    <>
                      <br />
                      <a className="btn btn-primary" style={{ marginTop: 10 }}
                        href={whatsAppLink(whatsApp, "السلام عليكم، عايز وسيلة التحويل الرسمية للتبرع في واصل.")}
                        target="_blank" rel="noreferrer">
                        كلمنا واتساب
                      </a>
                    </>
                  )}
                </div>
              ) : (
                <div className="field">
                  <select id="method" aria-label="اختر طريقة الدفع" value={methodId} onChange={(e) => setMethodId(e.target.value)}>
                    {methods.length === 0 && <option value="">مفيش وسيلة تحويل ظاهرة دلوقتي</option>}
                    {methods.map((m) => <option key={m.id} value={m.id}>{transferMethodLabel(m.kind)}</option>)}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="donate-step">
            <span className="step-num" aria-hidden="true">٣</span>
            <div className="step-body">
              <h3>{paidMode ? "اللي حوّلت عليه" : "حوّل من تطبيقك"}</h3>
              {method ? (
                <div className="notice info" style={{ margin: 0 }}>
                  {method.kind === "InstaPay" ? (
                    // إنستاباي بالشكل المعدّل المعتمد (محمود 28-29
                    // ديسمبر): زرار «افتح InstaPay وحوّل» بس لما
                    // الحكيم مدخّل رابط دفع ipn.eg حقيقي، وتحته سطر
                    // بديل صريح، وبعده رقم إنستاباي قابل للنسخ ثم
                    // «باسم:» — من غير اسم مستخدم ولا كود ملاحظة ولا
                    // سطر رسوم/إيصال. من غير رابط: مفيش زرار،
                    // والسطر البديل والرقم وباسم زي ما هما. واللي
                    // حوّل فعلًا ما يظهرلوش زرار ولا سطر بديل، بس
                    // الرقم اللي حوّل عليه وباسم.
                    <>
                      <p>
                        {paidMode ? "حوّلت" : "حوّل"}{" "}
                        {amt > 0 ? <b>{egp(amt)}</b> : "المبلغ"} على إنستاباي
                      </p>
                      {!paidMode && safePaymentLink(method.paymentLink) && (
                        <>
                          <a className="btn btn-primary instapay-open"
                            href={safePaymentLink(method.paymentLink)!}
                            target="_blank" rel="noopener noreferrer">
                            افتح InstaPay وحوّل
                          </a>
                          <p style={{ marginTop: 8 }}>
                            هيفتح صفحة التحويل على طول، إنت بس تكتب المبلغ وتأكد.
                          </p>
                        </>
                      )}
                      {!paidMode && (
                        <p style={{ marginTop: 10 }}>
                          لو الرابط ما فتحش معاك، انسخ الرقم والصقه في
                          تطبيق InstaPay وحوّل بنفسك:
                        </p>
                      )}
                      <div className="transfer-copy-row">
                        <span>رقم إنستاباي: <b dir="ltr">{method.number}</b></span>
                        <CopyButton text={method.number} label="انسخ الرقم" />
                      </div>
                      {method.recipientName && (
                        <p style={{ marginTop: 8 }}>
                          باسم: {method.recipientName}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      {paidMode ? "حوّلت" : "حوّل"} {amt > 0 ? <b>{egp(amt)}</b> : "المبلغ"} على{" "}
                      {transferMethodLabel(method.kind)}: <b dir="ltr">{method.number}</b>{" "}
                      <CopyButton text={method.number} label="انسخ الرقم" />
                      {method.recipientName ? <> باسم {method.recipientName}</> : null}
                      {method.noteInstruction ? <><br />{method.noteInstruction}</> : null}
                    </>
                  )}
                  {/* سطر الرسوم/الإيصال اتشال من خطوة إنستاباي
                      بالشكل المعدّل، وباقي الطرق زي ما هي */}
                  {!paidMode && method.kind !== "InstaPay" && <p style={{ marginTop: 10 }}>رسوم التحويل على المرسل، وبعد التحويل ارفع الإيصال هنا.</p>}
                </div>
              ) : (
                <p style={{ color: "#5B6B70" }}>اختار وسيلة التحويل في الخطوة اللي فاتت عشان يظهر الرقم هنا.</p>
              )}
            </div>
          </div>

          <div className="donate-step">
            <span className="step-num" aria-hidden="true">٤</span>
            <div className="step-body">
              <h3>ارفع الإيصال</h3>
              <ReceiptPicker id="receipt" file={receipt} onChange={setReceipt} />
            </div>
          </div>

          <div className="donate-step">
            <span className="step-num" aria-hidden="true">٥</span>
            <div className="step-body">
              <h3>أكد وخد كود المتابعة</h3>
              <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy}
                onClick={() => submit(paidMode)}>
                {busy ? "بيتسجل…" : paidMode ? "أتممت الدفع بالفعل — سجّل وخد كود" : "أكد التبرع وارفع الإيصال"}
              </button>
            </div>
          </div>
        </div>
      </fieldset>
      {waselCase && !covered && showPaidToggle && (
        <>
          {locked && !paidMode && (
            <p style={{ fontSize: 14, color: "#5B6B70", marginTop: 12 }}>
              حوّلت فعلًا قبل ما تعرف إن الدفع بالدور؟
            </p>
          )}
          <button className="btn btn-ghost" style={{ width: "100%", marginTop: 10 }} disabled={busy}
            onClick={() => setPaidMode(!paidMode)}>
            {paidMode ? "رجوع للتبرع العادي" : "أتممت الدفع بالفعل"}
          </button>
          {paidMode && (
            <p style={{ fontSize: 14, color: "#5B6B70", marginTop: 8 }}>
              اكتب المبلغ اللي حوّلته وارفع الإيصال، وبعدين دوس «أتممت الدفع بالفعل — سجّل وخد كود».
            </p>
          )}
        </>
      )}
      <p style={{ fontSize: 14, color: "#5B6B70", marginTop: 12 }}>بعد التأكيد هتاخد كود متابعة على طول، حتى لو الحالة اكتملت قبل تبرعك.</p>
    </div>
  );
}
