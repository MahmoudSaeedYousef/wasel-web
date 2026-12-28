import type { Metadata } from "next";
import { HakimFeedbackFlow } from "@/components/hakim-feedback";
export const metadata: Metadata = { title: "شكاوى واقتراحات" };
export default function HakimFeedbackPage() {
  return (
    <div className="wrap"><section>
      <HakimFeedbackFlow />
    </section></div>
  );
}
