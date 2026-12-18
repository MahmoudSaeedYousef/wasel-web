import type { Metadata } from "next";
import { HakimAppSettingsFlow } from "@/components/hakim-admin-settings";
export const metadata: Metadata = { title: "إعدادات واصل" };
export default function HakimSettingsPage() {
  return (
    <div className="wrap"><section>
      <HakimAppSettingsFlow />
    </section></div>
  );
}
