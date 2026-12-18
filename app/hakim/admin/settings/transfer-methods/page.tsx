import type { Metadata } from "next";
import { HakimTransferMethodsFlow } from "@/components/hakim-admin-settings";
export const metadata: Metadata = { title: "طرق التحويل" };
export default function HakimTransferMethodsPage() {
  return (
    <div className="wrap"><section>
      <HakimTransferMethodsFlow />
    </section></div>
  );
}
