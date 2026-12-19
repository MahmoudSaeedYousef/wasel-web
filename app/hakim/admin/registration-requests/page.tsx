import type { Metadata } from "next";
import { HakimRegistrationRequestsFlow } from "@/components/hakim-requests";
export const metadata: Metadata = { title: "طلبات التسجيل" };
export default function HakimRegistrationRequestsPage() {
  return (
    <div className="wrap"><section>
      <HakimRegistrationRequestsFlow />
    </section></div>
  );
}
