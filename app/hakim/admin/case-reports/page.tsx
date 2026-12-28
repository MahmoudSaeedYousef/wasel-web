import type { Metadata } from "next";
import { HakimCaseReportsFlow } from "@/components/hakim-case-reports";
export const metadata: Metadata = { title: "بلاغات الحالات" };
export default function HakimCaseReportsPage() {
  return (
    <div className="wrap"><section>
      <HakimCaseReportsFlow />
    </section></div>
  );
}
