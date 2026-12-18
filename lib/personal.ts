"use client";

// بيانات المستخدم اللي البانر الذكي و«تحديثاتك» بيتبنوا منها:
// تعهداتي وسجل تبرعاتي وطلباتي، وحالة البانر (اتشاف/إغلاق/تأجيل)
// محلية بنطاق الحساب ومتزامنة على الحساب بين الأجهزة.

import { apiFetch, getAuthUser } from "./client";
import type {
  BannerState, HistoryLike, MyCaseLike, PledgeLike,
} from "./realtime-logic";

export interface PersonalData {
  pledges: PledgeLike[];
  history: HistoryLike[];
  myCases: MyCaseLike[];
  ok: boolean;
}

async function getData<T>(path: string): Promise<T | null> {
  try {
    const res = await apiFetch(path);
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.isSuccess === false) return null;
    return (body?.data ?? null) as T | null;
  } catch { return null; }
}

export async function fetchPersonalData(): Promise<PersonalData> {
  const [pledges, history, mine] = await Promise.all([
    getData<PledgeLike[]>("/api/donations/my-pledges"),
    getData<HistoryLike[]>("/api/donations/my-history"),
    getData<MyCaseLike[]>("/api/cases/mine?pageNumber=1&pageSize=50"),
  ]);
  return {
    pledges: Array.isArray(pledges) ? pledges : [],
    history: Array.isArray(history) ? history : [],
    myCases: Array.isArray(mine) ? mine : [],
    ok: pledges !== null || history !== null || mine !== null,
  };
}

// حالة البانر محلية بنطاق الحساب: حساب تاني على نفس الجهاز
// ما يرثش إغلاقات وتأجيلات اللي قبله. الزائر نطاقه guest.
function scope(): string {
  return getAuthUser()?.phoneNumber ?? "guest";
}
const stateKey = () => `wasel-banner-state:${scope()}`;

interface StoredEntry {
  kind: "seen" | "dismissed" | "snoozed" | "cleared";
  snoozedUntilUtc: string | null;
  updatedAtUtc: string;
}
type StoredState = Record<string, StoredEntry>;

function readStored(): StoredState {
  try {
    const raw = localStorage.getItem(stateKey());
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch { return {}; }
}
function writeStored(state: StoredState) {
  try { localStorage.setItem(stateKey(), JSON.stringify(state)); } catch { /* مساحة ممتلئة */ }
}

export function bannerStateFromStored(stored: StoredState): BannerState {
  const seen = new Set<string>();
  const dismissed = new Set<string>();
  const snoozedUntil = new Map<string, number>();
  for (const [key, entry] of Object.entries(stored)) {
    if (entry.kind === "seen") seen.add(key);
    else if (entry.kind === "dismissed") dismissed.add(key);
    else if (entry.kind === "snoozed" && entry.snoozedUntilUtc) {
      snoozedUntil.set(key, Date.parse(entry.snoozedUntilUtc));
    }
  }
  return { seen, dismissed, snoozedUntil };
}

export function loadLocalBannerState(): BannerState {
  return bannerStateFromStored(readStored());
}

// «اتشاف» في تحديثاتك والبانر نفس المفاتيح، فالاتنين بيقروا
// من نفس الحالة. confirm: في البانر يقابله pledge: في التحديثات.
export function seenUpdateIds(state: BannerState): Set<string> {
  const ids = new Set(state.seen);
  for (const key of state.seen) {
    if (key.startsWith("confirm:")) ids.add(`pledge:${key.slice(8)}`);
  }
  return ids;
}

async function syncToAccount(entries: ({ eventKey: string } & StoredEntry)[]) {
  if (!getAuthUser()) return;
  try {
    await apiFetch("/api/notifications/home-banner-state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entries, migration: false }),
    });
  } catch { /* المحلي محفوظ، والمزامنة الجاية بتلحقه */ }
}

export function recordBannerActions(
  actions: { eventKey: string; kind: StoredEntry["kind"];
    snoozedUntilMs?: number }[],
) {
  if (!actions.length) return;
  const stored = readStored();
  const entries = actions.map((a) => {
    const entry: StoredEntry = {
      kind: a.kind,
      snoozedUntilUtc: a.snoozedUntilMs
        ? new Date(a.snoozedUntilMs).toISOString() : null,
      updatedAtUtc: new Date().toISOString(),
    };
    stored[a.eventKey] = entry;
    return { eventKey: a.eventKey, ...entry };
  });
  writeStored(stored);
  void syncToAccount(entries);
}

export function recordBannerAction(
  eventKey: string,
  kind: StoredEntry["kind"],
  snoozedUntilMs?: number,
) {
  const entry: StoredEntry = {
    kind,
    snoozedUntilUtc: snoozedUntilMs
      ? new Date(snoozedUntilMs).toISOString() : null,
    updatedAtUtc: new Date().toISOString(),
  };
  const stored = readStored();
  stored[eventKey] = entry;
  // تقليم: أحدث 400 مدخل بس
  const keys = Object.keys(stored);
  if (keys.length > 400) {
    keys.sort((a, b) =>
      stored[a].updatedAtUtc.localeCompare(stored[b].updatedAtUtc));
    for (const k of keys.slice(0, keys.length - 400)) delete stored[k];
  }
  writeStored(stored);
  void syncToAccount([{ eventKey, ...entry }]);
}

// جلب حالة الحساب ودمجها مع المحلي: الأحدث لكل مفتاح يكسب،
// فاللي اتقفل على الموبايل ما يظهرش على الويب.
export async function pullBannerState(): Promise<BannerState> {
  const stored = readStored();
  if (getAuthUser()) {
    const remote = await getData<{ entries: ({ eventKey: string } & StoredEntry)[] }>(
      "/api/notifications/home-banner-state");
    if (remote?.entries) {
      for (const e of remote.entries) {
        const local = stored[e.eventKey];
        if (!local || e.updatedAtUtc >= local.updatedAtUtc) {
          stored[e.eventKey] = {
            kind: e.kind, snoozedUntilUtc: e.snoozedUntilUtc,
            updatedAtUtc: e.updatedAtUtc,
          };
        }
      }
      writeStored(stored);
    }
  }
  return bannerStateFromStored(stored);
}
