import type { Metadata } from "next";
import AuthFlow from "@/components/auth-flow";
export const metadata: Metadata = { title: "تسجيل الدخول" };
export default function LoginPage() {
  return <div className="wrap"><section><h2 style={{ textAlign: "center" }}>أهلًا بيك في واصل</h2><p className="section-sub" style={{ textAlign: "center" }}>سجّل دخولك عشان تشوف أثرك وتتابع تبرعاتك.</p><AuthFlow mode="login" /></section></div>;
}
