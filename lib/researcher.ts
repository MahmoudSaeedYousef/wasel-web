"use client";
import { apiFetch, RESEARCH_DRAFT_PREFIX } from "./client";
import type { WaselCase } from "./types";

// منظور الباحث (الدفعة 5): «مهامي» بتعريف التطبيق — حالات
// NeedsResearch بلا سقف 10 — والباك إند بيحرس الصلاحية فعليًا.
// مستندات الإثبات مخفية عن الباحث زي التطبيق بقرار محمود، فلا
// تُعرض ولا تُجلب هنا أبدًا. بيانات الزيارة للباحث دايمًا.

export const isResearcherRole = (role?: string | null) =>
  (role ?? "").toLowerCase() === "researcher";
export const isStaffRole = (role?: string | null) =>
  isResearcherRole(role) || (role ?? "").toLowerCase() === "hakim";

export interface TasksPage {
  items: WaselCase[];
  totalCount: number;
  totalPages: number;
  pageNumber: number;
}

export async function fetchResearchTasks(
  pageNumber = 1, pageSize = 10,
): Promise<TasksPage> {
  const res = await apiFetch(
    `/api/cases?statuses=NeedsResearch&pageNumber=${pageNumber}&pageSize=${pageSize}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("tasks-load-failed");
  return {
    items: body.data as WaselCase[],
    totalCount: Number(body.totalCount ?? body.data.length),
    totalPages: Number(body.totalPages ?? 1),
    pageNumber: Number(body.pageNumber ?? pageNumber),
  };
}

export async function fetchResearchTasksCount(): Promise<number | null> {
  try {
    const page = await fetchResearchTasks(1, 1);
    return page.totalCount;
  } catch { return null; }
}

// مسودة تقرير البحث على الجهاز: نص بس، تتمسح عند نجاح الإرسال
// وعند تسجيل الخروج (في clearTokens).
export const researchDraftKey = (caseId: string) =>
  `${RESEARCH_DRAFT_PREFIX}${caseId}`;
export function loadResearchDraft(caseId: string): string {
  try { return localStorage.getItem(researchDraftKey(caseId)) ?? ""; }
  catch { return ""; }
}
export function saveResearchDraft(caseId: string, text: string) {
  try {
    if (text.trim()) localStorage.setItem(researchDraftKey(caseId), text);
    else localStorage.removeItem(researchDraftKey(caseId));
  } catch { /* التخزين مش متاح، النص في الصفحة */ }
}
export function clearResearchDraft(caseId: string) {
  try { localStorage.removeItem(researchDraftKey(caseId)); } catch {}
}

// الجاهز للتسليم على بند = المحجوز المقبول ناقص اللي اتسلّم فعلًا.
export const readyToDeliver = (item: {
  pledgedAmount?: number; fulfilledAmount?: number;
}) => Math.max(0, (item.pledgedAmount ?? 0) - (item.fulfilledAmount ?? 0));
