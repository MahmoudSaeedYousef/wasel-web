"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/client";
import { egp } from "@/lib/format";

type Track = Record<string, unknown>;
const STATUS_AR: Record<string, string> = {
  Pending: "الحكيم بيراجع الإيصال", PendingConfirmation: "الحكيم بيراجع الإيصال",
  Confirmed: "اتأكد، والتسليم بيتم", Completed: "وصل واتوثق", Delivered: "وصل واتوثق",
  Rejected: "اترفض، كلمنا واتساب بالكود", Expired: "مهلة التأكيد خلصت والمراجعة لسه شغالة",
  Surplus: "فائض مستني اختيارك", SurplusPendingHakim: "فائض عند الحكيم",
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
      if (!res.ok) { setError(body?.message || "ما لقيناش تبرع بالكود ده. اتأكد من الكود وحاول تاني."); return; }
      setData((body?.data ?? body) as Track);
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { setBusy(false); }
  }
  useEffect(() => { const c = params.get("code"); if (c) lookup(c); /* eslint-disable-next-line */ }, []);

  const status = String(data?.status ?? "");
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
          <div className="notice info"><b>{STATUS_AR[status] ?? status ?? "اتسجل"}</b></div>
          {typeof data.amount === "number" && <p>المبلغ: <b>{egp(data.amount)}</b></p>}
          {typeof data.caseTitle === "string" && <p>الحالة: <b>{data.caseTitle}</b></p>}
          {typeof data.purpose === "string" && <p>التصنيف: <b>{data.purpose}</b></p>}
          {typeof data.createdAt === "string" && <p>اتسجل: {new Date(data.createdAt).toLocaleDateString("ar-EG")}</p>}
          <p style={{ color: "#5B6B70", fontSize: 14, marginTop: 10 }}>لو عندك أي سؤال عن التبرع ده، كلمنا واتساب وابعت الكود.</p>
        </div>
      )}
    </div>
  );
}
