"use client";

// إحصاءات القرية بتتحدث في مكانها مع حدث VillageStatsUpdated
// (الحمولة نفسها هي الإحصاءات)، وومضة خفيفة على اللي اتغير.

import { useEffect, useRef, useState } from "react";
import { egp } from "@/lib/format";
import type { VillageStats } from "@/lib/types";
import { useRealtime } from "@/lib/realtime";
import { RECONNECTED_EVENT } from "@/lib/realtime-logic";
import { apiFetch } from "@/lib/client";

export default function LiveStats({ initial, runningCount, urgentCount }: {
  initial: VillageStats;
  /** حالات منشورة شغالة دلوقتي وحالات عاجلة (زي رئيسية التطبيق)؛
      null عند عطل الجلب فيختفي الرقم بدل صفر كاذب */
  runningCount?: number | null;
  urgentCount?: number | null;
}) {
  const { subscribe } = useRealtime();
  const [stats, setStats] = useState(initial);
  const [flash, setFlash] = useState(false);
  const statsRef = useRef(stats);
  statsRef.current = stats;
  // نسخة الخادم بعد تحديث الرئيسية تتزامن مع المعروض
  useEffect(() => { setStats(initial); }, [initial]);

  useEffect(() => subscribe((e) => {
    if (e.eventType === RECONNECTED_EVENT) {
      // اللي فات أثناء الانقطاع يتعوض بجلب صامت من REST
      void apiFetch("/api/cases/village-stats")
        .then((r) => r.json()).catch(() => null)
        .then((b) => {
          if (b?.data && typeof b.data.totalDonationAmount === "number")
            setStats(b.data as VillageStats);
        });
      return;
    }
    if (e.eventType !== "VillageStatsUpdated") return;
    const d = e.data as Partial<VillageStats>;
    if (typeof d.totalDonationAmount !== "number") return;
    const next: VillageStats = {
      totalDonationAmount: d.totalDonationAmount,
      totalClosedCases: typeof d.totalClosedCases === "number"
        ? d.totalClosedCases : statsRef.current.totalClosedCases,
      totalDeliveredItems: typeof d.totalDeliveredItems === "number"
        ? d.totalDeliveredItems : statsRef.current.totalDeliveredItems,
    };
    if (JSON.stringify(next) === JSON.stringify(statsRef.current)) return;
    setStats(next);
    setFlash(true);
    setTimeout(() => setFlash(false), 1600);
  }), [subscribe]);

  const runningText = runningCount == null ? null
    : runningCount === 0 ? "مفيش حالات شغالة دلوقتي"
    : runningCount === 1 ? "حالة واحدة شغالة دلوقتي"
    : runningCount === 2 ? "حالتين شغالين دلوقتي"
    : `${runningCount} حالات شغالة دلوقتي`;
  return (
    <>
      {runningText && <span className="stats-chip">{runningText}</span>}
      <div className={`stats${urgentCount != null ? " stats-4" : ""}`}>
        <div className="stat">
          <b className={flash ? "live-flash" : ""}>{egp(stats.totalDonationAmount)}</b>
          إجمالي التبرعات اللي وصلت
          {flash && <small className="live-note">▲ اتحدثت دلوقتي</small>}
        </div>
        <div className="stat"><b>{stats.totalClosedCases}</b>حالة اكتملت واتسلمت</div>
        <div className="stat"><b>{stats.totalDeliveredItems}</b>مساعدة عينية اتسلمت</div>
        {urgentCount != null && (
          <div className="stat stat-urgent"><b>{urgentCount}</b>حالات عاجلة</div>
        )}
      </div>
    </>
  );
}
