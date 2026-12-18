import type { Metadata } from "next";
import { ResearcherTasksFlow } from "@/components/researcher-flow";
export const metadata: Metadata = { title: "مهامي" };
export default function ResearcherPage() {
  return (
    <div className="wrap"><section>
      <ResearcherTasksFlow />
    </section></div>
  );
}
