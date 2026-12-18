"use client";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { getAuthUser } from "@/lib/client";
import { isStaffRole } from "@/lib/researcher";

// منع تبرع الطاقم بتوضيح صريح (قرار محمود): الباحث والحكيم ما
// يتبرعوش ولا يتعهدوا من حساب الشغل، لا لحالة ولا تبرع عام، عشان
// البحث والمراجعة يفضلوا منفصلين عن التبرع. الباك إند مش بيمنع،
// فالمنع هنا في الواجهة وموثق في وصف الـPR.
export function StaffDonateNotice({ general }: { general?: boolean }) {
  const { user } = useAuth();
  const roleText = (user?.role ?? "").toLowerCase() === "hakim"
    ? "الحكيم" : "باحث";
  return (
    <div className="staff-lock" role="note">
      <span className="staff-lock-icon" aria-hidden="true">🔒</span>
      <div>
        <b>التبرع والتعهد مش متاحين لحسابات الطاقم</b>
        <p>
          إنت داخل ك{roleText}، فمش هتقدر {general ? "تعمل تبرع عام" : "تتبرع أو تتعهد"}
          {" "}من الحساب ده، عشان شغل البحث والمراجعة يفضل منفصل عن التبرع.
        </p>
      </div>
    </div>
  );
}

export default function StaffGate({ general, children }: {
  general?: boolean; children: React.ReactNode;
}) {
  const { status, user } = useAuth();
  // الدور المحفوظ بيتقرأ فورًا على الجهاز عشان الطاقم ما يشوفش
  // نموذج التبرع لحظة، ونسخة الخادم للزائر بتفضل زي ما هي.
  const [storedStaff] = useState(
    () => typeof window !== "undefined" && isStaffRole(getAuthUser()?.role));
  if (storedStaff || (status === "authenticated" && isStaffRole(user?.role)))
    return <StaffDonateNotice general={general} />;
  return <>{children}</>;
}
