import type { Metadata } from "next";
import LegalFlow from "@/components/legal-flow";

export const metadata: Metadata = { title: "الخصوصية والشروط" };
export default function LegalPage() {
  return (
    <div className="wrap"><section>
      <LegalFlow />
    </section></div>
  );
}
