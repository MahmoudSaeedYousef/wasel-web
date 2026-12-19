import type { Metadata } from "next";
import { HakimPasswordResetRequestsFlow } from "@/components/hakim-requests";
export const metadata: Metadata = { title: "طلبات استرداد كلمة السر" };
export default function HakimPasswordResetRequestsPage() {
  return (
    <div className="wrap"><section>
      <HakimPasswordResetRequestsFlow />
    </section></div>
  );
}
