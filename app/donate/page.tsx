import type { Metadata } from "next";
import { fetchTransferMethods } from "@/lib/api";
import DonateFlow from "@/components/donate-flow";
export const metadata: Metadata = { title: "تبرع عام" };
export default async function DonatePage() {
  const transfer = await fetchTransferMethods();
  return (
    <div className="wrap"><section>
      <h2 style={{ textAlign: "center" }}>تبرع عام</h2>
      <p className="section-sub" style={{ textAlign: "center" }}>مش لازم تختار حالة بعينها، تبرعك بيتصنف وبيروح لمكانه الصح.</p>
      <DonateFlow methods={transfer.methods} methodsError={transfer.error} />
    </section></div>
  );
}
