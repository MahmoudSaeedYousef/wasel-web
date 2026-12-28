import type { Metadata } from "next";
import CaseReportFlow from "@/components/case-report-flow";
export const metadata: Metadata = { title: "بلّغ عن حالة" };
export default function ReportCasePage() {
  return (
    <div className="wrap"><section>
      <CaseReportFlow />
    </section></div>
  );
}
