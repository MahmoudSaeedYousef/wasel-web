"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { apiFetch } from "@/lib/client";
import { sanitizePublicCase } from "@/lib/api";
import { FAVORITES_EVENT, readFavorites } from "@/lib/favorites";
import type { WaselCase } from "@/lib/types";
import CaseCard from "./case-card";
import FavoriteButton from "./favorite-button";
import { useDebouncedRefresh } from "@/lib/realtime";
import { CASE_REFRESH_EVENTS } from "@/lib/realtime-logic";

// «حالاتي المحفوظة»: مفضلة محلية، والأرقام طازجة من السيرفر عند الفتح.
// الحالة غير المتاحة تفضل موجودة لحد ما صاحبها يشيلها بنفسه.
type Row = { id: string; waselCase: WaselCase | null; failed: boolean };

export default function FavoritesFlow() {
  const { status, user } = useAuth();
  const phone = status === "authenticated" ? user?.phoneNumber ?? null : null;
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = useCallback(async () => {
    const ids = readFavorites(phone);
    if (!ids.length) { setRows([]); return; }
    setRows((prev) => prev ?? ids.map((id) => ({ id, waselCase: null, failed: false })));
    const out = await Promise.all(ids.map(async (id): Promise<Row> => {
      try {
        const res = await apiFetch(`/api/cases/${id}`);
        const body = await res.json().catch(() => ({}));
        if (res.ok && body?.data)
          return { id, waselCase: sanitizePublicCase(body.data as WaselCase), failed: false };
        return { id, waselCase: null, failed: res.status !== 404 };
      } catch { return { id, waselCase: null, failed: true }; }
    }));
    setRows(out);
  }, [phone]);
  useEffect(() => {
    if (status === "loading") return;
    void load();
    const onChange = () => void load();
    window.addEventListener(FAVORITES_EVENT, onChange);
    return () => window.removeEventListener(FAVORITES_EVENT, onChange);
  }, [status, load]);
  // حالة محفوظة اتغيرت أو بقت متاحة: القائمة تتحدث بصمت
  // (أرقام الكارت الظاهر حية لوحدها، وده لصف «غير متاحة»)
  useDebouncedRefresh(() => { void load(); }, (e) =>
    CASE_REFRESH_EVENTS.has(e.eventType));

  return (
    <>
      <p className="section-sub">المفضلة محفوظة على هذا الجهاز فقط.</p>
      {rows === null ? (
        <div className="cards" aria-busy="true">
          {[0, 1].map((i) => <div key={i} className="card skeleton-card" />)}
        </div>
      ) : rows.length ? (
        <div className="cards">
          {rows.map((r) => r.waselCase ? (
            <CaseCard key={r.id} c={r.waselCase} />
          ) : (
            <article key={r.id} className="card">
              <div className="card-body">
                <p>{r.failed
                  ? "في مشكلة مؤقتة في تحميل الحالة دي."
                  : "الحالة غير متاحة حاليا."}</p>
                <p className="field-hint">تفضل موجودة لحد ما تشيلها بنفسك</p>
                <FavoriteButton caseId={r.id} withLabel />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="notice info">
          لا توجد حالات في المفضلة بعد. دوس القلب على أي حالة عشان تحفظها هنا.{" "}
          <Link href="/cases">تصفّح الحالات</Link>
        </div>
      )}
    </>
  );
}
