"use client";
import { apiFetch } from "./client";

// رسالة خطأ عربية من جسم رد الباك إند: message أو errors (مصفوفة أو
// أكواد). الكود الخام ما يوصلش للمستخدم أبدًا.
// أكواد أخطاء ثابتة من الباك إند (عقد قرارات 2026-12-19) بتتترجم
// هنا لرسالة عربية بسيطة، والكود الخام ما يوصلش للمستخدم أبدًا.
export const API_ERROR_CODE_MESSAGE: Record<string, string> = {
  REGISTRATION_PENDING:
    "حسابك بانتظار موافقة الحكيم. تقدر تتصفح وتتبرع كضيف لحد ما يوافق.",
  REGISTRATION_REJECTED:
    "طلب تسجيلك اترفض. تواصل مع إدارة واصل لو محتاج مساعدة.",
  PHONE_ALREADY_REGISTERED:
    "رقم الموبايل ده مسجل قبل كده. سجّل دخولك بيه، أو جرّب رقم تاني.",
  VILLAGE_REQUIRED: "اكتب اسم القرية، هي مطلوبة عشان نعرف مكانك.",
  RECEIPT_REQUIRED: "إيصال التحويل مطلوب مع طلب الدفع.",
  SUSPENSION_REASON_REQUIRED: "اكتب إيه الناقص عشان المتبرع يكمله.",
  DONATION_NOT_PENDING: "طلب الدفع ده مش قيد المراجعة دلوقتي، حدّث الصفحة.",
  REJECTION_REASON_REQUIRED: "سبب الرفض مطلوب، اكتبه قبل ما تأكد.",
  IDENTITY_REJECTION_REASON_REQUIRED: "سبب رفض الهوية مطلوب، اكتبه قبل ما تأكد.",
  ACCOUNT_SUSPENDED:
    "الحساب موقوف حاليًا. تواصل مع إدارة واصل لو محتاج مساعدة.",
  RESET_LINK_INVALID: "رابط تعيين كلمة السر ده مش صالح. اعمل طلب جديد من صفحة الدخول.",
  RESET_LINK_EXPIRED:
    "مهلة الرابط خلصت (٣٠ دقيقة). اعمل طلب جديد من صفحة الدخول وهنبعتلك رابط جديد.",
  RESET_LINK_USED: "الرابط ده اتستخدم قبل كده. اعمل طلب جديد من صفحة الدخول.",
  PASSWORD_TOO_SHORT: "كلمة السر لازم تكون 6 حروف على الأقل.",
};

export function apiErrorCode(body: unknown): string | null {
  const b = body as { code?: unknown; errors?: unknown } | null;
  if (typeof b?.code === "string" && b.code.trim()) return b.code.trim();
  if (Array.isArray(b?.errors)) {
    const first = b.errors.find(
      (e): e is string => typeof e === "string"
        && /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(e.trim()));
    if (first) return first.trim();
  }
  return null;
}

export function apiErrorMessage(body: unknown, fallback: string): string {
  const b = body as { message?: unknown; errors?: unknown } | null;
  const code = apiErrorCode(body);
  // رسالة السيرفر العربية أوضح لما فيها تفصيل (زي سبب رفض التسجيل)،
  // فالكود بيترجم بس لو مفيش رسالة عربية جاهزة.
  const serverMessage = typeof b?.message === "string" && b.message.trim()
    && !/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(b.message.trim())
    ? b.message : null;
  if (code && API_ERROR_CODE_MESSAGE[code] && !serverMessage)
    return API_ERROR_CODE_MESSAGE[code];
  const looksLikeCode = (s: string) => /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(s.trim());
  if (typeof b?.message === "string" && b.message.trim() && !looksLikeCode(b.message))
    return b.message;
  if (Array.isArray(b?.errors)) {
    const first = b.errors.find(
      (e): e is string => typeof e === "string" && !!e.trim() && !looksLikeCode(e));
    if (first) return first;
  }
  if (Array.isArray(body)) {
    const first = (body as unknown[]).find(
      (e): e is string => typeof e === "string" && !!e.trim() && !looksLikeCode(e));
    if (first) return first;
  }
  return fallback;
}

let whatsAppCache: string | null | undefined;

// رقم واتساب الدعم من إعدادات الموقع العامة، مش مكتوب في الكود.
export async function supportWhatsApp(): Promise<string | null> {
  if (whatsAppCache !== undefined) return whatsAppCache;
  try {
    const res = await apiFetch("/api/settings/public");
    const body = await res.json().catch(() => ({}));
    const num = String(body?.data?.supportWhatsAppNumber ?? "").replace(/\D/g, "");
    whatsAppCache = num || null;
  } catch { whatsAppCache = null; }
  return whatsAppCache;
}

export function whatsAppLink(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

// الساعات الباقية بصياغة التطبيق: ساعة/ساعتان/ساعات/ساعة.
export function hoursLeftText(hours: number): string {
  if (hours <= 0) return "سيلغى في أي لحظة";
  if (hours === 1) return "تبقّى ساعة واحدة قبل الإلغاء التلقائي";
  if (hours === 2) return "تبقّى ساعتان قبل الإلغاء التلقائي";
  if (hours <= 10) return `تبقّى ${hours} ساعات قبل الإلغاء التلقائي`;
  return `تبقّى ${hours} ساعة قبل الإلغاء التلقائي`;
}

export function hoursFromDeadline(deadline?: string | null): number | null {
  if (!deadline) return null;
  const ms = new Date(deadline).getTime() - Date.now();
  return Number.isFinite(ms) ? Math.max(0, Math.ceil(ms / 3600000)) : null;
}

// حدود رفع الإيصال من السيرفر نفسه (GET /api/settings/uploads)،
// والافتراضي نفس قيم الباك إند لو الجلب فشل: صورة ١٫٢ ميجا وPDF ٥ ميجا.
export interface UploadLimits { imageMaxBytes: number; documentMaxBytes: number }
export const DEFAULT_UPLOAD_LIMITS: UploadLimits = {
  imageMaxBytes: 1200 * 1024,
  documentMaxBytes: 5 * 1024 * 1024,
};
let uploadLimitsCache: UploadLimits | null = null;
export async function fetchUploadLimits(): Promise<UploadLimits> {
  if (uploadLimitsCache) return uploadLimitsCache;
  try {
    const res = await apiFetch("/api/settings/uploads");
    const body = await res.json().catch(() => ({}));
    const d = body?.data ?? {};
    uploadLimitsCache = {
      imageMaxBytes: typeof d.imageMaxBytes === "number" && d.imageMaxBytes > 0
        ? d.imageMaxBytes : DEFAULT_UPLOAD_LIMITS.imageMaxBytes,
      documentMaxBytes: typeof d.documentMaxBytes === "number" && d.documentMaxBytes > 0
        ? d.documentMaxBytes : DEFAULT_UPLOAD_LIMITS.documentMaxBytes,
    };
  } catch { uploadLimitsCache = DEFAULT_UPLOAD_LIMITS; }
  return uploadLimitsCache;
}

export const isReceiptPdf = (f: File) =>
  f.type === "application/pdf" || /\.pdf$/i.test(f.name);
export const isReceiptImage = (f: File) =>
  f.type === "image/jpeg" || f.type === "image/png"
  || /\.(jpe?g|png)$/i.test(f.name);

const mbText = (bytes: number) => {
  const mb = bytes / (1024 * 1024);
  return `${new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 1 }).format(mb)} ميجا`;
};
export function fileSizeText(bytes: number): string {
  if (bytes < 1024 * 1024)
    return `${new Intl.NumberFormat("ar-EG").format(Math.max(1, Math.round(bytes / 1024)))} كيلوبايت`;
  return mbText(bytes);
}

// تحقق الإيصال على الجهاز قبل الإرسال بحدود السيرفر نفسها،
// فالرفض بيبان قبل ما المتبرع يبعت مش بعده.
export function receiptFileError(f: File, limits: UploadLimits): string | null {
  if (isReceiptPdf(f)) {
    return f.size > limits.documentMaxBytes
      ? `ملف الـPDF ده أكبر من ${mbText(limits.documentMaxBytes)}. اختار ملف أصغر، أو ارفع الإيصال صورة لحد ${mbText(limits.imageMaxBytes)}.`
      : null;
  }
  if (isReceiptImage(f)) {
    return f.size > limits.imageMaxBytes
      ? `الصورة دي أكبر من ${mbText(limits.imageMaxBytes)}. اختار صورة أصغر، أو ارفع الإيصال PDF لحد ${mbText(limits.documentMaxBytes)}.`
      : null;
  }
  return "الإيصال لازم يكون صورة JPG أو PNG أو ملف PDF.";
}

// حد المحاولات 429: رسالة هادية واحدة لكل التدفقات، واللي اتكتب
// أو اتختار يفضل محفوظ زي ما هو لحد ما يحاول تاني.
export function rateLimitRetrySeconds(res: Response, body: unknown): number | null {
  if (res.status !== 429) return null;
  const b = body as { retryAfterSeconds?: unknown } | null;
  const retry = Number(res.headers.get("Retry-After") ?? b?.retryAfterSeconds ?? 0);
  return retry > 0 ? retry : 0;
}
export const rateLimitText = (retrySeconds: number | null, savedText: string) =>
  "استنى شوية قبل ما تحاول تاني. وصلنا لعدد المحاولات المسموح بيه في وقت قصير، "
  + `وده إجراء حماية. ${savedText}`
  + (retrySeconds ? ` تقدر تحاول تاني بعد حوالي ${Math.ceil(retrySeconds / 60)} دقيقة.` : "")
  + " محتاج مساعدة؟ كلمنا واتساب وهنساعدك على طول.";
