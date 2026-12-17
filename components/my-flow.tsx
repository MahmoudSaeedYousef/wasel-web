"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, clearTokens, getToken } from "@/lib/client";
import { egp } from "@/lib/format";

export default function MyFlow() {
  const [state, setState] = useState<"loading" | "guest" | "ready" | "error">("loading");
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [history, setHistory] = useState<Record<string, unknown>[]>([]);
  useEffect(() => {
    if (!getToken()) { setState("guest"); return; }
    (async () => {
      try {
        const [s, h] = await Promise.all([
          apiFetch("/api/donations/my-summary-by-purpose"),
          apiFetch("/api/donations/my-history"),
        ]);
        if (s.status === 401) { clearTokens(); setState("guest"); return; }
        const sb = await s.json().catch(() => ({}));
        const hb = await h.json().catch(() => ({}));
        setSummary(sb?.data ?? sb);
        const list = hb?.data ?? hb;
        setHistory(Array.isArray(list) ? list : list?.items ?? []);
        setState("ready");
      } catch { setState("error"); }
    })();
  }, []);
  if (state === "loading") return <div className="panel">بنحمّل أثرك…</div>;
  if (state === "guest") return (
    <div className="panel" style={{ textAlign: "center" }}>
      <p>سجّل دخولك عشان تشوف تبرعاتك وأثرك هنا.</p>
      <p style={{ marginTop: 14 }}><Link className="btn btn-primary" href="/login">سجّل دخول</Link></p>
    </div>
  );
  if (state === "error") return <div className="panel"><div className="notice err">الاتصال قطع، جرّب تحدّث الصفحة.</div></div>;
  const total = typeof summary?.totalAmount === "number" ? summary.totalAmount : null;
  return (
    <div className="panel wide">
      {total !== null && <div className="stat" style={{ marginBottom: 18 }}><b>{egp(total)}</b>إجمالي مساهماتك</div>}
      {history.length ? history.map((d, i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "12px 0", borderBottom: "1px solid #E6EFEF" }}>
          <span>{String(d.caseTitle ?? d.purpose ?? "تبرع")}</span>
          <b>{typeof d.amount === "number" ? egp(d.amount) : ""}</b>
          <span style={{ color: "#5B6B70" }}>{String(d.status ?? "")}</span>
          {typeof d.trackingCode === "string" && <Link href={`/track?code=${d.trackingCode}`}>{d.trackingCode}</Link>}
        </div>
      )) : <p>لسه ما ساهمتش، ابدأ بحالة واحدة من <Link href="/cases">الحالات</Link>.</p>}
      <p style={{ marginTop: 18 }}>
        <button className="btn btn-ghost" onClick={() => { clearTokens(); window.location.href = "/"; }}>تسجيل الخروج</button>
      </p>
    </div>
  );
}
