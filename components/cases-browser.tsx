"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { WaselCase } from "@/lib/types";
import { buildCasesPath, parseCasesPage, type CasesPage } from "@/lib/api";
import { scanOpenCases, type ScanCursor } from "@/lib/cases-scan";
import { apiFetch } from "@/lib/client";
import CaseCard from "./case-card";
import { useDebouncedRefresh } from "@/lib/realtime";
import { CASE_REFRESH_EVENTS } from "@/lib/realtime-logic";

// بحث وفلترة وترتيب وتصفح من الخادم على كل الحالات، مش أول 60.
// «مفتوحة للتبرع» بتتجمع بمسح صفحات الخادم (المتبقي أكبر من صفر).
const PAGE_SIZE = 12;
type Scope = "open" | "urgent" | "all";
type Sort = "newest" | "deadline";

const TYPES = [
  [0, "كل الأنواع"], [1, "مساعدة مالية"], [2, "تبرع عيني"],
  [4, "حالة طبية"], [3, "غارمات"],
] as const;


const iconProps = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const ICONS = {
  search: <svg {...iconProps}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>,
  open: <svg {...iconProps}><path d="M12 20.5S4 15.5 4 9.8A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8 3.8c0 5.7-8 10.7-8 10.7Z" /></svg>,
  urgent: <svg {...iconProps}><path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z" /></svg>,
  all: <svg {...iconProps}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>,
  tag: <svg {...iconProps}><path d="M3.5 12.5v-9h9L21 12l-8.5 8.5L3.5 12.5Z" /><circle cx="8" cy="8" r="1.6" /></svg>,
  wallet: <svg {...iconProps}><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H19v3" /><path d="M4 7.5V18a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5Z" /><circle cx="16.5" cy="14.5" r="1.2" /></svg>,
  gift: <svg {...iconProps}><rect x="3.5" y="8" width="17" height="4" /><path d="M5.5 12v9h13v-9M12 8v13" /><path d="M12 8a3 3 0 1 1 3-3c0 2-3 3-3 3Zm0 0a3 3 0 1 0-3-3c0 2 3 3 3 3Z" /></svg>,
  medical: <svg {...iconProps}><path d="M5 3v5a5 5 0 0 0 10 0V3" /><path d="M10 13v3a5 5 0 0 0 10 0v-1" /><circle cx="20" cy="12" r="2.2" /><path d="M3 3h4M13 3h4" /></svg>,
  scale: <svg {...iconProps}><path d="M12 3v18M7 21h10M12 6H5m7 0h7" /><path d="m5 6-2.5 6a3.5 3.5 0 0 0 5 0L5 6Zm14 0-2.5 6a3.5 3.5 0 0 0 5 0L19 6Z" /></svg>,
  list: <svg {...iconProps}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>,
  grid: <svg {...iconProps}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>,
};
const TYPE_ICONS = [ICONS.tag, ICONS.wallet, ICONS.gift, ICONS.medical, ICONS.scale];

export interface CasesInitial {
  items: WaselCase[];
  nextCursor: ScanCursor;
  hasMore: boolean;
  error: boolean;
}

export default function CasesBrowser({ initial }: { initial: CasesInitial }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState(0);
  const [scope, setScope] = useState<Scope>("open");
  const [sort, setSort] = useState<Sort>("newest");
  const [items, setItems] = useState<WaselCase[]>(initial.items);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(initial.hasMore);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<"list" | "grid">("grid");
  useEffect(() => {
    try {
      const v = localStorage.getItem("wasel-cases-view");
      if (v === "list" || v === "grid") setView(v);
    } catch {}
  }, []);
  const [error, setError] = useState(initial.error);
  const cursorRef = useRef<ScanCursor>(initial.nextCursor);
  const pageStarts = useRef<ScanCursor[]>([{ page: 1, skip: 0 }]);
  const seqRef = useRef(0);
  const firstRender = useRef(true);

  const fetchPage = useCallback(async (
    serverPage: number, pageSize: number,
    f: { q: string; type: number; scope: Scope; sort: Sort },
  ): Promise<CasesPage> => {
    try {
      const res = await apiFetch(buildCasesPath({
        search: f.q, category: f.type || undefined,
        urgent: f.scope === "urgent",
        sort: f.sort === "deadline" ? "deadline" : undefined,
        statuses: f.scope === "all" ? "Published,Fulfilled" : "Published",
        page: serverPage, pageSize,
      }));
      if (!res.ok) return { cases: [], totalCount: 0, totalPages: 1, pageNumber: serverPage, error: true };
      return parseCasesPage(await res.json().catch(() => null), serverPage);
    } catch {
      return { cases: [], totalCount: 0, totalPages: 1, pageNumber: serverPage, error: true };
    }
  }, []);

  const load = useCallback(async (
    f: { q: string; type: number; scope: Scope; sort: Sort },
    targetPage: number, cursor: ScanCursor, silent = false,
  ) => {
    const seq = ++seqRef.current;
    if (!silent) setLoading(true);
    try {
      if (f.scope === "open") {
        pageStarts.current[targetPage - 1] = cursor;
        const r = await scanOpenCases((p, ps) => fetchPage(p, ps, f), cursor, PAGE_SIZE);
        if (seq !== seqRef.current) return;
        if (r.error && r.items.length === 0) {
          if (!silent) setError(true);
          return;
        }
        setError(false);
        setItems(r.items);
        setPage(targetPage);
        setTotalPages(null);
        setHasMore(r.hasMore);
        cursorRef.current = r.nextCursor;
      } else {
        const r = await fetchPage(targetPage, PAGE_SIZE, f);
        if (seq !== seqRef.current) return;
        if (r.error) { if (!silent) setError(true); return; }
        setError(false);
        setItems(r.cases);
        setPage(targetPage);
        setTotalPages(r.totalPages);
        setHasMore(targetPage < r.totalPages);
      }
    } finally {
      if (seq === seqRef.current && !silent) setLoading(false);
    }
  }, [fetchPage]);

  // أي تغيير في البحث أو الفلاتر يرجع لأول صفحة؛ البحث بعد ما تخلص كتابة
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    const t = setTimeout(() => {
      pageStarts.current = [{ page: 1, skip: 0 }];
      cursorRef.current = { page: 1, skip: 0 };
      load({ q, type, scope, sort }, 1, { page: 1, skip: 0 });
    }, q ? 400 : 0);
    return () => clearTimeout(t);
  }, [q, type, scope, sort, load]);

  const filters = { q, type, scope, sort };

  // عضوية القائمة حية: حالة اتنشرت أو اكتملت أو اتغطت تعهداتها
  // تعيد جلب الصفحة الحالية بنفس الفلاتر بصمت، فالمفتوحة ما تفضلش
  // عارضة حالة قفلت ولا مخبية حالة جديدة. أرقام الكارت نفسه حية لوحدها.
  useDebouncedRefresh(() => {
    const cursor = scope === "open"
      ? pageStarts.current[page - 1] ?? { page: 1, skip: 0 }
      : { page, skip: 0 };
    void load(filters, page, cursor, true);
  }, (e) => CASE_REFRESH_EVENTS.has(e.eventType)
    && e.eventType !== "DonationQueueChanged"
    && !e.eventType.startsWith("CaseAttachment")
    && e.eventType !== "CaseDefaultImageChanged");
  function next() {
    if (loading || !hasMore) return;
    load(filters, page + 1, scope === "open" ? cursorRef.current : { page: page + 1, skip: 0 });
  }
  function prev() {
    if (loading || page <= 1) return;
    const cursor = scope === "open"
      ? pageStarts.current[page - 2] ?? { page: 1, skip: 0 }
      : { page: page - 1, skip: 0 };
    load(filters, page - 1, cursor);
  }

  return (
    <>
      <div className="filters cases-filters">
        <label className="cases-search">
          {ICONS.search}
          <input type="search" placeholder="دوّر في الحالات…" value={q}
            onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
        </label>
        <div className="cases-chip-grid scope">
          {([["open", "مفتوحة للتبرع"], ["urgent", "عاجلة"], ["all", "الكل"]] as const).map(([v, label]) => (
            <button key={v} className={`chip ${scope === v ? "sel" : ""}`} aria-pressed={scope === v} onClick={() => setScope(v)}>{ICONS[v]}{label}</button>
          ))}
        </div>
        <div className="cases-chip-grid types">
          {TYPES.map(([v, label], i) => (
            <button key={v} className={`chip ${type === v ? "sel" : ""}`} aria-pressed={type === v} onClick={() => setType(v)}>{TYPE_ICONS[i]}{label}</button>
          ))}
        </div>
        <div className="sortrow cases-sortrow">
          <span>العرض</span>
          <div className="view-toggle" role="group" aria-label="عرض قائمة أو شبكة">
            {([["list", "قائمة"], ["grid", "شبكة"]] as const).map(([v, label]) => (
              <button key={v} className={view === v ? "sel" : ""}
                aria-pressed={view === v}
                onClick={() => {
                  setView(v);
                  try { localStorage.setItem("wasel-cases-view", v); } catch {}
                }}>{ICONS[v]}{label}</button>
            ))}
          </div>
          <span className="sort-label">رتّب حسب</span>
          <select aria-label="الترتيب" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="newest">الأحدث</option>
            <option value="deadline">الأقرب لميعادها</option>
          </select>
        </div>
      </div>

      {error ? (
        <div className="notice err">
          <b>في مشكلة مؤقتة في تحميل الحالات.</b> ده مش معناه إن مفيش حالات، جرّب تاني.
          <div style={{ marginTop: 10 }}>
            <button className="btn btn-primary" disabled={loading}
              onClick={() => load(filters, page, scope === "open" && page > 1 ? cursorRef.current : { page: scope === "open" ? 1 : page, skip: 0 })}>
              {loading ? "استنى…" : "حاول تاني"}
            </button>
          </div>
        </div>
      ) : loading && !items.length ? (
        <div className="cards" aria-busy="true" aria-label="بنجيب الحالات">
          {[0, 1, 2].map((i) => <div key={i} className="card skeleton-card" />)}
        </div>
      ) : items.length ? (
        <div className={view === "list" ? "cards list" : "cards grid-view"} aria-busy={loading} style={loading ? { opacity: 0.55 } : undefined}>
          {items.map((c) => <CaseCard key={c.id} c={c} />)}
        </div>
      ) : (
        <div className="notice info">
          {loading ? "بنجيب الحالات…" : "مفيش حالات مطابقة لاختيارك دلوقتي."}
        </div>
      )}

      {(page > 1 || hasMore) && !error && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={loading || page <= 1} onClick={prev}>اللي قبلها</button>
          <span>{loading ? "بنجيب…" : `صفحة ${page}${totalPages ? ` من ${totalPages}` : ""}`}</span>
          <button className="btn btn-ghost" disabled={loading || !hasMore} onClick={next}>اللي بعدها</button>
        </div>
      )}
    </>
  );
}
