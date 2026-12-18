import type { Metadata } from "next";
import { HakimTestExemptionsFlow } from "@/components/hakim-admin-settings";
export const metadata: Metadata = { title: "استثناءات التجربة" };
export default function HakimTestExemptionsPage() {
  return (
    <div className="wrap"><section>
      <HakimTestExemptionsFlow />
    </section></div>
  );
}
