"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/client";
import { useAuth } from "@/lib/auth";
import {
  apiErrorCode, apiErrorMessage, rateLimitRetrySeconds,
} from "@/lib/donation-ui";
import {
  isRegistrationPending, REGISTRATION_PENDING_MESSAGE,
} from "@/lib/account";
import RateLimitNotice from "./rate-limit-notice";
import type { CaseItem, MyPledge, WaselCase } from "@/lib/types";
import { CancelPledgeButton } from "./pledge-actions";
import { StaffDonateNotice } from "./staff-gate";
import { isStaffRole } from "@/lib/researcher";
import { useDebouncedRefresh } from "@/lib/realtime";
import {
  progressShares, itemTotals, deliveredQuantity, reservedQuantity,
  remainingQuantity,
} from "@/lib/format";
import { TwoToneProgress } from "./progress-bar";
import { CASE_REFRESH_EVENTS } from "@/lib/realtime-logic";

// بنود الحالة العينية في التفاصيل: الزائر يشوف البنود من غير زر تعهد،
// والتعهد للمسجلين بس زي التطبيق. معرّفات البنود في الرد الموثّق بس،
// فالمسجل بيجيب الحالة من جديد بالتوكن. الكمية ما بتتحسبش على البند
// قبل موافقة الحكيم، والمتاح للتعهد = المطلوب ناقص المحجوز المقبول
// ناقص تعهدي المعلّق، والباك إند بيحرس الباقي.
export default function CaseItems({ waselCase }: { waselCase: WaselCase }) {
  const { status: authStatus, user } = useAuth();
  const staff = authStatus === "authenticated" && isStaffRole(user?.role);
  const registrationPending = authStatus === "authenticated"
    && isRegistrationPending(user?.registrationStatus);
  const [items, setItems] = useState<CaseItem[]>(waselCase.items ?? []);
  const [myPledges, setMyPledges] = useState<MyPledge[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [sheetItem, setSheetItem] = useState<CaseItem | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [hideName, setHideName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [rateWait, setRateWait] = useState<number | null>(null);
  const submitting = useRef(false);
  const idempotencyKey = useRef<string | null>(null);

  // silent: تحديث خلفي من حدث حي — فشله ما يطلّعش بانر خطأ فوق
  // بيانات سليمة معروضة، ونجاحه بيمسح خطأ قديم.
  const loadMine = useCallback(async (silent = false) => {
    if (authStatus !== "authenticated") return;
    try {
      const [caseRes, pledgesRes] = await Promise.all([
        apiFetch(`/api/cases/${waselCase.id}`),
        apiFetch("/api/donations/my-pledges"),
      ]);
      const caseBody = await caseRes.json().catch(() => ({}));
      const pledgesBody = await pledgesRes.json().catch(() => ({}));
      if (caseRes.ok && Array.isArray(caseBody?.data?.items)) {
        setItems(caseBody.data.items);
        setLoadError(false);
      } else if (!silent) setLoadError(true);
      if (pledgesRes.ok && Array.isArray(pledgesBody?.data))
        setMyPledges(pledgesBody.data);
    } catch { if (!silent) setLoadError(true); }
  }, [authStatus, waselCase.id]);

  useEffect(() => { loadMine(); }, [loadMine]);

  // حدث يخص الحالة دي (قبول/رفض/إلغاء تعهد وغيره) يعيد جلب تعهداتي
  // وبنودها بصمت مجمّعًا بنمط بطاقة الحالة، فالنص وزر الإلغاء وكميات
  // البنود تتحدث في مكانها من غير وميض تحميل ولا إعادة تحميل يدوية.
  useDebouncedRefresh(() => { void loadMine(true); }, (e) =>
    e.caseId === waselCase.id && CASE_REFRESH_EVENTS.has(e.eventType));

  // الزائر ما عندوش loadMine، فكميات البنود عنده بتتحدث من نسخة
  // الخادم اللي router.refresh بيجيبها. المسجل بنوده بالمعرّفات من
  // الرد الموثّق، فما نكتبش فوقها بنسخة الخادم.
  useEffect(() => {
    if (authStatus !== "authenticated") setItems(waselCase.items ?? []);
  }, [authStatus, waselCase.items]);

  if (!items.length) return null;

  // إجماليات الحالة بلونين زي المالي: اتسلّم (أساسي) ومحجوز بتعهدات
  // مقبولة مستنية التسليم (فاتح). المعلّق ما بيحرّكش الشريط ولا
  // بيقلّل المتبقي، لأنه ما بيحجزش كمية قبل قبول الحكيم.
  const totals = itemTotals(items);
  const totalTarget = totals.target;
  const coveredPct = totalTarget > 0
    ? Math.min(100, Math.round(
      ((totals.delivered + totals.reserved) / totalTarget) * 100)) : 0;
  const totalShares = progressShares(
    totals.delivered, totals.reserved, totals.target);
  const pendingOn = (item: CaseItem) => myPledges.find(
    (p) => p.status === "Pending" && p.caseItemId && item.id && p.caseItemId === item.id);
  const remainingOf = (item: CaseItem) => remainingQuantity(item);
  const availableOf = (item: CaseItem) =>
    Math.max(0, remainingOf(item) - (pendingOn(item)?.quantity ?? 0));

  function openSheet(item: CaseItem) {
    setSheetItem(item);
    setQuantity(1);
    setHideName(false);
    setError(null);
    setSuccess(null);
    setRateWait(null);
  }

  async function submitPledge() {
    if (!sheetItem?.id || submitting.current) return;
    if (quantity <= 0 || quantity > availableOf(sheetItem)) {
      setError("الكمية أكبر من المتبقي المطلوب للبند ده.");
      return;
    }
    submitting.current = true;
    setBusy(true); setError(null);
    idempotencyKey.current ??= crypto.randomUUID();
    try {
      const res = await apiFetch("/api/donations/pledge", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey.current,
        },
        body: JSON.stringify({
          caseId: waselCase.id,
          caseItemId: sheetItem.id,
          condition: "New",
          evidencePhotoUrl: null,
          quantity,
          isAnonymous: hideName,
        }),
      });
      const body = await res.json().catch(() => ({}));
      const retry = rateLimitRetrySeconds(res, body);
      if (retry !== null) { setRateWait(retry); return; }
      if (res.ok && body?.isSuccess !== false) {
        idempotencyKey.current = null;
        setSheetItem(null);
        setSuccess("تم تسجيل تعهدك، وهو بانتظار موافقة الحكيم. "
          + "مفيش إلغاء تلقائي لتعهدك، والكمية ما بتتحسبش على البند "
          + "قبل موافقة الحكيم. بعد القبول ارفع صورة الإثبات خلال "
          + "٤٨ ساعة، ولو اتأخرت الإثبات بيتقبل.");
        loadMine();
      } else {
        setError(apiErrorCode(body) === "REGISTRATION_PENDING"
          ? REGISTRATION_PENDING_MESSAGE
          : apiErrorMessage(body,
            "تعذّر إتمام التعهد بالعنصر. يرجى المحاولة مرة أخرى."));
      }
    } catch { setError("الاتصال قطع. جرّب تاني."); }
    finally { submitting.current = false; setBusy(false); }
  }

  return (
    <div className="panel wide" style={{ margin: "20px 0" }}>
      <div className="items-summary">
        <div>
          <span>اتسلّم</span>
          <b>{totals.delivered} <small>من {totalTarget}</small></b>
        </div>
        <div>
          <span>محجوز ومستني التسليم</span>
          <b>{totals.reserved}</b>
        </div>
        <div>
          <span>المتبقي</span>
          <b>{totals.remaining}</b>
        </div>
      </div>
      <div style={{ marginTop: 12 }}>
        <TwoToneProgress confirmedPct={totalShares.confirmedPct}
          pledgedPct={totalShares.reservedPct} />
        <div className="legend" style={{ marginTop: 6 }}>
          <span><i className="c" />اتسلّم فعلًا</span>
          <span><i className="p" />محجوز ومستني التسليم</span>
          <span>نسبة التغطية {coveredPct}٪</span>
        </div>
      </div>
      <h3 style={{ fontSize: 19, marginTop: 18 }}>
        البنود المطلوبة <span className="badge">{items.length} بند</span>
      </h3>
      <p style={{ color: "#3E5A60", fontSize: 15 }}>
        يغطّى كل بند بصورة مستقلة، ويمكنك التعهد بأي كمية متبقية منه.
      </p>
      {success && <div className="notice ok">{success}</div>}
      {staff && <StaffDonateNotice />}
      {loadError && authStatus === "authenticated" && (
        <div className="notice err">
          <b>ما قدرناش نحدّث البنود دلوقتي.</b> اللي شايفه ممكن يكون قديم.{" "}
          <button type="button" className="btn btn-ghost" style={{ padding: "4px 14px" }}
            onClick={() => void loadMine()}>حاول تاني</button>
        </div>
      )}
      {items.map((item, idx) => {
        const remaining = remainingOf(item);
        const pending = pendingOn(item);
        const delivered = deliveredQuantity(item);
        const reserved = reservedQuantity(item);
        const shares = progressShares(
          delivered, reserved, item.targetAmount ?? 0);
        return (
          <div key={item.id ?? `${item.name}-${idx}`} className="case-item">
            <div className="case-item-head">
              <b>{item.name}</b>
              {remaining <= 0
                ? <span className="badge done">تمت تغطيته</span>
                : <span className="badge wait">متبقي {remaining}</span>}
            </div>
            {item.description && (
              <p style={{ color: "#3E5A60", fontSize: 14.5 }}>{item.description}</p>
            )}
            <p style={{ color: "#5B6B70", fontSize: 14.5 }}>
              المطلوب {item.targetAmount ?? 0} · اتسلّم {delivered}
              {" · "}محجوز {reserved} · المتبقي {remaining}
            </p>
            <TwoToneProgress confirmedPct={shares.confirmedPct}
              pledgedPct={shares.reservedPct} />
            {pending ? (
              <div style={{ marginTop: 10 }}>
                <p style={{ color: "#7A5A12", fontWeight: 600 }}>
                  لديك تعهد على هذا البند بانتظار مراجعة الحكيم.
                </p>
                <div style={{ marginTop: 8 }}>
                  <CancelPledgeButton pledge={pending} onCancelled={loadMine} />
                </div>
              </div>
            ) : remaining > 0 && authStatus === "authenticated" && !staff
                && !registrationPending && item.id ? (
              <button type="button" className="btn btn-primary" style={{ marginTop: 10 }}
                onClick={() => openSheet(item)}>
                التعهد
              </button>
            ) : null}
          </div>
        );
      })}
      {registrationPending && (
        <p style={{ color: "#7A5A12", fontWeight: 600, marginTop: 14 }}>
          التعهد العيني بيفتح بعد موافقة الحكيم على حسابك. لحد ما يوافق
          تقدر تتصفح وتتبرع مالي كضيف.
        </p>
      )}
      {authStatus === "guest" && (
        <p style={{ color: "#5B6B70", marginTop: 14 }}>
          التعهد ببند للمسجلين بس.{" "}
          <Link href={`/login?returnTo=${encodeURIComponent(`/cases/${waselCase.id}`)}`}>
            سجّل دخولك عشان تتعهد
          </Link>
        </p>
      )}

      {sheetItem && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="تأكيد التعهد">
          <div className="sheet">
            <h3 style={{ fontSize: 20, marginBottom: 4 }}>تأكيد التعهد</h3>
            <p style={{ color: "#3E5A60" }}>
              كم وحدة تريد التعهد بها من عنصر ({sheetItem.name})؟
            </p>
            <p style={{ color: "#9A741F", fontWeight: 700 }}>
              المتبقي المطلوب للقرية: {availableOf(sheetItem)} وحدات
            </p>
            <div className="qty-counter">
              <button type="button" aria-label="قلّل الكمية" disabled={busy || quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}>−</button>
              <b>{quantity}</b>
              <button type="button" aria-label="زوّد الكمية"
                disabled={busy || quantity >= availableOf(sheetItem)}
                onClick={() => setQuantity((q) => Math.min(availableOf(sheetItem), q + 1))}>+</button>
            </div>
            <label className="agree-row">
              <input type="checkbox" checked={hideName} disabled={busy}
                onChange={(e) => setHideName(e.target.checked)} />
              <span>
                <b>إخفاء اسمي</b>
                <small style={{ display: "block", color: "#5B6B70" }}>
                  {hideName ? "هيظهر «تعهد جديد» بدل اسمك." : "اسمك هيظهر للناس."}
                </small>
              </span>
            </label>
            {rateWait !== null
          ? <RateLimitNotice retrySeconds={rateWait} savedText="اختيارك محفوظ هنا زي ما هو." />
          : error && <div className="notice err">{error}</div>}
            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <button type="button" className="btn btn-ghost" style={{ flex: 1 }}
                disabled={busy} onClick={() => setSheetItem(null)}>
                إلغاء
              </button>
              <button type="button" className="btn btn-primary" style={{ flex: 1 }}
                disabled={busy} onClick={submitPledge}>
                {busy ? "بيتسجل…" : `تأكيد تعهد (${quantity})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
