import type { Metadata } from "next";
import ChangePasswordFlow from "@/components/change-password-flow";
export const metadata: Metadata = { title: "تغيير كلمة السر" };
export default function ChangePasswordPage() {
  return <div className="wrap"><section>
    <h2 style={{ textAlign: "center" }}>تغيير كلمة السر</h2>
    <ChangePasswordFlow />
  </section></div>;
}
