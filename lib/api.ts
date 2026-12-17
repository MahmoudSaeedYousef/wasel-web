import type { WaselCase, TransferMethod, PublicSettings, VillageStats } from "./types";

export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE || "https://wasel.orderly365.top").replace(/\/$/, "");
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://wasel.orderly365.top").replace(/\/$/, "");

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return path.startsWith("http") ? path : `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
}

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE}${path}`, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch { return null; }
}

export async function fetchCases(pageSize = 30): Promise<WaselCase[]> {
  const data = await getJson<{ data: WaselCase[] }>(`/api/cases?pageNumber=1&pageSize=${pageSize}`);
  return data?.data ?? [];
}
export async function fetchCase(id: string): Promise<WaselCase | null> {
  const data = await getJson<{ data: WaselCase }>(`/api/cases/${id}`);
  return data?.data ?? null;
}
export async function fetchSettings(): Promise<PublicSettings | null> {
  const data = await getJson<{ data: PublicSettings }>("/api/settings/public");
  return data?.data ?? null;
}
export async function fetchTransferMethods(): Promise<TransferMethod[]> {
  const data = await getJson<{ data: TransferMethod[] }>("/api/settings/transfer-methods");
  return (data?.data ?? []).filter((m) => m.isEnabled);
}
export async function fetchStats(): Promise<VillageStats | null> {
  const data = await getJson<{ data: VillageStats }>("/api/cases/village-stats");
  return data?.data ?? null;
}
