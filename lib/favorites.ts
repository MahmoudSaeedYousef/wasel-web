// المفضلة محلية على الجهاز زي التطبيق بالظبط (قرار محمود):
// الباك إند مالوش مفضلة، فالنص الصادق «محفوظة على هذا الجهاز فقط».
// نطاقان منفصلان: ضيف وعضو برقمه، والأحدث حفظًا الأول.
export const FAVORITES_EVENT = "wasel-favorites-changed";
const PREFIX = "wasel-favorites-";

export function favoritesKey(phone: string | null | undefined): string {
  return PREFIX + (phone ? `member-${phone}` : "guest");
}

export function parseFavorites(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((x): x is string => typeof x === "string" && !!x))];
  } catch { return []; }
}

export function toggleFavoriteId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids];
}

export function readFavorites(phone: string | null | undefined): string[] {
  try { return parseFavorites(localStorage.getItem(favoritesKey(phone))); }
  catch { return []; }
}

export function writeFavorites(phone: string | null | undefined, ids: string[]) {
  try { localStorage.setItem(favoritesKey(phone), JSON.stringify(ids)); } catch {}
  window.dispatchEvent(new Event(FAVORITES_EVENT));
}
