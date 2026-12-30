"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/client";
import { useAuth } from "@/lib/auth";
import { egp } from "@/lib/format";
import { arabicDate } from "@/lib/account";
import { useDebouncedRefresh } from "@/lib/realtime";
import { DONATION_PLEDGE_EVENTS } from "@/lib/realtime-logic";
import { DONATION_STATUS_LABEL, PURPOSE_LABEL, type MyPledge } from "@/lib/types";
import MyPledges from "./my-pledges";
import ReceiptUpload from "./receipt-upload";
import MyCases from "./my-cases";

// MyDonationSummaryDto {purposes[],grandTotal(مؤكد بس),pendingCount}
// DonationHistoryDto[] {id,type,amount,status,date,caseTitle,itemName,purpose}
// MyPledgeDto[] {id,caseId,caseTitle,itemName,quantity,amount,status,createdAt}
// الضيف: GuestDonationHistoryDto من /guest-mine بهيدر X-Device-Id
type Summary = {
  purposes?: { purpose: string; count: number; total: number; pendingCount: number; pendingTotal: number }[];
  grandTotal?: number; donationsCount?: number; pendingCount?: number;
};
type HistoryItem = {
  id: string; type?: string; amount?: number | null; status: string;
  date?: string; createdAt?: string; caseTitle?: string | null;
  itemName?: string | null; purpose?: string | null; referenceCode?: string | null;
  caseId?: string | null; receiptUrl?: string | null;
  deliveryPhotoUrl?: string | null;
  isSuspended?: boolean; suspensionReason?: string | null;
  completionDeadlineUtc?: string | null; isSuspensionOverdue?: boolean;
  attachmentsCompletedAtUtc?: string | null;
};

const rowStyle = {
  display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap",
  padding: "12px 0", borderBottom: "1px solid #E6EFEF",
} as const;

type MyFilter = "all" | "confirmed" | "pending" | "inkind";
const MY_FILTERS: [MyFilter, string][] = [
  ["all", "الكل"], ["confirmed", "مؤكدة"],
  ["pending", "مستنية تأكيد"], ["inkind", "عيني"],
];
const MY_PAGE_SIZE = 10;

export default function MyFlow() {
  const { status: authStatus, user: authUser } = useAuth();
  const registrationPending = authStatus === "authenticated"
    && authUser?.registrationStatus === "PendingApproval";
  const [tab, setTab] = useState<"donations" | "requests">("donations");
  // بانر الرئيسية بيفتح «أثري» على العملية نفسها: /my?donation=<id>
  const [targetDonationId, setTargetDonationId] = useState<string | null>(null);
  const targetHandled = useRef<string | null>(null);
  const targetScrolled = useRef<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "requests") setTab("requests");
    setTargetDonationId(params.get("donation"));
  }, []);
  const chooseTab = (t: "donations" | "requests") => {
    setTab(t);
    window.history.replaceState(null, "", t === "requests" ? "/my?tab=requests" : "/my");
  };
  const tabs = (
    <div className="my-tabs" role="tablist" aria-label="أثري">
      <button type="button" role="tab" aria-selected={tab === "donations"}
        className={tab === "donations" ? "sel" : ""} onClick={() => chooseTab("donations")}>
        تبرعاتي
      </button>
      <button type="button" role="tab" aria-selected={tab === "requests"}
        className={tab === "requests" ? "sel" : ""} onClick={() => chooseTab("requests")}>
        طلباتي
      </button>
    </div>
  );
  const [state, setState] = useState<"loading" | "guest" | "ready" | "error">("loading");
  const [partial, setPartial] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [pledges, setPledges] = useState<MyPledge[]>([]);
  const [guestTotal, setGuestTotal] = useState<number | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<MyFilter>("all");
  const [page, setPage] = useState(1);
  const [openReceiptId, setOpenReceiptId] = useState<string | null>(null);

  // silent: إعادة جلب من غير وميض تحميل، وفشلها يسيب اللي معروض
  // زي ما هو بدل ما يبدله بخطأ أو فراغ.
  const load = useCallback(async (
    isCancelled: () => boolean, silent = false,
  ) => {
    if (!silent) { setState("loading"); setPartial(false); }
    try {
      if (authStatus === "guest") {
        const res = await apiFetch("/api/donations/guest-mine");
        const body = await res.json().catch(() => ({}));
        if (isCancelled()) return;
        const data = body?.data;
        // فشل التحميل مش فراغ: ما نقولش «لسه ما ساهمتش» ولا نطلب دخول
        if (!res.ok || body?.isSuccess === false || !data || !Array.isArray(data.donations)) {
          if (!silent) setState("error");
          return;
        }
        setSummary(null); setPledges([]);
        setGuestTotal(typeof data.totalAmount === "number" ? data.totalAmount : null);
        setHistory(data.donations);
        setState("ready");
        return;
      }
      const [s, h, p] = await Promise.all([
        apiFetch("/api/donations/my-summary-by-purpose"),
        apiFetch("/api/donations/my-history"),
        apiFetch("/api/donations/my-pledges"),
      ]);
      if (isCancelled()) return;
      if (s.status === 401 && h.status === 401) {
        if (!silent) setState("guest");
        return;
      }
      const [sb, hb, pb] = await Promise.all([
        s.json().catch(() => ({})), h.json().catch(() => ({})), p.json().catch(() => ({})),
      ]);
      if (isCancelled()) return;
      const summaryOk = s.ok && sb?.isSuccess !== false && sb?.data && typeof sb.data === "object";
      const historyOk = h.ok && hb?.isSuccess !== false && Array.isArray(hb?.data);
      const pledgesOk = p.ok && pb?.isSuccess !== false && Array.isArray(pb?.data);
      if (!summaryOk && !historyOk && !pledgesOk) {
        if (!silent) setState("error");
        return;
      }
      // فشل جزئي بيبان كتحذير، واللي اتحمّل بيظهر زي ما هو؛
      // وفي الصامت الجزء اللي فشل يفضل بقيمته المعروضة.
      setPartial(!(summaryOk && historyOk && pledgesOk));
      setGuestTotal(null);
      setSummary((prev) => summaryOk ? sb.data : silent ? prev : null);
      setHistory((prev) => historyOk ? hb.data : silent ? prev : []);
      setPledges((prev) => pledgesOk ? pb.data : silent ? prev : []);
      setState("ready");
    } catch { if (!isCancelled() && !silent) setState("error"); }
  }, [authStatus]);

  useEffect(() => {
    if (authStatus === "loading") { setState("loading"); return; }
    let cancelled = false;
    load(() => cancelled);
    return () => { cancelled = true; };
  }, [authStatus, load, reloadTick]);

  // تحديث حي: تعليق أو إعادة رفع أو حسم تبرع/تعهد يعيد الجلب
  // بصمت، فالحالة المعروضة ما تفضلش قديمة لحد ما الصفحة تتفتح تاني.
  const refreshSilent = useCallback(() => {
    if (authStatus !== "loading") void load(() => false, true);
  }, [authStatus, load]);
  useDebouncedRefresh(refreshSilent,
    (e) => DONATION_PLEDGE_EVENTS.has(e.eventType));

  const refreshManual = useCallback(async () => {
    setRefreshing(true);
    try { await load(() => false, true); }
    finally { setRefreshing(false); }
  }, [load]);

  // العملية المطلوبة ممكن تكون في صفحة تانية من السجل: نروح لصفحتها
  // من غير فلتر، ونفتح رفع المرفق لو هي المعلّقة لاستكماله.
  useEffect(() => {
    if (!targetDonationId || state !== "ready"
        || targetHandled.current === targetDonationId) return;
    const idx = history.findIndex((d) => d.id === targetDonationId);
    if (idx < 0) return;
    targetHandled.current = targetDonationId;
    setFilter("all");
    setPage(Math.floor(idx / MY_PAGE_SIZE) + 1);
    const d = history[idx];
    if (authStatus === "authenticated" && d.status === "Pending"
        && d.type !== "InKind" && d.isSuspended)
      setOpenReceiptId(d.id);
  }, [targetDonationId, state, history, authStatus]);
  useEffect(() => {
    if (!targetDonationId
        || targetHandled.current !== targetDonationId
        || targetScrolled.current === targetDonationId) return;
    const el = document.getElementById(`my-op-${targetDonationId}`);
    if (!el) return;
    targetScrolled.current = targetDonationId;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [targetDonationId, state, page, filter, openReceiptId]);

  if (tab === "requests") return <div className="panel wide">{tabs}<MyCases /></div>;
  if (state === "loading") return <div className="panel wide">{tabs}بنحمّل أثرك…</div>;
  if (state === "guest") return (
    <div className="panel wide">{tabs}
      <div style={{ textAlign: "center" }}>
      <p>سجّل دخولك عشان تشوف تبرعاتك وأثرك هنا.</p>
      <p style={{ marginTop: 14 }}><Link className="btn btn-primary" href="/login?returnTo=%2Fmy">سجّل دخول</Link></p>
      </div>
    </div>
  );
  if (state === "error") return (
    <div className="panel wide">{tabs}
      <div className="notice err">
        <b>ما قدرناش نحمّل أثرك دلوقتي.</b> ده مش معناه إن مساهماتك ضاعت، جرّب تاني.
      </div>
      <button className="btn btn-primary" onClick={() => setReloadTick((t) => t + 1)}>حاول تاني</button>
    </div>
  );

  const pendingTotal = (summary?.purposes ?? []).reduce((sum, r) => sum + (r.pendingTotal || 0), 0);
  const guestPending = history
    .filter((d) => d.status === "Pending")
    .reduce((sum, d) => sum + (typeof d.amount === "number" ? d.amount : 0), 0);
  const purposeRows = (summary?.purposes ?? []).filter((r) => r.total > 0 || r.pendingTotal > 0);
  const trulyEmpty = !partial && history.length === 0 && pledges.length === 0
    && (summary?.grandTotal ?? guestTotal ?? 0) === 0 && pendingTotal === 0;
  const filtered = history.filter((d) =>
    filter === "all" ? true
    : filter === "confirmed" ? d.status === "Verified" || d.status === "Delivered"
    : filter === "pending" ? d.status === "Pending"
    : d.type === "InKind");
  const totalPages = Math.max(1, Math.ceil(filtered.length / MY_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * MY_PAGE_SIZE, safePage * MY_PAGE_SIZE);
  const showPledges = filter === "all" || filter === "inkind";

  return (
    <div className="panel wide">
      {tabs}
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <button className="btn btn-ghost" disabled={refreshing}
          onClick={() => void refreshManual()}>
          {refreshing ? "بنحدّث…" : "حدّث"}
        </button>
      </div>
      {registrationPending && (
        <div className="notice warn">
          حسابك بانتظار موافقة الحكيم. تبرعاتك في الفترة دي بتتسجل كضيف،
          وتقدر تتابعها بكود المتابعة من <Link href="/track">تابع تبرعك</Link>.
        </div>
      )}
      {partial && (
        <div className="notice warn">
          <b>جزء من بياناتك ما اتحمّلش.</b> اللي شايفه تحت ممكن يكون ناقص،
          وده مش معناه إن مساهماتك ضاعت.{" "}
          <button className="btn btn-ghost" style={{ padding: "4px 14px" }}
            disabled={refreshing}
            onClick={() => void refreshManual()}>حدّث</button>
        </div>
      )}
      {summary?.grandTotal !== undefined && (
        <div className="stat" style={{ marginBottom: 18 }}>
          <b>{egp(summary.grandTotal + pendingTotal)}</b>
          إجمالي مساهماتك{pendingTotal > 0 ? <>، منها {egp(pendingTotal)} مستنية تأكيد الحكيم</> : " المؤكدة"}
        </div>
      )}
      {guestTotal !== null && (
        <div className="stat" style={{ marginBottom: 18 }}>
          <b>{egp(guestTotal)}</b>
          إجمالي مساهماتك من الجهاز ده
          {guestPending > 0 && <><br />منها {egp(guestPending)} مستنية تأكيد الحكيم</>}
        </div>
      )}
      {purposeRows.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          {purposeRows.map((r) => (
            <div key={r.purpose} style={{ ...rowStyle, padding: "8px 0" }}>
              <span>{PURPOSE_LABEL[r.purpose] ?? r.purpose}</span>
              <b>{egp(r.total)}</b>
              {r.pendingTotal > 0 && <span style={{ color: "#5B6B70" }}>ومستني تأكيد {egp(r.pendingTotal)}</span>}
            </div>
          ))}
        </div>
      )}
      {(history.length > 0 || pledges.length > 0) && (
        <div className="my-filters" role="group" aria-label="فلترة مساهماتك">
          {MY_FILTERS.map(([v, label]) => (
            <button key={v} type="button" aria-pressed={filter === v}
              className={`chip ${filter === v ? "sel" : ""}`}
              onClick={() => { setFilter(v); setPage(1); }}>
              {label}
            </button>
          ))}
        </div>
      )}
      {pageItems.length ? pageItems.map((d) => (
        <div key={d.id} id={`my-op-${d.id}`}
          className={`my-op${d.id === targetDonationId ? " target" : ""}`}>
          <div className="my-op-head">
            <h3>{d.caseTitle ?? d.itemName ?? (d.purpose ? PURPOSE_LABEL[d.purpose] ?? d.purpose : "تبرع")}</h3>
            <span className={`badge ${d.isSuspended ? "wait"
              : d.status === "Delivered" || d.status === "Verified" ? "done"
              : d.status === "Rejected" || d.status === "Cancelled" ? "rejected"
              : "wait"}`}>
              {d.isSuspended ? "معلّقة لاستكمال المرفقات"
                : DONATION_STATUS_LABEL[d.status] ?? d.status}
            </span>
          </div>
          <p className="my-op-meta">
            {typeof d.amount === "number" && <b>{egp(d.amount)}</b>}
            {(d.date ?? d.createdAt) && <> · {arabicDate((d.date ?? d.createdAt) as string)}</>}
            {d.referenceCode && <> · <Link href={`/track?code=${d.referenceCode}`}>{d.referenceCode}</Link></>}
          </p>
          {authStatus === "authenticated" && d.status === "Pending"
            && d.type !== "InKind" && d.isSuspended && (
            <div className="my-op-action">
              <p style={{ color: "#7A5A12", fontWeight: 600, fontSize: 14.5, marginBottom: 8 }}>
                عملية الدفع معلّقة لاستكمال المرفقات، والمبلغ محجوز.
                {d.suspensionReason ? ` الناقص: ${d.suspensionReason}` : ""}
                {d.isSuspensionOverdue
                  ? " عدت مهلة الإكمال (٧٢ ساعة) والطلب رجع للحكيم يحسمه، ومفيش رفض تلقائي."
                  : d.completionDeadlineUtc
                    ? ` كمّل المرفق قبل ${arabicDate(d.completionDeadlineUtc)} (٧٢ ساعة من التعليق)، وهنفكرك قبلها بيوم.`
                    : ""}
              </p>
              {openReceiptId === d.id ? (
                <ReceiptUpload donationId={d.id}
                  label="ارفع المرفق الناقص"
                  successText="اترفع المرفق الجديد ورجع طلب الدفع للحكيم يراجعه."
                  onUploaded={refreshSilent} />
              ) : (
                <button type="button" className="btn btn-ghost"
                  onClick={() => setOpenReceiptId(d.id)}>
                  ارفع المرفق الناقص
                </button>
              )}
            </div>
          )}
          {authStatus === "authenticated" && d.status === "Pending"
            && d.type !== "InKind" && !d.isSuspended && !d.receiptUrl && (
            <div className="my-op-action">
              <p style={{ color: "#3E5A60", fontSize: 14.5, marginBottom: 8 }}>
                الإيصال لسه ما اترفعش. ارفعه عشان الحكيم يقدر يطابق التحويل.
              </p>
              {openReceiptId === d.id ? (
                <ReceiptUpload donationId={d.id}
                  label="ارفع صورة التحويل"
                  onUploaded={refreshSilent} />
              ) : (
                <button type="button" className="btn btn-ghost"
                  onClick={() => setOpenReceiptId(d.id)}>
                  ارفع صورة التحويل
                </button>
              )}
            </div>
          )}
        </div>
      )) : trulyEmpty ? (
        <div>
          <h3>لو لسه ما ساهمتش فعلًا</h3>
          <p>لسه ما ساهمتش، ابدأ بحالة واحدة من الحالات، ومساهمتك هتظهر هنا على طول.</p>
          <p style={{ marginTop: 12 }}><Link className="btn btn-primary" href="/cases">شوف الحالات</Link></p>
          {authStatus === "guest" && (
            <p style={{ marginTop: 12, color: "#5B6B70" }}>
              اتبرعت قبل كده من جهاز تاني أو بحساب؟ <Link href="/login?returnTo=%2Fmy">سجّل دخول</Link> أو تابع بالكود من <Link href="/track">تابع تبرعك</Link>.
            </p>
          )}
        </div>
      ) : (
        <p style={{ color: "#5B6B70", padding: "12px 0" }}>
          مفيش مساهمات في الاختيار ده دلوقتي.
        </p>
      )}
      {totalPages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={safePage <= 1}
            onClick={() => setPage(safePage - 1)}>اللي قبلها</button>
          <span>صفحة {safePage} من {totalPages}</span>
          <button className="btn btn-ghost" disabled={safePage >= totalPages}
            onClick={() => setPage(safePage + 1)}>اللي بعدها</button>
        </div>
      )}
      {showPledges && (
        <MyPledges pledges={pledges} onChanged={refreshSilent} />
      )}
    </div>
  );
}
