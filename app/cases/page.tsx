import type { Metadata } from "next";
import { fetchCasesPage } from "@/lib/api";
import { scanOpenCases } from "@/lib/cases-scan";
import CasesBrowser from "@/components/cases-browser";
import CaseReportEntry from "@/components/case-report-entry";
export const metadata: Metadata = { title: "الحالات" };
export default async function CasesPage() {
  const initial = await scanOpenCases(
    (page, pageSize) => fetchCasesPage({ statuses: "Published", page, pageSize }),
    { page: 1, skip: 0 }, 12);
  return (
    <div className="wrap">
      <section>
        <h2>الحالات</h2>
        <p className="section-sub">كل حالة هنا اتحققت ميدانيًا واعتمدها الحكيم قبل النشر. مفيش نسبة بتتاخد من تبرعك.</p>
        <CaseReportEntry />
        <CasesBrowser initial={{
          items: initial.items, nextCursor: initial.nextCursor,
          hasMore: initial.hasMore, error: initial.error,
        }} />
      </section>
    </div>
  );
}
