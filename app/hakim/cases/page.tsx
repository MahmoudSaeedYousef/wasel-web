import type { Metadata } from "next";
import { HakimReviewFlow } from "@/components/hakim-flow";
export const metadata: Metadata = { title: "المراجعة" };
export default function HakimCasesPage() {
  return (
    <div className="wrap"><section>
      <HakimReviewFlow />
    </section></div>
  );
}
