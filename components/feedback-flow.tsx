"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { isEgyptianMobile, normalizePhone } from "@/lib/account";
import {
  FEEDBACK_TYPES, fetchFeedbackEnabled, submitFeedback,
  useFeedbackEnabled, type FeedbackType,
} from "@/lib/feedback";
import { useSupportWhatsApp } from "./account-shared";

// مدخل هادي في حسابي/الإعدادات جنب «تواصل معنا»، للزائر والمستخدم
// العادي. ما بيظهرش إلا بعد التأكد إن الاستقبال مفتوح، فلو الحكيم
// قفله بيختفي من غير وميض.
export function FeedbackRow({ standalone }: { standalone?: boolean }) {
  const enabled = useFeedbackEnabled();
  if (enabled !== true) return null;
  const row = (
    <Link className="account-row" href="/feedback">
      <span className="account-row-icon" aria-hidden="true">✉️</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>شكوى أو اقتراح</b>
        <small>ابعت رسالة للإدارة، من غير ما تسجل دخول</small>
      </span>
      <span className="account-row-arrow" aria-hidden="true">‹</span>
    </Link>
  );
  // للزائر في حسابي: قائمته لوحده، وما تظهرش فاضية لو مقفول.
  return standalone
    ? <div className="account-list" style={{ marginTop: 16 }}>{row}</div>
    : row;
}

const EXPECTATION =
  "رسالتك بتوصل للإدارة وبتتراجع، بس مش بالضرورة هيوصلك رد، "
  + "ومفيش كود متابعة للرسالة دي ولا محادثة بعدها. "
  + "لو محتاج رد سريع، كلمنا واتساب.";

export default function FeedbackFlow() {
  const wa = useSupportWhatsApp();
  // null = بنتحقق من فتح الاستقبال، فالفورم ما يظهرش ويختفي.
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [type, setType] = useState<FeedbackType | null>(null);
  const [message, setMessage] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const submitting = useRef(false);

  const check = async () => {
    setEnabled(null);
    setCheckFailed(false);
    const value = await fetchFeedbackEnabled();
    if (value === null) setCheckFailed(true);
    else setEnabled(value);
  };
  useEffect(() => { void check(); }, []);

  async function submit() {
    if (submitting.current) return;
    if (!type) {
      setError("اختار نوع الرسالة الأول.");
      return;
    }
    if (!message.trim()) {
      setError("اكتب رسالتك الأول.");
      return;
    }
    if (phone.trim() && !isEgyptianMobile(phone)) {
      setError("رقم التواصل مش رقم موبايل مصري صحيح. صححه، أو سيبه فاضي وابعت من غير رقم.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await submitFeedback({
        type,
        message: message.trim(),
        ...(phone.trim() ? { contactPhone: normalizePhone(phone) } : {}),
        ...(code.trim() ? { donationTrackingCode: code.trim() } : {}),
      });
      if (res.ok) setSent(true);
      else setError(res.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="account-wrap">
        <div className="panel" style={{ textAlign: "center" }}>
          <div className="identity-icon ok" aria-hidden="true">✓</div>
          <h2 style={{ fontSize: 24 }}>شكرًا، رسالتك وصلت</h2>
          <p style={{ color: "#3E5A60", marginTop: 8 }}>{EXPECTATION}</p>
          <div className="hakim-actions" style={{ marginTop: 18 }}>
            <Link className="btn btn-primary" href="/account">
              ارجع لحسابي
            </Link>
            <button type="button" className="btn btn-ghost" onClick={() => {
              setSent(false);
              setType(null);
              setMessage("");
              setPhone("");
              setCode("");
              setError(null);
            }}>
              ابعت رسالة تانية
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (enabled === null && !checkFailed)
    return <div className="panel">بنحمّل…</div>;

  if (checkFailed) {
    return (
      <div className="account-wrap">
        <div className="panel">
          <div className="notice err" role="alert">
            ما قدرناش نتأكد إن استقبال الرسائل شغال دلوقتي.
          </div>
          <button type="button" className="btn btn-primary"
            style={{ width: "100%" }} onClick={() => void check()}>
            حاول تاني
          </button>
          {wa && (
            <p style={{ marginTop: 14, textAlign: "center" }}>
              أو{" "}
              <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                كلمنا واتساب
              </a>
            </p>
          )}
        </div>
      </div>
    );
  }

  if (enabled === false) {
    return (
      <div className="account-wrap">
        <div className="panel" style={{ textAlign: "center" }}>
          <h2 style={{ fontSize: 24 }}>استقبال الرسائل مقفول حاليًا</h2>
          <p style={{ color: "#3E5A60", marginTop: 8 }}>
            الإدارة قافلة استقبال الشكاوى والاقتراحات مؤقتًا.
            {wa ? " لو محتاج مساعدة دلوقتي، كلمنا واتساب." : ""}
          </p>
          <div className="hakim-actions" style={{ marginTop: 18 }}>
            {wa && (
              <a className="btn btn-primary" href={`https://wa.me/${wa}`}
                target="_blank" rel="noreferrer">
                تواصل معنا واتساب
              </a>
            )}
            <Link className="btn btn-ghost" href="/account">ارجع لحسابي</Link>
          </div>
        </div>
      </div>
    );
  }

  const donationProblem = type === "DonationProblem";
  return (
    <div className="account-wrap">
      <p><Link href="/account">‹ حسابي</Link></p>
      <h2 style={{ fontSize: 28 }}>شكوى أو اقتراح</h2>
      <p className="section-sub">
        عندك مشكلة أو ملحوظة أو فكرة تحسّن واصل؟ ابعتهالنا هنا.
      </p>
      <div className="notice info" role="note">{EXPECTATION}</div>
      {error && <div className="notice err" role="alert">{error}</div>}

      <div className="panel wide" style={{ margin: "16px 0" }}>
        <div className="field">
          <span id="feedback-type-label" style={{ display: "block", fontWeight: 600, marginBottom: 6 }}>
            نوع الرسالة
          </span>
          <div className="chips" role="group" aria-labelledby="feedback-type-label">
            {FEEDBACK_TYPES.map((t) => (
              <button key={t.value} type="button" disabled={busy}
                aria-pressed={type === t.value}
                className={`chip ${type === t.value ? "sel" : ""}`}
                onClick={() => { setType(t.value); setError(null); }}>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="feedback-message">رسالتك</label>
          <textarea id="feedback-message" rows={5} maxLength={2000}
            value={message} disabled={busy}
            placeholder="اكتب اللي حصل أو اللي بتقترحه بوضوح…"
            onChange={(e) => setMessage(e.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="feedback-code">
            كود متابعة التبرع (اختياري)
          </label>
          <input id="feedback-code" value={code} disabled={busy} maxLength={50}
            dir="ltr" style={{
              textAlign: "right",
              ...(donationProblem
                ? { borderColor: "#0E6F7E", borderWidth: 2 }
                : {}),
            }}
            placeholder="كود التبرع لو معاك"
            onChange={(e) => setCode(e.target.value)} />
          <p className="field-hint">
            {donationProblem
              ? "لو المشكلة في تبرع معين، الكود ده هيفرق جدًا عشان نوصل لطلبك بسرعة. هتلاقيه في «أثري» أو في رسالة تأكيد التبرع."
              : "لو رسالتك عن تبرع معين، اكتب كود متابعته هنا."}
          </p>
        </div>

        <div className="field">
          <label htmlFor="feedback-phone">رقم تواصل (اختياري)</label>
          <input id="feedback-phone" value={phone} disabled={busy}
            inputMode="tel" autoComplete="tel"
            dir="ltr" style={{ textAlign: "right" }}
            placeholder="01xxxxxxxxx"
            onChange={(e) => setPhone(e.target.value)} />
          <p className="field-hint">
            لو سيبته فاضي، رسالتك هتوصل من غير اسم ولا رقم.
            ولو كتبته، ممكن الإدارة تتواصل معاك عليه لو احتاجت توضيح.
          </p>
        </div>

        <button type="button" className="btn btn-primary"
          style={{ width: "100%" }} disabled={busy}
          onClick={() => void submit()}>
          {busy ? "بنبعت…" : "ابعت الرسالة"}
        </button>
      </div>
    </div>
  );
}
