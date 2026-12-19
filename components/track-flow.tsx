"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/client";
import { useAuth } from "@/lib/auth";
import { imageUrl } from "@/lib/api";
import { egp, transferMethodLabel } from "@/lib/format";
import { PURPOSE_LABEL } from "@/lib/types";
import {
  apiErrorMessage, rateLimitRetrySeconds,
  supportWhatsApp, whatsAppLink,
} from "@/lib/donation-ui";
import RateLimitNotice from "./rate-limit-notice";
import SurplusChoice from "./surplus-choice";
import { useRealtime, useDebouncedRefresh } from "@/lib/realtime";
import { TRACKING_EVENTS } from "@/lib/realtime-logic";
import ReceiptUpload from "./receipt-upload";

// DonationTrackingDto من GET /api/donations/track?code=
// الإيصال إجباري من الأول ومفيش مهلة على المتبرع ولا انتهاء
// تلقائي. التعليق لاستكمال المرفقات له مهلة إكمال ٧٢ ساعة وبعدها
// الطلب يرجع للحكيم من غير رفض تلقائي، والرفع بالكود أثناء
// التعليق بيستبدل الإيصال الموجود. الفائض مالوش مهلة حسم، وإثبات
// التسليم لصاحب التبرع المسجل بس.
type Track = {
  referenceCode: string; donationId: string; status: string; type: string;
  amount: number; quantity?: number | null; itemName?: string | null;
  purpose: string; caseId?: string | null; caseTitle?: string | null;
  createdAt: string; hasReceipt: boolean; rejectionReason?: string | null;
  confirmDeadline?: string | null; hoursLeftToConfirm?: number | null;
  canUploadReceipt: boolean; isSurplus?: boolean; surplusReason?: string | null;
  surplusResolution?: string | null; surplusOptions?: string[] | null;
  surplusIntendedCaseId?: string | null;
  needsDonorChoice?: boolean; reasonCode?: string | null;
  surplusIntendedCaseTitle?: string | null; transferMethodKind?: string | null;
  outcome?: string;
  isSuspended?: boolean; suspensionReason?: string | null;
  suspendedAtUtc?: string | null; completionDeadlineUtc?: string | null;
  isSuspensionOverdue?: boolean; attachmentsCompletedAtUtc?: string | null;
};

function Steps({ labels, doneCount, currentNote }: {
  labels: string[]; doneCount: number; currentNote?: string | null;
}) {
  return (
    <div>
      <h3 style={{ fontSize: 17, margin: "16px 0 10px" }}>التبرع وصل فين</h3>
      <ol className="track-steps">
        {labels.map((label, i) => {
          const done = i < doneCount;
          const current = i === doneCount;
          return (
            <li key={label} className={done ? "done" : current ? "now" : ""}>
              <span className="dot">{done ? "✓" : i + 1}</span>
              <span>
                <b>{label}</b>
                {current && currentNote && <small>{currentNote}</small>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function TrackFlow() {
  const params = useSearchParams();
  const { status: authStatus } = useAuth();
  const [code, setCode] = useState(params.get("code") ?? "");
  const [data, setData] = useState<Track | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rateWait, setRateWait] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [whatsApp, setWhatsApp] = useState<string | null>(null);
  const [deliveryPhoto, setDeliveryPhoto] = useState<string | null>(null);
  const searching = useRef(false);

  useEffect(() => { supportWhatsApp().then(setWhatsApp); }, []);

  const lookup = useCallback(async (c: string, keepData = false) => {
    if (!c.trim() || searching.current) return;
    searching.current = true;
    setBusy(true); setError(null); setRateWait(null);
    if (!keepData) { setData(null); setDeliveryPhoto(null); }
    try {
      const res = await apiFetch(`/api/donations/track?code=${encodeURIComponent(c.trim())}`);
      const body = await res.json().catch(() => ({}));
      const retry = rateLimitRetrySeconds(res, body);
      if (retry !== null) { setRateWait(retry); return; }
      if (!res.ok || body?.isSuccess === false || !body?.data) {
        setError(apiErrorMessage(body,
          "ما لقيناش تبرع بالكود ده. اتأكد من الكود وحاول تاني."));
        return;
      }
      setData(body.data as Track);
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { searching.current = false; setBusy(false); }
  }, []);

  // متابعة حية بالكود: انضمام لمجموعة التبرع، وحدث يخصه يعيد
  // جلب التتبع بصمت. الاستطلاع اليدوي يفضل زي ما هو.
  const { joinDonationByCode, leaveDonation } = useRealtime();
  const trackedCode = data?.referenceCode;
  useEffect(() => {
    if (!trackedCode) return;
    joinDonationByCode(trackedCode);
    return () => leaveDonation();
  }, [trackedCode, joinDonationByCode, leaveDonation]);
  useDebouncedRefresh(
    () => { if (trackedCode) void lookup(trackedCode, true); },
    (e) => TRACKING_EVENTS.has(e.eventType)
      && (e.data.donationId === data?.donationId
        || e.data.pledgeId === data?.donationId));

  useEffect(() => {
    const c = params.get("code");
    if (c) lookup(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // إثبات التسليم لصاحب التبرع المسجل بس: بنطابق التبرع في سجله،
  // وحامل الكود الضيف بيشوف الحالة وصفحة الحالة العامة.
  useEffect(() => {
    if (!data || data.status !== "Delivered" || authStatus !== "authenticated") return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch("/api/donations/my-history");
        const body = await res.json().catch(() => ({}));
        if (cancelled || !res.ok || !Array.isArray(body?.data)) return;
        const mine = body.data.find(
          (d: { id?: string }) => d.id === data.donationId);
        if (mine?.deliveryPhotoUrl) setDeliveryPhoto(imageUrl(mine.deliveryPhotoUrl));
      } catch { /* غياب الصورة ما يوقفش التتبع */ }
    })();
    return () => { cancelled = true; };
  }, [data, authStatus]);

  async function copyCode() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.referenceCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { setCopied(false); }
  }

  const isInKind = data?.type === "InKind";
  const resolution = data?.surplusResolution ?? null;
  const awaitingChoice = !!data && data.needsDonorChoice === true
    && resolution !== "RefundRequested";
  const refundRequested = !!data && resolution === "RefundRequested";
  const refunded = resolution === "Refunded";
  const redirected = resolution === "Redirected";
  const suspended = !!data && (data.isSuspended === true
    || data.outcome === "SuspendedAwaitingAttachments");
  const adminWhatsApp = data && whatsApp
    ? whatsAppLink(whatsApp,
        `السلام عليكم، أتابع تبرعي بكود التتبع ${data.referenceCode} وأحتاج مساعدة.`)
    : null;

  const statusBadge = !data ? null
    : awaitingChoice ? "مبلغ فائض"
    : refundRequested ? "طلب استرداد مسجل"
    : refunded ? "مسترد"
    : redirected ? "اتحوّل لحالة تانية"
    : suspended ? "معلّقة لاستكمال المرفقات"
    : data.status === "Pending" ? (isInKind ? "قيد المراجعة" : "تبرع مالي")
    : data.status === "Verified" ? "تم التأكيد"
    : data.status === "Delivered" ? "تم التسليم"
    : data.status === "Rejected" ? "مرفوض"
    : data.status === "Cancelled" ? "ملغي"
    : data.status;

  const doneCount = !data ? 0
    : data.status === "Delivered" ? 4
    : data.status === "Verified" ? 3
    : 1;
  const currentNote = !data ? null
    : suspended
      ? "مستنية تكمّل المرفقات الناقصة، والمبلغ محجوز."
      : data.status === "Pending"
        ? (isInKind ? "الحكيم بيراجع التعهد." : "الحكيم بيراجع الإيصال.")
        : data.status === "Verified" && !isInKind
          ? "الحكيم أكّد وصول التحويل."
          : null;

  return (
    <div className="panel">
      <div className="field">
        <label htmlFor="code">كود المتابعة</label>
        <input id="code" dir="ltr" style={{ textAlign: "center", letterSpacing: 2, fontWeight: 700 }}
          value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="اكتب الكود اللي أخدته بعد التبرع" />
      </div>
      <button type="button" className="btn btn-primary" style={{ width: "100%" }}
        disabled={busy} onClick={() => lookup(code)}>
        {busy ? "بندوّر…" : "دوّر على التبرع"}
      </button>
      {rateWait !== null
        ? <RateLimitNotice retrySeconds={rateWait} savedText="الكود اللي كتبته محفوظ هنا زي ما هو." />
        : error && <div className="notice err">{error}</div>}

      {data && (
        <div style={{ marginTop: 18 }}>
          <div className="code-row">
            <span>كود التبرع</span>
            <b dir="ltr">{data.referenceCode}</b>
            <button type="button" className="btn btn-ghost" style={{ padding: "6px 16px" }}
              onClick={copyCode}>
              {copied ? "اتنسخ ✓" : "نسخ"}
            </button>
          </div>

          <div className="badges" style={{ margin: "12px 0 4px" }}>
            <span className={`badge ${data.status === "Delivered" || refunded ? "done"
              : data.status === "Rejected" ? "rejected" : "wait"}`}>
              {statusBadge}
            </span>
            {isInKind && <span className="badge">تبرع عيني</span>}
          </div>
          {isInKind ? (
            <p style={{ fontSize: 19 }}>
              <b>{data.itemName ?? "بند عيني"}</b>
              {data.quantity ? <> × {data.quantity}</> : null}
            </p>
          ) : (
            <p style={{ fontSize: 19 }}><b>{egp(data.amount)}</b></p>
          )}
          <p style={{ color: "#3E5A60" }}>
            {!isInKind && data.purpose && <>الغرض: {PURPOSE_LABEL[data.purpose] ?? data.purpose} · </>}
            {(data.caseTitle || data.surplusIntendedCaseTitle) && (
              <>الحالة: {data.caseTitle ?? data.surplusIntendedCaseTitle} · </>
            )}
            اتعمل في {new Date(data.createdAt).toLocaleDateString("ar-EG")}
          </p>

          {(awaitingChoice || refundRequested) && (
            <div style={{ marginTop: 12 }}>
              {awaitingChoice && (
                <>
                  <h3 style={{ fontSize: 18 }}>دفع متبرع آخر قبلك بلحظات</h3>
                  <p style={{ color: "#3E5A60" }}>
                    لم يسجّل مبلغك
                    {data.surplusIntendedCaseTitle
                      ? <> على حالة «{data.surplusIntendedCaseTitle}» لأنها اكتملت قبلك</>
                      : " على الحالة المقصودة لأنها اكتملت قبلك"}
                    ، لكنه مسجّل على واصل ويمكنك متابعة حالته بكود التتبع.
                  </p>
                  <div className="amounts" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 12 }}>
                    <div className="amt"><b>{egp(data.amount)}</b>المبلغ المسجل فائض</div>
                    {data.transferMethodKind && (
                      <div className="amt">
                        <b>{transferMethodLabel(data.transferMethodKind)}</b>
                        قناة الدفع
                      </div>
                    )}
                  </div>
                  <SurplusChoice
                    code={data.referenceCode}
                    donationId={data.donationId}
                    amount={data.amount}
                    intendedCaseId={data.surplusIntendedCaseId ?? data.caseId}
                    onResolved={() => lookup(data.referenceCode, true)}
                  />
                </>
              )}
              {refundRequested && (
                <>
                  <div className="notice ok">
                    <b>تم تسجيل طلب الاسترداد</b>
                    <br />
                    سجّلنا طلب الاسترداد على المنصة. اضغط بالأسفل للتواصل مع
                    الإدارة على واتساب برسالة جاهزة فيها كود التتبع والمبلغ،
                    واحتفظ بالكود حتى يتم الاسترداد.
                  </div>
                  {adminWhatsApp && (
                    <p style={{ marginTop: 10 }}>
                      <a className="btn btn-primary" href={adminWhatsApp}
                        target="_blank" rel="noreferrer">
                        تواصل مع الإدارة على واتساب
                      </a>
                    </p>
                  )}
                  <p style={{ color: "#3E5A60", marginTop: 12 }}>
                    لسه تقدر تغيّر رأيك وتنقل المبلغ لحالة مشابهة لحد ما
                    الإدارة تنفذ الاسترداد فعلًا.
                  </p>
                  <SurplusChoice
                    code={data.referenceCode}
                    donationId={data.donationId}
                    amount={data.amount}
                    intendedCaseId={data.surplusIntendedCaseId ?? data.caseId}
                    mode="redirect-only"
                    onResolved={() => lookup(data.referenceCode, true)}
                  />
                </>
              )}
            </div>
          )}

          {refunded && (
            <div className="notice ok" style={{ marginTop: 12 }}>
              <b>تم الاسترداد وإغلاق الطلب</b>
              <br />
              الإدارة نفذت الاسترداد خارج التطبيق وقفلت الطلب. المبلغ ده مش
              داخل في حساب أي حالة.
            </div>
          )}
          {redirected && !awaitingChoice && (
            <div className="notice ok" style={{ marginTop: 12 }}>
              <b>تم التحويل بنجاح</b>
              <br />
              سجّل مبلغك{data.caseTitle ? <> على حالة «{data.caseTitle}»</> : ""}،
              وهو مؤقت حتى تأكيد الحكيم. يظل كود التتبع مرجعك لمتابعة الحالة عند الحاجة.
            </div>
          )}

          {data.status === "Rejected" && !refunded && (
            <div style={{ marginTop: 12 }}>
              <div className="notice err">
                <b>التبرع ما اتقبلش</b>
                {data.rejectionReason && <><br />سبب الرفض: {data.rejectionReason}</>}
              </div>
              {!isInKind && (
                <>
                  <p style={{ color: "#3E5A60" }}>
                    الرفض نهائي ومفيش إعادة رفع على نفس الطلب. لو التحويل
                    حصل فعلًا، تواصل مع الإدارة بالكود وهي تراجع معاك.
                  </p>
                  {adminWhatsApp && (
                    <p style={{ marginTop: 10 }}>
                      <a className="btn btn-primary" href={adminWhatsApp}
                        target="_blank" rel="noreferrer">
                        تواصل مع الإدارة واتساب
                      </a>
                    </p>
                  )}
                </>
              )}
            </div>
          )}
          {data.status === "Cancelled" && !refunded && (
            <div className="notice warn" style={{ marginTop: 12 }}>
              <b>التبرع اتلغى</b>
              <br />
              التبرع ده اتلغى، فمش داخل في حساب الحالة.
            </div>
          )}

          {!awaitingChoice && !refundRequested && !refunded
            && data.status !== "Rejected" && data.status !== "Cancelled" && (
            <Steps
              labels={isInKind
                ? ["اتعهد", "الحكيم بيراجع", "اتأكد", "التسليم"]
                : ["اتحوّل", "الحكيم بيراجع", "اتأكد", "التسليم والصور"]}
              doneCount={doneCount}
              currentNote={currentNote}
            />
          )}

          {suspended && data.status === "Pending" && (
            <div style={{ marginTop: 12 }}>
              <div className="notice warn">
                <b>عملية الدفع معلّقة لاستكمال المرفقات</b>
                {data.suspensionReason && <><br />الناقص: {data.suspensionReason}</>}
                <br />
                {data.isSuspensionOverdue
                  ? "عدت مهلة الإكمال (٧٢ ساعة) والطلب رجع للحكيم يحسمه: رفض بسبب أو تمديد. المبلغ لسه محجوز ومفيش رفض تلقائي."
                  : data.completionDeadlineUtc
                    ? `كمّل المرفق الناقص قبل ${new Date(data.completionDeadlineUtc).toLocaleDateString("ar-EG")} (٧٢ ساعة من التعليق). المبلغ محجوز طول التعليق، ولو عدت المهلة الطلب يرجع للحكيم من غير رفض تلقائي.`
                    : "المبلغ محجوز طول التعليق لحد ما الحكيم يحسم الطلب."}
              </div>
              {data.canUploadReceipt && (
                <div style={{ marginTop: 8 }}>
                  <ReceiptUpload code={data.referenceCode}
                    label="ارفع المرفق الناقص"
                    successText="اترفع المرفق الجديد ورجع طلب الدفع للحكيم يراجعه."
                    onUploaded={() => lookup(data.referenceCode, true)} />
                </div>
              )}
            </div>
          )}

          {!isInKind && data.status === "Pending" && !suspended && !awaitingChoice && !refundRequested && (
            data.hasReceipt ? (
              <p style={{ color: "#14532D", fontWeight: 600, marginTop: 10 }}>
                الإيصال: مرفوع، والحكيم بيراجعه. مفيش مهلة عليك ولا إلغاء تلقائي.
              </p>
            ) : data.canUploadReceipt ? (
              <div style={{ marginTop: 12 }}>
                <p style={{ color: "#7A5A12", fontWeight: 600 }}>
                  الإيصال لسه ما اترفعش. ارفعه عشان الحكيم يقدر يطابق التحويل.
                </p>
                <div style={{ marginTop: 8 }}>
                  <ReceiptUpload code={data.referenceCode} label="ارفع صورة التحويل"
                    onUploaded={() => lookup(data.referenceCode, true)} />
                </div>
              </div>
            ) : null
          )}
          {isInKind && data.status === "Verified" && (
            <p style={{ color: "#3E5A60", marginTop: 10 }}>
              رفع صورة إثبات التعهد بيكون من «تعهداتي» في{" "}
              <Link href="/my">أثري</Link> بعد قبول الحكيم.
            </p>
          )}

          {data.status === "Delivered" && (
            <div style={{ marginTop: 12 }}>
              <p style={{ color: "#14532D", fontWeight: 700 }}>المساعدة وصلت لصاحبتها.</p>
              {deliveryPhoto ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="proof-img" src={deliveryPhoto}
                    alt="صورة إثبات التسليم" loading="lazy" />
                  <p style={{ color: "#5B6B70", fontSize: 14 }}>
                    إثبات التسليم بيظهر لصاحب التبرع المسجل بس، ومن غير كشف هوية الأسرة.
                  </p>
                </>
              ) : (
                <>
                  <p style={{ color: "#5B6B70", fontSize: 14.5 }}>
                    إثبات التسليم بيظهر لصاحب التبرع المسجل بس، ومن غير كشف
                    هوية الأسرة. اللي بيتابع بالكود من غير حساب يقدر يفتح
                    صفحة الحالة ويشوف صورها العامة.
                  </p>
                  {data.caseId && (
                    <p style={{ marginTop: 10 }}>
                      <Link className="btn btn-ghost" href={`/cases/${data.caseId}`}>
                        افتح صفحة الحالة تشوف صور التسليم
                      </Link>
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          <p style={{ color: "#5B6B70", fontSize: 14, marginTop: 16 }}>
            الكود ده هو الحلقة الوحيدة بينك وبين تبرعك، خليه معاك.
          </p>
        </div>
      )}
    </div>
  );
}
