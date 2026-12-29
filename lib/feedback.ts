"use client";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "./client";
import {
  apiErrorCode, apiErrorMessage, rateLimitRetrySeconds, rateLimitText,
} from "./donation-ui";
import { hakimAction, jsonInit } from "./hakim";
import { useDebouncedRefresh } from "./realtime";
import { isAppSettingChanged } from "./realtime-logic";

// «شكوى أو اقتراح» (قرار محمود 2026-12-28): رسالة واحدة للإدارة،
// للزائر والمستخدم العادي، برقم تواصل اختياري (مجهول مسموح) وكود
// متابعة تبرع اختياري. مفيش كود متابعة للشكوى ولا محادثة ولا رد
// مضمون. القائمة عند الحكيم بس، ومنفصلة تمامًا عن «بلّغ عن حالة».

export const FEEDBACK_TYPES = [
  { value: "DonationProblem", label: "مشكلة في تبرع" },
  { value: "CaseNote", label: "ملحوظة على حالة" },
  { value: "Suggestion", label: "اقتراح" },
  { value: "Other", label: "حاجة تانية" },
] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number]["value"];
export const feedbackTypeLabel = (type?: string | null) =>
  FEEDBACK_TYPES.find((t) => t.value === type)?.label ?? "رسالة";

export const FEEDBACK_STATUSES = [
  { value: "New", label: "جديد" },
  { value: "Seen", label: "اتشاف" },
  { value: "Done", label: "خلص" },
] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number]["value"];
export const feedbackStatusLabel = (status?: string | null) =>
  FEEDBACK_STATUSES.find((s) => s.value === status)?.label ?? status ?? "";

export interface FeedbackMessage {
  id: string;
  type: string;
  message: string;
  contactPhone?: string | null;
  donationTrackingCode?: string | null;
  status: string;
  createdAt: string;
  statusUpdatedAt?: string | null;
}

// حالة الاستقبال من الإعدادات العامة. المدخل ما بيظهرش إلا لما
// نتأكد إنه مفتوح (true صريحة)، فلو مقفول أو الباك إند لسه ما
// اتحدّثش مفيش وميض ولا مدخل مكسور. الكاش بيمنع الوميض عند
// التنقل بين حسابي والإعدادات في نفس الجلسة.
let enabledCache: boolean | null = null;
export function setFeedbackEnabledCache(value: boolean) {
  enabledCache = value;
}

export async function fetchFeedbackEnabled(): Promise<boolean | null> {
  try {
    const res = await apiFetch("/api/settings/public");
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.isSuccess === false) return null;
    const value = body?.data?.feedbackEnabled;
    if (typeof value !== "boolean") return null;
    enabledCache = value;
    return value;
  } catch { return null; }
}

// null = لسه بنتحقق أو التحقق فشل، فالمدخل يفضل مخفي.
export function useFeedbackEnabled(): boolean | null {
  const [enabled, setEnabled] = useState<boolean | null>(enabledCache);
  const load = useCallback(() => {
    void fetchFeedbackEnabled().then(setEnabled);
  }, []);
  useEffect(() => { load(); }, [load]);
  // قفل/فتح الاستقبال بييجي للعامة بمفتاحه في AppSettingChanged،
  // والرجوع للتبويب شبكة أمان
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);
  useDebouncedRefresh(load,
    (e) => isAppSettingChanged(e, "feedback.enabled"));
  return enabled;
}

export interface FeedbackPayload {
  type: FeedbackType;
  message: string;
  contactPhone?: string;
  donationTrackingCode?: string;
}

export async function submitFeedback(
  payload: FeedbackPayload,
): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await apiFetch("/api/feedback", jsonInit("POST", payload));
    const body = await res.json().catch(() => ({}));
    if (res.ok && body?.isSuccess !== false) return { ok: true, message: "" };
    if (res.status === 429) {
      return {
        ok: false,
        message: rateLimitText(rateLimitRetrySeconds(res, body),
          "رسالتك لسه مكتوبة زي ما هي."),
      };
    }
    // أكواد الباك إند الثابتة بتتترجم هنا لو مفيش رسالة عربية جاهزة،
    // والكود الخام ما يوصلش للمستخدم.
    const codeMessages: Record<string, string> = {
      FEEDBACK_DISABLED:
        "استقبال الشكاوى والاقتراحات مقفول حاليًا. لو محتاج مساعدة، كلمنا واتساب.",
      FEEDBACK_INVALID_TYPE: "اختار نوع الرسالة الأول.",
      FEEDBACK_MESSAGE_REQUIRED: "اكتب رسالتك الأول.",
      FEEDBACK_MESSAGE_TOO_LONG: "رسالتك طويلة شوية، اختصرها وحاول تاني.",
      FEEDBACK_PHONE_INVALID:
        "رقم التواصل مش رقم موبايل مصري صحيح. صححه، أو سيبه فاضي.",
      FEEDBACK_TRACKING_CODE_INVALID: "كود متابعة التبرع طويل شوية، راجعه وحاول تاني.",
    };
    const code = apiErrorCode(body);
    return {
      ok: false,
      message: apiErrorMessage(body,
        (code && codeMessages[code])
        || "ما قدرناش نبعت الرسالة دلوقتي. جرّب تاني."),
    };
  } catch {
    return { ok: false, message: "الاتصال قطع. رسالتك لسه مكتوبة، جرّب تاني." };
  }
}

// --- عند الحكيم بس ---

export async function fetchAdminFeedback(
  status: string, type: string,
): Promise<FeedbackMessage[]> {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (type) params.set("type", type);
  const query = params.toString();
  const res = await apiFetch(`/api/admin/feedback${query ? `?${query}` : ""}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("feedback-load-failed");
  // الأحدث أولًا حتى لو ترتيب الباك إند اختلف.
  return (body.data as FeedbackMessage[]).slice().sort((a, b) =>
    String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
}

// عدّاد الرسائل الجديدة لشارة قسم الإدارة في حسابي وصفحة الرسائل،
// من غير إشعار فوري. الفشل بيرجع null فمفيش رقم مخترع.
export async function fetchFeedbackNewCount(): Promise<number | null> {
  try {
    const res = await apiFetch("/api/admin/feedback/new-count");
    const body = await res.json().catch(() => ({}));
    const count = body?.data?.count ?? body?.count;
    if (!res.ok || body?.isSuccess === false || typeof count !== "number")
      return null;
    return count;
  } catch { return null; }
}

export const setFeedbackStatus = (id: string, status: FeedbackStatus) =>
  hakimAction(`/api/admin/feedback/${encodeURIComponent(id)}/status`,
    jsonInit("PATCH", { status }),
    "ما قدرناش نغيّر حالة الرسالة. جرّب تاني.");

// مفتاح قفل/فتح الاستقبال من إعدادات التطبيق عند الحكيم.
// null = المفتاح مش ظاهر في الإعدادات لسه، فما نخترعش حالة.
export async function fetchFeedbackEnabledSetting(): Promise<boolean | null> {
  const res = await apiFetch("/api/admin/settings/app");
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("settings-load-failed");
  const setting = (body.data as { key?: string; value?: unknown }[])
    .find((s) => s.key === "feedback.enabled");
  if (!setting) return null;
  if (typeof setting.value === "boolean") return setting.value;
  const value = String(setting.value ?? "").trim().toLowerCase();
  return value === "true" ? true : value === "false" ? false : null;
}

export const setFeedbackEnabledSetting = (enabled: boolean) =>
  hakimAction("/api/admin/settings/app/feedback.enabled",
    jsonInit("PUT", { value: enabled ? "true" : "false" }),
    "ما قدرناش نغيّر مفتاح استقبال الرسائل. جرّب تاني.");
