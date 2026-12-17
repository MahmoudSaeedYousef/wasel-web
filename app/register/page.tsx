import type { Metadata } from "next";
import AuthFlow from "@/components/auth-flow";
export const metadata: Metadata = { title: "الانضمام إلى واصل" };
export default function RegisterPage() {
  return <div className="wrap"><section><h2 style={{ textAlign: "center" }}>الانضمام إلى واصل</h2><p className="section-sub" style={{ textAlign: "center" }}>حساب واحد تتابع بيه تبرعاتك وأثرك.</p><AuthFlow mode="register" /></section></div>;
}
