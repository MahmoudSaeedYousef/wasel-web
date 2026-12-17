import type { Metadata } from "next";
import CreateCaseFlow from "@/components/create-case-flow";
export const metadata: Metadata = { title: "اطلب مساعدة" };
export default function CreateCasePage() {
  return <div className="wrap"><section><h2 style={{ textAlign: "center" }}>اطلب مساعدة</h2><p className="section-sub" style={{ textAlign: "center" }}>لنفسك أو لحد تعرفه في القرية، واللجنة بتتحقق قبل أي نشر.</p><CreateCaseFlow /></section></div>;
}
