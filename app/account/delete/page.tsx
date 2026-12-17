import type { Metadata } from "next";
import DeleteAccountFlow from "@/components/delete-account-flow";
export const metadata: Metadata = { title: "طلب حذف الحساب" };
export default function DeleteAccountPage() {
  return <div className="wrap"><section>
    <h2 style={{ textAlign: "center" }}>طلب حذف الحساب</h2>
    <DeleteAccountFlow />
  </section></div>;
}
