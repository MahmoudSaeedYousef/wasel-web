import type { Metadata } from "next";
import SettingsFlow from "@/components/settings-flow";

export const metadata: Metadata = { title: "الإعدادات" };
export default function SettingsPage() {
  return (
    <div className="wrap"><section>
      <h2 style={{ textAlign: "center" }}>الإعدادات</h2>
      <SettingsFlow />
    </section></div>
  );
}
