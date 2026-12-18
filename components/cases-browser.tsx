"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { WaselCase } from "@/lib/types";
import { buildCasesPath, parseCasesPage, type CasesPage } from "@/lib/api";
import { scanOpenCases, type ScanCursor } from "@/lib/cases-scan";
import { apiFetch } from "@/lib/client";
import CaseCard from "./case-card";

// بحث وفلترة وترتيب وتصفح من الخادم على كل الحالات، مش أول 60.
// «مفتوحة للتبرع» بتتجمع بمسح صفحات الخادم (المتبقي أكبر من صفر).
const PAGE_SIZE = 12;
type Scope = "open" | "urgent" | "all";
type Sort = "newest" | "deadline";

const TYPES = [
  [0, "كل الأنواع"], [1, "مساعدة مالية"], [2, "تبرع عيني"],
  [4, "حالة طبية"], [3, "غارمات"],
] as const;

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
    targetPage: number, cursor: ScanCursor,
  ) => {
    const seq = ++seqRef.current;
    setLoading(true);
    try {
      if (f.scope === "open") {
        pageStarts.current[targetPage - 1] = cursor;
        const r = await scanOpenCases((p, ps) => fetchPage(p, ps, f), cursor, PAGE_SIZE);
        if (seq !== seqRef.current) return;
        if (r.error && r.items.length === 0) { setError(true); return; }
        setError(false);
        setItems(r.items);
        setPage(targetPage);
        setTotalPages(null);
        setHasMore(r.hasMore);
        cursorRef.current = r.nextCursor;
      } else {
        const r = await fetchPage(targetPage, PAGE_SIZE, f);
        if (seq !== seqRef.current) return;
        if (r.error) { setError(true); return; }
        setError(false);
        setItems(r.cases);
        setPage(targetPage);
        setTotalPages(r.totalPages);
        setHasMore(targetPage < r.totalPages);
      }
    } finally {
      if (seq === seqRef.current) setLoading(false);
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
      <div className="filters">
        <input type="search" placeholder="دوّر في الحالات…" value={q}
          onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
        <div className="chips">
          {([["open", "مفتوحة للتبرع"], ["urgent", "عاجلة"], ["all", "الكل"]] as const).map(([v, label]) => (
            <button key={v} className={`chip ${scope === v ? "sel" : ""}`} onClick={() => setScope(v)}>{label}</button>
          ))}
        </div>
        <div className="chips">
          {TYPES.map(([v, label]) => (
            <button key={v} className={`chip ${type === v ? "sel" : ""}`} onClick={() => setType(v)}>{label}</button>
          ))}
        </div>
        <div className="sortrow">
          <span>العرض</span>
          <div className="chips" role="group" aria-label="عرض قائمة أو شبكة">
            {([["list", "قائمة"], ["grid", "شبكة"]] as const).map(([v, label]) => (
              <button key={v} className={`chip ${view === v ? "sel" : ""}`}
                aria-pressed={view === v}
                onClick={() => {
                  setView(v);
                  try { localStorage.setItem("wasel-cases-view", v); } catch {}
                }}>{label}</button>
            ))}
          </div>
          <span>رتّب حسب</span>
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
        <div className={view === "list" ? "cards list" : "cards"} aria-busy={loading} style={loading ? { opacity: 0.55 } : undefined}>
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
