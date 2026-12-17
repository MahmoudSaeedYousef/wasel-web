import type { WaselCase } from "./types";
import type { CasesPage } from "./api";

// «مفتوحة للتبرع» معناها المتبقي أكبر من صفر، والباك إند ما عندوش فلتر
// جاهز لها (الحالة المكتملة تعهداتها بتفضل Published لحد تأكيد الحكيم).
// عشان كده بنمسح صفحات الخادم بالترتيب وبنجمع المفتوحة بس، من غير سقف
// صامت زي أول 60: المسح بيكمل لحد ما الصفحة تتملي أو الحالات تخلص.
export interface ScanCursor { page: number; skip: number }
export interface ScanResult {
  items: WaselCase[];
  /** حالات مكتملة التعهدات اتشافت في الطريق (بديل الرئيسية لو مفيش مفتوحة) */
  coveredSeen: WaselCase[];
  nextCursor: ScanCursor;
  hasMore: boolean;
  error: boolean;
}

const SERVER_PAGE_SIZE = 30;
const MAX_PAGES_PER_SCAN = 20;

export async function scanOpenCases(
  fetchPage: (page: number, pageSize: number) => Promise<CasesPage>,
  cursor: ScanCursor,
  limit: number,
): Promise<ScanResult> {
  const items: WaselCase[] = [];
  const coveredSeen: WaselCase[] = [];
  let { page, skip } = cursor;
  for (let scanned = 0; scanned < MAX_PAGES_PER_SCAN; scanned++) {
    const res = await fetchPage(page, SERVER_PAGE_SIZE);
    if (res.error) {
      return { items, coveredSeen, nextCursor: { page, skip }, hasMore: true, error: items.length === 0 };
    }
    const list = res.cases;
    let i = skip;
    while (i < list.length && items.length < limit) {
      const c = list[i++];
      if (c.remainingToPledge > 0) items.push(c);
      else coveredSeen.push(c);
    }
    if (items.length >= limit) {
      const moreOpenHere = list.slice(i).some((c) => c.remainingToPledge > 0);
      return {
        items, coveredSeen,
        nextCursor: { page, skip: i },
        hasMore: moreOpenHere || page < res.totalPages,
        error: false,
      };
    }
    if (page >= res.totalPages || list.length === 0) {
      return { items, coveredSeen, nextCursor: { page, skip: list.length }, hasMore: false, error: false };
    }
    page += 1;
    skip = 0;
  }
  return { items, coveredSeen, nextCursor: { page, skip }, hasMore: true, error: false };
}
