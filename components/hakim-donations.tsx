"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { apiFetch, protectedFilePath } from "@/lib/client";
import { useRealtime } from "@/lib/realtime";
import {
  DONATION_PLEDGE_EVENTS, RECONNECTED_EVENT,
} from "@/lib/realtime-logic";
import {
  egp, progressShares, deliveredQuantity, reservedQuantity,
  remainingQuantity,
} from "@/lib/format";
import { TwoToneProgress } from "./progress-bar";
import { arabicDate } from "@/lib/account";
import { apiErrorMessage } from "@/lib/donation-ui";
import { hakimAction, isHakimRole, jsonInit } from "@/lib/hakim";
import {
  fetchAdminDonations, fetchAdminPledges, fetchFundsReport,
  fetchPendingDonations, fetchPendingPledges,
  TRANSFER_KIND_LABEL, WALLET_LABEL,
  type AdminDonation, type AdminDonationsPage, type AdminPledge,
  type FundsReport, type PendingDonation, type PendingPledge,
} from "@/lib/hakim-donations";
import { PURPOSE_LABEL, type CaseItem } from "@/lib/types";
import { GuestGate } from "./account-shared";
import { ProtectedImage } from "./hakim-images";

// تبرعات الحكيم بنصوص التطبيق وقرارات محمود 2026-12-19: الإيصال
// إجباري من الأول ومفيش مهلة على المتبرع ولا انتهاء تلقائي أبدًا،
// والحكيم قدامه تأكيد أو تعليق لاستكمال المرفقات (المبلغ محجوز،
// مهلة إكمال ٧٢ ساعة وبعدها يرجع له من غير رفض تلقائي) أو رفض
// نهائي بسبب إلزامي، وتمديد ثابت +٧٢ من لحظة التمديد ويتكرر.
// فائض مستني قرار صاحبه والحكيم لا يحوّل بدل المتبرع، وتقرير
// صناديق كامل. الإيصال محمي بالتوكن صورة أو PDF.

function useHakimGate() {
  const { status, user } = useAuth();
  return {
    status,
    allowed: status === "authenticated" && isHakimRole(user?.role),
  };
}

function GateNotice({ returnTo }: { returnTo: string }) {
  const { status } = useAuth();
  if (status === "loading") return <div className="panel">بنحمّل…</div>;
  if (status === "guest") return <GuestGate returnTo={returnTo} />;
  return (
    <div className="panel" style={{ textAlign: "center" }}>
      <p>الصفحة دي للحكيم بس، وحسابك مش حكيم.</p>
      <p style={{ marginTop: 12 }}>
        <Link className="btn btn-ghost" href="/account">ارجع لحسابي</Link>
      </p>
    </div>
  );
}

const purposeLabel = (p: string) => PURPOSE_LABEL[p] ?? p;
const donorLabel = (name: string, isGuest?: boolean) =>
  isGuest ? "متبرع زائر" : name;
const transferLabel = (kind?: string | null, number?: string | null,
                       recipient?: string | null) =>
  [kind ? (TRANSFER_KIND_LABEL[kind] ?? kind) : null, number, recipient]
    .filter(Boolean).join(" · ");

type DonationLike = PendingDonation | AdminDonation;

// نص حالة طلب الدفع المعلّق من غير أي وعد بإلغاء تلقائي (قرار 9):
// التعليق له مهلة إكمال، والطلب القديم بمهلة تأكيد بيستنى حسم
// الحكيم حتى لو عدت مهلته والمبلغ يفضل محجوز.
function suspensionText(d: DonationLike): string | null {
  if (!d.isSuspended) return null;
  const deadline = d.completionDeadlineUtc
    ? arabicDate(d.completionDeadlineUtc) : null;
  if (d.isSuspensionOverdue)
    return "عدت مهلة إكمال المرفقات (٧٢ ساعة) والطلب رجع لك تحسمه: "
      + "رفض بسبب أو تمديد. المبلغ لسه محجوز ومفيش رفض تلقائي.";
  return `معلّقة لاستكمال المرفقات، والمبلغ محجوز لحد ما تحسمها.${
    deadline ? ` آخر موعد للإكمال ${deadline} (٧٢ ساعة من التعليق)، وبعده الطلب يرجع لك من غير رفض تلقائي.` : ""}`;
}

function legacyDeadlineText(d: PendingDonation): string | null {
  if (d.isSuspended || !d.confirmDeadline) return null;
  if (d.isExpired)
    return "طلب قديم عدت مهلة تأكيده، والمبلغ لسه محجوز ومستني قرارك. "
      + "مفيش إلغاء تلقائي.";
  return `طلب قديم بمهلة تأكيد لحد ${arabicDate(d.confirmDeadline)}. `
    + "مفيش إلغاء تلقائي بعدها، الحسم ليك.";
}

// إيصال محمي: صورة بتتعرض مكانها، وPDF بيفتح من نسخة محلية
// بالتوكن. عمره ما يبقى رابط مباشر.
function ReceiptViewer({ url, contentType }: {
  url?: string | null; contentType?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!url) return <p className="meta">لم يرفع إيصال تحويل بعد</p>;
  const isPdf = (contentType ?? "").includes("pdf")
    || url.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    return open ? (
      <div>
        <ProtectedImage url={url} alt="إيصال التحويل" className="proof-img" />
        <button type="button" className="link-button"
          onClick={() => setOpen(false)}>إخفاء الإيصال</button>
      </div>
    ) : (
      <button type="button" className="btn btn-ghost"
        onClick={() => setOpen(true)}>عرض إيصال التحويل</button>
    );
  }
  return (
    <span>
      <button type="button" className="btn btn-ghost" disabled={busy}
        onClick={async () => {
          setBusy(true); setError(null);
          try {
            const r = await apiFetch(protectedFilePath(url));
            if (!r.ok) throw new Error("receipt");
            const objectUrl = URL.createObjectURL(await r.blob());
            window.open(objectUrl, "_blank", "noopener");
            setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
          } catch { setError("الإيصال مش متاح دلوقتي."); }
          finally { setBusy(false); }
        }}>
        {busy ? "استنى…" : "عرض إيصال التحويل"}
      </button>
      {error && <span className="field-error"> {error}</span>}
    </span>
  );
}

type Sheet =
  | { kind: "accept"; d: PendingDonation }
  | { kind: "reject"; d: PendingDonation }
  | { kind: "suspend"; d: DonationLike }
  | { kind: "extend"; d: DonationLike }
  | { kind: "pledgeAccept"; p: AdminPledge }
  | { kind: "pledgeReject"; p: AdminPledge }
  | { kind: "pledgeCancelAccepted"; p: AdminPledge }
  | { kind: "refunded"; d: PendingDonation }
  | { kind: "details"; d: AdminDonation }
  | { kind: "adminAccept"; d: AdminDonation }
  | { kind: "adminReject"; d: AdminDonation }
  | null;

function ConfirmSheet({ title, busy, error, confirmLabel, danger,
  onCancel, onConfirm, children }: {
  title: string; busy: boolean; error: string | null;
  confirmLabel: string; danger?: boolean;
  onCancel: () => void; onConfirm: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 8 }}>{title}</h3>
        {error && <div className="notice err" role="alert">{error}</div>}
        {children}
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
            disabled={busy} onClick={onConfirm}>
            {busy ? "استنى…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function RejectReasonSheet({ title, body, busy, error, confirmLabel,
  required, reasonLabel, reasonHint, onCancel, onConfirm }: {
  title: string; body: string; busy: boolean; error: string | null;
  confirmLabel: string; required?: boolean; reasonLabel?: string;
  reasonHint?: string; onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 8 }}>{title}</h3>
        {error && <div className="notice err" role="alert">{error}</div>}
        <p style={{ color: "#3E5A60" }}>{body}</p>
        <p style={{ color: "#3E5A60", marginTop: 6 }}>
          {reasonHint ?? (required
            ? "سبب الرفض إلزامي، وهيتسجل ويوصل لصاحبه. الرفض نهائي ومفيش إعادة رفع على نفس الطلب؛ لو الناقص يتصلح، علّق العملية بدل الرفض."
            : "إذا كتبت سببا، فسيسجّل ويصل إلى صاحبه.")}
        </p>
        <div className="field">
          <label htmlFor="reject-reason">
            {reasonLabel ?? "سبب الرفض"}{required ? " *" : ""}
          </label>
          <textarea id="reject-reason" rows={3} value={reason}
            onChange={(e) => setReason(e.target.value)} />
        </div>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className="btn btn-danger"
            disabled={busy || (!!required && !reason.trim())}
            onClick={() => onConfirm(reason.trim())}>
            {busy ? "استنى…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function SuspendSheet({ d, busy, error, onCancel, onConfirm }: {
  d: DonationLike; busy: boolean; error: string | null;
  onCancel: () => void; onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true"
      aria-label="تعليق عملية الدفع">
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 8 }}>تعليق عملية الدفع</h3>
        {error && <div className="notice err" role="alert">{error}</div>}
        <p style={{ color: "#3E5A60" }}>
          علّق طلب {egp(d.amount)} لحد ما المتبرع يكمل المرفقات الناقصة.
          المبلغ هيفضل محجوز طول التعليق، والمتبرع هيتبلغ بالناقص وله
          ٧٢ ساعة يكمله، وبعدها الطلب يرجع لك ترفض بسبب أو تمدد،
          من غير رفض تلقائي.
        </p>
        <div className="field">
          <label htmlFor="suspend-reason">إيه الناقص؟ *</label>
          <textarea id="suspend-reason" rows={3} value={reason}
            placeholder="مثال: الإيصال قديم، ارفع إيصال التحويل بتاع المرة دي"
            onChange={(e) => setReason(e.target.value)} />
          <p className="field-hint">
            النص ده هيوصل للمتبرع زي ما هو، فاكتبه بوضوح.
          </p>
        </div>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className="btn btn-primary"
            disabled={busy || !reason.trim()}
            onClick={() => onConfirm(reason.trim())}>
            {busy ? "استنى…" : "علّق العملية"}
          </button>
        </div>
      </div>
    </div>
  );
}

function PendingCard({ d, busy, onSheet }: {
  d: PendingDonation; busy: boolean;
  onSheet: (s: Sheet) => void;
}) {
  const surplus = !!d.isSurplus;
  const refundRequested = d.surplusResolution === "RefundRequested";
  const suspension = suspensionText(d);
  const legacyDeadline = legacyDeadlineText(d);
  return (
    <div className="my-case">
      <div className="badges">
        <span className="badge">{purposeLabel(d.purpose)}</span>
        {surplus && <span className="badge wait">فائض</span>}
        {d.isSuspended && (
          <span className="badge wait">معلّقة لاستكمال المرفقات</span>)}
        {d.needsHakimSettlement && (
          <span className="badge urgent">صاحبه حذف حسابه — محتاج حسمك</span>)}
        {d.isAnonymous && <span className="badge">مجهول للعامة</span>}
      </div>
      <h3 style={{ marginTop: 8 }}>
        {surplus
          ? (refundRequested
            ? "فائض طلب صاحبه استرداده" : "فائض بانتظار اختيار المتبرع")
          : (d.caseTitle ?? "الصندوق العام")}
      </h3>
      <p className="meta">
        مبلغ {egp(d.amount)} من {donorLabel(d.donorName, d.isGuestDonation)}
        {d.referenceCode ? ` · كود ${d.referenceCode}` : ""}
      </p>
      {surplus && (
        <p className="meta">
          {d.surplusIntendedCaseTitle
            ? `الحالة المقصودة: ${d.surplusIntendedCaseTitle}` : ""}
          {d.surplusReason ? ` · ${d.surplusReason}` : ""}
        </p>
      )}
      {transferLabel(d.transferMethodKind, d.transferMethodNumber,
        d.transferMethodRecipientName) && (
        <p className="meta">
          طريقة التحويل: {transferLabel(d.transferMethodKind,
            d.transferMethodNumber, d.transferMethodRecipientName)}
        </p>
      )}
      {d.needsHakimSettlement && (
        <p className="meta" style={{ marginTop: 8 }}>
          صاحب الطلب حذف حسابه وإيصاله اتمسح، والطلب لسه معلّق والمبلغ
          محجوز. احسمه بنفسك: تأكيد أو رفض بسبب مكتوب.
        </p>
      )}
      {suspension && (
        <p className="meta" style={{ marginTop: 8 }}>
          {suspension}
          {d.suspensionReason ? ` الناقص: ${d.suspensionReason}` : ""}
          {d.attachmentsCompletedAtUtc
            ? " المتبرع كمّل المرفقات والطلب رجع لك تراجعه." : ""}
        </p>
      )}
      <div style={{ marginTop: 10 }}>
        <ReceiptViewer url={d.receiptUrl} contentType={d.receiptContentType} />
      </div>
      {surplus ? (
        refundRequested ? (
          <>
            <p className="meta" style={{ marginTop: 8 }}>
              الاسترداد بيتم خارج التطبيق، والإغلاق هنا تسجيل إنه تم فعلًا.
            </p>
            <div className="hakim-actions">
              <button className="btn btn-primary" disabled={busy}
                onClick={() => onSheet({ kind: "refunded", d })}>
                تأكيد الاسترداد وإغلاقه
              </button>
            </div>
          </>
        ) : (
          <p className="meta" style={{ marginTop: 8 }}>
            مستني اختيار صاحبه — لن يتم توجيه مبلغه دون اختياره،
            ومفيش مهلة لحسمه.
          </p>
        )
      ) : (
        <>
          {legacyDeadline && (
            <p className="meta" style={{ marginTop: 8 }}>{legacyDeadline}</p>
          )}
          <div className="hakim-actions">
            <button className="btn btn-primary" disabled={busy}
              onClick={() => onSheet({ kind: "accept", d })}>
              تأكيد الاستلام
            </button>
            {!d.isSuspended && (
              <button className="btn btn-ghost" disabled={busy}
                onClick={() => onSheet({ kind: "suspend", d })}>
                تعليق لاستكمال المرفقات
              </button>
            )}
            <button className="btn btn-danger" disabled={busy}
              onClick={() => onSheet({ kind: "reject", d })}>رفض</button>
            {((d.isSuspended && d.isSuspensionOverdue)
              || (!d.isSuspended && d.confirmDeadline && d.isExpired)) && (
              <button className="btn btn-ghost" disabled={busy}
                onClick={() => onSheet({ kind: "extend", d })}>تمديد ٧٢ ساعة</button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// حالة التعهد بكلام بسيط قدام كل تعهد في الإدارة (قرار محمود
// 2026-12-19)، والقبول/الرفض للمنتظر بس، وإلغاء المقبول للحكيم
// بسبب مكتوب إلزامي فتتحرر الكمية المحجوزة وتعود مفتوحة لغيره.
const PLEDGE_STATUS: Record<string, { label: string; cls: string }> = {
  Pending: { label: "بانتظار المراجعة", cls: "badge wait" },
  Verified: { label: "مقبول بانتظار التسليم", cls: "badge review" },
  Delivered: { label: "تم التسليم", cls: "badge done" },
  Rejected: { label: "مرفوض", cls: "badge rejected" },
  Cancelled: { label: "ملغي", cls: "badge" },
};
const pledgeStatus = (s: string) =>
  PLEDGE_STATUS[s] ?? { label: s, cls: "badge" };

const TABS = [
  { key: "pending", label: "تأكيدات قيد الانتظار" },
  { key: "pledges", label: "التعهدات" },
  { key: "all", label: "التبرعات" },
  { key: "funds", label: "تقرير الصناديق" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export function HakimDonationsFlow() {
  const { allowed } = useHakimGate();
  const { subscribe, clearHakimQueueCount } = useRealtime();
  // فتح المراجعة بيصفّر عدّاد «من ساعة ما فتحت الموقع» في الإشعارات
  useEffect(() => { clearHakimQueueCount(); }, [clearHakimQueueCount]);
  const [tab, setTab] = useState<TabKey>("pending");
  const [pending, setPending] = useState<PendingDonation[]>([]);
  const [pledges, setPledges] = useState<AdminPledge[]>([]);
  // عدّاد التبويب بعدد المنتظر بس، مهما كان فلتر الحالة المعروض.
  const [pendingPledgeCount, setPendingPledgeCount] = useState(0);
  const [pledgeStatusFilter, setPledgeStatusFilter] = useState("");
  const [admin, setAdmin] = useState<AdminDonationsPage | null>(null);
  const [funds, setFunds] = useState<FundsReport | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [purposeFilter, setPurposeFilter] = useState("");
  const [generalOnly, setGeneralOnly] = useState(false);
  const submitting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "pledges" || t === "all" || t === "funds") setTab(t);
    // كبسولة المراجعة وتنبيه التعهد الجديد بييجوا بـstatus=Pending
    // عشان يفضلوا على المنتظر بس، والإدارة من غير فلتر تعرض الكل.
    const s = params.get("status");
    if (t === "pledges" && s && s in PLEDGE_STATUS)
      setPledgeStatusFilter(s);
  }, []);

  const loadPending = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const [d, p] = await Promise.all([
        fetchPendingDonations(), fetchPendingPledges()]);
      setPending(d); setPendingPledgeCount(p.length); setState("ok");
    } catch { if (!silent) setState("error"); }
  }, []);

  // تبويب التعهدات في الإدارة: الكل الأحدث أولًا من admin-pledges
  // (بفلتر حالة اختياري)، والعدّاد من قائمة المنتظر نفسها.
  const loadPledges = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const [all, pendingList] = await Promise.all([
        fetchAdminPledges(pledgeStatusFilter || undefined),
        fetchPendingPledges()]);
      setPledges(all);
      setPendingPledgeCount(pendingList.length);
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, [pledgeStatusFilter]);

  const loadAdmin = useCallback(async (page = 1, append = false, silent = false) => {
    if (!append && !silent) setState("loading");
    try {
      const r = await fetchAdminDonations({
        status: statusFilter || undefined,
        purpose: purposeFilter || undefined,
        generalOnly, search, page, pageSize: 20,
      });
      setAdmin((prev) => append && prev
        ? { ...r, items: [...prev.items, ...r.items] } : r);
      setState("ok");
    } catch { if (!append && !silent) setState("error"); }
  }, [statusFilter, purposeFilter, generalOnly, search]);

  const loadFunds = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try { setFunds(await fetchFundsReport()); setState("ok"); }
    catch { if (!silent) setState("error"); }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    if (tab === "pending") void loadPending();
    else if (tab === "pledges") void loadPledges();
    else if (tab === "all") void loadAdmin(1);
    else void loadFunds();
    // البحث والفلاتر بتتطبق بزر صريح، مش مع كل حرف.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, tab]);

  // تحديث حي: تبرع أو تعهد وصل أو اتحسم أو اتعلّق أو اترفع مرفقه
  // يعيد الجلب بصمت.
  useEffect(() => {
    if (!allowed) return;
    return subscribe((e) => {
      if (e.eventType !== RECONNECTED_EVENT
          && !DONATION_PLEDGE_EVENTS.has(e.eventType)) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (tab === "pending") void loadPending(true);
        else if (tab === "pledges") void loadPledges(true);
        else if (tab === "all") void loadAdmin(1, false, true);
        else void loadFunds(true);
      }, 600);
    });
  }, [allowed, subscribe, tab, loadPending, loadPledges, loadAdmin, loadFunds]);

  async function run(path: string, init: RequestInit,
                     success: string, fallback: string,
                     serverMessage = false) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const r = await hakimAction(path, init, fallback);
      if (r.ok) {
        setDone(serverMessage && r.message.trim() ? r.message : success);
        setSheet(null);
        if (tab === "all") await loadAdmin(1);
        else if (tab === "pledges") await loadPledges(true);
        else await loadPending(true);
      } else setError(r.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  if (!allowed) return <GateNotice returnTo="/hakim/donations" />;

  const regular = pending.filter((d) => !d.isSurplus);
  const surplus = pending.filter((d) => d.isSurplus);
  const openSheet = (s: Sheet) => { setError(null); setSheet(s); };

  return (
    <div className="account-wrap">
      <p><Link href="/hakim/cases">← المراجعة</Link></p>
      <h2 style={{ fontSize: 28 }}>تبرعات الحكيم</h2>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !sheet && <div className="notice err" role="alert">{error}</div>}
      <div className="my-tabs" role="tablist" aria-label="تبرعات الحكيم">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab"
            aria-selected={tab === t.key}
            className={tab === t.key ? "sel" : ""}
            onClick={() => setTab(t.key)}>
            {t.label}
            {t.key === "pending" && regular.length > 0 && (
              <span className="stage-count">{regular.length}</span>)}
            {t.key === "pledges" && pendingPledgeCount > 0 && (
              <span className="stage-count">{pendingPledgeCount}</span>)}
          </button>
        ))}
      </div>

      {state === "loading" && <div className="panel">بنحمّل…</div>}
      {state === "error" && (
        <div className="panel">
          <div className="notice err">
            تعذّر تحميل التبرعات حاليا. دي مش معناها إن مفيش تبرعات.
          </div>
          <button className="btn btn-primary" style={{ width: "100%" }}
            onClick={() => {
              if (tab === "all") void loadAdmin(1);
              else if (tab === "funds") void loadFunds();
              else if (tab === "pledges") void loadPledges();
              else void loadPending();
            }}>حاول مرة أخرى</button>
        </div>
      )}

      {state === "ok" && tab === "pending" && (
        <>
          <p className="section-sub">
            {regular.length} من التحويلات بانتظار التأكيد لإغلاق الحالات
          </p>
          <div className="notice info">
            الإيصال إجباري من الأول، ومفيش مهلة على المتبرع ولا انتهاء
            تلقائي لأي طلب. لو المرفقات ناقصة علّق العملية والمبلغ
            يفضل محجوز لحد ما يكملها أو تحسمها.
          </div>
          {regular.length === 0 && (
            <div className="panel" style={{ textAlign: "center" }}>
              <div className="identity-icon ok" aria-hidden="true">✓</div>
              <h3 style={{ fontSize: 20 }}>لا توجد تبرعات بانتظار المراجعة</h3>
              <p style={{ color: "#3E5A60", marginTop: 6 }}>
                تمت مراجعة جميع التبرعات. سيظهر هنا أي تبرع جديد فور وصوله.
              </p>
            </div>
          )}
          {regular.map((d) => (
            <PendingCard key={d.id} d={d} busy={busy} onSheet={openSheet} />
          ))}
          {surplus.length > 0 && (
            <>
              <h3 style={{ fontSize: 20, marginTop: 22 }}>الفائض</h3>
              <p className="section-sub">
                الفائض مال اتحوّل فعلًا ومستني اختيار صاحبه. لن يتم
                توجيه مبلغه دون اختياره، ومفيش مهلة لحسمه.
              </p>
              {surplus.map((d) => (
                <PendingCard key={d.id} d={d} busy={busy} onSheet={openSheet} />
              ))}
            </>
          )}
        </>
      )}

      {state === "ok" && tab === "pledges" && (
        <>
          <p className="section-sub">
            كل التعهدات العينية الأحدث أولًا، وحالة كل تعهد قدامه.
            المنتظر قرارك تقدر تقبله أو ترفضه من هنا، والمقبول تقدر
            تلغيه بسبب مكتوب فتتحرر كميته المحجوزة وترجع مفتوحة
            لغيره. ومفيش إلغاء تلقائي لها، والكمية لا تُحجز إلا
            بالقبول.
          </p>
          <div className="filters">
            <div className="field">
              <label htmlFor="pledge-status">الحالة</label>
              <select id="pledge-status" value={pledgeStatusFilter}
                onChange={(e) => setPledgeStatusFilter(e.target.value)}>
                <option value="">الكل</option>
                {Object.entries(PLEDGE_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            <button className="btn btn-primary" disabled={busy}
              onClick={() => void loadPledges()}>بحث</button>
          </div>
          <p className="section-sub">{pledges.length} تعهد</p>
          {pledges.length === 0 && (
            <div className="panel" style={{ textAlign: "center" }}>
              <div className="identity-icon ok" aria-hidden="true">✓</div>
              <h3 style={{ fontSize: 20 }}>
                {pledgeStatusFilter
                  ? "مفيش تعهدات بالحالة دي"
                  : "لا توجد تعهدات بعد"}
              </h3>
              <p style={{ color: "#3E5A60", marginTop: 6 }}>
                {pledgeStatusFilter
                  ? "جرّب حالة تانية أو اختر الكل."
                  : "سيظهر هنا أي تعهد عيني جديد فور وصوله."}
              </p>
            </div>
          )}
          {pledges.map((p) => (
            <div className="my-case" key={p.id}>
              <div className="badges">
                <span className={pledgeStatus(p.status).cls}>
                  {pledgeStatus(p.status).label}
                </span>
                <span className="badge">{p.condition === "Used" ? "مستعمل" : "جديد"}</span>
                {p.isAnonymous && <span className="badge">مجهول للعامة</span>}
              </div>
              <h3 style={{ marginTop: 8 }}>{p.itemName}</h3>
              <p className="meta">{p.caseTitle}</p>
              <p className="meta">
                الكمية المتعهد بها: {p.quantity}
                {" · "}المتبرع: {p.donorName}
                {p.referenceCode ? ` · كود ${p.referenceCode}` : ""}
                {" · "}{arabicDate(p.createdAt)}
              </p>
              {p.rejectionReason && (
                <p className="meta">
                  {p.status === "Cancelled" ? "سبب الإلغاء" : "سبب الرفض"}
                  {": "}{p.rejectionReason}
                </p>
              )}
              {p.status === "Verified" && p.proofDeadline && (
                <p className="meta">
                  آخر موعد لرفع إثبات التسليم: {arabicDate(p.proofDeadline)}
                </p>
              )}
              {p.proofSubmittedAt && (
                <p className="meta">
                  إثبات التسليم اترفع {arabicDate(p.proofSubmittedAt)}
                </p>
              )}
              {p.evidencePhotoUrl && (
                <div style={{ marginTop: 10 }}>
                  <ProtectedImage url={p.evidencePhotoUrl}
                    alt="صورة إثبات التعهد" className="proof-img" />
                </div>
              )}
              {p.proofPhotoUrl && (
                <div style={{ marginTop: 10 }}>
                  <ProtectedImage url={p.proofPhotoUrl}
                    alt="صورة إثبات التسليم" className="proof-img" />
                </div>
              )}
              {p.status === "Pending" && (
                <div className="hakim-actions">
                  <button className="btn btn-primary" disabled={busy}
                    onClick={() => openSheet({ kind: "pledgeAccept", p })}>
                    قبول التعهد
                  </button>
                  <button className="btn btn-danger" disabled={busy}
                    onClick={() => openSheet({ kind: "pledgeReject", p })}>
                    رفض التعهد
                  </button>
                </div>
              )}
              {p.status === "Verified" && (
                <div className="hakim-actions">
                  <button className="btn btn-danger" disabled={busy}
                    onClick={() => openSheet(
                      { kind: "pledgeCancelAccepted", p })}>
                    إلغاء التعهد
                  </button>
                </div>
              )}
            </div>
          ))}
        </>
      )}

      {state === "ok" && tab === "all" && admin && (
        <>
          <div className="amounts" style={{ margin: "16px 0" }}>
            <div className="amt pledge">
              <b>{admin.summary.pendingCount} · {egp(admin.summary.pendingTotal)}</b>
              قيد الانتظار بانتظار قرار
            </div>
            <div className="amt">
              <b>{egp(admin.summary.verifiedTotal)}</b>إجمالي المؤكد
            </div>
          </div>
          <div className="panel wide">
            <h3 style={{ fontSize: 20 }}>حسب الغرض</h3>
            <p className="meta">
              يشمل الملخص كل التبرعات، لا نتائج البحث والفلاتر أدناه.
            </p>
            {admin.summary.byPurpose.map((s) => (
              <p key={s.purpose} style={{ marginTop: 8 }}>
                <b>{purposeLabel(s.purpose)}</b>
                {" · "}تم التأكيد: {s.verifiedCount} · {egp(s.verifiedTotal)}
                {s.pendingCount > 0
                  ? ` · بانتظار التأكيد: ${s.pendingCount} · ${egp(s.pendingTotal)}`
                  : ""}
              </p>
            ))}
          </div>
          <div className="field">
            <label htmlFor="don-search">ابحث بكود التتبع أو اسم المتبرع</label>
            <input id="don-search" value={search}
              onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="filters">
            <div className="field">
              <label htmlFor="don-status">الحالة</label>
              <select id="don-status" value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">الكل</option>
                <option value="Pending">بانتظار التأكيد</option>
                <option value="Verified">تم التأكيد</option>
                <option value="Rejected">مرفوض</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="don-purpose">الغرض</label>
              <select id="don-purpose" value={purposeFilter}
                onChange={(e) => setPurposeFilter(e.target.value)}>
                <option value="">الكل</option>
                {Object.entries(PURPOSE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <label className="agree-row">
              <input type="checkbox" checked={generalOnly}
                onChange={(e) => setGeneralOnly(e.target.checked)} />
              صندوق عام فقط
            </label>
            <button className="btn btn-primary" disabled={busy}
              onClick={() => void loadAdmin(1)}>بحث</button>
          </div>
          <p className="section-sub">{admin.totalCount} تبرع</p>
          {admin.items.length === 0 && (
            <div className="panel" style={{ textAlign: "center" }}>
              <p>مفيش تبرعات مطابقة للبحث والفلاتر دي.</p>
            </div>
          )}
          {admin.items.map((d) => (
            <div className="my-case" key={d.id}>
              <div className="badges">
                <span className="badge">
                  {d.status === "Pending" ? "بانتظار التأكيد"
                    : d.status === "Verified" ? "تم التأكيد"
                    : d.status === "Rejected" ? "مرفوض" : d.status}
                </span>
                <span className="badge">{purposeLabel(d.purpose)}</span>
                {d.isSurplus && <span className="badge wait">فائض</span>}
                {d.isSuspended && (
                  <span className="badge wait">معلّقة لاستكمال المرفقات</span>)}
                {d.needsHakimSettlement && (
                  <span className="badge urgent">صاحبه حذف حسابه — محتاج حسمك</span>)}
              </div>
              <h3 style={{ marginTop: 8 }}>{egp(d.amount)}</h3>
              <p className="meta">
                {d.caseTitle ?? d.surplusIntendedCaseTitle ?? "الصندوق العام"}
                {" · "}{donorLabel(d.donorName, d.isGuest)}
                {d.referenceCode ? ` · كود ${d.referenceCode}` : ""}
                {" · "}{arabicDate(d.createdAt)}
              </p>
              {d.rejectReason && (
                <p className="meta">سبب الرفض: {d.rejectReason}</p>
              )}
              {suspensionText(d) && (
                <p className="meta">
                  {suspensionText(d)}
                  {d.suspensionReason ? ` الناقص: ${d.suspensionReason}` : ""}
                </p>
              )}
              {d.needsHakimSettlement && (
                <p className="meta">
                  صاحب الطلب حذف حسابه وإيصاله اتمسح، والطلب معلّق
                  والمبلغ محجوز لحد ما تحسمه بنفسك.
                </p>
              )}
              <div className="hakim-actions">
                <button className="btn btn-ghost" disabled={busy}
                  onClick={() => openSheet({ kind: "details", d })}>
                  تفاصيل التبرع
                </button>
                {d.status === "Pending" && !d.isSurplus && (
                  <>
                    <button className="btn btn-primary" disabled={busy}
                      onClick={() => openSheet({ kind: "adminAccept", d })}>
                      قبول التبرع
                    </button>
                    {!d.isSuspended && (
                      <button className="btn btn-ghost" disabled={busy}
                        onClick={() => openSheet({ kind: "suspend", d })}>
                        تعليق لاستكمال المرفقات
                      </button>
                    )}
                    {d.isSuspended && d.isSuspensionOverdue && (
                      <button className="btn btn-ghost" disabled={busy}
                        onClick={() => openSheet({ kind: "extend", d })}>
                        تمديد ٧٢ ساعة
                      </button>
                    )}
                    <button className="btn btn-danger" disabled={busy}
                      onClick={() => openSheet({ kind: "adminReject", d })}>
                      رفض التبرع
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {admin.items.length < admin.totalCount && (
            <button className="btn btn-ghost" style={{ width: "100%" }}
              disabled={busy}
              onClick={() => void loadAdmin(admin.page + 1, true)}>
              تحميل المزيد
            </button>
          )}
        </>
      )}

      {state === "ok" && tab === "funds" && funds && (
        <>
          <div className="amounts" style={{ margin: "16px 0" }}>
            <div className="amt">
              <b>{egp(funds.totalBalance)}</b>إجمالي الأرصدة
            </div>
          </div>
          <p className="section-sub">
            مفيش نسبة بتتاخد من تبرعك، وكل غرض بيوجّه لصندوقه.
          </p>
          {funds.wallets.map((w) => (
            <div className="my-case" key={w.category}>
              <h3>{WALLET_LABEL[w.category] ?? w.category}</h3>
              <p className="meta">
                الرصيد {egp(w.balance)} · داخل {egp(w.totalIn)}
                {" · "}خارج {egp(w.totalOut)}
              </p>
            </div>
          ))}
          <div className="panel wide" style={{ marginTop: 16 }}>
            <h3 style={{ fontSize: 20 }}>حسب الغرض</h3>
            {funds.donationsByPurpose.map((s) => (
              <p key={s.purpose} style={{ marginTop: 8 }}>
                <b>{purposeLabel(s.purpose)}</b>
                {" · "}مؤكد {egp(s.total)}
                {s.pendingCount > 0
                  ? ` · معلّق ${egp(s.pendingTotal ?? 0)}` : ""}
              </p>
            ))}
          </div>
        </>
      )}

      {sheet?.kind === "accept" && (
        <ConfirmSheet title="قبول التبرع؟" busy={busy} error={error}
          confirmLabel="قبول التبرع" onCancel={() => setSheet(null)}
          onConfirm={() => void run(`/api/donations/${sheet.d.id}/verify`,
            jsonInit("PATCH"), "تم تأكيد التبرع وبلّغنا المتبرع.",
            "ما قدرناش نأكد التبرع، حالته ممكن تكون اتغيرت. حدّث الصفحة.")}>
          <p style={{ color: "#3E5A60" }}>
            سيعتمد تبرع {egp(sheet.d.amount)} من{" "}
            {donorLabel(sheet.d.donorName, sheet.d.isGuestDonation)} ويضاف
            إلى إجمالي الحالة أو الصندوق، وسيبلّغ المتبرع بالقبول.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "adminAccept" && (
        <ConfirmSheet title="قبول التبرع؟" busy={busy} error={error}
          confirmLabel="قبول التبرع" onCancel={() => setSheet(null)}
          onConfirm={() => void run(`/api/donations/${sheet.d.id}/verify`,
            jsonInit("PATCH"), "تم تأكيد التبرع وبلّغنا المتبرع.",
            "ما قدرناش نأكد التبرع، حالته ممكن تكون اتغيرت. حدّث الصفحة.")}>
          <p style={{ color: "#3E5A60" }}>
            سيعتمد تبرع {egp(sheet.d.amount)} من{" "}
            {donorLabel(sheet.d.donorName, sheet.d.isGuest)} ويضاف
            إلى إجمالي الحالة أو الصندوق، وسيبلّغ المتبرع بالقبول.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "reject" && (
        <RejectReasonSheet title="رفض التبرع؟" busy={busy} error={error}
          confirmLabel="تأكيد الرفض" required onCancel={() => setSheet(null)}
          body={`سيرفض تبرع ${egp(sheet.d.amount)} من ${donorLabel(sheet.d.donorName, sheet.d.isGuestDonation)} وسيبلّغ بذلك، ولن يحتسب المبلغ في أي إجمالي.`}
          onConfirm={(reason) => void run(
            `/api/donations/${sheet.d.id}/reject${
              reason ? `?reason=${encodeURIComponent(reason)}` : ""}`,
            jsonInit("PATCH"), "تم رفض التبرع وبلّغنا صاحبه.",
            "ما قدرناش نرفض التبرع، حالته ممكن تكون اتغيرت. حدّث الصفحة.")} />
      )}
      {sheet?.kind === "adminReject" && (
        <RejectReasonSheet title="رفض التبرع؟" busy={busy} error={error}
          confirmLabel="تأكيد الرفض" required onCancel={() => setSheet(null)}
          body={`سيرفض تبرع ${egp(sheet.d.amount)} من ${donorLabel(sheet.d.donorName, sheet.d.isGuest)} وسيبلّغ بذلك، ولن يحتسب المبلغ في أي إجمالي.`}
          onConfirm={(reason) => void run(
            `/api/donations/${sheet.d.id}/reject${
              reason ? `?reason=${encodeURIComponent(reason)}` : ""}`,
            jsonInit("PATCH"), "تم رفض التبرع وبلّغنا صاحبه.",
            "ما قدرناش نرفض التبرع، حالته ممكن تكون اتغيرت. حدّث الصفحة.")} />
      )}
      {sheet?.kind === "suspend" && (
        <SuspendSheet d={sheet.d} busy={busy} error={error}
          onCancel={() => setSheet(null)}
          onConfirm={(reason) => void run(
            `/api/donations/${sheet.d.id}/suspend?reason=${encodeURIComponent(reason)}`,
            jsonInit("PATCH"),
            "اتعلقت عملية الدفع وبلّغنا المتبرع بالناقص، والمبلغ محجوز.",
            "ما قدرناش نعلّق عملية الدفع، حالتها ممكن تكون اتغيرت. حدّث الصفحة.")} />
      )}
      {sheet?.kind === "extend" && (
        <ConfirmSheet title="تمديد المهلة؟" busy={busy} error={error}
          confirmLabel="تمديد ٧٢ ساعة" onCancel={() => setSheet(null)}
          onConfirm={() => void run(`/api/donations/${sheet.d.id}/extend`,
            jsonInit("PATCH"), "اتمددت المهلة ٧٢ ساعة من دلوقتي.",
            "ما قدرناش نمدد المهلة، حدّث الصفحة وجرّب تاني.")}>
          <p style={{ color: "#3E5A60" }}>
            المهلة هتتمد ٧٢ ساعة ثابتة من لحظة التمديد، والتذكيرات
            هتتصفر، وتقدر تمدد تاني لو احتجت. مفيش إدخال ساعات.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "pledgeAccept" && (
        <ConfirmSheet title="قبول التعهد؟" busy={busy} error={error}
          confirmLabel="قبول التعهد" onCancel={() => setSheet(null)}
          onConfirm={() => void run(
            `/api/donations/pledges/${sheet.p.id}/accept`,
            jsonInit("PATCH"), "تم قبول التعهد وحجز الكمية.",
            "ما قدرناش نقبل التعهد، حالته ممكن تكون اتغيرت. حدّث الصفحة.")}>
          <p style={{ color: "#3E5A60" }}>
            سيحجز {sheet.p.quantity} من {sheet.p.itemName} في البند باسم{" "}
            {sheet.p.donorName}، وسيبلّغ بالقبول.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "pledgeReject" && (
        <RejectReasonSheet title="رفض التعهد؟" busy={busy} error={error}
          confirmLabel="تأكيد الرفض" onCancel={() => setSheet(null)}
          body={`سيرفض تعهد ${sheet.p.quantity} من ${sheet.p.itemName} وسيبلّغ ${sheet.p.donorName} بذلك، ولن تُحجز أي كمية.`}
          onConfirm={(reason) => void run(
            `/api/donations/pledges/${sheet.p.id}/reject${
              reason ? `?reason=${encodeURIComponent(reason)}` : ""}`,
            jsonInit("PATCH"), "تم رفض التعهد وبلّغنا صاحبه.",
            "ما قدرناش نرفض التعهد، حالته ممكن تكون اتغيرت. حدّث الصفحة.")} />
      )}
      {sheet?.kind === "pledgeCancelAccepted" && (
        <RejectReasonSheet title="إلغاء التعهد المقبول؟" busy={busy}
          error={error} confirmLabel="تأكيد الإلغاء" required
          reasonLabel="سبب الإلغاء"
          reasonHint="سبب الإلغاء إلزامي، وهيتسجل ويوصل للمتبرع مع إشعار الإلغاء."
          onCancel={() => setSheet(null)}
          body={`هيتلغي تعهد ${sheet.p.quantity} من ${sheet.p.itemName} المقبول باسم ${sheet.p.donorName}، والكمية المحجوزة هتتحرر فورًا وترجع مفتوحة لغيره. لو اتسلّم جزء قبل كده، الإلغاء على اللي لسه ما اتسلّمش بس.`}
          onConfirm={(reason) => void run(
            `/api/donations/pledges/${sheet.p.id}/cancel-accepted?reason=${encodeURIComponent(reason)}`,
            jsonInit("PATCH"),
            "تم إلغاء التعهد وتحرير الكمية المحجوزة.",
            "ما قدرناش نلغي التعهد، حالته ممكن تكون اتغيرت. حدّث الصفحة.",
            true)} />
      )}
      {sheet?.kind === "refunded" && (
        <ConfirmSheet title="إغلاق الفائض كمسترد؟" busy={busy} error={error}
          confirmLabel="أيوه، تم الاسترداد" onCancel={() => setSheet(null)}
          onConfirm={() => void run(
            `/api/donations/${sheet.d.id}/surplus/refunded`,
            jsonInit("PATCH"), "اتقفل الفائض كمسترد.",
            "ما قدرناش نقفل الفائض، حالته ممكن تكون اتغيرت. حدّث الصفحة.")}>
          <p style={{ color: "#3E5A60" }}>
            اعمل كده بس بعد ما المبلغ يرجع لصاحبه فعلًا خارج التطبيق.
            هيتقفل الطلب ومش هيدخل أي صندوق.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "details" && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true"
          aria-label="تفاصيل التبرع">
          <div className="sheet sheet-tall">
            <h3 style={{ fontSize: 20, marginBottom: 8 }}>تفاصيل التبرع</h3>
            <p><b>{egp(sheet.d.amount)}</b> · {purposeLabel(sheet.d.purpose)}</p>
            <p className="meta">
              المتبرع: {donorLabel(sheet.d.donorName, sheet.d.isGuest)}
            </p>
            <p className="meta">
              الحالة المرتبطة: {sheet.d.caseTitle
                ?? sheet.d.surplusIntendedCaseTitle ?? "الصندوق العام"}
            </p>
            {transferLabel(sheet.d.transferMethodKind,
              sheet.d.transferMethodNumber,
              sheet.d.transferMethodRecipientName) && (
              <p className="meta">
                طريقة التحويل: {transferLabel(sheet.d.transferMethodKind,
                  sheet.d.transferMethodNumber,
                  sheet.d.transferMethodRecipientName)}
              </p>
            )}
            {sheet.d.referenceCode && (
              <p className="meta">
                كود التتبع: <b>{sheet.d.referenceCode}</b>{" "}
                <button type="button" className="link-button"
                  onClick={() => void navigator.clipboard
                    ?.writeText(sheet.d.referenceCode ?? "")}>
                  انسخ كود التتبع
                </button>
              </p>
            )}
            {suspensionText(sheet.d) && (
              <p className="meta">
                {suspensionText(sheet.d)}
                {sheet.d.suspensionReason
                  ? ` الناقص: ${sheet.d.suspensionReason}` : ""}
              </p>
            )}
            {sheet.d.needsHakimSettlement && (
              <p className="meta">
                صاحب الطلب حذف حسابه وإيصاله اتمسح، واحسمه بنفسك
                تأكيد أو رفض بسبب.
              </p>
            )}
            <div style={{ marginTop: 12 }}>
              <ReceiptViewer url={sheet.d.receiptUrl}
                contentType={sheet.d.receiptContentType} />
            </div>
            <div className="step-nav">
              <button className="btn btn-ghost" disabled={busy}
                onClick={() => setSheet(null)}>إغلاق</button>
              {sheet.d.status === "Pending" && !sheet.d.isSurplus && (
                <>
                  <button className="btn btn-danger" disabled={busy}
                    onClick={() => openSheet(
                      { kind: "adminReject", d: sheet.d })}>
                    رفض التبرع
                  </button>
                  {!sheet.d.isSuspended && (
                    <button className="btn btn-ghost" disabled={busy}
                      onClick={() => openSheet(
                        { kind: "suspend", d: sheet.d })}>
                      تعليق لاستكمال المرفقات
                    </button>
                  )}
                  {sheet.d.isSuspended && sheet.d.isSuspensionOverdue && (
                    <button className="btn btn-ghost" disabled={busy}
                      onClick={() => openSheet(
                        { kind: "extend", d: sheet.d })}>
                      تمديد ٧٢ ساعة
                    </button>
                  )}
                  <button className="btn btn-primary" disabled={busy}
                    onClick={() => openSheet(
                      { kind: "adminAccept", d: sheet.d })}>
                    قبول التبرع
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// تبرعات حالة بعينها وتسليم بنودها من تفاصيلها عند الحكيم:
// قرارات بتأكيد وتحديث فوري (قرار محمود)، عكس التطبيق.
export function HakimCaseDonations({ caseId, items, onChanged }: {
  caseId: string;
  items?: CaseItem[];
  onChanged: () => void;
}) {
  const { subscribe } = useRealtime();
  const [pending, setPending] = useState<PendingDonation[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [deliverItem, setDeliverItem] = useState<CaseItem | null>(null);
  const submitting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const all = await fetchPendingDonations();
      setPending(all.filter((d) => d.caseId === caseId && !d.isSurplus));
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, [caseId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => subscribe((e) => {
    if (e.eventType !== RECONNECTED_EVENT && e.caseId !== caseId) return;
    if (e.eventType !== RECONNECTED_EVENT
        && !DONATION_PLEDGE_EVENTS.has(e.eventType)) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(true), 600);
  }), [subscribe, load, caseId]);

  async function run(path: string, success: string, fallback: string) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const r = await hakimAction(path, jsonInit("PATCH"), fallback);
      if (r.ok) {
        setDone(success); setSheet(null);
        await load(true); onChanged();
      } else setError(r.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  // تأكيد التسليم بيظهر بس لو فيه كمية محجوزة بتعهدات مقبولة ولسه ما
  // اتسلّمتش. pledgedAmount من الباك إند مقبول بس (المعلّق ما بيحجزش)،
  // فالمحجوز = pledgedAmount ناقص اللي اتسلّم، والمعلّق عمره ما
  // بيفتح التأكيد ولا بيتحسب قبول ضمني.
  const deliverable = (items ?? []).filter((i) =>
    i.id && reservedQuantity(i) > 0);

  if (state === "loading") return null;
  return (
    <div className="panel wide" style={{ margin: "16px 0" }}>
      <h3 style={{ fontSize: 20 }}>تأكيد التبرعات قيد المراجعة</h3>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !sheet && <div className="notice err" role="alert">{error}</div>}
      {state === "error" && (
        <>
          <div className="notice err">
            تعذّر تحميل تبرعات الحالة المعلقة حاليا.
          </div>
          <button className="btn btn-ghost" onClick={() => void load()}>
            حاول مرة أخرى
          </button>
        </>
      )}
      {state === "ok" && pending.length === 0 && deliverable.length === 0 && (
        <p className="meta">مفيش تبرعات معلقة على الحالة دي دلوقتي.</p>
      )}
      {pending.map((d) => (
        <PendingCard key={d.id} d={d} busy={busy}
          onSheet={(s) => { setError(null); setSheet(s); }} />
      ))}
      {deliverable.map((item) => {
        const delivered = deliveredQuantity(item);
        const reserved = reservedQuantity(item);
        const shares = progressShares(
          delivered, reserved, item.targetAmount ?? 0);
        return (
        <div className="my-case" key={item.id}>
          <h3 style={{ fontSize: 18 }}>{item.name}</h3>
          <p className="meta">
            المطلوب {item.targetAmount ?? 0}
            {" · "}اتسلّم {delivered}
            {" · "}محجوز جاهز للتسليم {reserved}
            {" · "}المتبقي {remainingQuantity(item)}
          </p>
          <TwoToneProgress confirmedPct={shares.confirmedPct}
            pledgedPct={shares.reservedPct} />
          <div className="hakim-actions">
            <button className="btn btn-primary" disabled={busy}
              onClick={() => { setError(null); setDeliverItem(item); }}>
              تأكيد التسليم
            </button>
          </div>
        </div>
        );
      })}

      {sheet?.kind === "accept" && (
        <ConfirmSheet title="قبول التبرع؟" busy={busy} error={error}
          confirmLabel="قبول التبرع" onCancel={() => setSheet(null)}
          onConfirm={() => void run(`/api/donations/${sheet.d.id}/verify`,
            "تم تأكيد التبرع وبلّغنا المتبرع.",
            "ما قدرناش نأكد التبرع، حالته ممكن تكون اتغيرت.")}>
          <p style={{ color: "#3E5A60" }}>
            سيعتمد تبرع {egp(sheet.d.amount)} ويضاف إلى إجمالي الحالة،
            وسيبلّغ المتبرع بالقبول.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "reject" && (
        <RejectReasonSheet title="رفض التبرع؟" busy={busy} error={error}
          confirmLabel="تأكيد الرفض" required onCancel={() => setSheet(null)}
          body={`سيرفض تبرع ${egp(sheet.d.amount)} وسيبلّغ صاحبه بذلك، ولن يحتسب المبلغ في أي إجمالي.`}
          onConfirm={(reason) => void run(
            `/api/donations/${sheet.d.id}/reject${
              reason ? `?reason=${encodeURIComponent(reason)}` : ""}`,
            "تم رفض التبرع وبلّغنا صاحبه.",
            "ما قدرناش نرفض التبرع، حالته ممكن تكون اتغيرت.")} />
      )}
      {sheet?.kind === "suspend" && (
        <SuspendSheet d={sheet.d} busy={busy} error={error}
          onCancel={() => setSheet(null)}
          onConfirm={(reason) => void run(
            `/api/donations/${sheet.d.id}/suspend?reason=${encodeURIComponent(reason)}`,
            "اتعلقت عملية الدفع وبلّغنا المتبرع بالناقص، والمبلغ محجوز.",
            "ما قدرناش نعلّق عملية الدفع، حالتها ممكن تكون اتغيرت.")} />
      )}
      {sheet?.kind === "extend" && (
        <ConfirmSheet title="تمديد المهلة؟" busy={busy} error={error}
          confirmLabel="تمديد ٧٢ ساعة" onCancel={() => setSheet(null)}
          onConfirm={() => void run(`/api/donations/${sheet.d.id}/extend`,
            "اتمددت المهلة ٧٢ ساعة من دلوقتي.",
            "ما قدرناش نمدد المهلة، حدّث الصفحة وجرّب تاني.")}>
          <p style={{ color: "#3E5A60" }}>
            المهلة هتتمد ٧٢ ساعة ثابتة من لحظة التمديد، والتذكيرات
            هتتصفر، وتقدر تمدد تاني لو احتجت. مفيش إدخال ساعات.
          </p>
        </ConfirmSheet>
      )}
      {deliverItem && (
        <DeliverSheet item={deliverItem}
          onCancel={() => setDeliverItem(null)}
          onDone={() => {
            setDeliverItem(null);
            setDone("تم تأكيد التسليم وتسجيله باسمك.");
            onChanged();
          }} />
      )}
    </div>
  );
}

function DeliverSheet({ item, onCancel, onDone }: {
  item: CaseItem; onCancel: () => void; onDone: () => void;
}) {
  // الجاهز للتسليم هو المحجوز المقبول غير المسلّم بس، لا المعلّق.
  const ready = reservedQuantity(item);
  const [quantity, setQuantity] = useState(Math.min(1, ready));
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  async function submit() {
    if (submitting.current) return;
    if (!photo) { setError("صورة إثبات التسليم مطلوبة."); return; }
    if (quantity < 1 || quantity > ready) {
      setError("الكمية لازم تكون بين ١ والجاهز للتسليم."); return;
    }
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const pos = await new Promise<{ lat: number; lon: number } | null>(
        (resolve) => {
          if (!navigator.geolocation) { resolve(null); return; }
          navigator.geolocation.getCurrentPosition(
            (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
            () => resolve(null),
            { timeout: 8000, maximumAge: 60000 });
        });
      const body = new FormData();
      body.set("deliveredQuantity", String(quantity));
      // الموقع بيتسجل إن كان متاحًا وغيابه لا يمنع التأكيد (نص التطبيق)
      body.set("latitude", String(pos?.lat ?? 0));
      body.set("longitude", String(pos?.lon ?? 0));
      body.set("deliveryPhoto", photo);
      const res = await apiFetch(
        `/api/donations/${item.id}/confirm-delivery`,
        { method: "PATCH", body });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.isSuccess !== false) onDone();
      else setError(apiErrorMessage(data,
        "ما قدرناش نأكد التسليم، راجع الصورة والكمية وجرّب تاني."));
    } catch { setError("الاتصال قطع. جرّب تاني."); }
    finally { submitting.current = false; setBusy(false); }
  }

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true"
      aria-label="تأكيد استلام وتوصيل بند">
      <div className="sheet sheet-tall">
        <h3 style={{ fontSize: 20, marginBottom: 8 }}>
          تأكيد استلام وتوصيل بند
        </h3>
        {error && <div className="notice err" role="alert">{error}</div>}
        <p style={{ color: "#3E5A60" }}>
          كم وحدة تم تسليمها فعلياً للمستفيد من عنصر ({item.name})؟
        </p>
        <p className="meta">
          إجمالي المتعهد به الجاهز للتسليم: {ready} وحدات
        </p>
        <div className="qty-counter">
          <button type="button" className="btn btn-ghost" disabled={busy}
            aria-label="إنقاص الكمية"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}>−</button>
          <b>{quantity}</b>
          <button type="button" className="btn btn-ghost" disabled={busy}
            aria-label="زيادة الكمية"
            onClick={() => setQuantity((q) => Math.min(ready, q + 1))}>+</button>
        </div>
        <div className="field">
          <label htmlFor="delivery-photo">إضافة صور المعاينة</label>
          <input id="delivery-photo" type="file" accept="image/*"
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          <p className="field-hint">
            صورة إثبات التسليم مطلوبة، بلا وشوش وبلا كشف هوية الأسرة.
            يسجّل الموقع مع الصورة إن كان متاحا، وغيابه لا يمنع التأكيد.
          </p>
        </div>
        <p className="meta">التأكيد نهائي ويسجّل باسمك</p>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy}
            onClick={onCancel}>إلغاء</button>
          <button className="btn btn-primary" disabled={busy}
            onClick={() => void submit()}>
            {busy ? "استنى…" : "تأكيد"}
          </button>
        </div>
      </div>
    </div>
  );
}

// محورا التبرعات والتعهدات جوه صفحة المراجعة نفسها (تحسين فلاتر،
// قرار محمود 2026-12-19): المنتظر مراجعة بس، بنفس الكروت والشيتات
// والقرارات، مش روابط للصفحات الكاملة.
export function HakimPendingReview({ axis, onChanged }: {
  axis: "donations" | "pledges";
  onChanged?: () => void;
}) {
  const { subscribe, clearHakimQueueCount } = useRealtime();
  useEffect(() => { clearHakimQueueCount(); }, [clearHakimQueueCount]);
  const [pending, setPending] = useState<PendingDonation[]>([]);
  const [pledges, setPledges] = useState<PendingPledge[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submitting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const [d, p] = await Promise.all([
        fetchPendingDonations(), fetchPendingPledges()]);
      setPending(d); setPledges(p); setState("ok");
    } catch { if (!silent) setState("error"); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => subscribe((e) => {
    if (e.eventType !== RECONNECTED_EVENT
        && !DONATION_PLEDGE_EVENTS.has(e.eventType)) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void load(true);
      onChanged?.();
    }, 600);
  }), [subscribe, load, onChanged]);

  async function run(path: string, init: RequestInit,
                     success: string, fallback: string) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const r = await hakimAction(path, init, fallback);
      if (r.ok) {
        setDone(success); setSheet(null);
        await load(true);
        onChanged?.();
      } else setError(r.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  const regular = pending.filter((d) => !d.isSurplus);
  const surplus = pending.filter((d) => d.isSurplus);
  const openSheet = (s: Sheet) => { setError(null); setSheet(s); };

  return (
    <>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !sheet && <div className="notice err" role="alert">{error}</div>}
      {state === "loading" && <div className="panel">بنحمّل…</div>}
      {state === "error" && (
        <div className="panel">
          <div className="notice err">
            تعذّر التحميل حاليا. دي مش معناها إن مفيش حاجة مستنية.
          </div>
          <button className="btn btn-primary" style={{ width: "100%" }}
            onClick={() => void load()}>حاول مرة أخرى</button>
        </div>
      )}

      {state === "ok" && axis === "donations" && (
        <>
          <p className="section-sub">
            {regular.length} من التحويلات بانتظار التأكيد لإغلاق الحالات
          </p>
          <div className="notice info">
            الإيصال إجباري من الأول، ومفيش مهلة على المتبرع ولا انتهاء
            تلقائي لأي طلب. لو المرفقات ناقصة علّق العملية والمبلغ
            يفضل محجوز لحد ما يكملها أو تحسمها.
          </div>
          {regular.length === 0 && (
            <div className="panel" style={{ textAlign: "center" }}>
              <div className="identity-icon ok" aria-hidden="true">✓</div>
              <h3 style={{ fontSize: 20 }}>لا توجد تبرعات بانتظار المراجعة</h3>
              <p style={{ color: "#3E5A60", marginTop: 6 }}>
                تمت مراجعة جميع التبرعات. سيظهر هنا أي تبرع جديد فور وصوله.
              </p>
            </div>
          )}
          {regular.map((d) => (
            <PendingCard key={d.id} d={d} busy={busy} onSheet={openSheet} />
          ))}
          {surplus.length > 0 && (
            <>
              <h3 style={{ fontSize: 20, marginTop: 22 }}>الفائض</h3>
              <p className="section-sub">
                الفائض مال اتحوّل فعلًا ومستني اختيار صاحبه. لن يتم
                توجيه مبلغه دون اختياره، ومفيش مهلة لحسمه.
              </p>
              {surplus.map((d) => (
                <PendingCard key={d.id} d={d} busy={busy}
                  onSheet={openSheet} />
              ))}
            </>
          )}
        </>
      )}

      {state === "ok" && axis === "pledges" && (
        <>
          <p className="section-sub">
            تعهدات عينية بانتظار قرارك، ومفيش إلغاء تلقائي لها،
            والكمية لا تُحجز إلا بالقبول.
          </p>
          {pledges.length === 0 && (
            <div className="panel" style={{ textAlign: "center" }}>
              <div className="identity-icon ok" aria-hidden="true">✓</div>
              <h3 style={{ fontSize: 20 }}>لا توجد تعهدات بانتظار المراجعة</h3>
              <p style={{ color: "#3E5A60", marginTop: 6 }}>
                سيظهر هنا أي تعهد عيني جديد فور وصوله.
              </p>
            </div>
          )}
          {pledges.map((p) => (
            <div className="my-case" key={p.id}>
              <div className="badges">
                <span className="badge">{p.condition === "Used" ? "مستعمل" : "جديد"}</span>
                {p.isAnonymous && <span className="badge">مجهول للعامة</span>}
              </div>
              <h3 style={{ marginTop: 8 }}>{p.itemName}</h3>
              <p className="meta">{p.caseTitle}</p>
              <p className="meta">
                الكمية المتعهد بها: {p.quantity}
                {p.itemRemainingAmount != null
                  ? ` · المتبقي على البند: ${p.itemRemainingAmount}` : ""}
              </p>
              <p className="meta">المتبرع: {p.donorName}</p>
              {p.evidencePhotoUrl && (
                <div style={{ marginTop: 10 }}>
                  <ProtectedImage url={p.evidencePhotoUrl}
                    alt="صورة إثبات التعهد" className="proof-img" />
                </div>
              )}
              <div className="hakim-actions">
                <button className="btn btn-primary" disabled={busy}
                  onClick={() => openSheet({ kind: "pledgeAccept", p: { ...p, status: "Pending" } })}>
                  قبول التعهد
                </button>
                <button className="btn btn-danger" disabled={busy}
                  onClick={() => openSheet({ kind: "pledgeReject", p: { ...p, status: "Pending" } })}>
                  رفض التعهد
                </button>
              </div>
            </div>
          ))}
        </>
      )}

      {sheet?.kind === "accept" && (
        <ConfirmSheet title="قبول التبرع؟" busy={busy} error={error}
          confirmLabel="قبول التبرع" onCancel={() => setSheet(null)}
          onConfirm={() => void run(`/api/donations/${sheet.d.id}/verify`,
            jsonInit("PATCH"), "تم تأكيد التبرع وبلّغنا المتبرع.",
            "ما قدرناش نأكد التبرع، حالته ممكن تكون اتغيرت. حدّث الصفحة.")}>
          <p style={{ color: "#3E5A60" }}>
            سيعتمد تبرع {egp(sheet.d.amount)} من{" "}
            {donorLabel(sheet.d.donorName, sheet.d.isGuestDonation)} ويضاف
            إلى إجمالي الحالة أو الصندوق، وسيبلّغ المتبرع بالقبول.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "reject" && (
        <RejectReasonSheet title="رفض التبرع؟" busy={busy} error={error}
          confirmLabel="تأكيد الرفض" required onCancel={() => setSheet(null)}
          body={`سيرفض تبرع ${egp(sheet.d.amount)} من ${donorLabel(sheet.d.donorName, sheet.d.isGuestDonation)} وسيبلّغ بذلك، ولن يحتسب المبلغ في أي إجمالي.`}
          onConfirm={(reason) => void run(
            `/api/donations/${sheet.d.id}/reject${
              reason ? `?reason=${encodeURIComponent(reason)}` : ""}`,
            jsonInit("PATCH"), "تم رفض التبرع وبلّغنا صاحبه.",
            "ما قدرناش نرفض التبرع، حالته ممكن تكون اتغيرت. حدّث الصفحة.")} />
      )}
      {sheet?.kind === "suspend" && (
        <SuspendSheet d={sheet.d} busy={busy} error={error}
          onCancel={() => setSheet(null)}
          onConfirm={(reason) => void run(
            `/api/donations/${sheet.d.id}/suspend?reason=${encodeURIComponent(reason)}`,
            jsonInit("PATCH"),
            "اتعلقت عملية الدفع وبلّغنا المتبرع بالناقص، والمبلغ محجوز.",
            "ما قدرناش نعلّق عملية الدفع، حالتها ممكن تكون اتغيرت. حدّث الصفحة.")} />
      )}
      {sheet?.kind === "extend" && (
        <ConfirmSheet title="تمديد المهلة؟" busy={busy} error={error}
          confirmLabel="تمديد ٧٢ ساعة" onCancel={() => setSheet(null)}
          onConfirm={() => void run(`/api/donations/${sheet.d.id}/extend`,
            jsonInit("PATCH"), "اتمددت المهلة ٧٢ ساعة من دلوقتي.",
            "ما قدرناش نمدد المهلة، حدّث الصفحة وجرّب تاني.")}>
          <p style={{ color: "#3E5A60" }}>
            المهلة هتتمد ٧٢ ساعة ثابتة من لحظة التمديد، والتذكيرات
            هتتصفر، وتقدر تمدد تاني لو احتجت. مفيش إدخال ساعات.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "pledgeAccept" && (
        <ConfirmSheet title="قبول التعهد؟" busy={busy} error={error}
          confirmLabel="قبول التعهد" onCancel={() => setSheet(null)}
          onConfirm={() => void run(
            `/api/donations/pledges/${sheet.p.id}/accept`,
            jsonInit("PATCH"), "تم قبول التعهد وحجز الكمية.",
            "ما قدرناش نقبل التعهد، حالته ممكن تكون اتغيرت. حدّث الصفحة.")}>
          <p style={{ color: "#3E5A60" }}>
            سيحجز {sheet.p.quantity} من {sheet.p.itemName} في البند باسم{" "}
            {sheet.p.donorName}، وسيبلّغ بالقبول.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "pledgeReject" && (
        <RejectReasonSheet title="رفض التعهد؟" busy={busy} error={error}
          confirmLabel="تأكيد الرفض" onCancel={() => setSheet(null)}
          body={`سيرفض تعهد ${sheet.p.quantity} من ${sheet.p.itemName} وسيبلّغ ${sheet.p.donorName} بذلك، ولن تُحجز أي كمية.`}
          onConfirm={(reason) => void run(
            `/api/donations/pledges/${sheet.p.id}/reject${
              reason ? `?reason=${encodeURIComponent(reason)}` : ""}`,
            jsonInit("PATCH"), "تم رفض التعهد وبلّغنا صاحبه.",
            "ما قدرناش نرفض التعهد، حالته ممكن تكون اتغيرت. حدّث الصفحة.")} />
      )}
      {sheet?.kind === "refunded" && (
        <ConfirmSheet title="إغلاق الفائض كمسترد؟" busy={busy} error={error}
          confirmLabel="أيوه، تم الاسترداد" onCancel={() => setSheet(null)}
          onConfirm={() => void run(
            `/api/donations/${sheet.d.id}/surplus/refunded`,
            jsonInit("PATCH"), "اتقفل الفائض كمسترد.",
            "ما قدرناش نقفل الفائض، حالته ممكن تكون اتغيرت. حدّث الصفحة.")}>
          <p style={{ color: "#3E5A60" }}>
            اعمل كده بس بعد ما المبلغ يرجع لصاحبه فعلًا خارج التطبيق.
            هيتقفل الطلب ومش هيدخل أي صندوق.
          </p>
        </ConfirmSheet>
      )}
    </>
  );
}
