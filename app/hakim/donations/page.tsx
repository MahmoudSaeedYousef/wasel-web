import type { Metadata } from "next";
import { HakimDonationsFlow } from "@/components/hakim-donations";
export const metadata: Metadata = { title: "تبرعات الحكيم" };
export default function HakimDonationsPage() {
  return (
    <div className="wrap"><section>
      <HakimDonationsFlow />
    </section></div>
  );
}
