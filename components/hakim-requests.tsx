"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { arabicDate, normalizePhone } from "@/lib/account";
import {
  fetchPasswordResetRequests, fetchRegistrationRequests,
  reviewPasswordResetRequest, reviewRegistrationRequest,
  type PasswordResetRequest, type RegistrationRequest,
} from "@/lib/hakim-requests";
import { AdminGateNotice, ConfirmSheet, useAdminGate } from "./hakim-admin";
import { useDebouncedRefresh } from "@/lib/realtime";
import {
  ACCOUNT_EVENTS, ADMIN_INBOX_EVENTS,
} from "@/lib/realtime-logic";

// طلب جديد مالوش حدث باك إند لسه (مسجل ناقص): الرجوع للتبويب
// وإعادة الاتصال وزر «حدّث» بيجددوا بصمت، والسماع جاهز للحدث.
function useInboxRefresh(
  allowed: boolean, load: (silent?: boolean) => Promise<void>,
) {
  useEffect(() => {
    if (!allowed) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [allowed, load]);
  useDebouncedRefresh(() => { if (allowed) void load(true); }, (e) =>
    ADMIN_INBOX_EVENTS.has(e.eventType)
    || ACCOUNT_EVENTS.has(e.eventType));
}

// طلبات التسجيل واسترداد كلمة السر في إدارة الحكيم (قرارا 2 و12)،
// بره محاور المراجعة الثلاثة: دي حسابات مش حالات ولا تبرعات.
// رفض التسجيل بسبب مكتوب إلزامي، ورابط الاسترداد بيظهر مرة واحدة
// بس بعد الموافقة عشان الحكيم يبعته واتساب، ومهلته ٣٠ دقيقة.

function ReasonSheet({ title, body, busy, error, confirmLabel, required,
  onCancel, onConfirm }: {
  title: string; body: string; busy: boolean; error: string | null;
  confirmLabel: string; required?: boolean;
  onCancel: () => void; onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 8 }}>{title}</h3>
        {error && <div className="notice err" role="alert">{error}</div>}
        <p style={{ color: "#3E5A60" }}>{body}</p>
        <div className="field">
          <label htmlFor="request-reason">
            سبب الرفض{required ? " *" : " (اختياري)"}
          </label>
          <textarea id="request-reason" rows={3} value={reason}
            onChange={(e) => setReason(e.target.value)} />
          {required && (
            <p className="field-hint">
              السبب إلزامي وهيظهر لصاحب الطلب لما يحاول يدخل.
            </p>
          )}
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

const requestId = (r: RegistrationRequest) => r.userId ?? r.id ?? "";

export function HakimRegistrationRequestsFlow() {
  const { allowed } = useAdminGate();
  const [tab, setTab] = useState<"PendingApproval" | "Rejected">("PendingApproval");
  const [items, setItems] = useState<RegistrationRequest[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [sheet, setSheet] = useState<
    | { kind: "approve"; r: RegistrationRequest }
    | { kind: "reject"; r: RegistrationRequest }
    | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submitting = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      setItems(await fetchRegistrationRequests(tab));
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, [tab]);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  useInboxRefresh(allowed, load);

  async function run(approve: boolean, r: RegistrationRequest, reason: string | null) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const res = await reviewRegistrationRequest(requestId(r), approve, reason);
      if (res.ok) {
        setSheet(null);
        setDone(approve
          ? "اتقبل طلب التسجيل، وصاحبه يقدر يستخدم حسابه بالكامل."
          : "اترفض طلب التسجيل، والسبب هيظهر لصاحبه.");
        await load();
      } else setError(res.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  if (!allowed) return <AdminGateNotice returnTo="/hakim/admin/registration-requests" />;

  return (
    <div className="account-wrap">
      <p><Link href="/account">‹ حسابي</Link></p>
      <h2 style={{ fontSize: 28 }}>طلبات التسجيل</h2>
      <p className="section-sub">
        التسجيل من غير كود تحقق: كل حساب جديد بيستنى موافقتك، ولحد ما
        توافق صاحبه بيتصفح ويتبرع كضيف بس.
      </p>
      <p style={{ marginBottom: 12 }}>
        <button type="button" className="btn btn-ghost"
          onClick={() => void load(true)}>حدّث</button>
      </p>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !sheet && <div className="notice err" role="alert">{error}</div>}
      <div className="my-tabs" role="tablist" aria-label="طلبات التسجيل">
        <button type="button" role="tab" aria-selected={tab === "PendingApproval"}
          className={tab === "PendingApproval" ? "sel" : ""}
          onClick={() => setTab("PendingApproval")}>
          بانتظار موافقتك
        </button>
        <button type="button" role="tab" aria-selected={tab === "Rejected"}
          className={tab === "Rejected" ? "sel" : ""}
          onClick={() => setTab("Rejected")}>
          اترفضت قبل كده
        </button>
      </div>

      {state === "loading" && <div className="panel">بنحمّل الطلبات…</div>}
      {state === "error" && (
        <div className="panel">
          <div className="notice err">
            تعذّر تحميل طلبات التسجيل دلوقتي. دي مش معناها إن مفيش طلبات.
          </div>
          <button className="btn btn-primary" style={{ width: "100%" }}
            onClick={() => void load()}>حاول تاني</button>
        </div>
      )}
      {state === "ok" && items.length === 0 && (
        <div className="panel" style={{ textAlign: "center" }}>
          <div className="identity-icon ok" aria-hidden="true">✓</div>
          <h3 style={{ fontSize: 20 }}>
            {tab === "PendingApproval"
              ? "مفيش طلبات تسجيل بانتظار موافقتك"
              : "مفيش طلبات تسجيل مرفوضة"}
          </h3>
          <p style={{ color: "#3E5A60", marginTop: 6 }}>
            أي طلب جديد هيظهر هنا أول ما صاحبه يسجل.
          </p>
        </div>
      )}
      {state === "ok" && items.map((r) => (
        <div className="my-case" key={requestId(r)}>
          <div className="badges">
            <span className={`badge ${tab === "Rejected" ? "rejected" : "wait"}`}>
              {tab === "Rejected" ? "اترفض" : "بانتظار موافقة الحكيم"}
            </span>
            {r.village && <span className="badge">{r.village}</span>}
          </div>
          <h3 style={{ marginTop: 8 }}>{r.fullName ?? "طلب تسجيل"}</h3>
          {r.phoneNumber && (
            <p className="meta" dir="ltr" style={{ textAlign: "right" }}>
              {normalizePhone(r.phoneNumber)}
            </p>
          )}
          <p className="meta">
            {[r.village, r.governorate].filter(Boolean).join(" · ")}
            {r.createdAt ? ` · سجّل في ${arabicDate(r.createdAt)}` : ""}
          </p>
          {tab === "Rejected" && r.registrationRejectedReason && (
            <p className="reject-reason">
              سبب الرفض: {r.registrationRejectedReason}
            </p>
          )}
          <div className="hakim-actions">
            <button className="btn btn-primary" disabled={busy}
              onClick={() => { setError(null); setSheet({ kind: "approve", r }); }}>
              {tab === "Rejected" ? "اعتماد الحساب" : "موافقة على التسجيل"}
            </button>
            {tab === "PendingApproval" && (
              <button className="btn btn-danger" disabled={busy}
                onClick={() => { setError(null); setSheet({ kind: "reject", r }); }}>
                رفض
              </button>
            )}
          </div>
        </div>
      ))}

      {sheet?.kind === "approve" && (
        <ConfirmSheet title="موافقة على التسجيل؟" busy={busy} error={error}
          confirmLabel="أيوه، وافق"
          onCancel={() => setSheet(null)}
          onConfirm={() => void run(true, sheet.r, null)}>
          <p>
            حساب {sheet.r.fullName ?? "صاحب الطلب"} هيتفعل بالكامل:
            يقدر يطلب مساعدة ويتعهد عيني ويتبرع باسم حسابه.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "reject" && (
        <ReasonSheet title="رفض طلب التسجيل؟" busy={busy} error={error}
          confirmLabel="تأكيد الرفض" required
          body={`طلب ${sheet.r.fullName ?? "صاحب الطلب"} هيترفض ومش هيقدر يدخل بحسابه. اكتب السبب بوضوح.`}
          onCancel={() => setSheet(null)}
          onConfirm={(reason) => void run(false, sheet.r, reason)} />
      )}
    </div>
  );
}

type ApprovedLink = {
  url: string; expiresAtUtc?: string | null;
  phoneNumber?: string | null; fullName?: string | null;
};

export function HakimPasswordResetRequestsFlow() {
  const { allowed } = useAdminGate();
  const [items, setItems] = useState<PasswordResetRequest[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [sheet, setSheet] = useState<
    | { kind: "approve"; r: PasswordResetRequest }
    | { kind: "reject"; r: PasswordResetRequest }
    | null>(null);
  const [approved, setApproved] = useState<ApprovedLink | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submitting = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      setItems(await fetchPasswordResetRequests());
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, []);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  useInboxRefresh(allowed, load);

  async function run(approve: boolean, r: PasswordResetRequest, reason: string | null) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const res = await reviewPasswordResetRequest(r.id, approve, reason);
      if (!res.ok) { setError(res.message); return; }
      setSheet(null);
      if (approve) {
        const data = (res.data ?? {}) as {
          resetPath?: string; resetToken?: string; expiresAtUtc?: string;
        };
        const path = data.resetPath
          ?? (data.resetToken
            ? `/reset-password?token=${encodeURIComponent(data.resetToken)}`
            : null);
        if (path) {
          setApproved({
            url: `${window.location.origin}${path}`,
            expiresAtUtc: data.expiresAtUtc ?? null,
            phoneNumber: r.phoneNumber ?? null,
            fullName: r.fullName ?? null,
          });
          setCopied(false);
        } else {
          setDone("اتقبل طلب الاسترداد، بس الرابط ما وصلش هنا. اطلب من صاحب الحساب يعمل طلب جديد.");
        }
      } else {
        setDone("اترفض طلب الاسترداد.");
      }
      await load();
    } finally { submitting.current = false; setBusy(false); }
  }

  if (!allowed) return <AdminGateNotice returnTo="/hakim/admin/password-reset-requests" />;

  const waNumber = approved?.phoneNumber
    ? `20${normalizePhone(approved.phoneNumber).slice(1)}` : null;
  const waText = approved
    ? `السلام عليكم، ده رابط تعيين كلمة سر جديدة لحسابك على واصل، صالح ٣٠ دقيقة ولمرة واحدة: ${approved.url}`
    : "";

  return (
    <div className="account-wrap">
      <p><Link href="/account">‹ حسابي</Link></p>
      <h2 style={{ fontSize: 28 }}>طلبات استرداد كلمة السر</h2>
      <p className="section-sub">
        اللي نسي كلمة سره بيطلب من صفحة الدخول، وموافقتك بتطلع رابط
        تعيين جديد صالح ٣٠ دقيقة تبعته لصاحبه واتساب.
      </p>
      <p style={{ marginBottom: 12 }}>
        <button type="button" className="btn btn-ghost"
          onClick={() => void load(true)}>حدّث</button>
      </p>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !sheet && <div className="notice err" role="alert">{error}</div>}

      {approved && (
        <div className="panel wide" style={{ margin: "16px 0" }}>
          <h3 style={{ fontSize: 20 }}>رابط تعيين كلمة السر جاهز</h3>
          <p style={{ color: "#3E5A60", marginTop: 6 }}>
            الرابط ده بيظهر مرة واحدة بس هنا، وصالح ٣٠ دقيقة
            {approved.expiresAtUtc
              ? ` لحد ${new Date(approved.expiresAtUtc).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" })}`
              : ""}
            . ابعته دلوقتي ل{approved.fullName ?? "صاحب الحساب"} واتساب،
            وما تبعتهوش لحد تاني.
          </p>
          <div className="code-row" style={{ marginTop: 12 }}>
            <span>الرابط</span>
            <b dir="ltr" style={{ wordBreak: "break-all", fontSize: 13 }}>
              {approved.url}
            </b>
          </div>
          <div className="hakim-actions" style={{ marginTop: 12 }}>
            {waNumber && (
              <a className="btn btn-primary" target="_blank" rel="noreferrer"
                href={`https://wa.me/${waNumber}?text=${encodeURIComponent(waText)}`}>
                ابعته واتساب لصاحبه
              </a>
            )}
            <button type="button" className="btn btn-ghost"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(approved.url);
                  setCopied(true);
                } catch { setCopied(false); }
              }}>
              {copied ? "اتنسخ ✓" : "انسخ الرابط"}
            </button>
            <button type="button" className="btn btn-ghost"
              onClick={() => setApproved(null)}>
              خلاص، بعته
            </button>
          </div>
        </div>
      )}

      {state === "loading" && <div className="panel">بنحمّل الطلبات…</div>}
      {state === "error" && (
        <div className="panel">
          <div className="notice err">
            تعذّر تحميل طلبات الاسترداد دلوقتي. دي مش معناها إن مفيش طلبات.
          </div>
          <button className="btn btn-primary" style={{ width: "100%" }}
            onClick={() => void load()}>حاول تاني</button>
        </div>
      )}
      {state === "ok" && items.length === 0 && (
        <div className="panel" style={{ textAlign: "center" }}>
          <div className="identity-icon ok" aria-hidden="true">✓</div>
          <h3 style={{ fontSize: 20 }}>مفيش طلبات استرداد بانتظار قرارك</h3>
          <p style={{ color: "#3E5A60", marginTop: 6 }}>
            أي طلب جديد هيظهر هنا أول ما صاحبه يطلبه من صفحة الدخول.
          </p>
        </div>
      )}
      {state === "ok" && items.map((r) => (
        <div className="my-case" key={r.id}>
          <div className="badges">
            <span className="badge wait">بانتظار قرارك</span>
          </div>
          <h3 style={{ marginTop: 8 }}>{r.fullName ?? "طلب استرداد"}</h3>
          {r.phoneNumber && (
            <p className="meta" dir="ltr" style={{ textAlign: "right" }}>
              {normalizePhone(r.phoneNumber)}
            </p>
          )}
          {r.createdAt && (
            <p className="meta">طلب في {arabicDate(r.createdAt)}</p>
          )}
          <div className="hakim-actions">
            <button className="btn btn-primary" disabled={busy}
              onClick={() => { setError(null); setSheet({ kind: "approve", r }); }}>
              موافقة وإظهار الرابط
            </button>
            <button className="btn btn-danger" disabled={busy}
              onClick={() => { setError(null); setSheet({ kind: "reject", r }); }}>
              رفض
            </button>
          </div>
        </div>
      ))}

      {sheet?.kind === "approve" && (
        <ConfirmSheet title="موافقة على الاسترداد؟" busy={busy} error={error}
          confirmLabel="أيوه، وافق واظهر الرابط"
          onCancel={() => setSheet(null)}
          onConfirm={() => void run(true, sheet.r, null)}>
          <p>
            هيطلع رابط تعيين كلمة سر جديدة ل{sheet.r.fullName ?? "صاحب الحساب"}،
            صالح ٣٠ دقيقة ولمرة واحدة، وهيظهر هنا مرة واحدة بس عشان تبعته واتساب.
            اتأكد الأول إن الطلب من صاحب الرقم فعلًا.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "reject" && (
        <ReasonSheet title="رفض طلب الاسترداد؟" busy={busy} error={error}
          confirmLabel="تأكيد الرفض"
          body={`طلب ${sheet.r.fullName ?? "صاحب الحساب"} هيترفض ومش هيطلع رابط. يقدر يعمل طلب جديد بعدين.`}
          onCancel={() => setSheet(null)}
          onConfirm={(reason) => void run(false, sheet.r, reason || null)} />
      )}
    </div>
  );
}
