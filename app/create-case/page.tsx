import type { Metadata } from "next";
import CreateCaseFlow from "@/components/create-case-flow";
import CreateCaseGate from "@/components/add-case-gate";
export const metadata: Metadata = { title: "اطلب مساعدة" };
export default function CreateCasePage() {
  // المرحلة الأولى: الصفحة للباحث والحكيم بس، وغيرهم يقابل رسالة
  // محترمة من غير ما النموذج يتركّب (lib/phase-one).
  return <div className="wrap"><section><CreateCaseGate><h2 style={{ textAlign: "center" }}>تقديم حالة جديدة</h2><p className="section-sub" style={{ textAlign: "center" }}>لنفسك أو لحد تعرفه في القرية، واللجنة بتتحقق قبل أي نشر.</p><CreateCaseFlow /></CreateCaseGate></section></div>;
}
