import type { Metadata } from "next";
import IdentityFlow from "@/components/identity-flow";
export const metadata: Metadata = { title: "تأكيد الهوية" };
export default function IdentityPage() {
  return <div className="wrap"><section>
    <h2 style={{ textAlign: "center" }}>تأكيد الهوية</h2>
    <IdentityFlow />
  </section></div>;
}
