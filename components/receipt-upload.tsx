"use client";
import { useRef, useState } from "react";
import { apiFetch } from "@/lib/client";
import { apiErrorMessage, rateLimitRetrySeconds } from "@/lib/donation-ui";
import ReceiptPicker from "./receipt-picker";
import RateLimitNotice from "./rate-limit-notice";

// رفع إيصال التحويل: بالكود لحامل الكود (بلا إيصال، أو استبدال
// أثناء تعليق عملية الدفع بس؛ بعد الرفض مفيش إعادة رفع)، أو بمعرّف
// التبرع للمسجل من أثري (رفع أو استبدال قبل المراجعة، وإكمال
// المرفقات الناقصة أثناء التعليق).
export default function ReceiptUpload({ code, donationId, label, successText, onUploaded }: {
  code?: string;
  donationId?: string;
  label: string;
  successText?: string;
  onUploaded: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [rateWait, setRateWait] = useState<number | null>(null);
  const submitting = useRef(false);
  const inputId = `receipt-${code ?? donationId ?? "x"}`;

  async function upload() {
    if (submitting.current) return;
    if (!file) { setError("اختار إيصال التحويل الأول."); return; }
    submitting.current = true;
    setBusy(true); setError(null); setRateWait(null);
    try {
      const form = new FormData();
      form.set("receipt", file);
      const path = code
        ? `/api/donations/track/${encodeURIComponent(code)}/receipt`
        : `/api/donations/${donationId}/receipt`;
      const res = await apiFetch(path, { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      const retry = rateLimitRetrySeconds(res, body);
      if (retry !== null) { setRateWait(retry); return; }
      if (res.ok && body?.isSuccess !== false) {
        setDone(true);
        onUploaded();
      } else {
        setError(apiErrorMessage(body,
          "ما قدرناش نرفع إيصال التحويل دلوقتي. الإيصال محفوظ هنا، جرّب تاني."));
      }
    } catch { setError("الاتصال قطع. الإيصال محفوظ هنا، جرّب تاني."); }
    finally { submitting.current = false; setBusy(false); }
  }

  if (done) return <div className="notice ok">{successText ?? "تم رفع إيصال التحويل."}</div>;
  return (
    <div>
      {rateWait !== null
        ? <RateLimitNotice retrySeconds={rateWait}
            savedText="الإيصال اللي اخترته محفوظ هنا زي ما هو." />
        : error && <div className="notice err">{error}</div>}
      <div className="field" style={{ marginBottom: 10 }}>
        <label htmlFor={inputId}>إيصال التحويل</label>
        <ReceiptPicker id={inputId} file={file} onChange={setFile} disabled={busy} />
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={upload}>
        {busy ? "بيترفع…" : label}
      </button>
    </div>
  );
}
