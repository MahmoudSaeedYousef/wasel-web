import type { Metadata } from "next";
import { Suspense } from "react";
import ResetPasswordFlow from "@/components/reset-password-flow";
export const metadata: Metadata = { title: "تعيين كلمة سر جديدة" };
export default function ResetPasswordPage() {
  return <div className="wrap"><section>
    <h2 style={{ textAlign: "center" }}>تعيين كلمة سر جديدة</h2>
    <p className="section-sub" style={{ textAlign: "center" }}>
      الرابط ده وصلك بعد موافقة الحكيم على طلب الاسترداد.
    </p>
    <Suspense><ResetPasswordFlow /></Suspense>
  </section></div>;
}
