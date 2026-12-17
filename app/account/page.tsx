import type { Metadata } from "next";
import AccountFlow from "@/components/account-flow";
export const metadata: Metadata = { title: "حسابي" };
export default function AccountPage() {
  return <div className="wrap"><section>
    <h2 style={{ textAlign: "center" }}>حسابي</h2>
    <AccountFlow />
  </section></div>;
}
