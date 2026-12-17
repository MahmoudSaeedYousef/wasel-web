"use client";
import { useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { apiFetch } from "@/lib/client";
import { GuestGate, useProfile } from "./account-shared";

// توثيق الهوية بأربع حالات. صورة البطاقة لا تُعرض أبدًا في أي حالة،
// ولا حتى معاينة محلية قبل الإرسال: اسم الملف بس.
export default function IdentityFlow() {
  const { status } = useAuth();
  const { profile, state, reload } = useProfile();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  if (status === "loading") return <div className="panel">بنحمّل حسابك…</div>;
  if (status === "guest") return <GuestGate returnTo="/account/identity" />;
  if (state === "loading") return <div className="panel">بنحمّل حسابك…</div>;
  if (state === "error" || !profile) return (
    <div className="panel">
      <div className="notice err">ما قدرناش نحمّل حالة هويتك دلوقتي. جرّب تاني.</div>
      <button className="btn btn-primary" style={{ width: "100%" }} onClick={() => void reload()}>
        حاول تاني
      </button>
    </div>
  );

  async function submit() {
    if (!file || busy) return;
    setBusy(true); setError(null);
    try {
      const form = new FormData();
      form.set("identityImage", file);
      const res = await apiFetch("/api/users/identity", { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.isSuccess === false) {
        // 409: قيد مراجعة أو موثقة أصلًا — نحدّث الحالة ونقول الحقيقة.
        if (res.status === 409) {
          await reload();
          setError(body?.message || "صورة هويتك وصلت قبل كده وهي بانتظار المراجعة.");
          return;
        }
        setError(body?.message || "ما قدرناش نبعت الصورة، جرّب صورة تانية.");
        return;
      }
      setDone(true);
      setFile(null);
      await reload();
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { setBusy(false); }
  }

  const uploadBox = (label: string, submitLabel: string) => (
    <>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" hidden
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          setError(null);
          if (f && !/image\/(jpeg|png)/.test(f.type) && !/\.(jpe?g|png)$/i.test(f.name)) {
            setFile(null);
            setError("الصورة لازم تكون JPG أو PNG.");
            return;
          }
          setFile(f);
        }} />
      <button type="button" className="upload-box" disabled={busy}
        onClick={() => inputRef.current?.click()}>
        📷 {file ? file.name : label}
        <small>صورة واضحة للوجه الأمامي — JPG أو PNG</small>
      </button>
      <div className="notice info">
        🔒 صورة بطاقتك بيشوفها الحكيم بس عشان يراجعها، وبتتمسح فور اعتمادها، ومش بتظهر لأي حد تاني أبدًا.
      </div>
      {error && <div className="notice err" role="alert">{error}</div>}
      <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy || !file} onClick={submit}>
        {busy ? "بنبعت…" : submitLabel}
      </button>
    </>
  );

  return (
    <div className="panel">
      {done && profile.identityStatus === "Pending" && (
        <div className="notice ok">وصلت صورة الهوية، وهي دلوقتي بانتظار مراجعة الحكيم.</div>
      )}
      {profile.identityStatus === "Verified" ? (
        <div className="identity-state">
          <div className="identity-icon ok" aria-hidden="true">✓</div>
          <h3>الهوية مؤكدة</h3>
          <p>تم تأكيد هويتك، ويمكنك إرسال طلباتك.</p>
          <span className="badge done">الهوية موثّقة</span>
        </div>
      ) : profile.identityStatus === "Pending" ? (
        <div className="identity-state">
          <div className="identity-icon wait" aria-hidden="true">⏳</div>
          <h3>بانتظار مراجعة الحكيم</h3>
          <p>وصلت صورة الهوية وهي بانتظار مراجعة الحكيم. وبعد اعتمادها يمكنك إرسال الطلب.</p>
          <span className="badge">الهوية بانتظار المراجعة</span>
          {error && <div className="notice err" role="alert">{error}</div>}
        </div>
      ) : profile.identityStatus === "Rejected" ? (
        <>
          <div className="identity-state">
            <div className="identity-icon bad" aria-hidden="true">✕</div>
            <h3>صورة الهوية مرفوضة</h3>
            <p>يرجى رفع صورة أوضح للبطاقة والمحاولة مرة أخرى.</p>
          </div>
          {profile.identityRejectedReason && (
            <div className="notice warn">📌 <b>سبب الرفض:</b> {profile.identityRejectedReason}</div>
          )}
          {uploadBox("اختر صورة أخرى", "رفع صورة أخرى")}
        </>
      ) : (
        <>
          <h3 style={{ marginBottom: 8 }}>وثّق هويتك</h3>
          <p style={{ color: "#3E5A60", marginBottom: 16 }}>
            يؤكد التوثيق أن صاحب الطلب شخص حقيقي، مما يحمي الحالات من الطلبات الوهمية.
            ولا تُراجع إلا صورة بطاقة الهوية، ويراجعها الحكيم، ولا تظهر لأي شخص آخر.
          </p>
          {uploadBox("اختر صورة البطاقة", "إرسال للمراجعة")}
        </>
      )}
    </div>
  );
}
