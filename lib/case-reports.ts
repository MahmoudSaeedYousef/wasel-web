"use client";
import { apiFetch } from "./client";
import { apiErrorCode, apiErrorMessage } from "./donation-ui";
import { hakimAction, jsonInit } from "./hakim";

// «بلّغ عن حالة» (قرار محمود 2026-12-28): بلاغ خفيف من الزائر أو
// المستخدم العادي من غير حساب ولا صور ولا مستندات، بيوصّل للإدارة
// تراجعه ضمن شغلها — مش نشر ولا وعد بتواصل في وقت معين، ومفيش كود
// متابعة. البلاغات للحكيم بس: قائمة (جديد/تم التواصل/خلص) وعدّاد
// ومفتاح قفل استقبال، من غير تحويل تلقائي لحالة.

export type CaseReportStatus = "New" | "Contacted" | "Done";

export const CASE_REPORT_STATUS_LABEL: Record<CaseReportStatus, string> = {
  New: "جديد",
  Contacted: "تم التواصل",
  Done: "خلص",
};

export interface CaseReport {
  id: string;
  familyName: string;
  contactPhone: string;
  area: string;
  needSummary: string;
  familyConsent?: boolean;
  status: CaseReportStatus | string;
  createdAt: string;
  isPossibleDuplicate?: boolean;
}

export interface CaseReportInput {
  familyName: string;
  contactPhone: string;
  area: string;
  needSummary: string;
  familyConsent: boolean;
}

// مفتاح الاستقبال من الإعدادات العامة: true/false صريحة بس، وأي
// غياب للحقل أو فشل جلب يرجع null (مش معروف) — المدخل ما يظهرش
// غير لما نتأكد إنه مفتوح، فمفيش وميض ولا مدخل مكسور.
export async function fetchCaseReportsEnabled(): Promise<boolean | null> {
  try {
    const res = await apiFetch("/api/settings/public");
    const body = await res.json().catch(() => ({}));
    const value = body?.data?.caseReportsEnabled;
    return typeof value === "boolean" ? value : null;
  } catch { return null; }
}

// رسائل احتياطية لو الباك إند رجّع كود من غير رسالة عربية؛
// الرسالة العربية من السيرفر بتتقدم دايمًا.
const CASE_REPORT_CODE_MESSAGE: Record<string, string> = {
  CASE_REPORT_LIMIT_REACHED:
    "وصلنا لعدد البلاغات المسموح بيه من الرقم ده دلوقتي. جرّب تاني بعدين.",
  CASE_REPORTS_DISABLED: "استقبال البلاغات مقفول حاليًا.",
};

export async function submitCaseReport(
  input: CaseReportInput,
): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await apiFetch("/api/case-reports", jsonInit("POST", input));
    const body = await res.json().catch(() => ({}));
    if (res.ok && body?.isSuccess !== false) return { ok: true, message: "" };
    const code = apiErrorCode(body);
    return {
      ok: false,
      message: apiErrorMessage(
        body,
        (code && CASE_REPORT_CODE_MESSAGE[code])
          || "ما قدرناش نبعت البلاغ دلوقتي. جرّب تاني.",
      ),
    };
  } catch {
    return { ok: false, message: "الاتصال قطع. جرّب تاني." };
  }
}

// قائمة الحكيم، الأحدث أولًا. الفلتر اختياري: من غيره الكل.
export async function fetchCaseReports(
  status?: CaseReportStatus,
): Promise<CaseReport[]> {
  const path = status
    ? `/api/admin/case-reports?status=${status}`
    : "/api/admin/case-reports";
  const res = await apiFetch(path);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("case-reports-load-failed");
  const items = body.data as CaseReport[];
  return [...items].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

// عدّاد البلاغات الجديدة للحكيم، من غير إشعار فوري لكل بلاغ.
export async function fetchCaseReportsNewCount(): Promise<number | null> {
  try {
    const res = await apiFetch("/api/admin/case-reports/new-count");
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.isSuccess === false) return null;
    const count = Number(body?.data?.count);
    return Number.isFinite(count) ? count : null;
  } catch { return null; }
}

export const updateCaseReportStatus = (
  id: string, status: CaseReportStatus,
) => hakimAction(
  `/api/admin/case-reports/${id}/status`,
  jsonInit("PATCH", { status }),
  "ما قدرناش نغيّر حالة البلاغ دلوقتي. جرّب تاني.",
);

export async function fetchCaseReportsSetting(): Promise<boolean> {
  const res = await apiFetch("/api/admin/settings/case-reports");
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false
      || typeof body?.data?.caseReportsEnabled !== "boolean")
    throw new Error("case-reports-setting-failed");
  return body.data.caseReportsEnabled as boolean;
}

export async function setCaseReportsEnabled(
  enabled: boolean,
): Promise<{ ok: boolean; message: string; enabled?: boolean }> {
  const res = await hakimAction(
    "/api/admin/settings/case-reports",
    jsonInit("PUT", { caseReportsEnabled: enabled }),
    "ما قدرناش نغيّر مفتاح استقبال البلاغات دلوقتي. جرّب تاني.",
  );
  const value = (res.data as { caseReportsEnabled?: unknown } | undefined)
    ?.caseReportsEnabled;
  return {
    ok: res.ok,
    message: res.message,
    enabled: typeof value === "boolean" ? value : undefined,
  };
}
