// أنواع ومساعدات حسابي — أشكال الردود من باك إند pre-test:
// GET /api/users/profile -> Result<UserProfileDto>
// GET/POST/DELETE /api/account/deletion-request
export interface UserProfile {
  id: string;
  fullName: string;
  phoneNumber: string;
  createdAt: string;
  points: number;
  title: string;
  role: string;
  identityStatus: "NotSubmitted" | "Pending" | "Verified" | "Rejected" | string;
  identityRejectedReason: string | null;
  totalDonationsCount: number;
  badges: string[];
  identityReviewedAt: string | null;
  canViewLogs: boolean;
  governorate: string | null;
  village: string | null;
  // حالة موافقة التسجيل (قرار 2026-12-19): المنتظر يتصفح ويتبرع
  // كضيف فقط لحد ما الحكيم يوافق.
  registrationStatus?: "Approved" | "PendingApproval" | "Rejected" | string | null;
  registrationRejectedReason?: string | null;
}

export const REGISTRATION_PENDING_MESSAGE =
  "حسابك بانتظار موافقة الحكيم. تقدر تتصفح وتتبرع كضيف لحد ما يوافق، "
  + "وإنشاء الحالات والتعهد العيني والتبرع باسم حسابك بيفتحوا بعد الموافقة.";

export const isRegistrationPending = (
  status?: string | null,
) => status === "PendingApproval";

export interface AccountDeletionStatus {
  status: string;
  requestedAt: string;
  scheduledDeletionAt: string;
}

// العودة بعد الدخول لمسار داخلي بس: لا روابط خارجية ولا // ولا
// صفحات الدخول نفسها، عشان ما تبقاش ثغرة تحويل مفتوح.
export function safeReturnTo(value: string | null | undefined): string {
  if (!value) return "/account";
  let path = value.trim();
  try { path = decodeURIComponent(path); } catch { return "/account"; }
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")
      || path.includes("://") || /[\u0000-\u001f]/.test(path)) return "/account";
  const base = path.split(/[?#]/)[0];
  if (base === "/login" || base === "/register") return "/account";
  return path;
}

// تطبيع الهاتف لصيغة واحدة 01xxxxxxxxx قبل الفحص والإرسال والعرض
// (قرار 11): أرقام عربية وفارسية، و+20 و0020 و20 في الأول، ومسافات
// وشرطات وأقواس بتتشال، زي الباك إند بالظبط.
export function normalizePhone(value: string): string {
  let v = value
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[\s\-()]/g, "");
  if (v.startsWith("+20")) v = `0${v.slice(3)}`;
  else if (v.startsWith("0020")) v = `0${v.slice(4)}`;
  else if (/^20\d{10}$/.test(v)) v = `0${v.slice(2)}`;
  return v;
}

export function isEgyptianMobile(value: string): boolean {
  return /^01[0125]\d{8}$/.test(normalizePhone(value));
}

export const IDENTITY_LABEL: Record<string, string> = {
  NotSubmitted: "الهوية لسه ما اتوثقتش",
  Pending: "الهوية بانتظار المراجعة",
  Verified: "الهوية موثّقة",
  Rejected: "صورة الهوية مرفوضة",
};

export function memberSince(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `عضو من ${new Intl.DateTimeFormat("ar-EG", { month: "long", year: "numeric" }).format(d)}`;
}

export function arabicDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "long", year: "numeric" }).format(d);
}
