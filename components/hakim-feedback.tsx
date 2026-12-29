"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { arabicDate, normalizePhone } from "@/lib/account";
import {
  FEEDBACK_STATUSES, FEEDBACK_TYPES, feedbackStatusLabel,
  feedbackTypeLabel, fetchAdminFeedback, fetchFeedbackEnabledSetting,
  fetchFeedbackNewCount, setFeedbackEnabledCache,
  setFeedbackEnabledSetting, setFeedbackStatus,
  type FeedbackMessage, type FeedbackStatus,
} from "@/lib/feedback";
import { AdminGateNotice, ConfirmSheet, useAdminGate } from "./hakim-admin";
import { useDebouncedRefresh } from "@/lib/realtime";
import { ADMIN_INBOX_EVENTS } from "@/lib/realtime-logic";

// «شكاوى واقتراحات» عند الحكيم بس (قرار محمود 2026-12-28): قائمة
// أحدث أولًا بفلتر حالة ونوع، وعدّاد جديد من غير إشعار فوري،
// ومفتاح قفل/فتح الاستقبال. مفيش رد من هنا ولا محادثة مع المرسل.

function dateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const time = new Intl.DateTimeFormat("ar-EG",
    { hour: "numeric", minute: "2-digit" }).format(d);
  return `${arabicDate(iso)} · ${time}`;
}

function statusBadge(status: string) {
  const cls = status === "New" ? "wait" : status === "Done" ? "done" : "review";
  return <span className={`badge ${cls}`}>{feedbackStatusLabel(status)}</span>;
}

export function HakimFeedbackFlow() {
  const { allowed } = useAdminGate();
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [items, setItems] = useState<FeedbackMessage[]>([]);
  const [newCount, setNewCount] = useState<number | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [enabledKnown, setEnabledKnown] = useState(false);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submitting = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const [list, count, setting] = await Promise.all([
        fetchAdminFeedback(statusFilter, typeFilter),
        fetchFeedbackNewCount(),
        fetchFeedbackEnabledSetting().catch(() => null),
      ]);
      setItems(list);
      setNewCount(count);
      setEnabled(setting);
      setEnabledKnown(setting !== null);
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, [statusFilter, typeFilter]);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  // رسالة جديدة مالها حدث باك إند لسه (مسجل ناقص): الرجوع
  // للتبويب وإعادة الاتصال وزر «حدّث» بيجددوا بصمت.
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

  async function changeStatus(item: FeedbackMessage, status: FeedbackStatus) {
    if (submitting.current || item.status === status) return;
    submitting.current = true;
    setBusyId(item.id);
    setError(null);
    setDone(null);
    try {
      const res = await setFeedbackStatus(item.id, status);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setDone(`بقت الرسالة «${feedbackStatusLabel(status)}».`);
      // إعادة جلب عشان الفلتر الحالي والعدّاد يفضلوا صح.
      await load();
    } finally {
      submitting.current = false;
      setBusyId(null);
    }
  }

  async function toggleEnabled(next: boolean) {
    if (submitting.current) return;
    submitting.current = true;
    setToggleBusy(true);
    setError(null);
    setDone(null);
    try {
      const res = await setFeedbackEnabledSetting(next);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setEnabled(next);
      setEnabledKnown(true);
      setFeedbackEnabledCache(next);
      setConfirmOff(false);
      setDone(next
        ? "اتفتح استقبال الشكاوى والاقتراحات."
        : "اتقفل استقبال الشكاوى والاقتراحات، والمدخل اختفى من حسابي والإعدادات.");
    } finally {
      submitting.current = false;
      setToggleBusy(false);
    }
  }

  if (!allowed) return <AdminGateNotice returnTo="/hakim/admin/feedback" />;

  return (
    <div className="account-wrap">
      <p><Link href="/account">‹ حسابي</Link></p>
      <h2 style={{ fontSize: 28 }}>شكاوى واقتراحات</h2>
      <p className="section-sub">
        رسائل الزوار والمستخدمين للإدارة.
        {newCount !== null && newCount > 0
          ? ` فيه ${newCount} رسالة جديدة مستنية.`
          : newCount === 0 ? " مفيش رسائل جديدة." : ""}
      </p>
      <p style={{ marginBottom: 12 }}>
        <button type="button" className="btn btn-ghost"
          onClick={() => void load(true)}>حدّث</button>
      </p>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !confirmOff && (
        <div className="notice err" role="alert">{error}</div>
      )}

      <div className="panel wide" style={{ margin: "16px 0" }}>
        <div className="admin-switch-row">
          <span style={{ flex: 1 }}>
            <b>استقبال الشكاوى والاقتراحات</b>
            <small>
              لما تقفله، مدخل «شكوى أو اقتراح» بيختفي من حسابي
              والإعدادات، ومحدش يقدر يبعت رسالة جديدة. الرسائل اللي
              وصلت قبل كده بتفضل هنا.
            </small>
          </span>
          {enabledKnown && enabled !== null && (
            <button type="button" role="switch" aria-checked={enabled}
              aria-label="استقبال الشكاوى والاقتراحات"
              className={`switch ${enabled ? "on" : ""}`}
              disabled={toggleBusy}
              onClick={() => {
                setError(null);
                if (enabled) setConfirmOff(true);
                else void toggleEnabled(true);
              }}><span /></button>
          )}
        </div>
        {!enabledKnown && state === "ok" && (
          <p className="field-hint">حالة مفتاح الاستقبال مش متاحة دلوقتي.</p>
        )}
      </div>

      <div className="admin-filters">
        <div className="field">
          <label htmlFor="feedback-status-filter">الحالة</label>
          <select id="feedback-status-filter" value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">الكل</option>
            {FEEDBACK_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="feedback-type-filter">النوع</label>
          <select id="feedback-type-filter" value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">الكل</option>
            {FEEDBACK_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
      </div>

      {state === "loading" && <div className="panel">بنحمّل الرسائل…</div>}
      {state === "error" && (
        <div className="panel">
          <div className="notice err">
            تعذّر تحميل الشكاوى والاقتراحات دلوقتي. دي مش معناها إن مفيش رسائل.
          </div>
          <button className="btn btn-primary" style={{ width: "100%" }}
            onClick={() => void load()}>حاول تاني</button>
        </div>
      )}
      {state === "ok" && items.length === 0 && (
        <div className="panel" style={{ textAlign: "center" }}>
          <div className="identity-icon ok" aria-hidden="true">✓</div>
          <h3 style={{ fontSize: 20 }}>
            {statusFilter || typeFilter
              ? "مفيش رسائل مطابقة للفلتر ده"
              : "مفيش شكاوى ولا اقتراحات لسه"}
          </h3>
          <p style={{ color: "#3E5A60", marginTop: 6 }}>
            أي رسالة جديدة هتظهر هنا، الأحدث أولًا.
          </p>
        </div>
      )}
      {state === "ok" && items.map((item) => {
        const phone = item.contactPhone
          ? normalizePhone(item.contactPhone) : null;
        return (
          <div className="my-case" key={item.id}>
            <div className="badges">
              <span className="badge">{feedbackTypeLabel(item.type)}</span>
              {statusBadge(item.status)}
            </div>
            <p style={{
              marginTop: 10, whiteSpace: "pre-wrap", wordBreak: "break-word",
              lineHeight: 1.8,
            }}>
              {item.message}
            </p>
            <p className="meta">{dateTime(item.createdAt)}</p>
            {item.statusUpdatedAt
              && item.statusUpdatedAt !== item.createdAt && (
              <p className="meta">
                آخر تغيير حالة: {dateTime(item.statusUpdatedAt)}
              </p>
            )}
            {phone ? (
              <p className="meta">
                رقم التواصل:{" "}
                <a dir="ltr" href={`tel:${phone}`}>{phone}</a>
                {" · "}
                <a href={`https://wa.me/20${phone.slice(1)}`}
                  target="_blank" rel="noreferrer">
                  واتساب
                </a>
              </p>
            ) : (
              <p className="meta">من غير رقم تواصل (رسالة مجهولة)</p>
            )}
            {item.donationTrackingCode ? (
              <p className="meta">
                كود متابعة التبرع:{" "}
                <b dir="ltr">{item.donationTrackingCode}</b>
              </p>
            ) : (
              <p className="meta">من غير كود متابعة تبرع</p>
            )}
            <div className="chips" role="group"
              aria-label="حالة الرسالة" style={{ marginTop: 12 }}>
              {FEEDBACK_STATUSES.map((s) => (
                <button key={s.value} type="button"
                  aria-pressed={item.status === s.value}
                  className={`chip ${item.status === s.value ? "sel" : ""}`}
                  disabled={busyId !== null || item.status === s.value}
                  onClick={() => void changeStatus(item, s.value)}>
                  {busyId === item.id && item.status !== s.value
                    ? "استنى…" : s.label}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      {confirmOff && (
        <ConfirmSheet title="قفل استقبال الشكاوى والاقتراحات؟"
          busy={toggleBusy} error={error} confirmLabel="أيوه، اقفل الاستقبال"
          danger
          onCancel={() => setConfirmOff(false)}
          onConfirm={() => void toggleEnabled(false)}>
          <p>
            مدخل «شكوى أو اقتراح» هيختفي من حسابي والإعدادات، ومحدش
            هيقدر يبعت رسالة جديدة لحد ما تفتحه تاني. الرسائل اللي
            وصلت هتفضل موجودة هنا.
          </p>
        </ConfirmSheet>
      )}
    </div>
  );
}
