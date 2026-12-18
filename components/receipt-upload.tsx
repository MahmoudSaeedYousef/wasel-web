"use client";
import { useRef, useState } from "react";
import { apiFetch } from "@/lib/client";
import { apiErrorMessage } from "@/lib/donation-ui";

// رفع إيصال التحويل: بالكود لحامل الكود (المعلّق بلا إيصال بس، وبعد
// الرفض مفيش إعادة رفع في الباك إند)، أو بمعرّف التبرع للمسجل من أثري
// (رفع أو استبدال قبل المراجعة).
export default function ReceiptUpload({ code, donationId, label, onUploaded }: {
  code?: string;
  donationId?: string;
  label: string;
  onUploaded: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const submitting = useRef(false);
  const inputId = `receipt-${code ?? donationId ?? "x"}`;

  async function upload() {
    if (submitting.current) return;
    if (!file) { setError("اختار صورة التحويل الأول."); return; }
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const form = new FormData();
      form.set("receipt", file);
      const path = code
        ? `/api/donations/track/${encodeURIComponent(code)}/receipt`
        : `/api/donations/${donationId}/receipt`;
      const res = await apiFetch(path, { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.isSuccess !== false) {
        setDone(true);
        onUploaded();
      } else {
        setError(apiErrorMessage(body,
          "ما قدرناش نرفع صورة التحويل دلوقتي. الصورة محفوظة هنا، جرّب تاني."));
      }
    } catch { setError("الاتصال قطع. الصورة محفوظة هنا، جرّب تاني."); }
    finally { submitting.current = false; setBusy(false); }
  }

  if (done) return <div className="notice ok">تم رفع إيصال التحويل.</div>;
  return (
    <div>
      {error && <div className="notice err">{error}</div>}
      <div className="field" style={{ marginBottom: 10 }}>
        <label htmlFor={inputId}>صورة التحويل</label>
        <input id={inputId} type="file" accept="image/jpeg,image/png"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <p className="field-hint">صورة JPG أو PNG</p>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={upload}>
        {busy ? "بيترفع…" : label}
      </button>
    </div>
  );
}
