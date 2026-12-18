import type { Metadata } from "next";
import { HakimCaseFlow } from "@/components/hakim-flow";
export const metadata: Metadata = { title: "مراجعة حالة" };
export default async function HakimCasePage({
  params,
}: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="wrap"><section>
      <HakimCaseFlow caseId={id} />
    </section></div>
  );
}
