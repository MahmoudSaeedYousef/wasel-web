import type { Metadata } from "next";
import { HakimErrorLogsFlow } from "@/components/hakim-admin-settings";
export const metadata: Metadata = { title: "سجل الأخطاء" };
export default function HakimErrorLogsPage() {
  return (
    <div className="wrap"><section>
      <HakimErrorLogsFlow />
    </section></div>
  );
}
