import type { WaselCase, TransferMethod, PublicSettings, VillageStats } from "./types";

export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE || "https://wasel.orderly365.top").replace(/\/$/, "");
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://wasel.orderly365.top").replace(/\/$/, "");

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const url = path.startsWith("http") ? path
    : `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
  // og:image وصور العرض https دايمًا حتى لو البروكسي ما بعتش
  // X-Forwarded-Proto وطلع الرابط http من الباك إند.
  try {
    const u = new URL(url);
    if (u.protocol === "http:" && u.hostname === new URL(API_BASE).hostname)
      u.protocol = "https:";
    return u.toString();
  } catch { return url; }
}

// نتيجة الجلب بتفرّق بين «الخادم رد» و«حصل عطل»: العطل ما يتحولش أبدًا
// لقائمة فاضية أو صفحة «مش موجودة» لحالة موجودة.
export type FetchResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number | null };

async function getJson<T>(path: string): Promise<FetchResult<T>> {
  try {
    // بيانات الحالات ما تتخزنش على الخادم: التنقل بين الرئيسية
    // وصفحة الحالات بعد تبرع كان بيرجع أرقام لحد 60 ثانية قديمة،
    // فالصفحة اللي ما كانتش مفتوحة وقت الحدث تفضل على القديم.
    // الإعدادات وطرق الدفع ثابتة نسبيًا فتفضل مخزنة.
    const res = await fetch(`${API_BASE}${path}`,
      path.startsWith("/api/cases")
        ? { cache: "no-store" }
        : { next: { revalidate: 60 } });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch { return { ok: false, status: null }; }
}

export interface CasesQuery {
  search?: string;
  /** قيم CaseItemType في الباك إند: Monetary=1, PhysicalItem=2, DebtType=3, HospitalityType=4 */
  category?: number;
  urgent?: boolean;
  /** الباك إند بيدعم deadline وfulfilledAt، والافتراضي الأحدث إنشاءً */
  sort?: "deadline" | "fulfilledAt";
  statuses?: string;
  page?: number;
  pageSize?: number;
}

export interface CasesPage {
  cases: WaselCase[];
  totalCount: number;
  totalPages: number;
  pageNumber: number;
  error: boolean;
}

export function buildCasesPath(q: CasesQuery): string {
  const p = new URLSearchParams();
  p.set("pageNumber", String(q.page ?? 1));
  p.set("pageSize", String(q.pageSize ?? 12));
  if (q.search?.trim()) p.set("searchTerm", q.search.trim());
  if (q.category) p.set("categoryFilter", String(q.category));
  if (q.urgent) p.set("isUrgent", "true");
  if (q.sort) p.set("sortBy", q.sort);
  if (q.statuses) p.set("statuses", q.statuses);
  return `/api/cases?${p.toString()}`;
}

// تنقية دفاعية: بيانات صاحب الحالة الخاصة وسبب الرفض ما يدخلوش أبدًا
// نسخة الخادم العامة ولا حمولة الصفحة، حتى لو الباك إند رجّعهم.
// صاحب الحالة بيجيبهم بجلب موثّق من المتصفح بس.
function isProtectedUpload(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const path = url.startsWith("http") ? new URL(url).pathname : url;
    return path.startsWith("/uploads/");
  } catch { return false; }
}

export function sanitizePublicCase(c: WaselCase): WaselCase {
  // التحميل الأول من الخادم من غير توكن فيرجع رابط الصورة العام
  // /c/{id}/images/{attachmentId}، لكن إعادة الجلب اللحظية من
  // المتصفح بالتوكن ترجع الرد الموثّق وغلافه /uploads/... المحمي:
  // nginx ما بيوجّهش /uploads للباك إند أصلًا (404) و/api/files
  // محتاج توكن ما بيتبعتش مع وسم img، فالصورة كانت بتتكسر بعد
  // أول تحديث لحظي للمسجل. بنرجّع صور العرض للمسار العام نفسه،
  // وللحالة المنشورة بس؛ غير المنشورة بلا غلاف بدل رابط مكسور.
  const displayImages = (c.attachments ?? []).filter((a) =>
    a.kind !== "Evidence" && a.contentType?.startsWith("image/"));
  const cover = displayImages.find((a) => a.isDefault) ?? displayImages[0];
  const published = c.isPublished
    ?? (c.status === "Published" || c.status === "Fulfilled");
  return { ...c, beneficiaryContact: null, beneficiaryAddress: null,
    rejectionReason: null, donations: undefined, approvedAt: null,
    defaultImageUrl: isProtectedUpload(c.defaultImageUrl)
      ? (published
          ? (cover ? `/c/${c.id}/images/${cover.id}` : `/c/${c.id}/image`)
          : null)
      : c.defaultImageUrl,
    attachmentUrls: c.attachmentUrls?.some(isProtectedUpload)
      ? (published
          ? (displayImages.length
              ? displayImages.map((a) => `/c/${c.id}/images/${a.id}`)
              : [`/c/${c.id}/image`])
          : [])
      : c.attachmentUrls };
}

export function parseCasesPage(body: unknown, page: number): CasesPage {
  const b = body as { data?: unknown; totalCount?: number; totalPages?: number; pageNumber?: number } | null;
  const cases = Array.isArray(b?.data)
    ? (b.data as WaselCase[]).map(sanitizePublicCase) : [];
  return {
    cases,
    totalCount: typeof b?.totalCount === "number" ? b.totalCount : cases.length,
    totalPages: typeof b?.totalPages === "number" ? b.totalPages : 1,
    pageNumber: typeof b?.pageNumber === "number" ? b.pageNumber : page,
    error: false,
  };
}

export async function fetchCasesPage(q: CasesQuery): Promise<CasesPage> {
  const page = q.page ?? 1;
  const r = await getJson<unknown>(buildCasesPath(q));
  if (!r.ok) return { cases: [], totalCount: 0, totalPages: 1, pageNumber: page, error: true };
  return parseCasesPage(r.data, page);
}

export async function fetchCases(pageSize = 30): Promise<WaselCase[]> {
  return (await fetchCasesPage({ pageSize })).cases;
}

export type CaseResult =
  | { kind: "ok"; waselCase: WaselCase }
  | { kind: "not-found" }
  | { kind: "error" };

export async function fetchCaseResult(id: string): Promise<CaseResult> {
  const r = await getJson<{ data: WaselCase }>(`/api/cases/${id}`);
  if (!r.ok) return r.status === 404 ? { kind: "not-found" } : { kind: "error" };
  return r.data?.data
    ? { kind: "ok", waselCase: sanitizePublicCase(r.data.data) }
    : { kind: "not-found" };
}

export async function fetchCase(id: string): Promise<WaselCase | null> {
  const r = await fetchCaseResult(id);
  return r.kind === "ok" ? r.waselCase : null;
}

export async function fetchSettings(): Promise<PublicSettings | null> {
  const r = await getJson<{ data: PublicSettings }>("/api/settings/public");
  return r.ok ? r.data?.data ?? null : null;
}

export async function fetchTransferMethods(): Promise<{ methods: TransferMethod[]; error: boolean }> {
  const r = await getJson<{ data: TransferMethod[] }>("/api/settings/transfer-methods");
  if (!r.ok) return { methods: [], error: true };
  return {
    methods: (r.data?.data ?? []).filter((m) => m.isEnabled)
      .map((m) => ({ ...m, paymentLink: m.paymentLink ?? null })),
    error: false,
  };
}

export async function fetchStats(): Promise<VillageStats | null> {
  const r = await getJson<{ data: VillageStats }>("/api/cases/village-stats");
  return r.ok ? r.data?.data ?? null : null;
}
