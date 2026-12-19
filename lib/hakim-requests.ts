"use client";
import { apiFetch } from "./client";
import { hakimAction, jsonInit } from "./hakim";

// طلبات التسجيل واسترداد كلمة السر عند الحكيم (قرارا 2 و12).
// الحقول اختيارية دفاعيًا: العقد بيحدد المسارات والأكواد، وأي حقل
// ناقص في الرد ما يكسرش الصفحة ولا يخترع قيمة.

export interface RegistrationRequest {
  userId?: string;
  id?: string;
  fullName?: string | null;
  phoneNumber?: string | null;
  village?: string | null;
  governorate?: string | null;
  registrationStatus?: string | null;
  registrationRejectedReason?: string | null;
  createdAt?: string | null;
}

export interface PasswordResetRequest {
  id: string;
  userId?: string | null;
  fullName?: string | null;
  phoneNumber?: string | null;
  createdAt?: string | null;
  status?: string | null;
}

async function getList<T>(path: string): Promise<T[]> {
  const res = await apiFetch(path);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("requests-load-failed");
  return body.data as T[];
}

export const fetchRegistrationRequests = (
  status: "PendingApproval" | "Rejected",
) => getList<RegistrationRequest>(
  `/api/admin/registration-requests?status=${status}`);

export const fetchPasswordResetRequests = () =>
  getList<PasswordResetRequest>("/api/admin/password-reset-requests");

export async function fetchHakimRequestCounts(): Promise<{
  registration: number | null; passwordReset: number | null;
}> {
  const [reg, reset] = await Promise.allSettled([
    fetchRegistrationRequests("PendingApproval"),
    fetchPasswordResetRequests(),
  ]);
  return {
    registration: reg.status === "fulfilled" ? reg.value.length : null,
    passwordReset: reset.status === "fulfilled" ? reset.value.length : null,
  };
}

export const reviewRegistrationRequest = (
  userId: string, approve: boolean, reason: string | null,
) => hakimAction(
  `/api/admin/registration-requests/${userId}/review`,
  jsonInit("POST", { approve, reason }),
  "ما قدرناش نسجل قرار التسجيل، ممكن يكون اتراجع قبل كده. حدّث الصفحة.");

export const reviewPasswordResetRequest = (
  id: string, approve: boolean, reason: string | null,
) => hakimAction(
  `/api/admin/password-reset-requests/${id}/review`,
  jsonInit("POST", { approve, reason }),
  "ما قدرناش نسجل قرار الاسترداد، ممكن يكون اتراجع قبل كده. حدّث الصفحة.");
