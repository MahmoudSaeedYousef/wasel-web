import type { Metadata } from "next";
import UpdatesFlow from "@/components/updates-flow";

export const metadata: Metadata = { title: "تحديثاتك" };

export default function UpdatesPage() {
  return (
    <div className="wrap">
      <section>
        <UpdatesFlow />
      </section>
    </div>
  );
}
