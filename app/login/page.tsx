import type { Metadata } from "next";
import AuthFlow from "@/components/auth-flow";
export const metadata: Metadata = { title: "تسجيل الدخول" };
export default async function LoginPage({
  searchParams,
}: { searchParams: Promise<{ returnTo?: string }> }) {
  const { returnTo } = await searchParams;
  return <div className="wrap"><section>
    <h2 style={{ textAlign: "center" }}>مرحبًا بك في واصل</h2>
    <p className="section-sub" style={{ textAlign: "center" }}>سجّل دخولك عشان تكمل من مكان ما وقفت.</p>
    <AuthFlow mode="login" returnTo={returnTo} />
  </section></div>;
}
