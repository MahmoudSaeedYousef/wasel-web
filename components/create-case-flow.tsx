"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, getToken } from "@/lib/client";

export default function CreateCaseFlow() {
  const [form, setForm] = useState({ title: "", description: "", targetAmount: "", caseType: "Monetary", beneficiaryName: "", contactPhone: "", address: "", consent: false });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => {
    setLoggedIn(!!getToken());
    const saved = localStorage.getItem("wasel-case-draft");
    if (saved) { try { setForm({ ...form, ...JSON.parse(saved) }); } catch { /* ignore */ } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (k: string, v: string | boolean) => {
    const next = { ...form, [k]: v };
    setForm(next);
    localStorage.setItem("wasel-case-draft", JSON.stringify(next));
  };
  async function submit() {
    if (!loggedIn) { setMsg({ kind: "warn", text: "بياناتك محفوظة هنا. سجّل دخولك بحساب موثّق عشان تبعت الطلب، وبعدها ارجع هنا وهتلاقي اللي كتبته زي ما هو." }); return; }
    if (!form.consent) { setMsg({ kind: "err", text: "لازم تأكد موافقة صاحب الحالة على نشرها قبل الإرسال." }); return; }
    setBusy(true); setMsg(null);
    try {
      const res = await apiFetch("/api/cases", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, targetAmount: Number(form.targetAmount) || 0 }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg({ kind: "err", text: body?.message || "ما قدرناش نبعت الطلب، راجع البيانات وجرّب تاني." }); return; }
      localStorage.removeItem("wasel-case-draft");
      setMsg({ kind: "ok", text: "طلبك اتبعت للجنة. باحث هيتحقق من الحالة، والحكيم يعتمدها قبل ما تتنشر. هنكلمك على رقم التواصل لو احتجنا حاجة." });
    } catch { setMsg({ kind: "err", text: "الاتصال قطع، بياناتك محفوظة هنا، جرّب تاني." }); }
    finally { setBusy(false); }
  }
  return (
    <div className="panel wide">
      <div className="notice info">تقدر تملا الطلب من غير حساب، والإرسال بيحتاج تسجيل دخول بحساب موثّق. الصور والمستندات الحساسة مش بتتنشر أبدًا، والحالة مش بتظهر للناس إلا بعد التحقق واعتماد الحكيم.</div>
      <div className="field"><label htmlFor="title">عنوان الحالة</label><input id="title" value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="مثال: عملية جراحية لمريض من القرية" /></div>
      <div className="field"><label htmlFor="desc">احكي الحالة</label><textarea id="desc" rows={5} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="إيه الاحتياج بالظبط، وليه دلوقتي؟" /></div>
      <div className="field"><label htmlFor="type">نوع المساعدة</label>
        <select id="type" value={form.caseType} onChange={(e) => set("caseType", e.target.value)}>
          <option value="Monetary">مساعدة مالية</option><option value="InKind">تبرع عيني</option>
        </select></div>
      {form.caseType === "Monetary" && <div className="field"><label htmlFor="amt">المبلغ المطلوب بالجنيه (لحد 500,000)</label><input id="amt" type="number" min="1" max="500000" value={form.targetAmount} onChange={(e) => set("targetAmount", e.target.value)} /></div>}
      <div className="field"><label htmlFor="bname">اسم صاحب الحالة</label><input id="bname" value={form.beneficiaryName} onChange={(e) => set("beneficiaryName", e.target.value)} /></div>
      <div className="field"><label htmlFor="cphone">رقم التواصل</label><input id="cphone" inputMode="tel" value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} /></div>
      <div className="field"><label htmlFor="addr">العنوان في القرية</label><input id="addr" value={form.address} onChange={(e) => set("address", e.target.value)} /></div>
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "14px 0" }}>
        <input type="checkbox" checked={form.consent} onChange={(e) => set("consent", e.target.checked)} style={{ marginTop: 6 }} />
        <span>أقر إن صاحب الحالة موافق على نشر حالته في واصل بعد التحقق والاعتماد.</span>
      </label>
      {msg && <div className={`notice ${msg.kind}`}>{msg.text} {msg.kind === "warn" && <Link href="/login">سجّل دخول</Link>}</div>}
      <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy} onClick={submit}>{busy ? "بيتبعت…" : "ابعت الطلب للجنة"}</button>
    </div>
  );
}
