"use client";
import { API_BASE } from "./api";

export type AuthUser = {
  fullName?: string | null;
  phoneNumber?: string | null;
  role?: string | null;
  registrationStatus?: string | null;
  village?: string | null;
};

export const AUTH_CHANGED_EVENT = "wasel-auth-changed";
const ACCESS_TOKEN_KEY = "wasel-access-token";
const REFRESH_TOKEN_KEY = "wasel-refresh-token";
const AUTH_USER_KEY = "wasel-auth-user";
// مسودة إنشاء الحالة: 7 أيام على الجهاز وتتمسح عند الخروج
export const CASE_DRAFT_KEY = "wasel-case-draft";
// مسودات تقارير البحث على الجهاز: تتمسح عند الخروج وعند نجاح الإرسال
export const RESEARCH_DRAFT_PREFIX = "wasel-research-draft-";
export const AUTH_STORAGE_KEYS = [ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, AUTH_USER_KEY] as const;

function notifyAuthChanged() {
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

export function deviceId(): string {
  let id = localStorage.getItem("wasel-device-id");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("wasel-device-id", id); }
  return id;
}
export const getToken = () => localStorage.getItem(ACCESS_TOKEN_KEY);
export const getRefreshToken = () => localStorage.getItem(REFRESH_TOKEN_KEY);
export function getAuthUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw) as AuthUser;
    return user && typeof user === "object" ? user : null;
  } catch { return null; }
}
export function setTokens(access: string, refresh?: string, user?: AuthUser | null) {
  // تبديل الحساب على نفس الجهاز من غير خروج: مسودة إنشاء الحالة
  // ومسودات البحث بتاعة الحساب اللي قبله تتمسح، ما يرثهاش اللي بعده
  // (قرار 16). دخول الزائر لأول مرة ما يمسحش مسودته اللي ملاها
  // قبل الدخول عشان يكمل إرسالها.
  const prevPhone = getAuthUser()?.phoneNumber;
  if (user?.phoneNumber && prevPhone && prevPhone !== user.phoneNumber) {
    localStorage.removeItem(CASE_DRAFT_KEY);
    for (const key of Object.keys(localStorage))
      if (key.startsWith(RESEARCH_DRAFT_PREFIX)) localStorage.removeItem(key);
  }
  localStorage.setItem(ACCESS_TOKEN_KEY, access);
  if (refresh) localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  if (user) {
    // رد تجديد التوكن ممكن ييجي من غير الاسم والدور؛ الدمج مع المحفوظ
    // بيمنع مسح الدور (الباحث/الحكيم) عند كل تجديد.
    const prev = getAuthUser();
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify({
      fullName: user.fullName ?? prev?.fullName ?? null,
      phoneNumber: user.phoneNumber ?? prev?.phoneNumber ?? null,
      role: user.role ?? prev?.role ?? null,
      registrationStatus: user.registrationStatus
        ?? prev?.registrationStatus ?? null,
      village: user.village ?? prev?.village ?? null,
    }));
  }
  notifyAuthChanged();
}
// مزامنة الاسم والدور من البروفايل من غير لمس التوكنات.
export function updateAuthUser(user: AuthUser) {
  if (!getToken()) return;
  const prev = getAuthUser();
  const next = {
    fullName: user.fullName ?? prev?.fullName ?? null,
    phoneNumber: user.phoneNumber ?? prev?.phoneNumber ?? null,
    role: user.role ?? prev?.role ?? null,
    registrationStatus: user.registrationStatus
      ?? prev?.registrationStatus ?? null,
    village: user.village ?? prev?.village ?? null,
  };
  if (JSON.stringify(next) === JSON.stringify(prev)) return;
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(next));
  notifyAuthChanged();
}
export function clearTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  localStorage.removeItem(CASE_DRAFT_KEY);
  for (const key of Object.keys(localStorage))
    if (key.startsWith(RESEARCH_DRAFT_PREFIX)) localStorage.removeItem(key);
  notifyAuthChanged();
}

async function rawFetch(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("X-Device-Id", deviceId());
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${API_BASE}${path}`, { ...init, headers });
}

// تجديد التوكن مرة واحدة عند 401: POST /api/auth/refresh
// { refreshToken, expiredToken, deviceId } والرد data.{token,refreshToken}
let refreshing: Promise<boolean> | null = null;
async function tryRefresh(): Promise<boolean> {
  if (refreshing) return refreshing;
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  const pending = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Device-Id": deviceId() },
        body: JSON.stringify({ refreshToken, expiredToken: getToken(), deviceId: deviceId() }),
      });
      const body = await res.json().catch(() => ({}));
      const data = body?.data;
      if (!res.ok || !data?.token) { clearTokens(); return false; }
      setTokens(data.token, data.refreshToken, data);
      return true;
    } catch { return false; }
  })();

  refreshing = pending;
  try {
    return await pending;
  } finally {
    // ما نصفّرش الوعد المشترك إلا بعد ما نتيجته توصل، وبشرط إنه لسه
    // نفس الوعد؛ كده طلب متزامن متأخر ما يبدأش تجديد تاني بتوكن اتدوّر.
    if (refreshing === pending) refreshing = null;
  }
}

// الحساب الموقوف بيوقف التوكن الساري فورًا (قرار 18): أي طلب مصادق
// بيرجع 403 ACCOUNT_SUSPENDED. بنخرج بأمان ونودي لصفحة الدخول
// برسالة واضحة، بدل ما الصفحات تفضل تخبط في أخطاء غامضة.
async function handleSuspended(res: Response): Promise<boolean> {
  if (res.status !== 403 || !getToken()) return false;
  try {
    const body = await res.clone().json().catch(() => ({}));
    const code = body?.code ?? (Array.isArray(body?.errors) ? body.errors[0] : null);
    if (code !== "ACCOUNT_SUSPENDED") return false;
  } catch { return false; }
  clearTokens();
  try {
    sessionStorage.setItem("wasel-suspended-notice", "1");
  } catch { /* التخزين مش متاح */ }
  if (!window.location.pathname.startsWith("/login"))
    window.location.replace("/login?suspended=1");
  return true;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await rawFetch(path, init);
  if (await handleSuspended(res)) return res;
  if (res.status !== 401 || path.startsWith("/api/auth/")) return res;
  if (!getRefreshToken()) {
    if (getToken()) clearTokens();
    return res;
  }
  return (await tryRefresh()) ? rawFetch(path, init) : res;
}

// روابط الملفات المحمية المحفوظة في الباك إند بصيغة /uploads/...،
// لكن nginx بيوجّه /api/ بس للباك إند و/uploads/ بيقع على Next (404).
// نفس المعالج المحمي موجود على /api/files/... بنفس التوكن والصلاحيات،
// فبنحوّل المسار قبل الجلب. الإثبات يفضل محمي زي ما هو.
export function protectedFilePath(url: string): string {
  const path = url.startsWith("http") ? new URL(url).pathname : url;
  return path.startsWith("/uploads/")
    ? `/api/files/${path.slice("/uploads/".length)}`
    : path;
}

export async function logout() {
  const refreshToken = getRefreshToken();
  try {
    if (refreshToken) {
      await rawFetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken, deviceId: deviceId() }),
      });
    }
  } catch { /* الخروج المحلي بيتم في كل الأحوال */ }
  clearTokens();
}
