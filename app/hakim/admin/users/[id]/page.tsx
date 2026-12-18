import type { Metadata } from "next";
import { HakimUserDetailFlow } from "@/components/hakim-admin";
export const metadata: Metadata = { title: "تفاصيل الحساب" };
export default async function HakimUserPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ phone?: string }>;
}) {
  const { id } = await params;
  const { phone } = await searchParams;
  return (
    <div className="wrap"><section>
      <HakimUserDetailFlow userId={id} phone={phone} />
    </section></div>
  );
}
