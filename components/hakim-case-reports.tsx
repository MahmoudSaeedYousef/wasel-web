"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { arabicDate, normalizePhone } from "@/lib/account";
import {
  CASE_REPORT_STATUS_LABEL, fetchCaseReports, fetchCaseReportsNewCount,
  fetchCaseReportsSetting, setCaseReportsEnabled,
  updateCaseReportStatus,
  type CaseReport, type CaseReportStatus,
} from "@/lib/case-reports";
import { AdminGateNotice, ConfirmSheet, useAdminGate } from "./hakim-admin";
import { useDebouncedRefresh } from "@/lib/realtime";
import { ADMIN_INBOX_EVENTS } from "@/lib/realtime-logic";

// بلاغات «بلّغ عن حالة» عند الحكيم بس (قرار محمود 2026-12-28):
// قائمة أحدث أولًا بفلتر حالة، عدّاد جديد من غير إشعار فوري، تنبيه
// تكرار نفس رقم التواصل، ومفتاح قفل الاستقبال. مفيش تحويل تلقائي
// لحالة — الحكيم يقرر يكلم الأسرة أو يبعت باحث يضيف الحالة الرسمية.

const FILTERS: { value: CaseReportStatus | ""; label: string }[] = [
  { value: "", label: "الكل" },
  { value: "New", label: "جديد" },
  { value: "Contacted", label: "تم التواصل" },
  { value: "Done", label: "خلص" },
];
const STATUSES = Object.keys(
  CASE_REPORT_STATUS_LABEL) as CaseReportStatus[];

function statusBadge(status: string) {
  if (status === "New") return <span className="badge wait">جديد</span>;
  if (status === "Contacted") return <span className="badge review">تم التواصل</span>;
  if (status === "Done") return <span className="badge done">خلص</span>;
  return <span className="badge">{status}</span>;
}

export function HakimCaseReportsFlow() {
  const { allowed } = useAdminGate();
  const [filter, setFilter] = useState<CaseReportStatus | "">("");
  const [items, setItems] = useState<CaseReport[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [newCount, setNewCount] = useState<number | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyStatus, setBusyStatus] = useState<CaseReportStatus | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submitting = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const [list, count, setting] = await Promise.all([
        fetchCaseReports(filter || undefined),
        fetchCaseReportsNewCount(),
        fetchCaseReportsSetting().catch(() => null),
      ]);
      setItems(list);
      setNewCount(count);
      setEnabled(setting);
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, [filter]);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  // بلاغ جديد مالوش حدث باك إند لسه (مسجل ناقص، والعدّاد من غير
  // إشعار فوري بقرار محمود): الرجوع للتبويب وإعادة الاتصال وزر
  // «حدّث» بيجددوا بصمت، والسماع جاهز لما الحدث يتبعت.
  useEffect(() => {
    if (!allowed) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [allowed, load]);
  useDebouncedRefresh(() => { if (allowed) void load(true); }, (e) =>
    ADMIN_INBOX_EVENTS.has(e.eventType));

  async function changeStatus(report: CaseReport, status: CaseReportStatus) {
    if (submitting.current || report.status === status) return;
    submitting.current = true;
    setBusyId(report.id); setBusyStatus(status); setError(null); setDone(null);
    try {
      const res = await updateCaseReportStatus(report.id, status);
      if (res.ok) {
        setDone(`بلاغ ${report.familyName} بقى «${CASE_REPORT_STATUS_LABEL[status]}».`);
        await load(true);
      } else setError(res.message);
    } finally { submitting.current = false; setBusyId(null); setBusyStatus(null); }
  }

  async function toggleEnabled(next: boolean) {
    if (submitting.current) return;
    submitting.current = true;
    setToggleBusy(true); setError(null); setDone(null);
    try {
      const res = await setCaseReportsEnabled(next);
      if (res.ok) {
        setEnabled(res.enabled ?? next);
        setConfirmOff(false);
        setDone(next
          ? "استقبال البلاغات اتفتح، والمدخل ظهر في صفحة الحالات."
          : "استقبال البلاغات اتقفل، والمدخل اختفى من صفحة الحالات.");
      } else setError(res.message);
    } finally { submitting.current = false; setToggleBusy(false); }
  }

  if (!allowed)
    return <AdminGateNotice returnTo="/hakim/admin/case-reports" />;

  return (
    <div className="account-wrap">
      <p><Link href="/account">‹ حسابي</Link></p>
      <h2 style={{ fontSize: 28 }}>بلاغات الحالات</h2>
      <p className="section-sub">
        أسر الناس بلّغت عنها من صفحة الحالات.
        {newCount !== null && newCount > 0
          && ` عندك ${newCount} ${newCount === 1 ? "بلاغ جديد" : "بلاغات جديدة"}.`}
        {" "}البلاغ مش حالة منشورة — انت اللي تقرر تكلم الأسرة أو تبعت
        باحث يضيف الحالة الرسمية.
      </p>
      <p style={{ marginBottom: 12 }}>
        <button type="button" className="btn btn-ghost"
          onClick={() => void load(true)}>حدّث</button>
      </p>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !confirmOff && <div className="notice err" role="alert">{error}</div>}

      <div className="panel" style={{ margin: "0 0 16px", padding: 18 }}>
        <div className="admin-switch-row">
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>استقبال البلاغات</b>
            <small>
              {enabled === null
                ? "مش عارفين حالة المفتاح دلوقتي، حدّث الصفحة."
                : enabled
                  ? "مفتوح: الناس تقدر تبلّغ من صفحة الحالات."
                  : "مقفول: المدخل مختفي ومفيش بلاغات جديدة بتوصل."}
            </small>
          </span>
          <button type="button" role="switch" aria-checked={!!enabled}
            aria-label="استقبال البلاغات"
            className={`switch ${enabled ? "on" : ""}`}
            disabled={toggleBusy || enabled === null}
            onClick={() => enabled ? setConfirmOff(true) : void toggleEnabled(true)}>
            <span />
          </button>
        </div>
      </div>

      <div className="chips" role="group" aria-label="فلتر حالة البلاغ"
        style={{ marginBottom: 16 }}>
        {FILTERS.map((f) => (
          <button key={f.value || "all"} type="button"
            className={`chip ${filter === f.value ? "sel" : ""}`}
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}>
            {f.label}
            {f.value === "New" && newCount !== null && newCount > 0
              ? ` (${newCount})` : ""}
          </button>
        ))}
      </div>

      {state === "loading" && <div className="panel">بنحمّل البلاغات…</div>}
      {state === "error" && (
        <div className="panel">
          <div className="notice err">
            تعذّر تحميل البلاغات دلوقتي. دي مش معناها إن مفيش بلاغات.
          </div>
          <button className="btn btn-primary" style={{ width: "100%" }}
            onClick={() => void load()}>حاول تاني</button>
        </div>
      )}
      {state === "ok" && items.length === 0 && (
        <div className="panel" style={{ textAlign: "center" }}>
          <div className="identity-icon ok" aria-hidden="true">✓</div>
          <h3 style={{ fontSize: 20 }}>
            {filter
              ? `مفيش بلاغات «${CASE_REPORT_STATUS_LABEL[filter]}»`
              : "مفيش بلاغات لسه"}
          </h3>
          <p style={{ color: "#3E5A60", marginTop: 6 }}>
            أي بلاغ جديد هيظهر هنا أول ما حد يبلّغ من صفحة الحالات.
          </p>
        </div>
      )}
      {state === "ok" && items.map((r) => {
        const phone = normalizePhone(r.contactPhone);
        return (
          <div className="my-case" key={r.id}>
            <div className="badges">
              {statusBadge(r.status)}
              {r.isPossibleDuplicate && (
                <span className="badge urgent">
                  ⚠ ممكن يكون مكرر — نفس رقم التواصل اتبلّغ بيه قبل كده
                </span>
              )}
            </div>
            <h3 style={{ marginTop: 8 }}>{r.familyName}</h3>
            <p className="meta">
              {r.area}
              {r.createdAt ? ` · بلاغ ${arabicDate(r.createdAt)}` : ""}
            </p>
            <p style={{ marginTop: 8, color: "#3E5A60" }}>{r.needSummary}</p>
            <div style={{
              display: "flex", alignItems: "center", gap: 10,
              flexWrap: "wrap", marginTop: 12,
            }}>
              <a className="btn btn-ghost" href={`tel:${phone}`} dir="ltr"
                style={{ padding: "9px 18px" }}>
                {phone}
              </a>
              <button type="button" className="btn btn-ghost"
                style={{ padding: "9px 18px" }}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(phone);
                    setCopiedId(r.id);
                  } catch { setCopiedId(null); }
                }}>
                {copiedId === r.id ? "اتنسخ ✓" : "انسخ الرقم"}
              </button>
            </div>
            <div className="chips" role="group"
              aria-label={`حالة بلاغ ${r.familyName}`}
              style={{ marginTop: 12 }}>
              {STATUSES.map((s) => (
                <button key={s} type="button"
                  className={`chip ${r.status === s ? "sel" : ""}`}
                  aria-pressed={r.status === s}
                  disabled={busyId !== null || r.status === s}
                  style={{ padding: "6px 16px", fontSize: 14.5 }}
                  onClick={() => void changeStatus(r, s)}>
                  {busyId === r.id && busyStatus === s
                    ? "استنى…" : CASE_REPORT_STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      {confirmOff && (
        <ConfirmSheet title="قفل استقبال البلاغات؟" busy={toggleBusy}
          error={error} confirmLabel="أيوه، اقفل الاستقبال"
          onCancel={() => setConfirmOff(false)}
          onConfirm={() => void toggleEnabled(false)}>
          <p>
            مدخل «بلّغ عنها» هيختفي من صفحة الحالات ومش هتوصل بلاغات
            جديدة لحد ما تفتحه تاني. البلاغات اللي وصلت هتفضل زي ما هي.
          </p>
        </ConfirmSheet>
      )}
    </div>
  );
}
