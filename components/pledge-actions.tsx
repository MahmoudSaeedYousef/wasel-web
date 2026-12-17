"use client";
import { useRef, useState } from "react";
import { apiFetch } from "@/lib/client";
import { apiErrorMessage } from "@/lib/donation-ui";
import type { MyPledge } from "@/lib/types";

// إلغاء التعهد المعلّق بس من الواجهة زي التطبيق: بعد قبول الحكيم مفيش
// إلغاء ذاتي، والتواصل مع الإدارة هو الطريق لو حصل ظرف.
export function CancelPledgeButton({ pledge, onCancelled }: {
  pledge: MyPledge; onCancelled: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const submitting = useRef(false);

  async function cancel() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const res = await apiFetch("/api/donations/cancel-pledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pledgeId: pledge.id,
          caseId: pledge.caseId,
          caseItemId: pledge.caseItemId,
          quantity: pledge.quantity ?? 0,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.isSuccess !== false) {
        setDone(true);
        onCancelled();
      } else {
        setError(apiErrorMessage(body,
          "ما قدرناش نلغي التعهد دلوقتي. جرّب تاني، ولو استمرت المشكلة كلمنا واتساب."));
      }
    } catch { setError("الاتصال قطع. جرّب تاني."); }
    finally { submitting.current = false; setBusy(false); }
  }

  if (done) return <div className="notice ok">تم إلغاء تعهدك ورجعت الكمية متاحة.</div>;
  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>
        إلغاء التعهد
      </button>
      {open && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="إلغاء التعهد">
          <div className="sheet">
            <h3 style={{ fontSize: 20, marginBottom: 8 }}>إلغاء تعهدك؟</h3>
            <p style={{ color: "#3E5A60" }}>
              هيتلغي تعهدك على ({pledge.itemName ?? "البند"})
              {pledge.quantity ? <> بكمية {pledge.quantity}</> : null}
              {" "}وترجع متاحة لباقي المتبرعين.
            </p>
            {error && <div className="notice err">{error}</div>}
            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button type="button" className="btn btn-ghost" style={{ flex: 1 }}
                disabled={busy} onClick={() => setOpen(false)}>
                تراجع
              </button>
              <button type="button" className="btn btn-danger" style={{ flex: 1 }}
                disabled={busy} onClick={cancel}>
                {busy ? "بيتلغي…" : "تأكيد الإلغاء"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// رفع صورة إثبات التعهد بعد قبول الحكيم: صورة واحدة JPG أو PNG،
// مرة واحدة، والمتأخر مقبول.
export function PledgeProofUpload({ pledge, onUploaded }: {
  pledge: MyPledge; onUploaded: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const submitting = useRef(false);

  async function upload() {
    if (submitting.current) return;
    if (!file) { setError("اختار صورة الإثبات الأول."); return; }
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const form = new FormData();
      form.set("proofImage", file);
      const res = await apiFetch(`/api/donations/pledges/${pledge.id}/proof`, {
        method: "POST", body: form,
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.isSuccess !== false) {
        setDone(true);
        onUploaded();
      } else {
        setError(apiErrorMessage(body,
          "ما قدرناش نرفع صورة الإثبات دلوقتي. الصورة محفوظة هنا، جرّب تاني."));
      }
    } catch { setError("الاتصال قطع. الصورة محفوظة هنا، جرّب تاني."); }
    finally { submitting.current = false; setBusy(false); }
  }

  if (done) return <div className="notice ok">تم رفع صورة الإثبات، وهي بانتظار تأكيد الحكيم.</div>;
  return (
    <div>
      {error && <div className="notice err">{error}</div>}
      <div className="field" style={{ marginBottom: 10 }}>
        <label htmlFor={`proof-${pledge.id}`}>صورة الإثبات</label>
        <input id={`proof-${pledge.id}`} type="file" accept="image/jpeg,image/png"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <p className="field-hint">صورة واحدة JPG أو PNG</p>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={upload}>
        {busy ? "بيترفع…" : "ارفع الإثبات"}
      </button>
    </div>
  );
}
