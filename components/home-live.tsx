"use client";

// عضوية الرئيسية حية: حالة اتنشرت أو اكتملت أو اتغطت تعهداتها
// تعيد جلب الصفحة من الخادم بصمت، فحملة الأسبوع والشبكة وعدّادات
// الشغالة/العاجلة ما تفضلش على لقطة الفتح. أرقام كل كارت بتتحدث
// لوحدها من CaseCard، وده للي بيغيّر مين ظاهر أصلًا.

import { useRouter } from "next/navigation";
import { useDebouncedRefresh } from "@/lib/realtime";
import {
  CASE_REFRESH_EVENTS, isAppSettingChanged, isAttachmentOnlyCaseChange,
} from "@/lib/realtime-logic";

export default function HomeLive() {
  const router = useRouter();
  useDebouncedRefresh(() => router.refresh(), (e) =>
    (CASE_REFRESH_EVENTS.has(e.eventType)
      && e.eventType !== "DonationQueueChanged"
      && !isAttachmentOnlyCaseChange(e))
    // إعداد عام اتغير (قرية/لجنة/واتساب): الصفحة والهيدر من الخادم
    || isAppSettingChanged(e));
  return null;
}
