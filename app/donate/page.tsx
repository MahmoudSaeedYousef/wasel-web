import type { Metadata } from "next";
import { fetchTransferMethods } from "@/lib/api";
import DonateFlow from "@/components/donate-flow";
import StaffGate from "@/components/staff-gate";
export const metadata: Metadata = { title: "تبرع عام" };
export default async function DonatePage({ searchParams }: {
  searchParams: Promise<{ purpose?: string }>;
}) {
  const { purpose } = await searchParams;
  const transfer = await fetchTransferMethods();
  return (
    <div className="wrap"><section>
      <h2 style={{ textAlign: "center" }}>تبرع عام</h2>
      <p className="section-sub" style={{ textAlign: "center" }}>مش لازم تختار حالة بعينها، تبرعك بيتصنف وبيروح لمكانه الصح.</p>
      <StaffGate general><DonateFlow methods={transfer.methods} methodsError={transfer.error} initialPurpose={purpose} /></StaffGate>
    </section></div>
  );
}
