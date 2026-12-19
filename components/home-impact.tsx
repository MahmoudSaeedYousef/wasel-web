"use client";

// سطر أثرك في الرئيسية (زي التطبيق): للمسجل بس، محسوب من
// المساهمات المؤكدة بس (Verified/Delivered) في سجل تبرعاته.
// الضيف ما يشوفوش، وفشل الجلب يخفيه بدل ما يقول «لم تساهم» كذبًا.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { apiFetch } from "@/lib/client";
import { egp } from "@/lib/format";

interface HistoryItem {
  amount?: number | null;
  status: string;
  caseId?: string | null;
  caseTitle?: string | null;
}

export default function HomeImpact() {
  const { status } = useAuth();
  const [impact, setImpact] = useState<{ total: number; cases: number } | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch("/api/donations/my-history");
        const body = await res.json().catch(() => ({}));
        if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data)) return;
        const confirmed = (body.data as HistoryItem[]).filter(
          (d) => d.status === "Verified" || d.status === "Delivered");
        const total = confirmed.reduce((sum, d) => sum + (d.amount ?? 0), 0);
        const cases = new Set(
          confirmed.map((d) => d.caseId ?? d.caseTitle).filter(Boolean)).size;
        if (!cancelled) setImpact({ total, cases });
      } catch { /* السطر يختفي، والأرقام الغلط أسوأ من الغياب */ }
    })();
    return () => { cancelled = true; };
  }, [status]);

  if (status !== "authenticated" || !impact) return null;
  if (impact.total <= 0) {
    return (
      <div className="home-impact">
        لم تساهم بعد. ابدأ بحالة واحدة 🌱
      </div>
    );
  }
  const casesText = impact.cases === 1 ? "في حالة واحدة"
    : impact.cases === 2 ? "في حالتين"
    : `في ${impact.cases} حالات`;
  return (
    <div className="home-impact">
      🌱 ساهمت بـ{egp(impact.total)} {casesText} — <Link href="/my">شوف أثرك</Link>
    </div>
  );
}
