import type { Metadata } from "next";
import { Suspense } from "react";
import TrackFlow from "@/components/track-flow";
export const metadata: Metadata = { title: "تابع تبرعك" };
export default function TrackPage() {
  return (
    <div className="wrap"><section>
      <h2 style={{ textAlign: "center" }}>تابع تبرعك</h2>
      <p className="section-sub" style={{ textAlign: "center" }}>معاك كود المتابعة؟ دخّله وشوف تبرعك وصل لفين.</p>
      <Suspense><TrackFlow /></Suspense>
    </section></div>
  );
}
