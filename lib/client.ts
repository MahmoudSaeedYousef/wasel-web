"use client";
import { API_BASE } from "./api";

export function deviceId(): string {
  let id = localStorage.getItem("wasel-device-id");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("wasel-device-id", id); }
  return id;
}
export const getToken = () => localStorage.getItem("wasel-access-token");
export function setTokens(access: string, refresh?: string) {
  localStorage.setItem("wasel-access-token", access);
  if (refresh) localStorage.setItem("wasel-refresh-token", refresh);
}
export function clearTokens() {
  localStorage.removeItem("wasel-access-token");
  localStorage.removeItem("wasel-refresh-token");
}
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("X-Device-Id", deviceId());
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${API_BASE}${path}`, { ...init, headers });
}
