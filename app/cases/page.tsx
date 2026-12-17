import type { Metadata } from "next";
import { fetchCases } from "@/lib/api";
import CasesBrowser from "@/components/cases-browser";
export const metadata: Metadata = { title: "الحالات" };
export default async function CasesPage() {
  const cases = await fetchCases(60);
  return (
    <div className="wrap">
      <section>
        <h2>الحالات</h2>
        <p className="section-sub">كل حالة هنا اتحققت ميدانيًا واعتمدها الحكيم قبل النشر. مفيش نسبة بتتاخد من تبرعك.</p>
        <CasesBrowser cases={cases} />
      </section>
    </div>
  );
}
