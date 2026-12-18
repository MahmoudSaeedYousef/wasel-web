import type { Metadata } from "next";
import LegalFlow from "@/components/legal-flow";

export const metadata: Metadata = { title: "سياسة الخصوصية" };
export default function PrivacyPage() {
  return (
    <div className="wrap"><section>
      <LegalFlow initialTab="privacy" />
    </section></div>
  );
}
