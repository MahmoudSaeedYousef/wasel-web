"use client";

// صفحة الحالة حية: انضمام لمجموعة الحالة طول ما الصفحة مفتوحة،
// وحدث يخصها يعيد جلب الصفحة من الخادم بصمت مجمّعًا فالأرقام
// والبنود وزر التبرع يتحدثوا من غير إعادة تحميل يدوية.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useRealtime, useDebouncedRefresh } from "@/lib/realtime";
import { CASE_REFRESH_EVENTS } from "@/lib/realtime-logic";

export default function LiveCase({ caseId }: { caseId: string }) {
  const router = useRouter();
  const { joinCase, leaveCase } = useRealtime();
  useEffect(() => {
    joinCase(caseId);
    return () => leaveCase(caseId);
  }, [caseId, joinCase, leaveCase]);
  useDebouncedRefresh(() => router.refresh(), (e) =>
    (e.caseId === caseId && CASE_REFRESH_EVENTS.has(e.eventType))
    // قنوات الدفع في خطوة التبرع، ورابط تنزيل التطبيق في الصفحة
    || e.eventType === "TransferMethodsChanged"
    || e.eventType === "AppReleaseChanged");
  return null;
}
