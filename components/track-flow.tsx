"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/client";
import { egp } from "@/lib/format";
import { DONATION_STATUS_LABEL, PURPOSE_LABEL } from "@/lib/types";
import SurplusChoice from "./surplus-choice";

// DonationTrackingDto من GET /api/donations/track?code=
type Track = {
  referenceCode: string; donationId: string; status: string; type: string;
  amount: number; quantity?: number | null; itemName?: string | null;
  purpose: string; caseId?: string | null; caseTitle?: string | null;
  createdAt: string; hasReceipt: boolean; rejectionReason?: string | null;
  confirmDeadline?: string | null; hoursLeftToConfirm?: number | null;
  canUploadReceipt: boolean; isSurplus?: boolean; surplusReason?: string | null;
  surplusResolution?: string | null; surplusIntendedCaseId?: string | null;
  needsDonorChoice?: boolean; reasonCode?: string | null;
  surplusIntendedCaseTitle?: string | null; outcome?: string;
};
export default function TrackFlow() {
  const params = useSearchParams();
  const [code, setCode] = useState(params.get("code") ?? "");
  const [data, setData] = useState<Track | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function lookup(c: string) {
    if (!c.trim()) return;
    setBusy(true); setError(null); setData(null);
    try {
      const res = await apiFetch(`/api/donations/track?code=${encodeURIComponent(c.trim())}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.isSuccess === false || !body?.data) {
        setError(body?.message || "ما لقيناش تبرع بالكود ده. اتأكد من الكود وحاول تاني.");
        return;
      }
      setData(body.data as Track);
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { setBusy(false); }
  }
  useEffect(() => { const c = params.get("code"); if (c) lookup(c); /* eslint-disable-next-line */ }, []);

  const needsChoice = !!data && (data.needsDonorChoice === true || data.outcome === "AwaitingDonorChoice");
  return (
    <div className="panel">
      <div className="field">
        <label htmlFor="code">كود المتابعة</label>
        <input id="code" dir="ltr" style={{ textAlign: "center", letterSpacing: 2, fontWeight: 700 }} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC123" />
      </div>
      <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy} onClick={() => lookup(code)}>{busy ? "بندوّر…" : "تابع"}</button>
      {error && <div className="notice err">{error}</div>}
      {data && (
        <div style={{ marginTop: 18 }}>
          <div className="notice info">
            <b>{needsChoice
              ? "فائض مستني اختيارك"
              : DONATION_STATUS_LABEL[data.status] ?? data.status ?? "اتسجل"}</b>
          </div>
          <p>المبلغ: <b>{egp(data.amount)}</b></p>
          {(data.caseTitle || data.surplusIntendedCaseTitle) && (
            <p>الحالة: <b>{data.caseTitle ?? data.surplusIntendedCaseTitle}</b></p>
          )}
          {data.itemName && <p>البند: <b>{data.itemName}</b>{data.quantity ? <> × {data.quantity}</> : null}</p>}
          {data.purpose && <p>تصنيف تبرعك: <b>{PURPOSE_LABEL[data.purpose] ?? data.purpose}</b></p>}
          <p>اتسجل: {new Date(data.createdAt).toLocaleDateString("ar-EG")}</p>
          {data.rejectionReason && <p>سبب الرفض: {data.rejectionReason}</p>}
          {needsChoice && (
            <>
              <p>المبلغ ده ما اتسجلش على الحالة المقصودة لأنها اكتملت أو المتبقي ما كفاش، وهو محفوظ على نفس الكود. اختار يتحول لحالة مفتوحة تختارها أو تطلب استرداده، ومفيش تحويل هيحصل من غير اختيارك.</p>
              <SurplusChoice
                code={data.referenceCode}
                donationId={data.donationId}
                amount={data.amount}
                intendedCaseId={data.surplusIntendedCaseId ?? data.caseId}
              />
            </>
          )}
          <p style={{ color: "#5B6B70", fontSize: 14, marginTop: 10 }}>لو عندك أي سؤال عن التبرع ده، كلمنا واتساب وابعت الكود.</p>
        </div>
      )}
    </div>
  );
}
