"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/client";
import { useAuth } from "@/lib/auth";
import { arabicDate } from "@/lib/account";
import { egp, itemTotals } from "@/lib/format";
import {
  CASE_STATUS_LABEL, CASE_TYPE_SHORT_LABEL, type WaselCase,
} from "@/lib/types";
import { CaseAmounts } from "./case-card";
import { useAddCaseAccess } from "@/lib/phase-one";
import { useDebouncedRefresh } from "@/lib/realtime";
import {
  ACCOUNT_EVENTS, CASE_REFRESH_EVENTS, DONATION_PLEDGE_EVENTS,
} from "@/lib/realtime-logic";

// «طلباتي»: حالات المساعدة اللي صاحب الحساب قدمها، بأي حالة طلب.
// GET /api/cases/mine — الرد PagedResult، وسبب الرفض وبانتظار
// تأكيد الهوية بيوصلوا لصاحبها بس.
const PAGE_SIZE = 20;

function statusBadge(c: WaselCase): { label: string; cls: string } {
  if (c.isAwaitingIdentity) return { label: "بانتظار تأكيد الهوية", cls: "wait" };
  const label = CASE_STATUS_LABEL[c.status] ?? c.status;
  if (c.status === "Rejected") return { label, cls: "rejected" };
  if (c.status === "Published") return { label, cls: "done" };
  if (c.status === "Fulfilled") return { label, cls: "done" };
  return { label, cls: "review" };
}

export default function MyCases() {
  const { status: authStatus } = useAuth();
  // المرحلة الأولى: مدخل «تقديم طلب جديد» للباحث والحكيم بس،
  // وطلبات المستخدم العادي الموجودة بتفضل ظاهرة زي ما هي.
  const canAddCase = useAddCaseAccess() === "yes";
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [cases, setCases] = useState<WaselCase[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadPage = useCallback(async (p: number): Promise<boolean> => {
    try {
      const res = await apiFetch(`/api/cases/mine?pageNumber=${p}&pageSize=${PAGE_SIZE}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data)) return false;
      setCases((prev) => (p === 1 ? body.data : [...prev, ...body.data]));
      setPage(p);
      setTotalPages(typeof body.totalPages === "number" ? body.totalPages : 1);
      return true;
    } catch { return false; }
  }, []);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    let cancelled = false;
    setState("loading");
    void loadPage(1).then((ok) => { if (!cancelled) setState(ok ? "ready" : "error"); });
    return () => { cancelled = true; };
  }, [authStatus, loadPage]);

  // طلباتي حية: مرحلة اتغيرت أو تبرع وصل لحالتك أو هوية اتحسمت
  // يعيد جلب اللي ظاهر بصمت بنفس عدد الصفحات المحمّلة.
  const refreshSilent = useCallback(async () => {
    if (authStatus !== "authenticated") return;
    try {
      const size = page * PAGE_SIZE;
      const res = await apiFetch(
        `/api/cases/mine?pageNumber=1&pageSize=${size}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.isSuccess === false
          || !Array.isArray(body?.data)) return;
      setCases(body.data);
      if (typeof body.totalCount === "number")
        setTotalPages(Math.max(1, Math.ceil(body.totalCount / PAGE_SIZE)));
      setState("ready");
    } catch { /* اللي ظاهر يفضل زي ما هو */ }
  }, [authStatus, page]);
  useDebouncedRefresh(() => { void refreshSilent(); }, (e) =>
    CASE_REFRESH_EVENTS.has(e.eventType)
    || DONATION_PLEDGE_EVENTS.has(e.eventType)
    || ACCOUNT_EVENTS.has(e.eventType)
    || e.eventType === "NotificationCreated");

  if (authStatus === "guest") return (
    <div style={{ textAlign: "center", padding: "10px 0" }}>
      <p>سجّل دخولك عشان تشوف طلبات المساعدة اللي قدمتها وحالة كل طلب.</p>
      <p style={{ marginTop: 14 }}>
        <Link className="btn btn-primary" href="/login?returnTo=%2Fmy%3Ftab%3Drequests">سجّل دخول</Link>
      </p>
    </div>
  );
  if (state === "loading") return <p>بنحمّل طلباتك…</p>;
  if (state === "error") return (
    <div>
      <div className="notice err">
        <b>ما قدرناش نحمّل طلباتك دلوقتي.</b> ده مش معناه إنها ضاعت، جرّب تاني.
      </div>
      <button className="btn btn-primary" onClick={() => {
        setState("loading");
        void loadPage(1).then((ok) => setState(ok ? "ready" : "error"));
      }}>حاول تاني</button>
    </div>
  );

  return (
    <div>
      {cases.length === 0 ? (
        <div style={{ textAlign: "center", padding: "10px 0" }}>
          <p>لا توجد حالات مسجلة باسمك حتى الآن.</p>
          {canAddCase ? (
            <p style={{ marginTop: 6, color: "#5B6B70" }}>
              تقدر تقدم طلب لنفسك أو لحد تعرفه في القرية، واللجنة بتتحقق قبل أي نشر.
            </p>
          ) : (
            <p style={{ marginTop: 6, color: "#5B6B70" }}>
              لو تعرف أسرة محتاجة مساعدة، تقدر تستخدم{" "}
              <Link href="/report-case">«بلّغ عن حالة»</Link> من غير حساب.
            </p>
          )}
        </div>
      ) : cases.map((c) => {
        const badge = statusBadge(c);
        const inKind = c.caseType === "PhysicalItem"
          && (c.items?.length ?? 0) > 0;
        const showAmounts = (c.status === "Published" || c.status === "Fulfilled")
          && (c.targetAmount > 0 || inKind);
        return (
          <article className="my-case" key={c.id}>
            <div className="badges">
              <span className={`badge ${badge.cls}`}>{badge.label}</span>
              <span className="badge">{CASE_TYPE_SHORT_LABEL[c.caseType] ?? "مساعدة"}</span>
              {c.isUrgent && <span className="badge urgent">عاجلة</span>}
            </div>
            <h3 style={{ marginTop: 8 }}><Link href={`/cases/${c.id}`}>{c.title}</Link></h3>
            <p className="meta">تاريخ الطلب: {arabicDate(c.createdAt)}</p>
            {c.isAwaitingIdentity && (
              <p className="notice warn" style={{ marginBottom: 0 }}>
                حالتك محفوظة، وستظهر بعد تأكيد هويتك واجتياز الحالة للمراجعة.{" "}
                <Link href="/account/identity">أكّد هويتك من حسابي</Link>
              </p>
            )}
            {c.status === "Rejected" && c.rejectionReason && (
              <p className="reject-reason"><b>سبب الرفض:</b> {c.rejectionReason}</p>
            )}
            {showAmounts && (
              <div style={{ marginTop: 12 }}>
                <CaseAmounts c={c} />
                <p className="meta" style={{ marginTop: 6 }}>
                  {inKind
                    ? `المطلوب ${itemTotals(c.items ?? []).target} وحدة`
                    : `الهدف ${egp(c.targetAmount)} · ${c.donorsCount} متبرع`}
                </p>
              </div>
            )}
            {c.caseType === "PhysicalItem" && (c.items?.length ?? 0) > 0 && (
              <p className="meta" style={{ marginTop: 8 }}>
                البنود: {c.items!.map((i) => `${i.name}${i.targetAmount ? ` × ${i.targetAmount}` : ""}`).join("، ")}
              </p>
            )}
          </article>
        );
      })}
      {page < totalPages && (
        <p style={{ textAlign: "center", marginTop: 6 }}>
          <button className="btn btn-ghost" disabled={loadingMore} onClick={async () => {
            setLoadingMore(true);
            const ok = await loadPage(page + 1);
            setLoadingMore(false);
            if (!ok) setState("error");
          }}>{loadingMore ? "بنحمّل…" : "شوف طلبات أقدم"}</button>
        </p>
      )}
      {canAddCase && (
        <>
          <p style={{ marginTop: 18 }}>
            <Link className="btn btn-primary" style={{ width: "100%" }} href="/create-case">
              تقديم طلب جديد
            </Link>
          </p>
          <p style={{ marginTop: 10, color: "#5B6B70", fontSize: 14.5, textAlign: "center" }}>
            تقدر يكون عندك لحد ٣ حالات مفتوحة في نفس الوقت.
          </p>
        </>
      )}
    </div>
  );
}
