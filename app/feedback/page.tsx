import type { Metadata } from "next";
import FeedbackFlow from "@/components/feedback-flow";
export const metadata: Metadata = { title: "شكوى أو اقتراح" };
export default function FeedbackPage() {
  return (
    <div className="wrap"><section>
      <FeedbackFlow />
    </section></div>
  );
}
