import type { Metadata } from "next";
import LegalFlow from "@/components/legal-flow";

export const metadata: Metadata = { title: "شروط الاستخدام" };
export default function TermsPage() {
  return (
    <div className="wrap"><section>
      <LegalFlow initialTab="terms" />
    </section></div>
  );
}
