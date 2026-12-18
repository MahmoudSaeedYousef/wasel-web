import type { Metadata } from "next";
import { ResearcherTaskFlow } from "@/components/researcher-flow";
export const metadata: Metadata = { title: "مهمة بحث" };
export default async function ResearcherTaskPage(
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return (
    <div className="wrap"><section>
      <ResearcherTaskFlow caseId={id} />
    </section></div>
  );
}
