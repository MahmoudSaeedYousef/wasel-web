import type { Metadata } from "next";
import AuthFlow from "@/components/auth-flow";
export const metadata: Metadata = { title: "الانضمام إلى واصل" };
export default async function RegisterPage({
  searchParams,
}: { searchParams: Promise<{ returnTo?: string }> }) {
  const { returnTo } = await searchParams;
  return <div className="wrap"><section>
    <h2 style={{ textAlign: "center" }}>الانضمام إلى واصل</h2>
    <p className="section-sub" style={{ textAlign: "center" }}>أكمل بياناتك للبدء في استخدام واصل</p>
    <AuthFlow mode="register" returnTo={returnTo} />
  </section></div>;
}
