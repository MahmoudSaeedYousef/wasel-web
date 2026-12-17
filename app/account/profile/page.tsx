import type { Metadata } from "next";
import ProfileFlow from "@/components/profile-flow";
export const metadata: Metadata = { title: "الملف الشخصي" };
export default function ProfilePage() {
  return <div className="wrap"><section>
    <h2 style={{ textAlign: "center" }}>الملف الشخصي</h2>
    <ProfileFlow />
  </section></div>;
}
