"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch, getToken } from "@/lib/client";
import { useAuth } from "@/lib/auth";

// عقد إنشاء الحالة multipart/form-data (CreateCaseCommand):
// title, description, targetAmount, caseType (Monetary/PhysicalItem/DebtType/
// HospitalityType), beneficiaryContact, beneficiaryAddress, consentAcknowledged,
// extraDetailsJson, caseItemsJson, displayImages[], evidenceDocuments[]
// صور العرض منفصلة عن مستندات الإثبات، والإثبات إجباري للطبية والغارمات.
const EMPTY = {
  title: "", description: "", targetAmount: "", caseType: "Monetary",
  beneficiaryName: "", contactPhone: "", address: "", consent: false,
  itemName: "", itemQuantity: "1", itemCost: "",
  hospitalName: "", treatmentType: "", fileNumber: "", invoiceAmount: "",
  creditorName: "", caseNumber: "", dueDate: "", settlementAmount: "",
};
type Form = typeof EMPTY;

export default function CreateCaseFlow() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [displayImages, setDisplayImages] = useState<File[]>([]);
  const [evidence, setEvidence] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const { status: authStatus } = useAuth();
  const idempotencyKey = useRef<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("wasel-case-draft");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // مسودات قديمة بنوع InKind تتحول للاسم الحقيقي في الباك إند
        if (parsed.caseType === "InKind") parsed.caseType = "PhysicalItem";
        setForm({ ...EMPTY, ...parsed });
      } catch { /* ignore */ }
    }
  }, []);
  const set = (k: keyof Form, v: string | boolean) => {
    const next = { ...form, [k]: v };
    setForm(next);
    localStorage.setItem("wasel-case-draft", JSON.stringify(next));
  };

  const isPhysical = form.caseType === "PhysicalItem";
  const isMedical = form.caseType === "HospitalityType";
  const isDebt = form.caseType === "DebtType";

  async function submit() {
    if (!getToken()) { setMsg({ kind: "warn", text: "بياناتك محفوظة هنا. سجّل دخولك بحساب موثّق عشان تبعت الطلب، وبعدها ارجع هنا وهتلاقي اللي كتبته زي ما هو." }); return; }
    if (!form.consent) { setMsg({ kind: "err", text: "لازم تأكد موافقة صاحب الحالة على نشرها قبل الإرسال." }); return; }
    if ((isMedical || isDebt) && evidence.length === 0) {
      setMsg({ kind: "err", text: isMedical ? "مستند الفاتورة أو الروشتة مطلوب للحالة الطبية." : "مستند إثبات السداد مطلوب لحالة الغارمات." });
      return;
    }
    if (displayImages.length + evidence.length > 10) {
      setMsg({ kind: "err", text: "أقصى عدد ملفات للحالة 10 ملفات إجمالًا (صور عرض ومستندات إثبات)." });
      return;
    }
    setBusy(true); setMsg(null);
    idempotencyKey.current ??= crypto.randomUUID();
    try {
      const extra: Record<string, string> = {};
      if (form.beneficiaryName.trim()) extra.beneficiaryName = form.beneficiaryName.trim();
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
      // العينية مبلغها صفر والاحتياج في البنود، والغارمات المطلوب = مبلغ السداد
      body.set("targetAmount", isPhysical ? "0" : isDebt ? (form.settlementAmount || "0") : (form.targetAmount || "0"));
      body.set("beneficiaryContact", form.contactPhone.trim());
      body.set("beneficiaryAddress", form.address.trim());
      body.set("consentAcknowledged", "true");
      if (Object.keys(extra).length) body.set("extraDetailsJson", JSON.stringify(extra));
      if (isPhysical) {
        body.set("caseItemsJson", JSON.stringify([{
          name: form.itemName.trim(),
          targetAmount: Number(form.itemQuantity) || 1,
          estimatedCost: Number(form.itemCost) || 0,
        }]));
      }
      displayImages.forEach((f) => body.append("displayImages", f));
      evidence.forEach((f) => body.append("evidenceDocuments", f));
      const res = await apiFetch("/api/cases", {
        method: "POST", body,
        headers: { "Idempotency-Key": idempotencyKey.current },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.isSuccess === false) {
        setMsg({ kind: "err", text: data?.message || "ما قدرناش نبعت الطلب، راجع البيانات وجرّب تاني." });
        return;
      }
      // الطلب اتبعت: مفتاح جديد لأي طلب جاي، عشان ما يتعطلش بمفتاح قديم
      idempotencyKey.current = null;
      localStorage.removeItem("wasel-case-draft");
      setMsg({ kind: "ok", text: "طلبك اتبعت للجنة. باحث هيتحقق من الحالة، والحكيم يعتمدها قبل ما تتنشر. هنكلمك على رقم التواصل لو احتجنا حاجة." });
    } catch { setMsg({ kind: "err", text: "الاتصال قطع، بياناتك محفوظة هنا، جرّب تاني." }); }
    finally { setBusy(false); }
  }

  return (
    <div className="panel wide">
      <div className="notice info">{authStatus === "authenticated" ? "انت مسجل دخولك، وتقدر تبعت الطلب بعد ما تكمل البيانات." : "تقدر تملا الطلب من غير حساب، والإرسال بيحتاج تسجيل دخول بحساب موثّق."} الصور والمستندات الحساسة مش بتتنشر أبدًا، والحالة مش بتظهر للناس إلا بعد التحقق واعتماد الحكيم.</div>
      <div className="field"><label htmlFor="title">عنوان الحالة</label><input id="title" value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="مثال: عملية جراحية لمريض من القرية" /></div>
      <div className="field"><label htmlFor="desc">احكي الحالة</label><textarea id="desc" rows={5} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="إيه الاحتياج بالظبط، وليه دلوقتي؟" /></div>
      <div className="field"><label htmlFor="type">نوع المساعدة</label>
        <select id="type" value={form.caseType} onChange={(e) => set("caseType", e.target.value)}>
          <option value="Monetary">مساعدة مالية</option>
          <option value="PhysicalItem">تبرع عيني</option>
          <option value="HospitalityType">حالة طبية</option>
          <option value="DebtType">غارمات</option>
        </select></div>
      {!isPhysical && !isDebt && <div className="field"><label htmlFor="amt">المبلغ المطلوب بالجنيه (لحد 500,000)</label><input id="amt" type="number" min="1" max="500000" value={form.targetAmount} onChange={(e) => set("targetAmount", e.target.value)} /></div>}
      {isPhysical && (
        <>
          <div className="field"><label htmlFor="item">البند المطلوب</label><input id="item" value={form.itemName} onChange={(e) => set("itemName", e.target.value)} placeholder="مثال: بطانية شتوية" /></div>
          <div className="field"><label htmlFor="qty">الكمية</label><input id="qty" type="number" min="1" max="10000" value={form.itemQuantity} onChange={(e) => set("itemQuantity", e.target.value)} /></div>
          <div className="field"><label htmlFor="cost">التكلفة التقديرية للوحدة بالجنيه (اختياري)</label><input id="cost" type="number" min="0" value={form.itemCost} onChange={(e) => set("itemCost", e.target.value)} /></div>
        </>
      )}
      {isMedical && (
        <>
          <div className="field"><label htmlFor="hospital">اسم المستشفى</label><input id="hospital" value={form.hospitalName} onChange={(e) => set("hospitalName", e.target.value)} /></div>
          <div className="field"><label htmlFor="treatment">نوع العلاج</label><input id="treatment" value={form.treatmentType} onChange={(e) => set("treatmentType", e.target.value)} /></div>
          <div className="field"><label htmlFor="fileno">رقم الملف</label><input id="fileno" value={form.fileNumber} onChange={(e) => set("fileNumber", e.target.value)} /></div>
          <div className="field"><label htmlFor="invoice">مبلغ الفاتورة أو الروشتة بالجنيه</label><input id="invoice" type="number" min="1" value={form.invoiceAmount} onChange={(e) => set("invoiceAmount", e.target.value)} /></div>
        </>
      )}
      {isDebt && (
        <>
          <div className="field"><label htmlFor="creditor">اسم الدائن</label><input id="creditor" value={form.creditorName} onChange={(e) => set("creditorName", e.target.value)} /></div>
          <div className="field"><label htmlFor="caseno">رقم القضية أو الملف</label><input id="caseno" value={form.caseNumber} onChange={(e) => set("caseNumber", e.target.value)} /></div>
          <div className="field"><label htmlFor="due">تاريخ الاستحقاق</label><input id="due" type="date" value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} /></div>
          <div className="field"><label htmlFor="settle">مبلغ السداد بالجنيه (هو المبلغ المطلوب)</label><input id="settle" type="number" min="1" max="500000" value={form.settlementAmount} onChange={(e) => set("settlementAmount", e.target.value)} /></div>
        </>
      )}
      <div className="field"><label htmlFor="bname">اسم صاحب الحالة</label><input id="bname" value={form.beneficiaryName} onChange={(e) => set("beneficiaryName", e.target.value)} /></div>
      <div className="field"><label htmlFor="cphone">رقم التواصل</label><input id="cphone" inputMode="tel" value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} /></div>
      <div className="field"><label htmlFor="addr">العنوان في القرية</label><input id="addr" value={form.address} onChange={(e) => set("address", e.target.value)} /></div>
      <div className="field">
        <label htmlFor="display">صور للعرض (اختياري، بتظهر للناس بعد الاعتماد)</label>
        <input id="display" type="file" accept="image/jpeg,image/png" multiple onChange={(e) => setDisplayImages(Array.from(e.target.files ?? []))} />
      </div>
      <div className="field">
        <label htmlFor="evidence">مستندات إثبات{(isMedical || isDebt) ? " (إلزامية)" : " (اختياري)"} — مش بتتنشر أبدًا</label>
        <input id="evidence" type="file" accept="image/*,application/pdf" multiple onChange={(e) => setEvidence(Array.from(e.target.files ?? []))} />
      </div>
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "14px 0" }}>
        <input type="checkbox" checked={form.consent} onChange={(e) => set("consent", e.target.checked)} style={{ marginTop: 6 }} />
        <span>أقر إن صاحب الحالة موافق على نشر حالته في واصل بعد التحقق والاعتماد.</span>
      </label>
      {msg && <div className={`notice ${msg.kind}`}>{msg.text} {msg.kind === "warn" && <Link href="/login?returnTo=%2Fcreate-case">سجّل دخول</Link>}</div>}
      <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy} onClick={submit}>{busy ? "بيتبعت…" : "ابعت الطلب للجنة"}</button>
    </div>
  );
}
