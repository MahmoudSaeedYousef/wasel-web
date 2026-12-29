"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { useRealtime } from "@/lib/realtime";
import {
  ACCOUNT_EVENTS, CASE_STAGE_EVENTS, DONATION_PLEDGE_EVENTS,
  RECONNECTED_EVENT,
} from "@/lib/realtime-logic";
import {
  egp, progressShares, deliveredQuantity, reservedQuantity,
  remainingQuantity,
} from "@/lib/format";
import { TwoToneProgress } from "./progress-bar";
import { arabicDate, IDENTITY_LABEL } from "@/lib/account";
import {
  CASE_STATUS_LABEL, CASE_TYPE_SHORT_LABEL, type WaselCase,
} from "@/lib/types";
import {
  fetchHakimCase, fetchPendingIdentities, fetchReviewStage, fetchTimeline,
  hakimAction, isHakimRole, jsonInit, researchActionLabel, REVIEW_STAGES,
  type PendingIdentity, type ReviewStage, type TimelineEvent,
} from "@/lib/hakim";
import { GuestGate } from "./account-shared";
import { HakimAttachments, ProtectedImage } from "./hakim-images";
import { HakimCaseDonations, HakimPendingReview } from "./hakim-donations";
import { fetchHakimQueueCounts } from "@/lib/hakim-donations";

// منظور الحكيم (الدفعة 6) بنصوص التطبيق وروح المعاينة المعتمدة وقرارات
// محمود الستة: شريط خاص، طلب بحث بسلوك الباك إند، تأكيد قبل النشر،
// تصنيف عرض/إثبات ظاهر، بلا زر حذف حالة، وهوية صاحب الحالة هنا.

function useHakimGate() {
  const { status, user } = useAuth();
  return {
    status,
    allowed: status === "authenticated" && isHakimRole(user?.role),
  };
}

function GateNotice({ returnTo }: { returnTo: string }) {
  const { status } = useAuth();
  if (status === "loading") return <div className="panel">بنحمّل…</div>;
  if (status === "guest") return <GuestGate returnTo={returnTo} />;
  return (
    <div className="panel" style={{ textAlign: "center" }}>
      <p>الصفحة دي للحكيم بس، وحسابك مش حكيم.</p>
      <p style={{ marginTop: 12 }}>
        <Link className="btn btn-ghost" href="/account">ارجع لحسابي</Link>
      </p>
    </div>
  );
}

const PAGE_SIZE = 10;
const LIVE_EVENTS = CASE_STAGE_EVENTS;

export function HakimReviewFlow() {
  const { allowed } = useHakimGate();
  const { subscribe } = useRealtime();
  const [axis, setAxis] = useState<"cases" | "donations" | "pledges">("cases");
  const [stage, setStage] = useState<ReviewStage>("Pending");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [items, setItems] = useState<WaselCase[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [paging, setPaging] = useState(false);
  const [donationCounts, setDonationCounts] = useState<{
    pending: number | null; pledges: number | null;
  }>({ pending: null, pledges: null });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadDonationCounts = useCallback(async () => {
    const c = await fetchHakimQueueCounts();
    setDonationCounts({
      pending: c.pendingDonations, pledges: c.pendingPledges });
  }, []);

  const loadCounts = useCallback(async () => {
    const results = await Promise.allSettled(
      REVIEW_STAGES.map((s) => fetchReviewStage(s.status, 1, 1)));
    setCounts((prev) => {
      const next = { ...prev };
      results.forEach((r, i) => {
        if (r.status === "fulfilled")
          next[REVIEW_STAGES[i].status] = r.value.totalCount;
      });
      return next;
    });
  }, []);

  const load = useCallback(async (s: ReviewStage, p: number, silent = false) => {
    if (!silent) setState("loading");
    try {
      const r = await fetchReviewStage(s, p, PAGE_SIZE);
      setItems(r.items); setTotal(r.totalCount);
      setTotalPages(Math.max(1, r.totalPages)); setPage(r.pageNumber);
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    void loadCounts();
    void loadDonationCounts();
    void load(stage, 1);
  }, [allowed, stage, load, loadCounts, loadDonationCounts]);

  // تحديث حي: حالة وصلت أو اتغيرت مرحلتها تعيد العد والقائمة بصمت،
  // وتبرع أو تعهد وصل يحدّث كبسولة التبرعات.
  useEffect(() => {
    if (!allowed) return;
    return subscribe((e) => {
      const reconnected = e.eventType === RECONNECTED_EVENT;
      const caseEvent = reconnected || LIVE_EVENTS.has(e.eventType);
      const donationEvent = reconnected
        || DONATION_PLEDGE_EVENTS.has(e.eventType);
      if (!caseEvent && !donationEvent) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (caseEvent) {
          void loadCounts();
          void load(stage, page, true);
        }
        if (donationEvent) void loadDonationCounts();
      }, 600);
    });
  }, [allowed, subscribe, load, loadCounts, loadDonationCounts, stage, page]);

  if (!allowed) return <GateNotice returnTo="/hakim/cases" />;

  const totalAll = REVIEW_STAGES.reduce(
    (sum, s) => sum + (counts[s.status] ?? 0), 0);

  return (
    <div className="account-wrap">
      <h2 style={{ fontSize: 28 }}>المراجعة</h2>
      <p className="section-sub">
        {totalAll > 0 ? `${totalAll} حالة بانتظار المراجعة` : "حالات بانتظار المراجعة"}
      </p>
      <div className="my-tabs" role="tablist" aria-label="محاور المراجعة">
        <button type="button" role="tab" aria-selected={axis === "cases"}
          className={axis === "cases" ? "sel" : ""}
          onClick={() => setAxis("cases")}>
          الحالات
          {totalAll > 0 && <span className="stage-count">{totalAll}</span>}
        </button>
        <button type="button" role="tab" aria-selected={axis === "donations"}
          className={axis === "donations" ? "sel" : ""}
          onClick={() => setAxis("donations")}>
          التبرعات
          {donationCounts.pending != null && donationCounts.pending > 0 && (
            <span className="stage-count">{donationCounts.pending}</span>)}
        </button>
        <button type="button" role="tab" aria-selected={axis === "pledges"}
          className={axis === "pledges" ? "sel" : ""}
          onClick={() => setAxis("pledges")}>
          التعهدات
          {donationCounts.pledges != null && donationCounts.pledges > 0 && (
            <span className="stage-count">{donationCounts.pledges}</span>)}
        </button>
      </div>
      {axis !== "cases" && (
        <HakimPendingReview axis={axis}
          onChanged={() => void loadDonationCounts()} />
      )}
      {axis === "cases" && (<>
      <div className="my-tabs" role="tablist" aria-label="مراحل المراجعة">
        {REVIEW_STAGES.map((s) => (
          <button key={s.status} type="button" role="tab"
            aria-selected={stage === s.status}
            className={stage === s.status ? "sel" : ""}
            onClick={() => setStage(s.status)}>
            {s.label}
            {counts[s.status] != null && (
              <span className="stage-count">{counts[s.status]}</span>
            )}
          </button>
        ))}
      </div>

      {state === "loading" && <div className="panel">بنحمّل حالات المراجعة…</div>}
      {state === "error" && (
        <div className="panel">
          <div className="notice err">
            حصلت مشكلة في تحميل حالات المراجعة. دي مش معناها إن مفيش حالات.
          </div>
          <button className="btn btn-primary" style={{ width: "100%" }}
            onClick={() => { void loadCounts(); void load(stage, page); }}>
            إعادة المحاولة
          </button>
        </div>
      )}
      {state === "ok" && items.length === 0 && (
        <div className="panel" style={{ textAlign: "center" }}>
          <div className="identity-icon ok" aria-hidden="true">✓</div>
          <h3 style={{ fontSize: 20 }}>لا توجد حالات في هذه المرحلة</h3>
          <p style={{ color: "#3E5A60", marginTop: 6 }}>
            عند وصول حالة جديدة إلى هذه المرحلة، ستظهر هنا.
          </p>
        </div>
      )}
      {state === "ok" && items.map((c) => (
        <div className="my-case" key={c.id}>
          <div className="badges">
            <span className="badge">{CASE_TYPE_SHORT_LABEL[c.caseType] ?? "مساعدة"}</span>
            {c.isUrgent && <span className="badge urgent">عاجلة</span>}
            {c.isAwaitingIdentity && (
              <span className="badge wait">بانتظار تأكيد الهوية</span>
            )}
          </div>
          <h3 style={{ marginTop: 8 }}>{c.title}</h3>
          <p className="meta">
            {c.caseType === "PhysicalItem"
              ? `${c.items?.length ?? 0} بند`
              : egp(c.targetAmount)}
            {" · "}{arabicDate(c.createdAt)}
          </p>
          <Link className="btn btn-ghost" style={{ marginTop: 12 }}
            href={`/hakim/cases/${c.id}`}>فتح الحالة ‹</Link>
        </div>
      ))}
      {state === "ok" && totalPages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={paging || page <= 1}
            onClick={async () => {
              setPaging(true);
              try { await load(stage, page - 1); } finally { setPaging(false); }
            }}>السابق</button>
          <span>صفحة {page} من {totalPages} · {total} حالة</span>
          <button className="btn btn-ghost" disabled={paging || page >= totalPages}
            onClick={async () => {
              setPaging(true);
              try { await load(stage, page + 1); } finally { setPaging(false); }
            }}>التالي</button>
        </div>
      )}
      </>)}
    </div>
  );
}

type SheetKind =
  | "approve" | "reject" | "research" | "publish" | "urgency"
  | "visibility" | "edit" | "note" | "timeline" | "identity" | null;

export function HakimCaseFlow({ caseId }: { caseId: string }) {
  const { allowed } = useHakimGate();
  const { subscribe } = useRealtime();
  const [waselCase, setWaselCase] = useState<WaselCase | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error" | "forbidden">("loading");
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submitting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      setWaselCase(await fetchHakimCase(caseId));
      setState("ok");
    } catch (e) {
      if (silent) return;
      setState(e instanceof Error && e.message === "forbidden"
        ? "forbidden" : "error");
    }
  }, [caseId]);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);

  useEffect(() => {
    if (!allowed) return;
    return subscribe((e) => {
      const mine = e.caseId === caseId
        && (LIVE_EVENTS.has(e.eventType)
          || DONATION_PLEDGE_EVENTS.has(e.eventType)
          || e.eventType === "CaseAttachmentAdded"
          || e.eventType === "CaseAttachmentRemoved"
          || e.eventType === "CaseAttachmentsReordered"
          || e.eventType === "CaseDefaultImageChanged"
          || e.eventType === "CaseNoteAdded");
      // إثبات التعهد بييجي من غير caseId، والهوية بتخص صاحب الحالة
      if (!mine && e.eventType !== RECONNECTED_EVENT
          && e.eventType !== "PledgeProofSubmitted"
          && !ACCOUNT_EVENTS.has(e.eventType)) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void load(true), 600);
    });
  }, [allowed, subscribe, load, caseId]);

  async function run(path: string, init: RequestInit,
                     success: string, fallback: string) {
    if (submitting.current) return false;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const r = await hakimAction(path, init, fallback);
      if (r.ok) {
        setDone(success); setSheet(null);
        await load(true);
        return true;
      }
      setError(r.message);
      return false;
    } finally { submitting.current = false; setBusy(false); }
  }

  if (!allowed) return <GateNotice returnTo={`/hakim/cases/${caseId}`} />;
  if (state === "loading") return <div className="panel">بنحمّل الحالة…</div>;
  if (state === "forbidden") return (
    <div className="panel">
      <div className="notice err">الحالة دي مش متاحة للمراجعة دلوقتي.</div>
      <Link className="btn btn-ghost" href="/hakim/cases">ارجع للمراجعة</Link>
    </div>
  );
  if (state === "error" || !waselCase) return (
    <div className="panel">
      <div className="notice err">
        مشكلة مؤقتة في الاتصال، الحالة ما اتحملتش. دي مش معناها إنها مش موجودة.
      </div>
      <button className="btn btn-primary" style={{ width: "100%" }}
        onClick={() => void load()}>حاول تاني</button>
    </div>
  );

  const c = waselCase;
  const extra = c.extraDetails ?? {};
  const inReview = ["Pending", "NeedsResearch", "Researched",
    "UnableToResearch"].includes(c.status);
  const researchLabel = researchActionLabel(c.status);
  const identityPending = c.creatorIdentityStatus === "Pending"
    || c.isAwaitingIdentity;
  const privateRows: [string, string | undefined][] = [
    ["مقدم الطلب", c.creatorName],
    ["المستفيد", extra.beneficiaryName],
    ["التواصل", c.beneficiaryContact ?? undefined],
    ["العنوان", c.beneficiaryAddress ?? undefined],
    ["عدد الأسرة", extra.familyMembers],
    ["صلة مقدم الطلب بالحالة", extra.relationToCase],
    ["هوية صاحب الحالة", c.creatorIdentityStatus
      ? (IDENTITY_LABEL[c.creatorIdentityStatus] ?? c.creatorIdentityStatus)
      : undefined],
  ];
  const invoice = extra.HospitalName || extra.InvoiceAmount
    ? [extra.HospitalName, extra.InvoiceAmount ? egp(Number(extra.InvoiceAmount) || 0) : null]
        .filter(Boolean).join(" — ")
    : null;
  const reports = c.verificationReports ?? [];
  const target = c.targetAmount || 0;
  const { confirmedPct, reservedPct: pledgePct } = progressShares(
    c.collectedAmount, c.pledgedAmount ?? 0, target);

  const openSheet = (kind: SheetKind) => { setError(null); setSheet(kind); };

  return (
    <div className="hakim-case">
      <p><Link href="/hakim/cases">← المراجعة</Link></p>
      <div className="badges" style={{ margin: "10px 0" }}>
        <span className="badge review">
          {c.status === "Published" && c.isPublished === false
            ? "موقوفة عن النشر"
            : (CASE_STATUS_LABEL[c.status] ?? c.status)}
        </span>
        <span className="badge">{CASE_TYPE_SHORT_LABEL[c.caseType] ?? "مساعدة"}</span>
        {c.isUrgent && <span className="badge urgent">مستعجلة</span>}
        {c.isAwaitingIdentity && (
          <span className="badge wait">بانتظار تأكيد الهوية</span>
        )}
      </div>
      <h2 style={{ fontSize: 30 }}>{c.title}</h2>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !sheet && <div className="notice err" role="alert">{error}</div>}

      <div className="private-card" style={{ marginTop: 18 }}>
        <b>🔒 بيانات خاصة — للحكيم بس، لا تظهر للعامة</b>
        {privateRows.filter(([, v]) => v).map(([label, v]) => (
          <p key={label} style={{ marginTop: 6 }}>{label}: {v}</p>
        ))}
        {identityPending && (
          <p style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-ghost" disabled={busy}
              onClick={() => openSheet("identity")}>
              مراجعة هوية صاحب الحالة
            </button>
          </p>
        )}
      </div>

      <div className="hakim-case-grid">
      <div className="hakim-case-main">
      <div className="hakim-card hakim-order-story">
        <h3>قصة الحالة</h3>
        <p>{c.description}</p>
      </div>
      {(invoice || extra.CreditorName) && (
        <div className="panel wide hakim-order-extra" style={{ margin: "16px 0" }}>
          {invoice && <p>بيانات الفاتورة: {invoice}</p>}
          {extra.CreditorName && <p>جهة الدين: {extra.CreditorName}</p>}
        </div>
      )}
      {reports.length > 0 && (
        <div className="panel wide hakim-order-extra" style={{ margin: "16px 0" }}>
          <h3 style={{ fontSize: 20 }}>تقرير البحث الميداني</h3>
          {reports.map((r) => (
            <div key={r.id} style={{ marginTop: 10 }}>
              <p className="meta" style={{ color: "#5B6B70", fontSize: 14 }}>
                {arabicDate(r.createdAt)}{r.isUrgent ? " · الباحث علّمها عاجلة" : ""}
              </p>
              <p style={{ marginTop: 4 }}>{r.fieldNotes}</p>
              {(r.attachmentUrls ?? []).length > 0 && (
                <div className="gallery">
                  {(r.attachmentUrls ?? []).map((url) => (
                    <ProtectedImage key={url} url={url} alt="" />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="hakim-order-attachments">
        <HakimAttachments caseId={c.id} attachments={c.attachments ?? []}
          onChanged={() => void load(true)}
          notify={(msg) => setDone(msg)} />
      </div>

      <div className="hakim-order-donations">
        <HakimCaseDonations caseId={c.id} items={c.items}
          onChanged={() => void load(true)} />
      </div>

      {identityPending && inReview && (
        <div className="notice warn hakim-order-warn">
          صاحب الحالة بانتظار تأكيد الهوية — لو اعتمدتها دلوقتي هتفضل
          مخفية عن العامة لحد تأكيد هويته.
        </div>
      )}

      </div>
      <aside className="hakim-case-side">
      <div className="hakim-card hakim-order-numbers">
        {c.caseType !== "PhysicalItem" ? (
          <>
            <h3>أرقام الحالة</h3>
            <div className="amounts">
              <div className="amt"><b>{egp(c.targetAmount)}</b>المستهدف</div>
              <div className="amt"><b>{egp(c.collectedAmount)}</b>وصل مؤكد</div>
              <div className="amt pledge">
                <b>{egp(c.pledgedAmount ?? 0)}</b>تعهدات قيد التأكيد
              </div>
            </div>
            <TwoToneProgress hakim confirmedPct={confirmedPct}
              pledgedPct={pledgePct} />
            <div className="hakim-legend">
              <span><i className="confirmed" />مؤكد وصل فعلًا</span>
              <span><i className="pledge" />تعهدات مستنية تأكيد الحكيم</span>
            </div>
          </>
        ) : (
          <>
            <h3>بنود الحالة</h3>
            {(c.items ?? []).map((item, i) => {
              const delivered = deliveredQuantity(item);
              const reserved = reservedQuantity(item);
              const shares = progressShares(
                delivered, reserved, item.targetAmount ?? 0);
              return (
                <div key={item.id ?? i} style={{ marginTop: 10 }}>
                  <p>
                    {item.name}: مطلوب {item.targetAmount ?? 0}
                    {" · "}اتسلّم {delivered}
                    {" · "}محجوز {reserved}
                    {" · "}المتبقي {remainingQuantity(item)}
                  </p>
                  <TwoToneProgress hakim confirmedPct={shares.confirmedPct}
                    pledgedPct={shares.reservedPct} />
                </div>
              );
            })}
            <div className="hakim-legend">
              <span><i className="confirmed" />اتسلّم فعلًا</span>
              <span><i className="pledge" />محجوز ومستني التسليم</span>
            </div>
          </>
        )}
      </div>
      <div className="hakim-card hakim-order-actions">
      <h3>إجراءات الحكيم</h3>
      <div className="hakim-actions">
        {inReview && (
          <>
            <button className="btn btn-primary" disabled={busy}
              onClick={() => openSheet("approve")}>اعتماد الحالة</button>
            <button className="btn btn-danger" disabled={busy}
              onClick={() => openSheet("reject")}>رفض الحالة</button>
            {researchLabel && (
              <button className="btn btn-ghost" disabled={busy}
                onClick={() => openSheet("research")}>{researchLabel}</button>
            )}
          </>
        )}
        {c.status === "Published" && (
          <button className="btn btn-ghost" disabled={busy}
            onClick={() => openSheet("publish")}>
            {c.isPublished === false ? "إعادة النشر" : "إيقاف نشر الحالة"}
          </button>
        )}
        <button className="btn btn-ghost" disabled={busy}
          onClick={() => openSheet("visibility")}>ما يظهر للمستخدمين</button>
        <button className="btn btn-ghost" disabled={busy}
          onClick={() => openSheet("urgency")}>
          {c.isUrgent ? "إلغاء تعيينها كمستعجلة" : "تعيينها كمستعجلة"}
        </button>
        <button className="btn btn-ghost" disabled={busy}
          onClick={() => openSheet("edit")}>تعديل الحالة</button>
        <button className="btn btn-ghost" disabled={busy}
          onClick={() => openSheet("note")}>إضافة ملاحظة</button>
        <button className="btn btn-ghost" disabled={busy}
          onClick={() => openSheet("timeline")}>سجل الأحداث</button>
      </div>
      </div>
      </aside>
      </div>

      {sheet === "approve" && (
        <ConfirmSheet title="اعتماد الحالة ونشرها؟" busy={busy} error={error}
          confirmLabel="اعتماد ونشر"
          onCancel={() => setSheet(null)}
          onConfirm={() => void run(`/api/cases/${c.id}/approve`,
            jsonInit("PATCH"), "تم اعتماد الحالة ونشرها بنجاح.",
            "ما قدرناش نعتمد الحالة، حالتها ممكن تكون اتغيرت. حدّث الصفحة.")}>
          <p style={{ color: "#3E5A60" }}>
            الحالة هتتنشر وتظهر للزوار والمتبرعين.
            {c.status === "Pending" && " ولسه ما اتعملش لها بحث ميداني."}
            {identityPending
              && " وصاحبها بانتظار تأكيد الهوية، فهتفضل مخفية عن العامة لحد تأكيدها."}
          </p>
        </ConfirmSheet>
      )}
      {sheet === "research" && researchLabel && (
        <ConfirmSheet title={`${researchLabel}؟`} busy={busy} error={error}
          confirmLabel={researchLabel}
          onCancel={() => setSheet(null)}
          onConfirm={() => void run(
            `/api/cases/${c.id}/requestFieldResearch`, jsonInit("PATCH"),
            "أحيلت الحالة إلى البحث الميداني.",
            "ما قدرناش نطلب البحث، حالة الطلب ممكن تكون اتغيرت. حدّث الصفحة.")}>
          <p style={{ color: "#3E5A60" }}>
            الحالة هتروح لمهام الباحثين، وتخرج من مرحلتها الحالية لحد
            ما تقرير البحث يوصل.
          </p>
        </ConfirmSheet>
      )}
      {sheet === "publish" && (
        <ConfirmSheet
          title={c.isPublished === false ? "إعادة نشر الحالة؟" : "إيقاف نشر الحالة؟"}
          busy={busy} error={error}
          confirmLabel={c.isPublished === false ? "إعادة النشر" : "إيقاف النشر"}
          onCancel={() => setSheet(null)}
          onConfirm={() => void run(`/api/cases/${c.id}/publish`,
            jsonInit("PATCH", { isPublished: c.isPublished === false }),
            c.isPublished === false
              ? "رجعت الحالة ظاهرة في القوائم."
              : "اتوقفت الحالة عن النشر، ولسه موجودة عندك.",
            "ما قدرناش نغيّر حالة النشر. جرّب تاني.")}>
          <p style={{ color: "#3E5A60" }}>
            {c.isPublished === false
              ? "الحالة هترجع ظاهرة في القوائم العامة للزوار والمتبرعين."
              : "الحالة هتختفي من القوايم العامة ومن تاب مكتملة. تفضل موجودة عندك وتقدر ترجعها في أي وقت."}
          </p>
        </ConfirmSheet>
      )}
      {sheet === "urgency" && (
        <ConfirmSheet
          title={c.isUrgent
            ? "إلغاء تعيين الحالة كمستعجلة؟" : "تعيين الحالة كمستعجلة؟"}
          busy={busy} error={error}
          confirmLabel={c.isUrgent ? "إلغاء الاستعجال" : "تعيينها كمستعجلة"}
          onCancel={() => setSheet(null)}
          onConfirm={() => void run(`/api/cases/${c.id}/urgency`,
            jsonInit("PATCH", { isUrgent: !c.isUrgent }),
            c.isUrgent ? "اتلغى تعيينها كمستعجلة." : "اتعينت الحالة كمستعجلة.",
            "ما قدرناش نغيّر الاستعجال. جرّب تاني.")}>
          <p style={{ color: "#3E5A60" }}>
            {c.isUrgent
              ? "الحالة هترجع لترتيبها العادي في القوائم."
              : "ستظهر الحالة في مقدمة القوائم وستحصل على أولوية."}
          </p>
        </ConfirmSheet>
      )}
      {sheet === "reject" && (
        <RejectSheet busy={busy} error={error}
          onCancel={() => setSheet(null)}
          onConfirm={(reason) => void run(`/api/cases/${c.id}/reject`,
            jsonInit("PATCH", { reason }), "تم رفض الطلب وحفظ السبب.",
            "ما قدرناش نرفض الحالة، حالتها ممكن تكون اتغيرت. حدّث الصفحة.")} />
      )}
      {sheet === "visibility" && (
        <VisibilitySheet waselCase={c} busy={busy} error={error}
          onCancel={() => setSheet(null)}
          onConfirm={(hideName, hideContact) => void run(
            `/api/cases/${c.id}/visibility`,
            jsonInit("PATCH", { hideName, hideContact }),
            "اتحفظ اللي يظهر للمستخدمين.",
            "ما قدرناش نحفظ الحجب. جرّب تاني.")} />
      )}
      {sheet === "edit" && (
        <EditSheet waselCase={c} busy={busy} error={error}
          onCancel={() => setSheet(null)}
          onConfirm={(title, description) => void run(`/api/cases/${c.id}`,
            jsonInit("PATCH", { title, description }),
            "اتحفظ تعديل الحالة.",
            "ما قدرناش نحفظ التعديل، راجع العنوان والقصة وجرّب تاني.")} />
      )}
      {sheet === "note" && (
        <NoteSheet busy={busy} error={error}
          onCancel={() => setSheet(null)}
          onConfirm={(note) => void run(`/api/cases/${c.id}/notes`,
            jsonInit("POST", { note }), "اتسجلت الملاحظة في سجل الأحداث.",
            "ما قدرناش نسجل الملاحظة. جرّب تاني.")} />
      )}
      {sheet === "timeline" && (
        <TimelineSheet caseId={c.id} title={c.title}
          onCancel={() => setSheet(null)} />
      )}
      {sheet === "identity" && (
        <IdentitySheet creatorId={c.createdBy} creatorName={c.creatorName}
          onCancel={() => setSheet(null)}
          onDone={(msg) => { setDone(msg); setSheet(null); void load(true); }} />
      )}
    </div>
  );
}

function ConfirmSheet({ title, busy, error, confirmLabel, danger,
  onCancel, onConfirm, children }: {
  title: string; busy: boolean; error: string | null;
  confirmLabel: string; danger?: boolean;
  onCancel: () => void; onConfirm: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 8 }}>{title}</h3>
        {error && <div className="notice err" role="alert">{error}</div>}
        {children}
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
            disabled={busy} onClick={onConfirm}>
            {busy ? "استنى…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function RejectSheet({ busy, error, onCancel, onConfirm }: {
  busy: boolean; error: string | null;
  onCancel: () => void; onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const valid = reason.trim().length >= 10;
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="رفض الحالة">
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 6 }}>رفض الحالة</h3>
        <p style={{ color: "#3E5A60", marginBottom: 12 }}>
          سيسجّل السبب ويصل إلى صاحب الحالة.
        </p>
        {error && <div className="notice err" role="alert">{error}</div>}
        <div className="field">
          <label htmlFor="reject-reason">سبب الرفض *</label>
          <textarea id="reject-reason" rows={4} value={reason} disabled={busy}
            onChange={(e) => setReason(e.target.value)} />
          {!valid && (
            <p className="field-hint">يرجى كتابة سبب الرفض (10 أحرف على الأقل)</p>
          )}
        </div>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className="btn btn-danger" disabled={busy || !valid}
            onClick={() => onConfirm(reason.trim())}>
            {busy ? "بيترفض…" : "تأكيد الرفض"}
          </button>
        </div>
      </div>
    </div>
  );
}

function VisibilitySheet({ waselCase, busy, error, onCancel, onConfirm }: {
  waselCase: WaselCase; busy: boolean; error: string | null;
  onCancel: () => void;
  onConfirm: (hideName: boolean, hideContact: boolean) => void;
}) {
  const [hideName, setHideName] = useState(!!waselCase.hideName);
  const [hideContact, setHideContact] = useState(!!waselCase.hideContact);
  const row = (label: string, value: boolean, set: (v: boolean) => void) => (
    <div className="pref-row">
      <span style={{ flex: 1 }}>
        <b>{label}</b>
        <small>{value ? "محجوب عن المستخدمين" : "ظاهر للمستخدمين"}</small>
      </span>
      <button type="button" role="switch" aria-checked={value}
        aria-label={label} disabled={busy}
        className={`switch ${value ? "on" : ""}`}
        onClick={() => set(!value)}><span /></button>
    </div>
  );
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true"
      aria-label="ما يظهر للمستخدمين">
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 6 }}>ما يظهر للمستخدمين</h3>
        <p style={{ color: "#3E5A60", marginBottom: 12 }}>
          ما تحجبه هنا يظهر للمستخدمين مكانه: «تم حجب بيانات الحالة».
        </p>
        {error && <div className="notice err" role="alert">{error}</div>}
        <div className="account-list">
          {row("اسم مقدم الطلب", hideName, setHideName)}
          {row("بيانات التواصل", hideContact, setHideContact)}
        </div>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className="btn btn-primary" disabled={busy}
            onClick={() => onConfirm(hideName, hideContact)}>
            {busy ? "بيتحفظ…" : "تأكيد"}
          </button>
        </div>
      </div>
    </div>
  );
}

function EditSheet({ waselCase, busy, error, onCancel, onConfirm }: {
  waselCase: WaselCase; busy: boolean; error: string | null;
  onCancel: () => void;
  onConfirm: (title: string, description: string) => void;
}) {
  const [title, setTitle] = useState(waselCase.title);
  const [description, setDescription] = useState(waselCase.description);
  const valid = title.trim().length > 0 && title.trim().length <= 200
    && description.trim().length > 0 && description.trim().length <= 4000;
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true"
      aria-label="تعديل الحالة">
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 12 }}>تعديل الحالة</h3>
        {error && <div className="notice err" role="alert">{error}</div>}
        <div className="field">
          <label htmlFor="edit-title">عنوان الحالة</label>
          <input id="edit-title" value={title} disabled={busy} maxLength={200}
            onChange={(e) => setTitle(e.target.value)} />
          <p className="field-hint">{title.trim().length} / 200</p>
        </div>
        <div className="field">
          <label htmlFor="edit-story">قصة الحالة</label>
          <textarea id="edit-story" rows={6} value={description} disabled={busy}
            maxLength={4000}
            onChange={(e) => setDescription(e.target.value)} />
          <p className="field-hint">{description.trim().length} / 4000</p>
        </div>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className="btn btn-primary" disabled={busy || !valid}
            onClick={() => onConfirm(title.trim(), description.trim())}>
            {busy ? "بيتحفظ…" : "حفظ التعديل"}
          </button>
        </div>
      </div>
    </div>
  );
}

function NoteSheet({ busy, error, onCancel, onConfirm }: {
  busy: boolean; error: string | null;
  onCancel: () => void; onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true"
      aria-label="إضافة ملاحظة">
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 6 }}>إضافة ملاحظة</h3>
        <p style={{ color: "#3E5A60", marginBottom: 12 }}>
          بتتسجل في سجل الأحداث باسمك ووقتها.
        </p>
        {error && <div className="notice err" role="alert">{error}</div>}
        <div className="field">
          <label htmlFor="case-note">سبب الإجراء أو ملاحظة للفريق</label>
          <textarea id="case-note" rows={4} value={note} disabled={busy}
            maxLength={500} onChange={(e) => setNote(e.target.value)} />
          <p className="field-hint">{note.trim().length} / 500</p>
        </div>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className="btn btn-primary"
            disabled={busy || !note.trim() || note.trim().length > 500}
            onClick={() => onConfirm(note.trim())}>
            {busy ? "بيتحفظ…" : "حفظ"}
          </button>
        </div>
      </div>
    </div>
  );
}

function TimelineSheet({ caseId, title, onCancel }: {
  caseId: string; title: string; onCancel: () => void;
}) {
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (p: number) => {
    setBusy(true);
    try {
      const r = await fetchTimeline(caseId, p, 50);
      setEvents((prev) => p === 1 ? r.items : [...prev, ...r.items]);
      setPage(r.pageNumber);
      setTotalPages(Math.max(1, r.totalPages));
      setState("ok");
    } catch { if (p === 1) setState("error"); }
    finally { setBusy(false); }
  }, [caseId]);

  useEffect(() => { void load(1); }, [load]);

  const dayLabel = (iso: string) => {
    const d = new Date(iso);
    const today = new Date(); const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return "اليوم";
    if (d.toDateString() === yesterday.toDateString()) return "أمس";
    return arabicDate(iso);
  };
  const timeLabel = (iso: string) => new Intl.DateTimeFormat("ar-EG",
    { hour: "numeric", minute: "2-digit" }).format(new Date(iso));

  let lastDay = "";
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true"
      aria-label="سجل الأحداث">
      <div className="sheet sheet-tall">
        <h3 style={{ fontSize: 20, marginBottom: 12 }}>
          سجل الأحداث — {title}
        </h3>
        {state === "loading" && <p>بنحمّل السجل…</p>}
        {state === "error" && (
          <>
            <div className="notice err">حصلت مشكلة في تحميل سجل الأحداث.</div>
            <button className="btn btn-primary" style={{ width: "100%" }}
              onClick={() => void load(1)}>إعادة المحاولة</button>
          </>
        )}
        {state === "ok" && events.length === 0 && (
          <p style={{ color: "#3E5A60" }}>لسه مفيش أحداث مسجلة على الحالة دي.</p>
        )}
        <div className="timeline">
          {events.map((e) => {
            const day = dayLabel(e.occurredAt);
            const head = day !== lastDay ? day : null;
            lastDay = day;
            const isNote = e.eventType.toLowerCase().includes("note");
            return (
              <div key={e.id}>
                {head && <p className="timeline-day">{head}</p>}
                <div className={`timeline-event ${isNote ? "note" : ""}`}>
                  <span className="timeline-icon" aria-hidden="true">
                    {isNote ? "✎" : "✓"}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b>{isNote && e.actorName
                      ? `ملاحظة من ${e.actorName}` : e.summary}</b>
                    {isNote && <small>{e.summary}</small>}
                    <small>
                      {[e.actorName, timeLabel(e.occurredAt)]
                        .filter(Boolean).join(" · ")}
                    </small>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        {state === "ok" && page < totalPages && (
          <button className="btn btn-ghost" style={{ width: "100%", marginTop: 14 }}
            disabled={busy} onClick={() => void load(page + 1)}>
            {busy ? "بيتحمّل…" : "شوف أقدم"}
          </button>
        )}
        {state === "ok" && events.length > 0 && page >= totalPages && (
          <p className="field-hint" style={{ textAlign: "center", marginTop: 12 }}>
            مفيش أحداث أقدم
          </p>
        )}
        <button className="btn btn-ghost" style={{ width: "100%", marginTop: 14 }}
          onClick={onCancel}>إغلاق</button>
      </div>
    </div>
  );
}

// مراجعة هوية صاحب الحالة من داخل الحالة: صورة البطاقة للحكيم بس،
// الموافقة بتأكد الهوية وبتمسح الصورة وبتفك تعليق حالات صاحبها.
function IdentitySheet({ creatorId, creatorName, onCancel, onDone }: {
  creatorId?: string; creatorName?: string;
  onCancel: () => void; onDone: (msg: string) => void;
}) {
  const [pending, setPending] = useState<PendingIdentity | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error" | "none">("loading");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    let alive = true;
    fetchPendingIdentities()
      .then((list) => {
        if (!alive) return;
        const found = list.find((x) => x.userId === creatorId) ?? null;
        setPending(found);
        setState(found ? "ok" : "none");
      })
      .catch(() => { if (alive) setState("error"); });
    return () => { alive = false; };
  }, [creatorId]);

  async function review(approve: boolean) {
    if (submitting.current || !pending) return;
    if (!approve && !reason.trim()) {
      setError("سبب رفض الهوية إلزامي، اكتبه قبل ما تأكد.");
      return;
    }
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const r = await hakimAction(
        `/api/users/identity/${pending.userId}/review`,
        jsonInit("POST", { approve, reason: reason.trim() || null }),
        "ما قدرناش نسجل قرار الهوية، ممكن تكون اتراجعت قبل كده. حدّث الصفحة.");
      if (r.ok) onDone(approve
        ? "اتأكدت هوية صاحب الحالة واتمسحت صورة البطاقة."
        : "اترفضت صورة الهوية، وصاحب الحالة يقدر يرفع صورة جديدة.");
      else setError(r.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true"
      aria-label="مراجعة هوية صاحب الحالة">
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 6 }}>
          مراجعة هوية صاحب الحالة
        </h3>
        {creatorName && (
          <p className="field-hint" style={{ marginBottom: 10 }}>{creatorName}</p>
        )}
        {error && <div className="notice err" role="alert">{error}</div>}
        {state === "loading" && <p>بنحمّل صورة البطاقة…</p>}
        {state === "error" && (
          <>
            <div className="notice err" role="alert">
              حصلت مشكلة في تحميل قائمة الهويات، فمش شايف صورة البطاقة.
              زرا الموافقة والرفض متعطلين لحد ما القائمة تتحمل، عشان
              ما تحكمش من غير ما تشوف البطاقة. اقفل وحاول تاني.
            </div>
            <div className="step-nav">
              <button className="btn btn-danger" disabled>رفض</button>
              <button className="btn btn-primary" disabled>موافقة</button>
            </div>
          </>
        )}
        {state === "none" && (
          <>
            <p style={{ color: "#3E5A60" }}>
              صاحب الحالة مش في قائمة الهويات المعلّقة دلوقتي، ممكن تكون
              هويته اتراجعت أو لسه ما رفعش صورة البطاقة. زرا الموافقة
              والرفض متعطلين لحد ما صورته تظهر في القائمة.
            </p>
            <div className="step-nav">
              <button className="btn btn-danger" disabled>رفض</button>
              <button className="btn btn-primary" disabled>موافقة</button>
            </div>
          </>
        )}
        {state === "ok" && pending && (
          <>
            {pending.identityImageUrl ? (
              <ProtectedImage url={pending.identityImageUrl} alt=""
                className="proof-img" />
            ) : (
              <p className="field-hint">صورة البطاقة مش متاحة دلوقتي.</p>
            )}
            <p className="field-hint">
              🪪 صورة البطاقة — للحكيم بس. الموافقة بتأكد الهوية وبتمسح
              صورة البطاقة، وبتفك تعليق حالات صاحبها.
            </p>
            <div className="field" style={{ marginTop: 12 }}>
              <label htmlFor="identity-reason">
                سبب رفض الهوية (إلزامي لو هترفض) — هيوصل لصاحبها
              </label>
              <input id="identity-reason" value={reason} disabled={busy}
                onChange={(e) => setReason(e.target.value)} />
            </div>
            <div className="step-nav">
              <button className="btn btn-danger"
                disabled={busy || !reason.trim()}
                onClick={() => void review(false)}>
                {busy ? "استنى…" : "رفض"}
              </button>
              <button className="btn btn-primary" disabled={busy}
                onClick={() => void review(true)}>
                {busy ? "استنى…" : "موافقة"}
              </button>
            </div>
          </>
        )}
        <button className="btn btn-ghost" style={{ width: "100%", marginTop: 14 }}
          disabled={busy} onClick={onCancel}>إلغاء</button>
      </div>
    </div>
  );
}

