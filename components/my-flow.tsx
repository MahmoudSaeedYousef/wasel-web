"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, logout } from "@/lib/client";
import { useAuth } from "@/lib/auth";
import { egp } from "@/lib/format";
import { DONATION_STATUS_LABEL, PURPOSE_LABEL } from "@/lib/types";

// MyDonationSummaryDto {purposes[],zakatTotal,sadaqaTotal,platformOperationsTotal,
// grandTotal,donationsCount,pendingCount}
// DonationHistoryDto[] {id,type,amount,status,date,caseTitle,itemName,purpose}
// MyPledgeDto[] {id,caseId,caseTitle,itemName,quantity,amount,status,createdAt}
// الضيف: GuestDonationHistoryDto من /guest-mine بهيدر X-Device-Id
type Summary = {
  purposes?: { purpose: string; count: number; total: number; pendingCount: number; pendingTotal: number }[];
  grandTotal?: number; donationsCount?: number; pendingCount?: number;
};
type HistoryItem = {
  id: string; type?: string; amount?: number | null; status: string;
  date?: string; createdAt?: string; caseTitle?: string | null;
  itemName?: string | null; purpose?: string | null; referenceCode?: string | null;
};
type Pledge = {
  id: string; caseTitle: string; itemName?: string; quantity?: number;
  amount?: number | null; status: string; createdAt: string;
};

export default function MyFlow() {
  const { status: authStatus } = useAuth();
  const [state, setState] = useState<"loading" | "guest" | "ready" | "error">("loading");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [pledges, setPledges] = useState<Pledge[]>([]);
  const [guestTotal, setGuestTotal] = useState<number | null>(null);

  useEffect(() => {
    if (authStatus === "loading") { setState("loading"); return; }
    let cancelled = false;
    setState("loading");
    (async () => {
      try {
        if (authStatus === "guest") {
          const res = await apiFetch("/api/donations/guest-mine");
          const body = await res.json().catch(() => ({}));
          const data = body?.data;
          if (res.ok && data && Array.isArray(data.donations) && data.donations.length) {
            if (cancelled) return;
            setSummary(null); setPledges([]);
            setGuestTotal(typeof data.totalAmount === "number" ? data.totalAmount : null);
            setHistory(data.donations);
            setState("ready");
          } else if (!cancelled) { setSummary(null); setHistory([]); setPledges([]); setGuestTotal(null); setState("guest"); }
          return;
        }
        const [s, h, p] = await Promise.all([
          apiFetch("/api/donations/my-summary-by-purpose"),
          apiFetch("/api/donations/my-history"),
          apiFetch("/api/donations/my-pledges"),
        ]);
        if (cancelled) return;
        if (s.status === 401) { setState("guest"); return; }
        const sb = await s.json().catch(() => ({}));
        const hb = await h.json().catch(() => ({}));
        const pb = await p.json().catch(() => ({}));
        if (cancelled) return;
        setGuestTotal(null);
        setSummary(sb?.data ?? null);
        setHistory(Array.isArray(hb?.data) ? hb.data : []);
        setPledges(Array.isArray(pb?.data) ? pb.data : []);
        setState("ready");
      } catch { if (!cancelled) setState("error"); }
    })();
    return () => { cancelled = true; };
  }, [authStatus]);

  if (state === "loading") return <div className="panel">بنحمّل أثرك…</div>;
  if (state === "guest") return (
    <div className="panel" style={{ textAlign: "center" }}>
      <p>سجّل دخولك عشان تشوف تبرعاتك وأثرك هنا.</p>
      <p style={{ marginTop: 14 }}><Link className="btn btn-primary" href="/login">سجّل دخول</Link></p>
    </div>
  );
  if (state === "error") return <div className="panel"><div className="notice err">الاتصال قطع، جرّب تحدّث الصفحة.</div></div>;

  const total = summary?.grandTotal ?? guestTotal;
  const purposeRows = (summary?.purposes ?? []).filter((r) => r.total > 0 || r.pendingTotal > 0);
  return (
    <div className="panel wide">
      {total !== null && total !== undefined && (
        <div className="stat" style={{ marginBottom: 18 }}><b>{egp(total)}</b>إجمالي مساهماتك المؤكدة</div>
      )}
      {purposeRows.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          {purposeRows.map((r) => (
            <div key={r.purpose} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "8px 0", borderBottom: "1px solid #E6EFEF" }}>
              <span>{PURPOSE_LABEL[r.purpose] ?? r.purpose}</span>
              <b>{egp(r.total)}</b>
              {r.pendingTotal > 0 && <span style={{ color: "#5B6B70" }}>ومستني تأكيد {egp(r.pendingTotal)}</span>}
            </div>
          ))}
        </div>
      )}
      {history.length ? history.map((d) => (
        <div key={d.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "12px 0", borderBottom: "1px solid #E6EFEF" }}>
          <span>{d.caseTitle ?? d.itemName ?? (d.purpose ? PURPOSE_LABEL[d.purpose] ?? d.purpose : "تبرع")}</span>
          <b>{typeof d.amount === "number" ? egp(d.amount) : ""}</b>
          <span style={{ color: "#5B6B70" }}>{DONATION_STATUS_LABEL[d.status] ?? d.status}</span>
          {d.referenceCode && <Link href={`/track?code=${d.referenceCode}`}>{d.referenceCode}</Link>}
        </div>
      )) : <p>لسه ما ساهمتش، ابدأ بحالة واحدة من <Link href="/cases">الحالات</Link>.</p>}
      {pledges.length > 0 && (
        <>
          <h3 style={{ marginTop: 22 }}>تعهداتك</h3>
          {pledges.map((p) => (
            <div key={p.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "12px 0", borderBottom: "1px solid #E6EFEF" }}>
              <span>{p.caseTitle}{p.itemName ? <> — {p.itemName}</> : null}{p.quantity ? <> × {p.quantity}</> : null}</span>
              <b>{typeof p.amount === "number" ? egp(p.amount) : ""}</b>
              <span style={{ color: "#5B6B70" }}>{DONATION_STATUS_LABEL[p.status] ?? p.status}</span>
            </div>
          ))}
        </>
      )}
      {authStatus === "authenticated" && (
        <p style={{ marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={async () => { await logout(); }}>تسجيل الخروج</button>
        </p>
      )}
    </div>
  );
}
