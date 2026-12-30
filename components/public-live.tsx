"use client";

// إعداد عام اتغير يعيد جلب الصفحة بصمت من الخادم، فالهيدر
// والفوتر (اسم القرية واللجنة ورقم واتساب الدعم) وبيانات
// الصفحة العامة ما تفضلش على لقطة الفتح. مركّب في الـlayout
// فبيغطي كل الصفحات، مش صفحات بعينها. المفاتيح الداخلية
// للحكيم ما بتحدّثش الصفحة من تحت إيده وهو بيعدّل إعدادات.

import { useRouter } from "next/navigation";
import { useDebouncedRefresh } from "@/lib/realtime";
import { isAppSettingChanged } from "@/lib/realtime-logic";

// المفاتيح العامة اللي الباك إند بيبعتها للعامة في
// AppSettingChanged واللي بتظهر في الهيدر والفوتر والصفحات.
const PUBLIC_SETTING_KEYS = [
  "support.whatsappNumber", "support.whatsappDisplay",
  "village.name", "committee.name",
  "feedback.enabled", "caseReports.enabled",
];

export default function PublicLive() {
  const router = useRouter();
  useDebouncedRefresh(() => router.refresh(),
    (e) => isAppSettingChanged(e, ...PUBLIC_SETTING_KEYS)
      || e.eventType === "TransferMethodsChanged"
      || e.eventType === "AppReleaseChanged");
  return null;
}
