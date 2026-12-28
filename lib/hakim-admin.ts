"use client";
import { apiFetch } from "./client";
import { hakimAction, jsonInit } from "./hakim";

// إدارة الحكيم (الدفعة 8): مستخدمون وهوية وأدوار، إعدادات واصل،
// طرق تحويل وسجلها، استثناءات تجربة ومفاتيح، وسجل أخطاء.
// البيانات الخاصة بتتجاب من المتصفح بتوكن الحكيم حصرًا، وأغلب فشل
// الباك إند بيرجع isSuccess=false فالفحص عليها مش على HTTP لوحدها.
// استثناءات التجربة ومفتاح الحدود ردودهم مفكوكة بلا غلاف Result.

export interface AdminUser {
  id: string;
  fullName: string;
  phoneNumber: string;
  role: string | null;
  identityStatus: string;
  lastActiveAt: string | null;
  suspensionReason: string | null;
  isActive: boolean;
  points: number;
  verifiedDeliveriesCount: number;
  createdAt: string;
  registrationStatus?: string | null;
  village?: string | null;
}

export interface UsersPage {
  items: AdminUser[];
  totalCount: number;
  totalPages: number;
  pageNumber: number;
}

export interface UsersQuery {
  pageNumber?: number;
  pageSize?: number;
  search?: string;
  role?: string;
  status?: string;
  identityStatus?: string;
  sort?: string;
}

export async function fetchAdminUsers(q: UsersQuery = {}): Promise<UsersPage> {
  const params = new URLSearchParams();
  params.set("pageNumber", String(q.pageNumber ?? 1));
  params.set("pageSize", String(q.pageSize ?? 25));
  if (q.search?.trim()) params.set("search", q.search.trim());
  if (q.role) params.set("role", q.role);
  if (q.status) params.set("status", q.status);
  if (q.identityStatus) params.set("identityStatus", q.identityStatus);
  if (q.sort) params.set("sort", q.sort);
  const res = await apiFetch(`/api/admin/users?${params}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("users-load-failed");
  return {
    items: body.data as AdminUser[],
    totalCount: Number(body.totalCount ?? body.data.length),
    totalPages: Math.max(1, Number(body.totalPages ?? 1)),
    pageNumber: Number(body.pageNumber ?? q.pageNumber ?? 1),
  };
}

// عدد منتظري مراجعة الهوية لشارة قسم الإدارة في حسابي.
export async function fetchPendingIdentityCount(): Promise<number | null> {
  try {
    const page = await fetchAdminUsers(
      { identityStatus: "Pending", pageNumber: 1, pageSize: 1 });
    return page.totalCount;
  } catch { return null; }
}

export const ROLE_LABEL: Record<string, string> = {
  Hakim: "حكيم",
  Researcher: "باحث",
  GeneralUser: "مستخدم",
};

export const IDENTITY_FILTERS = [
  { value: "", label: "الكل" },
  { value: "Pending", label: "مستني مراجعة" },
  { value: "Verified", label: "موثّق" },
  { value: "Rejected", label: "مرفوض" },
  { value: "NotSubmitted", label: "لم يقدّم" },
] as const;

export const USER_SORTS = [
  { value: "newest", label: "الأحدث انضمامًا" },
  { value: "oldest", label: "الأقدم انضمامًا" },
  { value: "points", label: "الأعلى نقاطًا" },
  { value: "deliveries", label: "الأكتر توصيلات مؤكدة" },
  { value: "name", label: "الاسم أ–ي" },
] as const;

// إعدادات واصل القابلة للتعديل: 3 مفاتيح بس من الباك إند.
export interface AppSetting {
  key: string;
  value: string;
  type: string;
  group: string;
  description: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export async function fetchAppSettings(): Promise<AppSetting[]> {
  const res = await apiFetch("/api/admin/settings/app");
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("settings-load-failed");
  return body.data as AppSetting[];
}

export const updateAppSetting = (key: string, value: string,
  displayValue?: string | null) =>
  hakimAction(`/api/admin/settings/app/${encodeURIComponent(key)}`,
    jsonInit("PUT", { value, displayValue: displayValue ?? null }),
    "ما قدرناش نحفظ الإعداد. جرّب تاني.");

export interface TransferMethod {
  id: string;
  kind: string;
  number: string;
  recipientName: string | null;
  displayOrder: number;
  isEnabled: boolean;
  noteInstruction: string | null;
  // رابط دفع إنستاباي الاختياري؛ غيابه من باك إند أقدم = null.
  paymentLink: string | null;
}

export const TRANSFER_KINDS = [
  { value: "VodafoneCash", label: "فودافون كاش" },
  { value: "InstaPay", label: "إنستاباي" },
  { value: "Wallet", label: "محفظة هاتف محمول" },
] as const;

export const transferKindLabel = (kind: string) =>
  TRANSFER_KINDS.find((k) => k.value === kind)?.label ?? kind;

export async function fetchTransferMethods(): Promise<TransferMethod[]> {
  const res = await apiFetch("/api/admin/settings/transfer-methods");
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("transfer-methods-load-failed");
  return (body.data as TransferMethod[])
    .map((m) => ({ ...m, paymentLink: m.paymentLink ?? null }))
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export interface TransferChangeLog {
  id: string;
  transferMethodId: string;
  action: string;
  actorId: string | null;
  changedAt: string;
  old: {
    kind: string; number: string; recipientName: string | null;
    noteInstruction: string | null; isEnabled: boolean; displayOrder: number;
    paymentLink?: string | null;
  } | null;
  new: {
    kind: string; number: string; recipientName: string | null;
    noteInstruction: string | null; isEnabled: boolean; displayOrder: number;
    paymentLink?: string | null;
  };
}

export async function fetchTransferChangeLogs(
  take = 100,
): Promise<TransferChangeLog[]> {
  const res = await apiFetch(
    `/api/admin/settings/transfer-methods/change-logs?take=${take}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("change-logs-load-failed");
  return body.data as TransferChangeLog[];
}

export interface TestExemption {
  id: string;
  type: string;
  label: string;
  preview: string;
  createdAtUtc: string;
}

// ردود الاستثناءات ومفتاح الحدود مفكوكة: النجاح بيانات مباشرة،
// والفشل غلاف Result بأخطاء عربية.
async function bareAction(
  path: string, init: RequestInit, fallback: string,
): Promise<{ ok: boolean; message: string; data?: unknown }> {
  try {
    const res = await apiFetch(path, init);
    if (res.status === 204) return { ok: true, message: "" };
    const body = await res.json().catch(() => null);
    if (res.ok && body?.isSuccess !== false)
      return { ok: true, message: "", data: body };
    const message = body?.errors?.[0] ?? body?.message ?? fallback;
    return { ok: false, message: String(message) };
  } catch {
    return { ok: false, message: "الاتصال قطع. جرّب تاني." };
  }
}

export async function fetchTestExemptions(): Promise<TestExemption[]> {
  const res = await apiFetch("/api/admin/test-exemptions");
  const body = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(body))
    throw new Error("exemptions-load-failed");
  return body as TestExemption[];
}

export const addTestExemption = (payload: {
  type: string; fingerprint?: string | null;
  accountIdentifier?: string | null; label?: string | null;
}) => bareAction("/api/admin/test-exemptions", jsonInit("POST", payload),
  "ما قدرناش نضيف الاستثناء. اتأكد من البيانات وجرّب تاني.");

export const removeTestExemption = (id: string) =>
  bareAction(`/api/admin/test-exemptions/${id}`, { method: "DELETE" },
    "ما قدرناش نشيل الاستثناء. جرّب تاني.");

export async function fetchRateLimitEnabled(): Promise<boolean> {
  const res = await apiFetch("/api/admin/rate-limit-settings");
  const body = await res.json().catch(() => null);
  if (!res.ok || typeof body?.enabled !== "boolean")
    throw new Error("rate-limit-load-failed");
  return body.enabled;
}

export const setRateLimitEnabled = (enabled: boolean) =>
  bareAction("/api/admin/rate-limit-settings",
    jsonInit("PUT", { enabled }),
    "ما قدرناش نغيّر مفتاح قواعد الحدود. جرّب تاني.");

export async function fetchDeliveryLocationEnabled(): Promise<boolean> {
  const res = await apiFetch(
    "/api/admin/settings/delivery-location-verification");
  const body = await res.json().catch(() => ({}));
  const enabled = body?.data;
  if (!res.ok || body?.isSuccess === false || typeof enabled !== "boolean")
    throw new Error("location-setting-load-failed");
  return enabled;
}

export const setDeliveryLocationEnabled = (enabled: boolean) =>
  hakimAction("/api/admin/settings/delivery-location-verification",
    jsonInit("PUT", { enabled }),
    "ما قدرناش نغيّر مفتاح موقع التسليم. جرّب تاني.");

export interface ErrorLog {
  id: number;
  timeStamp: string;
  level: string | null;
  traceId: string | null;
  path: string | null;
  method: string | null;
  statusCode: number | null;
  durationMs: number | null;
  userId: string | null;
  userRole: string | null;
  category: string | null;
}

export interface ErrorLogsPage {
  items: ErrorLog[];
  totalCount: number;
  totalPages: number;
  pageNumber: number;
}

export const LOG_CATEGORIES = [
  { value: "", label: "الكل" },
  { value: "Exception", label: "استثناءات" },
  { value: "HttpError", label: "أكواد HTTP" },
  { value: "BusinessFailure", label: "فشل أعمال" },
] as const;

export const LOG_CATEGORY_LABEL: Record<string, string> = {
  Exception: "استثناء في السيرفر",
  HttpError: "خطأ HTTP",
  BusinessFailure: "فشل منطق أعمال",
};

export async function fetchErrorLogs(q: {
  pageNumber?: number; pageSize?: number;
  category?: string; search?: string;
} = {}): Promise<ErrorLogsPage> {
  const params = new URLSearchParams();
  params.set("pageNumber", String(q.pageNumber ?? 1));
  params.set("pageSize", String(q.pageSize ?? 25));
  if (q.category) params.set("category", q.category);
  if (q.search?.trim()) params.set("search", q.search.trim());
  const res = await apiFetch(`/api/admin/logs?${params}`);
  if (res.status === 403) throw new Error("logs-forbidden");
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("logs-load-failed");
  return {
    items: body.data as ErrorLog[],
    totalCount: Number(body.totalCount ?? body.data.length),
    totalPages: Math.max(1, Number(body.totalPages ?? 1)),
    pageNumber: Number(body.pageNumber ?? q.pageNumber ?? 1),
  };
}
