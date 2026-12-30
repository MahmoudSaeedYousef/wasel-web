"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_UPLOAD_LIMITS, fetchUploadLimits, fileSizeText, isReceiptImage,
  isReceiptPdf, receiptFileError, type UploadLimits,
} from "@/lib/donation-ui";
import { useDebouncedRefresh } from "@/lib/realtime";

// اختيار إيصال التحويل بمعاينة قبل الإرسال: صورة JPG/PNG أو PDF،
// والحجم يتحقق على الجهاز بحدود السيرفر نفسها فالرفض يبان قبل البعث.
export default function ReceiptPicker({ id, file, onChange, disabled }: {
  id: string;
  file: File | null;
  onChange: (f: File | null) => void;
  disabled?: boolean;
}) {
  const [limits, setLimits] = useState<UploadLimits>(DEFAULT_UPLOAD_LIMITS);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { void fetchUploadLimits().then(setLimits); }, []);

  // حدود الرفع اتغيّرت في إعدادات السيرفر والصفحة مفتوحة:
  // تتعاد قراءتها (تجاوز الكاش) والملف المختار يتعاد فحصه عليها،
  // وإعادة الاتصال بتعوّض أي تغيير فات أثناء الانقطاع.
  const refreshLimits = useCallback(async () => {
    const next = await fetchUploadLimits(true);
    setLimits(next);
    if (file) setError(receiptFileError(file, next));
  }, [file]);
  useDebouncedRefresh(() => void refreshLimits(),
    (e) => e.eventType === "AppSettingChanged");

  useEffect(() => {
    if (!file || !isReceiptImage(file)) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function pick(f: File | null) {
    if (!f) return;
    const err = receiptFileError(f, limits);
    if (err) { setError(err); return; }
    setError(null);
    onChange(f);
  }

  const mb = (bytes: number) =>
    new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 1 })
      .format(bytes / (1024 * 1024));

  return (
    <div>
      <input ref={inputRef} id={id} type="file" hidden disabled={disabled}
        accept="image/jpeg,image/png,application/pdf"
        onChange={(e) => { pick(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      {!file ? (
        <>
          <button type="button" className="btn btn-ghost" disabled={disabled}
            onClick={() => inputRef.current?.click()}>
            اختار صورة الإيصال أو ملف PDF
          </button>
          <p className="field-hint">
            صورة JPG أو PNG حتى {mb(limits.imageMaxBytes)} ميجا، أو PDF حتى{" "}
            {mb(limits.documentMaxBytes)} ميجا، وهتشوف معاينة قبل الإرسال.
          </p>
        </>
      ) : (
        <div className="receipt-preview">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="معاينة الإيصال" />
          ) : (
            <span className="receipt-pdf" aria-hidden="true">PDF</span>
          )}
          <span className="receipt-meta">
            <b dir="auto">{file.name}</b>
            <small>{fileSizeText(file.size)}{isReceiptPdf(file) ? " · ملف PDF" : ""}</small>
          </span>
          <span className="receipt-actions">
            <button type="button" className="btn btn-ghost" disabled={disabled}
              onClick={() => inputRef.current?.click()}>
              {isReceiptPdf(file) ? "غيّر الملف" : "غيّر الصورة"}
            </button>
            <button type="button" className="btn btn-ghost" disabled={disabled}
              onClick={() => { setError(null); onChange(null); }}>
              احذف
            </button>
          </span>
        </div>
      )}
      {file && (
        <p className="field-hint">اتأكد إن المبلغ والرقم باينين في الإيصال قبل ما تأكد.</p>
      )}
      {error && <div className="notice err" style={{ marginTop: 10 }}>{error}</div>}
    </div>
  );
}
