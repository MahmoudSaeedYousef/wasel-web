"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { isEgyptianMobile, normalizePhone } from "@/lib/account";
import {
  fetchCaseReportsEnabled, submitCaseReport,
} from "@/lib/case-reports";
import { useDebouncedRefresh } from "@/lib/realtime";
import { isAppSettingChanged } from "@/lib/realtime-logic";

// فورم «بلّغ عن حالة» خطوة واحدة، من غير حساب ولا صور ولا مستندات
// (قرار محمود 2026-12-28). التوقع مكتوب صريح قبل الإرسال: البلاغ
// بيوصل للإدارة تراجعه ضمن شغلها، ومش معناه نشر ولا تواصل في وقت
// معين. النجاح شكر وبس — مفيش كود متابعة ولا صفحة حالة.

type Fields = {
  familyName: string;
  contactPhone: string;
  area: string;
  needSummary: string;
  familyConsent: boolean;
};

const EMPTY: Fields = {
  familyName: "", contactPhone: "", area: "", needSummary: "",
  familyConsent: false,
};

function validate(f: Fields): Partial<Record<keyof Fields, string>> {
  const errors: Partial<Record<keyof Fields, string>> = {};
  if (!f.familyName.trim()) errors.familyName = "اكتب اسم الأسرة أو الشخص.";
  if (!f.contactPhone.trim())
    errors.contactPhone = "اكتب رقم للتواصل مع الأسرة.";
  else if (!isEgyptianMobile(f.contactPhone))
    errors.contactPhone = "الرقم لازم يكون موبايل مصري صحيح (01xxxxxxxxx).";
  if (!f.area.trim()) errors.area = "اكتب العنوان أو المنطقة.";
  if (!f.needSummary.trim())
    errors.needSummary = "اكتب باختصار إيه اللي محتاجينه.";
  if (!f.familyConsent)
    errors.familyConsent = "لازم الأسرة تكون موافقة على التواصل معاها.";
  return errors;
}

export default function CaseReportFlow() {
  const [enabled, setEnabled] = useState<boolean | null | "loading">("loading");
  const [form, setForm] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    let alive = true;
    void fetchCaseReportsEnabled().then((value) => {
      if (alive) setEnabled(value);
    });
    return () => { alive = false; };
  }, []);
  // الحكيم قفل/فتح الاستقبال والفورم مفتوح: المفتاح بييجي للعامة
  useDebouncedRefresh(() => {
    void fetchCaseReportsEnabled().then(setEnabled);
  }, (e) => isAppSettingChanged(e, "caseReports.enabled"));

  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current) return;
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const res = await submitCaseReport({
        familyName: form.familyName.trim(),
        contactPhone: normalizePhone(form.contactPhone),
        area: form.area.trim(),
        needSummary: form.needSummary.trim(),
        familyConsent: form.familyConsent,
      });
      if (res.ok) setSent(true);
      else setError(res.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  if (enabled === "loading")
    return <div className="panel">بنحمّل…</div>;

  if (enabled === false) return (
    <div className="panel" style={{ textAlign: "center" }}>
      <h2 style={{ fontSize: 24 }}>استقبال البلاغات مقفول حاليًا</h2>
      <p style={{ color: "#3E5A60", marginTop: 8 }}>
        الإدارة قافلة استقبال بلاغات جديدة دلوقتي.
      </p>
      <p style={{ marginTop: 16 }}>
        <Link className="btn btn-ghost" href="/cases">شوف الحالات المنشورة</Link>
      </p>
    </div>
  );

  if (sent) return (
    <div className="panel" style={{ textAlign: "center" }}>
      <div className="identity-icon ok" aria-hidden="true">✓</div>
      <h2 style={{ fontSize: 24 }}>شكراً، وصل بلاغك</h2>
      <p style={{ color: "#3E5A60", marginTop: 8 }}>
        الإدارة هتراجعه ضمن شغلها.
      </p>
      <p style={{ marginTop: 16 }}>
        <Link className="btn btn-ghost" href="/cases">ارجع للحالات</Link>
      </p>
    </div>
  );

  const fieldError = (key: keyof Fields) => errors[key]
    ? <p className="field-error" role="alert">{errors[key]}</p> : null;

  return (
    <div className="panel">
      <h2 style={{ fontSize: 24 }}>بلّغ عن حالة</h2>
      <p className="section-sub" style={{ marginBottom: 16 }}>
        تعرف أسرة أو شخص محتاج مساعدة؟ ساعدنا نوصل له، وعرّف إدارة
        اللجنة بالحالة من خلال البيانات التالية.
      </p>
      {error && <div className="notice err" role="alert">{error}</div>}
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="report-family-name">اسم الأسرة أو الشخص *</label>
          <input id="report-family-name" autoComplete="off"
            placeholder="اكتب الاسم"
            value={form.familyName} disabled={busy}
            onChange={(e) => set("familyName", e.target.value)} />
          {fieldError("familyName")}
        </div>
        <div className="field">
          <label htmlFor="report-contact-phone">رقم للتواصل *</label>
          <input id="report-contact-phone" inputMode="tel" autoComplete="tel"
            dir="ltr" style={{ textAlign: "right" }}
            placeholder="01xxxxxxxxx"
            value={form.contactPhone} disabled={busy}
            onChange={(e) => set("contactPhone", e.target.value)} />
          <p className="field-hint">
            رقم هاتف يمكن للإدارة التواصل من خلاله مع الأسرة، ولن يظهر
            للآخرين.
          </p>
          {fieldError("contactPhone")}
        </div>
        <div className="field">
          <label htmlFor="report-area">العنوان أو المنطقة *</label>
          <input id="report-area" autoComplete="off"
            placeholder="اكتب العنوان أو المنطقة"
            value={form.area} disabled={busy}
            onChange={(e) => set("area", e.target.value)} />
          {fieldError("area")}
        </div>
        <div className="field">
          <label htmlFor="report-need">تفاصيل الاحتياج *</label>
          <textarea id="report-need" rows={4}
            placeholder="وضّح طبيعة الاحتياج وأي تفاصيل تساعد اللجنة على فهم الحالة."
            value={form.needSummary} disabled={busy}
            onChange={(e) => set("needSummary", e.target.value)} />
          {fieldError("needSummary")}
        </div>
        <label className="agree-row">
          <input type="checkbox" checked={form.familyConsent} disabled={busy}
            onChange={(e) => set("familyConsent", e.target.checked)} />
          <span>الأسرة موافقة على تواصل إدارة اللجنة معها بخصوص الحالة. *</span>
        </label>
        {fieldError("familyConsent")}
        <div className="notice info">
          <strong>ماذا يحدث بعد الإرسال؟</strong>
          <br />
          تصل البيانات إلى إدارة اللجنة لمراجعتها والتحقق منها. إرسال
          الحالة لا يعني اعتمادها أو نشرها.
        </div>
        <button type="submit" className="btn btn-primary"
          style={{ width: "100%" }} disabled={busy}>
          {busy ? "بنبعت…" : "إرسال الحالة للمراجعة"}
        </button>
      </form>
    </div>
  );
}
