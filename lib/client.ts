"use client";
import { API_BASE } from "./api";

export function deviceId(): string {
  let id = localStorage.getItem("wasel-device-id");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("wasel-device-id", id); }
  return id;
}
export const getToken = () => localStorage.getItem("wasel-access-token");
export const getRefreshToken = () => localStorage.getItem("wasel-refresh-token");
export function setTokens(access: string, refresh?: string) {
  localStorage.setItem("wasel-access-token", access);
  if (refresh) localStorage.setItem("wasel-refresh-token", refresh);
}
export function clearTokens() {
  localStorage.removeItem("wasel-access-token");
  localStorage.removeItem("wasel-refresh-token");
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
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Device-Id": deviceId() },
        body: JSON.stringify({ refreshToken, expiredToken: getToken(), deviceId: deviceId() }),
      });
      const body = await res.json().catch(() => ({}));
      const data = body?.data;
      if (!res.ok || !data?.token) { clearTokens(); return false; }
      setTokens(data.token, data.refreshToken);
      return true;
    } catch { return false; }
    finally { refreshing = null; }
  })();
  return refreshing;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await rawFetch(path, init);
  if (res.status !== 401 || path.startsWith("/api/auth/") || !getRefreshToken()) return res;
  return (await tryRefresh()) ? rawFetch(path, init) : res;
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
