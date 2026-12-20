"use client";
import { apiFetch } from "./client";
import { apiErrorMessage } from "./donation-ui";
import type { WaselCase } from "./types";

// منظور الحكيم (الدفعة 6): مراجعة حالات وصور وملاحظات وهوية صاحب
// الحالة. البيانات الخاصة بتتجاب من المتصفح بتوكن الحكيم حصرًا،
// عمرها ما تدخل حمولة صفحة عامة. أغلب فشل الباك إند بيرجع 200 مع
// isSuccess=false، فالفحص على isSuccess مش على حالة HTTP لوحدها.

export const isHakimRole = (role?: string | null) =>
  (role ?? "").toLowerCase() === "hakim";

export interface CasesPage {
  items: WaselCase[];
  totalCount: number;
  totalPages: number;
  pageNumber: number;
}

export const REVIEW_STAGES = [
  { status: "Pending", label: "جديدة" },
  { status: "NeedsResearch", label: "قيد البحث" },
  { status: "Researched", label: "تم البحث" },
] as const;
export type ReviewStage = (typeof REVIEW_STAGES)[number]["status"];

export async function fetchReviewStage(
  status: ReviewStage, pageNumber = 1, pageSize = 10,
): Promise<CasesPage> {
  const res = await apiFetch(
    `/api/cases?statuses=${status}&pageNumber=${pageNumber}&pageSize=${pageSize}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("review-load-failed");
  return {
    items: body.data as WaselCase[],
    totalCount: Number(body.totalCount ?? body.data.length),
    totalPages: Number(body.totalPages ?? 1),
    pageNumber: Number(body.pageNumber ?? pageNumber),
  };
}

// شارة «المراجعة» في الشريط = الحالات الجديدة بس، زي المعاينة.
export async function fetchReviewNewCount(): Promise<number | null> {
  try {
    const page = await fetchReviewStage("Pending", 1, 1);
    return page.totalCount;
  } catch { return null; }
}

export async function fetchHakimCase(caseId: string): Promise<WaselCase> {
  const res = await apiFetch(`/api/cases/${caseId}`);
  const body = await res.json().catch(() => ({}));
  if (res.status === 403) throw new Error("forbidden");
  if (!res.ok || body?.isSuccess === false || !body?.data)
    throw new Error("case-load-failed");
  return body.data as WaselCase;
}

// إجراء حكيم واحد: نجاحه isSuccess، وفشله رسالة عربية صريحة.
export async function hakimAction(
  path: string, init: RequestInit, fallback: string,
): Promise<{ ok: boolean; message: string; data?: unknown }> {
  try {
    const res = await apiFetch(path, init);
    const body = await res.json().catch(() => ({}));
    if (res.ok && body?.isSuccess !== false)
      return { ok: true, data: body?.data,
        message: typeof body?.message === "string" ? body.message : "" };
    return { ok: false, message: apiErrorMessage(body, fallback) };
  } catch {
    return { ok: false, message: "الاتصال قطع. جرّب تاني." };
  }
}

export const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export interface TimelineEvent {
  id: string;
  occurredAt: string;
  eventType: string;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  fromStatus?: string | null;
  toStatus?: string | null;
  summary: string;
  data?: string | null;
}

export interface TimelinePage {
  items: TimelineEvent[];
  totalCount: number;
  totalPages: number;
  pageNumber: number;
}

export async function fetchTimeline(
  caseId: string, page = 1, pageSize = 50,
): Promise<TimelinePage> {
  const res = await apiFetch(
    `/api/cases/${caseId}/timeline?page=${page}&pageSize=${pageSize}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("timeline-load-failed");
  return {
    items: body.data as TimelineEvent[],
    totalCount: Number(body.totalCount ?? body.data.length),
    totalPages: Number(body.totalPages ?? 1),
    pageNumber: Number(body.pageNumber ?? page),
  };
}

export interface PendingIdentity {
  userId: string;
  fullName: string;
  phoneNumber: string;
  identityImageUrl?: string | null;
  identityImageContentType?: string | null;
  submittedAt?: string | null;
}

export async function fetchPendingIdentities(): Promise<PendingIdentity[]> {
  const res = await apiFetch("/api/users/identity/pending");
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("identity-queue-failed");
  return body.data as PendingIdentity[];
}

// طلب البحث على سلوك الباك إند الفعلي (قرار محمود): من «جديدة»
// طلب، وبعد «تم البحث» إعادة، ولا زر بعد «تعذّر إجراء البحث».
export function researchActionLabel(status: string): string | null {
  if (status === "Pending") return "طلب بحث ميداني";
  if (status === "Researched") return "إعادة طلب البحث";
  return null;
}

