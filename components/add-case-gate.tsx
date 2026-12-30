"use client";
import Link from "next/link";
import {
  PHASE_ONE_ADD_CASE_MESSAGE, useAddCaseAccess,
} from "@/lib/phase-one";

// مداخل وبوابة إضافة حالة في المرحلة الأولى (lib/phase-one):
// الباحث والحكيم بس يشوفوا المدخل ويفتحوا الصفحة، وغيرهم —
// زائر أو مستخدم عادي أو حساب منتظر الاعتماد — ما يشوفش مدخل
// أصلًا، والدخول المباشر على /create-case بيقابل رسالة محترمة
// من غير ما النموذج يتركّب (فلا بيانات تتكشف ولا مسودة تتلمس).

export function HeaderAddCaseLink() {
  const access = useAddCaseAccess();
  if (access !== "yes") return null;
  return <Link href="/create-case">إضافة حالة</Link>;
}

export default function CreateCaseGate({ children }: {
  children: React.ReactNode;
}) {
  const access = useAddCaseAccess();
  if (access === "yes") return <>{children}</>;
  if (access === "unknown")
    return <div className="panel wide" style={{ textAlign: "center" }}>بنحمّل…</div>;
  return (
    <div className="panel wide" style={{ textAlign: "center" }}>
      <h3 style={{ fontSize: 21 }}>{PHASE_ONE_ADD_CASE_MESSAGE}</h3>
      <p style={{ color: "#3E5A60", margin: "10px 0 18px" }}>
        اللجنة شغالة دلوقتي على الحالات اللي عندها، وتقديم الحالات
        هيتفتح لكل الناس بعدين. تقدر في الوقت ده تشوف الحالات
        المنشورة وتساهم فيها، ولو تعرف أسرة محتاجة مساعدة تقدر
        تستخدم «بلّغ عن حالة» من غير حساب.
      </p>
      <p style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
        <Link className="btn btn-primary" href="/cases">شوف الحالات</Link>
        <Link className="btn btn-ghost" href="/report-case">بلّغ عن حالة</Link>
      </p>
    </div>
  );
}
