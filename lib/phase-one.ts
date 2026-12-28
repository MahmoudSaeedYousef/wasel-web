"use client";
import { useState } from "react";
import { useAuth } from "./auth";
import { getAuthUser, getToken } from "./client";
import { isRegistrationPending } from "./account";
import { isStaffRole } from "./researcher";

// المرحلة الأولى (قرار محمود ولجنة الزكاة، 2026-12-27): إضافة
// الحالات لفريق اللجنة بس (الباحث والحكيم) لحد ما اللجنة تخلص
// الحالات الورقية اللي شغالة عليها، عشان ما يجيش سيل طلبات مكررة
// قبل ما الناس تفهم واصل. ده وضع مؤقت: الفتح لكل الناس لاحقًا
// بيكون بقلب العلم ده لـ false هنا بس — فلو الإضافة الحالي
// (الزائر يملأ ويسجل دخول ويوثق هويته عند الإرسال) باقي في الكود
// تحت الغطا وما اتمسحش. الباك إند بيفرض نفس القاعدة (403 بكود
// PHASE_ONE_STAFF_ONLY لغير الطاقم، و401 للزائر)؛ اللي هنا إخفاء
// المداخل ومنع الصفحة في الواجهة بس.
export const PHASE_ONE_STAFF_ONLY_ADD_CASE = true;

export const PHASE_ONE_ADD_CASE_MESSAGE =
  "إضافة الحالات متاحة حالياً لفريق اللجنة فقط.";

export function canAddCaseRole(
  role?: string | null,
  registrationStatus?: string | null,
): boolean {
  if (!PHASE_ONE_STAFF_ONLY_ADD_CASE) return true;
  return isStaffRole(role) && !isRegistrationPending(registrationStatus);
}

// "unknown" أثناء حل الجلسة: المدخل ما يظهرش أبدًا قبل ما نتأكد
// إن اللي داخل باحث/حكيم، فغير المستحق ما يشوفش الزائد لحظة.
// الدور المحفوظ على الجهاز بيتقرأ فورًا (نفس نمط StaffGate) عشان
// الطاقم يشوف مدخله من غير وميض اختفاء، وبعد حل الجلسة الحكم
// للجلسة الحالية وحدها.
export type AddCaseAccess = "yes" | "no" | "unknown";

export function useAddCaseAccess(): AddCaseAccess {
  const { status, user } = useAuth();
  const [storedStaff] = useState(
    () => typeof window !== "undefined" && !!getToken()
      && canAddCaseRole(getAuthUser()?.role, getAuthUser()?.registrationStatus));
  if (!PHASE_ONE_STAFF_ONLY_ADD_CASE) return "yes";
  if (status === "authenticated")
    return canAddCaseRole(user?.role, user?.registrationStatus) ? "yes" : "no";
  if (status === "guest") return "no";
  return storedStaff ? "yes" : "unknown";
}
