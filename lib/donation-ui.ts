"use client";
import { apiFetch } from "./client";

// رسالة خطأ عربية من جسم رد الباك إند: message أو errors (مصفوفة أو
// أكواد). الكود الخام ما يوصلش للمستخدم أبدًا.
export function apiErrorMessage(body: unknown, fallback: string): string {
  const b = body as { message?: unknown; errors?: unknown } | null;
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
