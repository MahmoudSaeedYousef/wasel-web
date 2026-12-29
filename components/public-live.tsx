"use client";

// صفحة عامة من الخادم حية: إعداد عام أو قنوات دفع أو إصدار
// تطبيق اتغير يعيد جلب الصفحة بصمت، فأرقام التحويل المعلنة
// واسم القرية واللجنة ما تفضلش على لقطة الفتح.

import { useRouter } from "next/navigation";
import { useDebouncedRefresh } from "@/lib/realtime";
import { PUBLIC_SETTINGS_EVENTS } from "@/lib/realtime-logic";

export default function PublicLive() {
  const router = useRouter();
  useDebouncedRefresh(() => router.refresh(),
    (e) => PUBLIC_SETTINGS_EVENTS.has(e.eventType));
  return null;
}
