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
}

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

// أرقام عربية (٠١٢٣) وفارسية تتحول لإنجليزية قبل الفحص والإرسال.
export function normalizePhone(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[\s-]/g, "");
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
