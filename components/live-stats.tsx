"use client";

// إحصاءات القرية بتتحدث في مكانها مع حدث VillageStatsUpdated
// (الحمولة نفسها هي الإحصاءات)، وومضة خفيفة على اللي اتغير.

import { useEffect, useRef, useState } from "react";
import { egp } from "@/lib/format";
import type { VillageStats } from "@/lib/types";
import { useRealtime } from "@/lib/realtime";

export default function LiveStats({ initial }: { initial: VillageStats }) {
  const { subscribe } = useRealtime();
  const [stats, setStats] = useState(initial);
  const [flash, setFlash] = useState(false);
  const statsRef = useRef(stats);
  statsRef.current = stats;

  useEffect(() => subscribe((e) => {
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

  return (
    <div className="stats">
      <div className="stat">
        <b className={flash ? "live-flash" : ""}>{egp(stats.totalDonationAmount)}</b>
        إجمالي التبرعات اللي وصلت
        {flash && <small className="live-note">▲ اتحدثت دلوقتي</small>}
      </div>
      <div className="stat"><b>{stats.totalClosedCases}</b>حالة اكتملت واتسلمت</div>
      <div className="stat"><b>{stats.totalDeliveredItems}</b>مساعدة عينية اتسلمت</div>
    </div>
  );
}
