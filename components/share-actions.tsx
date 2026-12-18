"use client";
import { useState } from "react";
import { SITE_URL } from "@/lib/api";

// مشاركة ونسخ: نفس نص التطبيق، والرابط /c/{id} اللي بيفتح التطبيق
// لو موجود وصفحة الحالة على الويب لو مش موجود.
export function caseShareUrl(caseId: string): string {
  return `${SITE_URL}/c/${caseId}`;
}

export function CopyButton({ text, label = "انسخ", className = "btn btn-ghost" }: {
  text: string; label?: string; className?: string;
}) {
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <button type="button" className={className}
      onClick={async () => {
        setFailed(false);
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch { setFailed(true); }
      }}>
      {done ? "اتنسخ ✓" : failed ? "انسخه يدويًا" : label}
    </button>
  );
}

async function shareOrCopy(title: string, text: string, url: string): Promise<boolean> {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return true; }
    catch { return false; } // المستخدم لغى المشاركة
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); return true; }
  catch { return false; }
}

export function ShareCase({ caseId, title }: { caseId: string; title: string }) {
  const url = caseShareUrl(caseId);
  const text = `ساهم في «${title}» على واصل`;
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="share-row">
      <button type="button" className="btn btn-primary"
        onClick={async () => {
          const ok = await shareOrCopy(title, text, url);
          setNote(ok && !navigator.share ? "اتنسخ نص المشاركة ورابطها ✓" : null);
        }}>
        مشاركة الحالة
      </button>
      <CopyButton text={url} label="نسخ الرابط" />
      <a className="btn btn-ghost" target="_blank" rel="noreferrer"
        href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`}>
        شارك عبر واتساب
      </a>
      {note && <span className="share-note" role="status">{note}</span>}
    </div>
  );
}

// مشاركة التطبيق برابط الموقع وللكل على الويب (قرار محمود)،
// عكس الموبايل اللي بيشارك بلا رابط وللزائر بس.
export function ShareApp() {
  const [note, setNote] = useState<string | null>(null);
  const text = "تعرّف على واصل، منصة للتبرع للحالات المنشورة";
  return (
    <span className="share-app">
      <button type="button" className="link-button"
        onClick={async () => {
          const ok = await shareOrCopy("واصل", text, SITE_URL);
          setNote(ok && !navigator.share ? "اتنسخ الرابط ✓" : null);
        }}>
        مشاركة واصل
      </button>
      {note && <span className="share-note" role="status">{note}</span>}
    </span>
  );
}
