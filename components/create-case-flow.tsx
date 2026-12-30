"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  apiFetch, CASE_DRAFT_KEY, getAuthUser, getToken, updateAuthUser,
} from "@/lib/client";
import { useDebouncedRefresh } from "@/lib/realtime";
import { useAuth } from "@/lib/auth";
import {
  isEgyptianMobile, isRegistrationPending, normalizePhone,
  REGISTRATION_PENDING_MESSAGE,
} from "@/lib/account";
import {
  apiErrorCode, rateLimitRetrySeconds, rateLimitText,
} from "@/lib/donation-ui";
import { PHASE_ONE_ADD_CASE_MESSAGE } from "@/lib/phase-one";

// إنشاء حالة بأربع خطوات زي التطبيق: البيانات الأساسية، الاحتياجات،
// بيانات المستفيد، المرفقات. صور العرض منفصلة عن مستندات الإثبات،
// والإثبات إجباري للطبية والغارمين، والحدود 3 حالات مفتوحة/10
// ملفات/500 ألف/50 بند. المسودة نصوص بس، 7 أيام على الجهاز وتتمسح
// عند الخروج وعند النجاح؛ الملفات ما بتتحفظش في المتصفح.
type Item = { name: string; quantity: string; cost: string };
const EMPTY = {
  title: "", description: "", targetAmount: "", caseType: "Monetary",
  beneficiaryName: "", relation: "", familyMembers: "",
  contactPhone: "", address: "", consent: false,
  items: [{ name: "", quantity: "1", cost: "" }] as Item[],
  hospitalName: "", treatmentType: "", fileNumber: "", invoiceAmount: "",
  creditorName: "", caseNumber: "", dueDate: "", settlementAmount: "",
};
type Form = typeof EMPTY;
const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const STEP_LABELS = ["البيانات الأساسية", "الاحتياجات", "بيانات المستفيد", "المرفقات"];
const TYPES = [
  { value: "Monetary", label: "مالية" },
  { value: "HospitalityType", label: "طبية" },
  { value: "DebtType", label: "غارمين" },
  { value: "PhysicalItem", label: "عينية" },
];
const RELATIONS = ["أنا صاحب الحالة", "زوجي", "قريب", "حالة أعرف صاحبها"];

function amountError(value: string, label: string): string | null {
  const n = Number(value);
  if (!value.trim() || Number.isNaN(n)) return `${label} مطلوب.`;
  if (n < 1) return `${label} لازم يكون جنيه واحد على الأقل.`;
  if (n > 500000) return `${label} لا يمكن أن يتجاوز ٥٠٠٬٠٠٠ جنيه.`;
  if (Math.round(n * 100) !== n * 100) return `${label} بمنزلتين عشريتين بالكتير.`;
  return null;
}

export default function CreateCaseFlow() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [step, setStep] = useState(1);
  const [displayImages, setDisplayImages] = useState<File[]>([]);
  const [evidence, setEvidence] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const [sheet, setSheet] = useState<"guest" | "identity-rejected" | null>(null);
  const [identityReason, setIdentityReason] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ awaitingIdentity: boolean } | null>(null);
  const { status: authStatus, user: authUser } = useAuth();
  const registrationPending = authStatus === "authenticated"
    && isRegistrationPending(authUser?.registrationStatus);
  const draftOwner = useRef<string | null>(null);

  // قرار الحكيم على التسجيل/الهوية أو تغيير الدور من جهاز تاني
  // يوصل والصفحة مفتوحة: البروفايل يتعاد قراءته صامت فبوابة
  // الانتظار تتفتح/تتقفل لحظياً، من غير ما نمس المسودة المكتوبة.
  const refreshProfile = useCallback(async () => {
    if (!getToken()) return;
    try {
      const res = await apiFetch("/api/users/profile");
      const profile = (await res.json().catch(() => ({})))?.data;
      if (!profile) return;
      updateAuthUser({
        fullName: profile.fullName, phoneNumber: profile.phoneNumber,
        role: profile.role,
        registrationStatus: profile.registrationStatus,
        village: profile.village,
      });
      if (!isRegistrationPending(profile.registrationStatus))
        setMsg((m) => (m?.text === REGISTRATION_PENDING_MESSAGE ? null : m));
      if (profile.identityStatus !== "Rejected") {
        setIdentityReason(null);
        setSheet((s) => (s === "identity-rejected" ? null : s));
      }
    } catch { /* الشاشة تفضل على آخر حالة معروفة */ }
  }, []);
  useDebouncedRefresh(() => void refreshProfile(),
    (e) => e.eventType === "RegistrationRequestReviewed"
      || e.eventType === "IdentityReviewed"
      || e.eventType === "UserUpdated");
  const idempotencyKey = useRef<string | null>(null);
  const msgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CASE_DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      // مسودة بلا تاريخ حفظ (الصيغة القديمة الدائمة) بتتمسح: بيانات
      // حساسة ما تفضلش على الجهاز من غير انتهاء. ومسودة مربوطة
      // بحساب ما تظهرش لحساب تاني ولا لزائر على نفس الجهاز
      // (قرار 16)؛ مسودة الزائر يقدر يكملها بعد ما يدخل.
      const currentOwner = getAuthUser()?.phoneNumber ?? null;
      if (!parsed?.savedAt || !parsed?.form
          || Date.now() - parsed.savedAt > DRAFT_TTL_MS
          || (parsed.owner && parsed.owner !== currentOwner)) {
        localStorage.removeItem(CASE_DRAFT_KEY);
        return;
      }
      draftOwner.current = parsed.owner ?? currentOwner;
      const draft = { ...EMPTY, ...parsed.form };
      if (draft.caseType === "InKind") draft.caseType = "PhysicalItem";
      if (!Array.isArray(draft.items) || draft.items.length === 0)
        draft.items = EMPTY.items;
      setForm(draft);
    } catch { localStorage.removeItem(CASE_DRAFT_KEY); }
  }, []);

  const persist = (next: Form) => {
    setForm(next);
    try {
      const owner = getAuthUser()?.phoneNumber ?? draftOwner.current;
      draftOwner.current = owner;
      localStorage.setItem(CASE_DRAFT_KEY,
        JSON.stringify({ savedAt: Date.now(), owner, form: next }));
    } catch { /* المسودة مش أساسية لو التخزين مليان */ }
  };
  const set = (k: keyof Form, v: string | boolean) => persist({ ...form, [k]: v });
  const setItem = (i: number, k: keyof Item, v: string) =>
    persist({ ...form, items: form.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)) });

  const isPhysical = form.caseType === "PhysicalItem";
  const isMedical = form.caseType === "HospitalityType";
  const isDebt = form.caseType === "DebtType";

  function validateStep(s: number): Record<string, string> {
    const e: Record<string, string> = {};
    if (s === 1) {
      if (!form.title.trim()) e.title = "عنوان الحالة مطلوب.";
      else if (form.title.trim().length > 200) e.title = "العنوان لا يمكن أن يتجاوز ٢٠٠ حرف.";
      if (!form.description.trim()) e.description = "وصف الحالة مطلوب.";
      else if (form.description.trim().length > 4000) e.description = "الوصف لا يمكن أن يتجاوز ٤٠٠٠ حرف.";
    }
    if (s === 2) {
      if (isPhysical) {
        if (form.items.length < 1 || form.items.length > 50)
          e.items = "الحد الأقصى لعدد بنود الحالة ٥٠ بندا، وبند واحد على الأقل.";
        form.items.forEach((it, i) => {
          if (!it.name.trim()) e[`item-${i}`] = "اسم البند مطلوب.";
          else if (it.name.trim().length > 200) e[`item-${i}`] = "اسم البند أطول من اللازم.";
          const q = Number(it.quantity);
          if (!Number.isInteger(q) || q < 1 || q > 10000)
            e[`item-${i}`] = "الكمية لازم تكون رقم صحيح بين ١ و١٠٬٠٠٠.";
          const cost = it.cost.trim() === "" ? 0 : Number(it.cost);
          if (Number.isNaN(cost) || cost < 0 || cost > 500000)
            e[`item-${i}`] = "التكلفة التقديرية بين صفر و٥٠٠٬٠٠٠ جنيه.";
        });
      } else if (isDebt) {
        if (!form.creditorName.trim()) e.creditorName = "اسم الدائن مطلوب.";
        if (!form.caseNumber.trim()) e.caseNumber = "رقم القضية أو الملف مطلوب.";
        if (!form.dueDate || Number.isNaN(new Date(form.dueDate).getTime()))
          e.dueDate = "تاريخ الاستحقاق مطلوب ولازم يكون تاريخ صحيح.";
        const err = amountError(form.settlementAmount, "مبلغ السداد");
        if (err) e.settlementAmount = err;
      } else {
        const err = amountError(form.targetAmount, "المبلغ المطلوب");
        if (err) e.targetAmount = err;
        if (isMedical) {
          if (!form.hospitalName.trim()) e.hospitalName = "اسم المستشفى مطلوب.";
          if (!form.treatmentType.trim()) e.treatmentType = "نوع العلاج مطلوب.";
          if (!form.fileNumber.trim()) e.fileNumber = "رقم الملف مطلوب.";
          const inv = Number(form.invoiceAmount);
          if (!form.invoiceAmount.trim() || Number.isNaN(inv) || inv < 1)
            e.invoiceAmount = "مبلغ الفاتورة أو الروشتة مطلوب ولازم يكون أكبر من صفر.";
          else if (!e.targetAmount && Number(form.targetAmount) > inv)
            e.targetAmount = "المبلغ المطلوب ما ينفعش يزيد عن مبلغ الفاتورة.";
        }
      }
    }
    if (s === 3) {
      if (!form.relation) e.relation = "صلتك بالحالة مطلوبة.";
      if (form.familyMembers.trim()) {
        const n = Number(form.familyMembers);
        if (!Number.isInteger(n) || n < 1 || n > 50)
          e.familyMembers = "عدد أفراد الأسرة لازم يكون رقم بين ١ و٥٠.";
      }
      if (!isEgyptianMobile(form.contactPhone))
        e.contactPhone = "وسيلة التواصل لازم تكون رقم هاتف محمول صحيح.";
      if (form.address.trim().length < 3)
        e.address = "عنوان المستفيد مطلوب بالتفصيل.";
      else if (form.address.trim().length > 500) e.address = "العنوان أطول من اللازم.";
      if (!form.consent) e.consent = "لازم تأكد الإقرار قبل ما تكمل.";
    }
    if (s === 4) {
      if (displayImages.length + evidence.length > 10)
        e.files = "الحد الأقصى ١٠ ملفات للحالة (صور العرض ومستندات الإثبات معا).";
      if ((isMedical || isDebt) && evidence.length === 0)
        e.files = isMedical
          ? "مستند الفاتورة أو الروشتة مطلوب للحالة الطبية."
          : "مستند إثبات السداد مطلوب لحالة الغارمين.";
      if (displayImages.some((f) => f.size === 0 || !["image/jpeg", "image/png"].includes(f.type)))
        e.files = "صور العرض لازم تكون JPG أو PNG وغير فارغة.";
      if (evidence.some((f) => f.size === 0 || !(f.type.startsWith("image/") || f.type === "application/pdf")))
        e.files = "مستندات الإثبات لازم تكون صور أو PDF وغير فارغة.";
    }
    return e;
  }

  function showErrors(e: Record<string, string>) {
    setErrors(e);
    setMsg({ kind: "err", text: Object.values(e)[0] });
    requestAnimationFrame(() =>
      msgRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }
  function next() {
    const e = validateStep(step);
    if (Object.keys(e).length) { showErrors(e); return; }
    setErrors({}); setMsg(null);
    setStep(Math.min(4, step + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function back() {
    setErrors({}); setMsg(null);
    setStep(Math.max(1, step - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function addFiles(kind: "display" | "evidence", files: FileList | null) {
    const picked = Array.from(files ?? []);
    if (!picked.length) return;
    const nextDisplay = kind === "display" ? [...displayImages, ...picked] : displayImages;
    const nextEvidence = kind === "evidence" ? [...evidence, ...picked] : evidence;
    if (nextDisplay.length + nextEvidence.length > 10) {
      showErrors({ files: "الحد الأقصى ١٠ ملفات للحالة (صور العرض ومستندات الإثبات معا)." });
      return;
    }
    setErrors({}); setMsg(null);
    if (kind === "display") setDisplayImages(nextDisplay);
    else setEvidence(nextEvidence);
  }

  async function submit() {
    if (busy) return;
    for (let s = 1; s <= 4; s++) {
      const e = validateStep(s);
      if (Object.keys(e).length) { setStep(s); showErrors(e); return; }
    }
    // بوابة الزائر عند الإرسال بس: يملأ كل حاجة الأول، ومسودته محفوظة.
    if (!getToken()) { setSheet("guest"); return; }
    // المنتظر موافقة الحكيم ما يقدرش ينشئ حالة لحد الموافقة
    // (الباك إند بيفرض REGISTRATION_PENDING، والرسالة هنا أوضح).
    if (registrationPending) {
      setMsg({ kind: "warn", text: REGISTRATION_PENDING_MESSAGE });
      requestAnimationFrame(() =>
        msgRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
      return;
    }
    setBusy(true); setMsg(null); setErrors({});
    try {
      // الهوية المرفوضة بس هي اللي تمنع الإرسال؛ قيد المراجعة أو لسه
      // ما اتقدمتش الحالة بتتحفظ مخفية بانتظار تأكيد الهوية زي التطبيق.
      const profileRes = await apiFetch("/api/users/profile");
      const profile = (await profileRes.json().catch(() => ({})))?.data;
      if (isRegistrationPending(profile?.registrationStatus)) {
        setMsg({ kind: "warn", text: REGISTRATION_PENDING_MESSAGE });
        return;
      }
      if (profile?.identityStatus === "Rejected") {
        setIdentityReason(profile.identityRejectedReason ?? null);
        setSheet("identity-rejected");
        return;
      }
      idempotencyKey.current ??= crypto.randomUUID();
      const extra: Record<string, string> = {};
      if (form.beneficiaryName.trim()) extra.beneficiaryName = form.beneficiaryName.trim();
      if (form.relation) extra.relationToCase = form.relation;
      if (form.familyMembers.trim()) extra.familyMembers = form.familyMembers.trim();
      if (isMedical) {
        extra.HospitalName = form.hospitalName.trim();
        extra.TreatmentType = form.treatmentType.trim();
        extra.FileNumber = form.fileNumber.trim();
        extra.InvoiceAmount = form.invoiceAmount.trim();
      }
      if (isDebt) {
        extra.CreditorName = form.creditorName.trim();
        extra.CaseNumber = form.caseNumber.trim();
        extra.DueDate = form.dueDate.trim();
        extra.SettlementAmount = form.settlementAmount.trim();
      }
      const body = new FormData();
      body.set("title", form.title.trim());
      body.set("description", form.description.trim());
      body.set("caseType", form.caseType);
      body.set("targetAmount", isPhysical ? "0" : isDebt ? form.settlementAmount : form.targetAmount);
      body.set("beneficiaryContact", normalizePhone(form.contactPhone));
      body.set("beneficiaryAddress", form.address.trim());
      body.set("consentAcknowledged", "true");
      if (Object.keys(extra).length) body.set("extraDetailsJson", JSON.stringify(extra));
      if (isPhysical) {
        body.set("caseItemsJson", JSON.stringify(form.items.map((it) => ({
          name: it.name.trim(),
          targetAmount: Number(it.quantity),
          estimatedCost: it.cost.trim() === "" ? 0 : Number(it.cost),
        }))));
      }
      displayImages.forEach((f) => body.append("displayImages", f));
      evidence.forEach((f) => body.append("evidenceDocuments", f));
      const res = await apiFetch("/api/cases", {
        method: "POST", body,
        headers: { "Idempotency-Key": idempotencyKey.current },
      });
      const data = await res.json().catch(() => ({}));
      const retry = rateLimitRetrySeconds(res, data);
      if (retry !== null) {
        setMsg({ kind: "warn", text: rateLimitText(retry,
          "اللي كتبته محفوظ هنا زي ما هو.") });
        requestAnimationFrame(() =>
          msgRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
        return;
      }
      if (!res.ok || data?.isSuccess === false) {
        const text = data?.message || "ما قدرناش نبعت الطلب، راجع البيانات وجرّب تاني.";
        // المرحلة الأولى: 403 بكود PHASE_ONE_STAFF_ONLY مش رفض
        // هوية، فبيتعرض برسالة عربية محترمة من غير ورقة الهوية،
        // والمسودة بتفضل محفوظة على الجهاز زي ما هي.
        if (apiErrorCode(data) === "PHASE_ONE_STAFF_ONLY") {
          setMsg({ kind: "warn", text: PHASE_ONE_ADD_CASE_MESSAGE });
          requestAnimationFrame(() =>
            msgRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
        } else if (res.status === 403) {
          setIdentityReason(null);
          setSheet("identity-rejected");
          setMsg({ kind: "err", text });
        } else {
          setMsg({ kind: "err", text });
          requestAnimationFrame(() =>
            msgRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
        }
        return;
      }
      // نجاح: مفتاح جديد لأي طلب جاي، المسودة تتمسح، والنموذج يتفرّغ
      idempotencyKey.current = null;
      localStorage.removeItem(CASE_DRAFT_KEY);
      setForm(EMPTY);
      setDisplayImages([]); setEvidence([]);
      setSuccess({ awaitingIdentity: data?.data?.isAwaitingIdentity === true
        || (profile && profile.identityStatus !== "Verified") });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setMsg({ kind: "err", text: "الاتصال قطع، بياناتك محفوظة هنا، جرّب تاني." });
    } finally { setBusy(false); }
  }

  if (success) return (
    <div className="panel wide" style={{ textAlign: "center" }}>
      <div className="identity-icon ok" aria-hidden="true">✓</div>
      <h3 style={{ fontSize: 21 }}>تم إرسال الحالة بنجاح للمراجعة.</h3>
      <p style={{ color: "#3E5A60", margin: "10px 0 18px" }}>
        {success.awaitingIdentity
          ? "حالتك محفوظة وبانتظار تأكيد هويتك، ومش هتظهر للناس لحد ما الهوية تتأكد وتجتاز الحالة المراجعة."
          : "تقدر تتابع حالة طلبك وتحديثاته من «حالاتي»، ولو احتجنا بيانات إضافية هنتواصل معاك."}
      </p>
      <p style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
        <Link className="btn btn-primary" href="/my?tab=requests">عرض حالاتي</Link>
        {success.awaitingIdentity && (
          <Link className="btn btn-ghost" href="/account/identity">أكّد هويتك</Link>
        )}
      </p>
    </div>
  );

  const fieldError = (k: string) =>
    errors[k] ? <p className="field-error">{errors[k]}</p> : null;
  const fileList = (files: File[], remove: (i: number) => void) => files.length > 0 && (
    <div className="file-list">
      {files.map((f, i) => (
        <div className="file-row" key={`${f.name}-${i}`}>
          <span>{f.name}</span>
          <button type="button" aria-label={`حذف ${f.name}`} disabled={busy}
            onClick={() => remove(i)}>✕</button>
        </div>
      ))}
    </div>
  );

  return (
    <div className="panel wide">
      <div className="steps-head" aria-label="خطوات تقديم الحالة">
        {STEP_LABELS.map((label, i) => (
          <div key={label} className={`st ${step === i + 1 ? "now" : step > i + 1 ? "done" : ""}`}>
            <span className="dot">{step > i + 1 ? "✓" : i + 1}</span>
            {label}
          </div>
        ))}
      </div>
      {registrationPending && (
        <div className="notice warn" role="status">
          {REGISTRATION_PENDING_MESSAGE}
        </div>
      )}
      {msg && <div ref={msgRef} className={`notice ${msg.kind}`}>{msg.text}</div>}

      {step === 1 && (
        <>
          <div className="field"><label>نوع الحالة *</label>
            <div className="type-grid">
              {TYPES.map((t) => (
                <button type="button" key={t.value} disabled={busy}
                  className={form.caseType === t.value ? "sel" : ""}
                  onClick={() => set("caseType", t.value)}>{t.label}</button>
              ))}
            </div>
          </div>
          <div className="field"><label htmlFor="title">عنوان الحالة *</label>
            <input id="title" value={form.title} maxLength={200}
              onChange={(e) => set("title", e.target.value)}
              placeholder="عنوان الحالة (مثال: مساعدة في سداد إيجار متأخر)" />
            {fieldError("title")}</div>
          <div className="field"><label htmlFor="desc">وصف الحالة *</label>
            <textarea id="desc" rows={5} value={form.description} maxLength={4000}
              onChange={(e) => set("description", e.target.value)}
              placeholder="يرجى شرح تفاصيل الحالة باختصار…" />
            <p className="field-hint">اكتب القصة بكرامة ومن غير بيانات حساسة؛ الاسم والصور ممكن يظهروا للناس بعد النشر.</p>
            {fieldError("description")}</div>
          <p className="field-hint">مسودتك بتتحفظ على الجهاز ده ٧ أيام، وتتمسح عند تسجيل الخروج. الملفات ما بتتحفظش، فلو خرجت ورجعت هتختارها تاني.</p>
        </>
      )}

      {step === 2 && (
        <>
          {!isPhysical && !isDebt && (
            <div className="field"><label htmlFor="amt">المبلغ المطلوب (بالجنيه المصري) *</label>
              <input id="amt" type="number" min="1" max="500000" inputMode="numeric"
                value={form.targetAmount} onChange={(e) => set("targetAmount", e.target.value)} />
              <p className="field-hint">الحد الأقصى ٥٠٠٬٠٠٠ جنيه للحالة الواحدة.</p>
              {fieldError("targetAmount")}</div>
          )}
          {isPhysical && (
            <div className="field"><label>البنود المطلوبة *</label>
              {form.items.map((it, i) => (
                <div key={i}>
                  <div className="item-row">
                    <div><label htmlFor={`item-name-${i}`}>البند</label>
                      <input id={`item-name-${i}`} value={it.name} maxLength={200}
                        onChange={(e) => setItem(i, "name", e.target.value)}
                        placeholder="مثال: بطانية" /></div>
                    <div><label htmlFor={`item-qty-${i}`}>المطلوب</label>
                      <input id={`item-qty-${i}`} type="number" min="1" max="10000" inputMode="numeric"
                        value={it.quantity} onChange={(e) => setItem(i, "quantity", e.target.value)} /></div>
                    <div className="cost-cell"><label htmlFor={`item-cost-${i}`}>تكلفة الوحدة (اختياري)</label>
                      <input id={`item-cost-${i}`} type="number" min="0" max="500000" inputMode="numeric"
                        value={it.cost} onChange={(e) => setItem(i, "cost", e.target.value)} /></div>
                    <button type="button" className="item-remove" aria-label="حذف البند"
                      disabled={busy || form.items.length <= 1}
                      onClick={() => persist({ ...form, items: form.items.filter((_, j) => j !== i) })}>✕</button>
                  </div>
                  {fieldError(`item-${i}`)}
                </div>
              ))}
              <button type="button" className="btn btn-ghost" disabled={busy || form.items.length >= 50}
                onClick={() => persist({ ...form, items: [...form.items, { name: "", quantity: "1", cost: "" }] })}>
                + إضافة بند عيني
              </button>
              <p className="field-hint">الحد الأقصى لعدد بنود الحالة ٥٠ بندا.</p>
              {fieldError("items")}</div>
          )}
          {isMedical && (
            <>
              <div className="field"><label htmlFor="treatment">نوع العلاج *</label>
                <input id="treatment" value={form.treatmentType}
                  onChange={(e) => set("treatmentType", e.target.value)} />
                {fieldError("treatmentType")}</div>
              <div className="field"><label htmlFor="hospital">اسم المستشفى *</label>
                <input id="hospital" value={form.hospitalName}
                  onChange={(e) => set("hospitalName", e.target.value)} />
                {fieldError("hospitalName")}</div>
              <div className="field"><label htmlFor="fileno">رقم الملف *</label>
                <input id="fileno" value={form.fileNumber}
                  onChange={(e) => set("fileNumber", e.target.value)} />
                {fieldError("fileNumber")}</div>
              <div className="field"><label htmlFor="invoice">مبلغ الفاتورة أو الروشتة بالجنيه *</label>
                <input id="invoice" type="number" min="1" inputMode="numeric"
                  value={form.invoiceAmount} onChange={(e) => set("invoiceAmount", e.target.value)} />
                {fieldError("invoiceAmount")}</div>
            </>
          )}
          {isDebt && (
            <>
              <div className="field"><label htmlFor="creditor">اسم الدائن *</label>
                <input id="creditor" value={form.creditorName}
                  onChange={(e) => set("creditorName", e.target.value)} />
                {fieldError("creditorName")}</div>
              <div className="field"><label htmlFor="settle">مبلغ السداد بالجنيه *</label>
                <input id="settle" type="number" min="1" max="500000" inputMode="numeric"
                  value={form.settlementAmount} onChange={(e) => set("settlementAmount", e.target.value)} />
                <p className="field-hint">هو المبلغ المطلوب للحالة، والحد الأقصى ٥٠٠٬٠٠٠ جنيه.</p>
                {fieldError("settlementAmount")}</div>
              <div className="field"><label htmlFor="due">تاريخ الاستحقاق *</label>
                <input id="due" type="date" value={form.dueDate}
                  onChange={(e) => set("dueDate", e.target.value)} />
                {fieldError("dueDate")}</div>
              <div className="field"><label htmlFor="caseno">رقم القضية أو الملف *</label>
                <input id="caseno" value={form.caseNumber}
                  onChange={(e) => set("caseNumber", e.target.value)} />
                {fieldError("caseNumber")}</div>
            </>
          )}
        </>
      )}

      {step === 3 && (
        <>
          <div className="field"><label>صلتي بالحالة *</label>
            <div className="type-grid">
              {RELATIONS.map((r) => (
                <button type="button" key={r} disabled={busy}
                  className={form.relation === r ? "sel" : ""}
                  onClick={() => set("relation", r)}>{r}</button>
              ))}
            </div>
            {fieldError("relation")}</div>
          <div className="field"><label htmlFor="bname">اسم المستفيد (اختياري للخصوصية)</label>
            <input id="bname" value={form.beneficiaryName}
              onChange={(e) => set("beneficiaryName", e.target.value)} />
            <p className="field-hint">الاسم يظهر للناس بعد النشر، والحكيم يقدر يخفيه عند الحاجة.</p></div>
          <div className="field"><label htmlFor="family">عدد أفراد الأسرة</label>
            <input id="family" type="number" min="1" max="50" inputMode="numeric"
              value={form.familyMembers} onChange={(e) => set("familyMembers", e.target.value)} />
            {fieldError("familyMembers")}</div>
          <div className="field"><label htmlFor="cphone">وسيلة التواصل مع المستفيد *</label>
            <input id="cphone" inputMode="tel" value={form.contactPhone}
              onChange={(e) => set("contactPhone", e.target.value)}
              placeholder="رقم هاتف محمول أو واتساب" />
            <p className="field-hint">رقم هاتف محمول أو واتساب يمكن للباحث التواصل عبره مع المستفيد. لا تظهر للعامة أبدًا.</p>
            {fieldError("contactPhone")}</div>
          <div className="field"><label htmlFor="addr">عنوان المستفيد *</label>
            <input id="addr" value={form.address} maxLength={500}
              onChange={(e) => set("address", e.target.value)}
              placeholder="القرية والعنوان بالتفصيل" />
            <p className="field-hint">القرية والعنوان بالتفصيل بما يمكّن الباحث من الوصول إلى المستفيد. لا يظهر للعامة أبدًا.</p>
            {fieldError("address")}</div>
          <label className="agree-row">
            <input type="checkbox" checked={form.consent}
              onChange={(e) => set("consent", e.target.checked)} />
            <span>أقرّ بأنني صاحب الحالة أو أنني حصلت على موافقة المستفيد على تقديمها، وبأن اسم المستفيد وصور العرض قد يظهران للجمهور بعد النشر (ويمكن للحكيم إخفاء الاسم عند الحاجة)، وبأن مستندات الإثبات ووسيلة التواصل والعنوان تستخدم للمراجعة والبحث فقط ولا تظهر للجمهور.</span>
          </label>
          {fieldError("consent")}
        </>
      )}

      {step === 4 && (
        <>
          <div className="notice warn">
            قبل الرفع: يرجى عدم تصوير وجوه الأشخاص أو بطاقات الهوية أو أي بيانات شخصية
            في صور العرض. ضع أي مستند حساس في «مستندات إثبات» فقط.
          </div>
          <div className="field">
            <label htmlFor="display">صور العرض</label>
            <p className="field-hint" style={{ margin: "0 0 8px" }}>
              صور قد تظهر للزوار بعد نشر الحالة. وإذا لم توجد صورة عرض، فتظهر الحالة برسمة شمس القرية.
            </p>
            <label className="upload-box" htmlFor="display">
              + إضافة صورة عرض
              <small>JPG أو PNG</small>
            </label>
            <input id="display" type="file" accept="image/jpeg,image/png" multiple hidden
              disabled={busy} onChange={(e) => { addFiles("display", e.target.files); e.target.value = ""; }} />
            {fileList(displayImages, (i) => setDisplayImages(displayImages.filter((_, j) => j !== i)))}
          </div>
          <div className="field">
            <label htmlFor="evidence">مستندات الإثبات{(isMedical || isDebt) ? " *" : ""}</label>
            <p className="field-hint" style={{ margin: "0 0 8px" }}>
              مستندات حساسة للمراجعة فقط: لا تظهر للزوار، ولا تستخدم أبدا صورة غلاف للحالة.
            </p>
            <label className="upload-box" htmlFor="evidence">
              + إضافة مستند إثبات
              <small>صور أو PDF</small>
            </label>
            <input id="evidence" type="file" accept="image/*,application/pdf" multiple hidden
              disabled={busy} onChange={(e) => { addFiles("evidence", e.target.files); e.target.value = ""; }} />
            {fileList(evidence, (i) => setEvidence(evidence.filter((_, j) => j !== i)))}
          </div>
          <p className="field-hint">
            الحد الأقصى ١٠ ملفات للحالة (صور العرض ومستندات الإثبات معا).
            المستندات إلزامية للحالات الطبية والغارمين.
          </p>
          {fieldError("files")}
          {authStatus === "guest" && (
            <p className="field-hint" style={{ marginTop: 10 }}>
              تقدر تملا الطلب من غير حساب، والإرسال بيحتاج حساب. مسودتك محفوظة على الجهاز ده ٧ أيام.
            </p>
          )}
        </>
      )}

      <div className="step-nav">
        {step > 1 && (
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={back}>السابق</button>
        )}
        {step < 4 ? (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={next}>التالي</button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit()}>
            {busy ? "بيتبعت…" : "إرسال الطلب"}
          </button>
        )}
      </div>

      {sheet === "guest" && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true"
          aria-label="يلزم إنشاء حساب لإرسال هذا الطلب">
          <div className="sheet">
            <h3 style={{ fontSize: 20, marginBottom: 8 }}>يلزم إنشاء حساب لإرسال هذا الطلب</h3>
            <p style={{ color: "#3E5A60", marginBottom: 16 }}>
              سجّل الدخول أو أنشئ حسابا، ثم عد إلى طلبك لإكماله.
              مسودتك محفوظة على الجهاز ده ٧ أيام، فمش هتعيد كتابة حاجة.
            </p>
            <Link className="btn btn-primary" style={{ width: "100%" }}
              href="/register?returnTo=%2Fcreate-case">إنشاء حساب</Link>
            <p className="field-hint" style={{ textAlign: "center", margin: "8px 0 14px" }}>
              جديد على واصل؟ أنشئ حسابا وأكمل طلبك
            </p>
            <Link className="btn btn-ghost" style={{ width: "100%" }}
              href="/login?returnTo=%2Fcreate-case">تسجيل الدخول</Link>
            <p style={{ textAlign: "center", marginTop: 14 }}>
              <button type="button" className="link-button" onClick={() => setSheet(null)}>
                ليس الآن
              </button>
            </p>
          </div>
        </div>
      )}

      {sheet === "identity-rejected" && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true"
          aria-label="رفضت صورة هويتك">
          <div className="sheet">
            <h3 style={{ fontSize: 20, marginBottom: 8 }}>رفضت صورة هويتك.</h3>
            <p style={{ color: "#3E5A60", marginBottom: 16 }}>
              {identityReason ? `${identityReason}. ` : ""}
              يرجى رفع صورة جديدة لتتمكن من إرسال الحالة. مسودتك محفوظة على الجهاز ده ٧ أيام.
            </p>
            <Link className="btn btn-primary" style={{ width: "100%" }}
              href="/account/identity">رفع صورة جديدة</Link>
            <p style={{ textAlign: "center", marginTop: 14 }}>
              <button type="button" className="link-button" onClick={() => setSheet(null)}>
                ليس الآن
              </button>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
