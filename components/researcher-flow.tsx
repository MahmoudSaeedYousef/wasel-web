"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, protectedFilePath } from "@/lib/client";
import { useAuth } from "@/lib/auth";
import { useRealtime, useDebouncedRefresh } from "@/lib/realtime";
import {
  CASE_REFRESH_EVENTS, CASE_STAGE_EVENTS, RECONNECTED_EVENT,
} from "@/lib/realtime-logic";
import { apiErrorMessage } from "@/lib/donation-ui";
import {
  egp, progressShares, deliveredQuantity, remainingQuantity,
} from "@/lib/format";
import { TwoToneProgress } from "./progress-bar";
import { arabicDate } from "@/lib/account";
import {
  CASE_STATUS_LABEL, CASE_TYPE_SHORT_LABEL, type CaseItem, type WaselCase,
} from "@/lib/types";
import {
  clearResearchDraft, fetchResearchTasks, isResearcherRole,
  loadResearchDraft, readyToDeliver, saveResearchDraft,
} from "@/lib/researcher";
import { GuestGate } from "./account-shared";

// منظور الباحث (الدفعة 5) بنصوص التطبيق وروح المعاينة المعتمدة:
// مهامي NeedsResearch بلا سقف، بيانات زيارة للباحث دايمًا، مستندات
// الإثبات مخفية عنه زي التطبيق (قرار محمود)، تقرير بمسودة على
// الجهاز، تعذّر بتأكيد فقط، وتأكيد تسليم بصورة وموقع إن توفر.

function useResearcherGate() {
  const { status, user } = useAuth();
  return {
    status,
    allowed: status === "authenticated" && isResearcherRole(user?.role),
  };
}

function GateNotice({ returnTo }: { returnTo: string }) {
  const { status } = useAuth();
  if (status === "loading") return <div className="panel">بنحمّل…</div>;
  if (status === "guest") return <GuestGate returnTo={returnTo} />;
  return (
    <div className="panel" style={{ textAlign: "center" }}>
      <p>الصفحة دي لشغل الباحث الميداني، وحسابك مش باحث.</p>
      <p style={{ marginTop: 12 }}>
        <Link className="btn btn-ghost" href="/account">ارجع لحسابي</Link>
      </p>
    </div>
  );
}

const PAGE_SIZE = 10;

export function ResearcherTasksFlow() {
  const { allowed } = useResearcherGate();
  const { subscribe } = useRealtime();
  const [items, setItems] = useState<WaselCase[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [paging, setPaging] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (p: number, silent = false) => {
    if (!silent) setState("loading");
    try {
      const r = await fetchResearchTasks(p, PAGE_SIZE);
      setItems(r.items); setTotal(r.totalCount);
      setTotalPages(Math.max(1, r.totalPages)); setPage(r.pageNumber);
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, []);

  useEffect(() => { if (allowed) void load(1); }, [allowed, load]);

  // تحديث حي: حالة دخلت البحث أو خرجت منه تعيد تحميل القائمة بصمت.
  useEffect(() => {
    if (!allowed) return;
    return subscribe((e) => {
      if (e.eventType !== RECONNECTED_EVENT
          && !CASE_STAGE_EVENTS.has(e.eventType)) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void load(page, true), 600);
    });
  }, [allowed, subscribe, load, page]);

  if (!allowed) return <GateNotice returnTo="/researcher" />;
  if (state === "loading") return <div className="panel">بنحمّل مهامك…</div>;
  if (state === "error") return (
    <div className="panel">
      <div className="notice err">
        مشكلة مؤقتة في الاتصال، مهامك ما اتحملتش. دي مش معناها إن مفيش مهام.
      </div>
      <button className="btn btn-primary" style={{ width: "100%" }}
        onClick={() => void load(page)}>حاول تاني</button>
    </div>
  );

  return (
    <div className="account-wrap">
      <h2 style={{ fontSize: 28 }}>مهامي</h2>
      <p className="section-sub">
        {total > 0 ? `${total} حالة مطلوب بحثها ميدانيا` : "حالات مطلوب بحثها ميدانيا"}
      </p>
      {items.length === 0 ? (
        <div className="panel" style={{ textAlign: "center" }}>
          <div className="identity-icon wait" aria-hidden="true">🧭</div>
          <h3 style={{ fontSize: 20 }}>لا توجد مهام بحثية حاليا</h3>
          <p style={{ color: "#3E5A60", marginTop: 6 }}>
            ستظهر هنا الحالات المطلوب بحثها ميدانيا
          </p>
        </div>
      ) : items.map((c) => (
        <div className="my-case" key={c.id}>
          <div className="badges">
            <span className="badge">{CASE_TYPE_SHORT_LABEL[c.caseType] ?? "مساعدة"}</span>
            {c.isUrgent && <span className="badge urgent">عاجلة</span>}
          </div>
          <h3 style={{ marginTop: 8 }}>{c.title}</h3>
          <p className="meta">
            {c.caseType === "PhysicalItem"
              ? `${c.items?.length ?? 0} بند`
              : egp(c.targetAmount)}
            {" · "}{arabicDate(c.createdAt)}
          </p>
          <Link className="btn btn-ghost" style={{ marginTop: 12 }}
            href={`/researcher/${c.id}`}>فتح الحالة ‹</Link>
        </div>
      ))}
      {totalPages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={paging || page <= 1}
            onClick={async () => {
              setPaging(true);
              try { await load(page - 1); } finally { setPaging(false); }
            }}>السابق</button>
          <span>صفحة {page} من {totalPages}</span>
          <button className="btn btn-ghost" disabled={paging || page >= totalPages}
            onClick={async () => {
              setPaging(true);
              try { await load(page + 1); } finally { setPaging(false); }
            }}>التالي</button>
        </div>
      )}
    </div>
  );
}

// صورة محمية بالتوكن: بتتجاب fetch+blob ومش بتتحط في رابط مباشر.
function ProtectedImage({ url, alt }: { url: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true; let objectUrl: string | null = null;
    apiFetch(protectedFilePath(url))
      .then(async (r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (!alive || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {});
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [url]);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="proof-img" src={src} alt={alt} loading="lazy" />;
}

const MAX_REPORT_PHOTOS = 3;
const MAX_PHOTO_BYTES = 1.2 * 1024 * 1024;

function ReportForm({ caseId, onDone }: { caseId: string; onDone: () => void }) {
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setNotes(loadResearchDraft(caseId)); }, [caseId]);
  useEffect(() => {
    const urls = photos.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [photos]);

  function addPhotos(list: FileList | null) {
    if (!list) return;
    const next = [...photos];
    for (const f of Array.from(list)) {
      if (next.length >= MAX_REPORT_PHOTOS) {
        setError(`لحد ${MAX_REPORT_PHOTOS} صور بس لتقرير البحث.`);
        break;
      }
      if (!f.type.startsWith("image/")) {
        setError("صور الزيارة لازم تكون صور بس.");
        continue;
      }
      if (f.size > MAX_PHOTO_BYTES) {
        setError(`الصورة «${f.name}» أكبر من 1.2 ميجا، صغّرها وجرّب تاني.`);
        continue;
      }
      next.push(f);
    }
    setPhotos(next);
  }

  async function submit() {
    if (submitting.current) return;
    if (!notes.trim()) {
      setError("اكتب ملاحظات الزيارة الأول، التقرير ما يتبعتش فاضي.");
      return;
    }
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const body = new FormData();
      body.set("fieldNotes", notes.trim());
      body.set("isUrgent", "false");
      photos.forEach((f) => body.append("photos", f));
      const res = await apiFetch(`/api/cases/${caseId}/report`,
        { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.isSuccess !== false) {
        clearResearchDraft(caseId);
        onDone();
      } else {
        setError(apiErrorMessage(data,
          "ما قدرناش نبعت التقرير، مسودتك محفوظة على الجهاز. جرّب تاني."));
      }
    } catch {
      setError("الاتصال قطع وانت بتبعت، مسودتك محفوظة على الجهاز. جرّب تاني.");
    } finally { submitting.current = false; setBusy(false); }
  }

  return (
    <div className="panel wide" style={{ margin: "20px 0" }}>
      <h3 style={{ fontSize: 20, marginBottom: 6 }}>تقرير البحث الميداني</h3>
      {error && <div className="notice err" role="alert">{error}</div>}
      <div className="field">
        <label htmlFor="report-notes">
          يرجى كتابة ما لاحظته أثناء الزيارة: ظروف الأسرة والدخل والسكن،
          وأي ملاحظات تخص الحالة…
        </label>
        <textarea id="report-notes" rows={6} value={notes} disabled={busy}
          onChange={(e) => { setNotes(e.target.value); saveResearchDraft(caseId, e.target.value); }} />
        <p className="field-hint">مسودتك محفوظة على الجهاز ده لحد ما تبعت.</p>
      </div>
      <div className="field">
        <label>إضافة صور للزيارة (اختياري)</label>
        {previews.length > 0 && (
          <div className="gallery" style={{ margin: "0 0 10px" }}>
            {previews.map((src, i) => (
              <span key={src} style={{ position: "relative", display: "block" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" style={{ width: "100%" }} />
                <button type="button" className="item-remove" disabled={busy}
                  aria-label="حذف الصورة"
                  style={{ position: "absolute", top: 6, insetInlineEnd: 6, width: 32, height: 32 }}
                  onClick={() => setPhotos(photos.filter((_, j) => j !== i))}>×</button>
              </span>
            ))}
          </div>
        )}
        <button type="button" className="upload-box" disabled={busy}
          onClick={() => fileRef.current?.click()}>
          📷 إضافة صورة من الزيارة
          <small>لحد 3 صور، وكل صورة لحد 1.2 ميجا. الصور دي للمراجعة بس ومش بتظهر للزوار.</small>
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden
          onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
      </div>
      <button className="btn btn-primary" style={{ width: "100%" }}
        disabled={busy} onClick={() => void submit()}>
        {busy ? "بيتبعت…" : "تقديم تقرير البحث"}
      </button>
      <p className="field-hint" style={{ textAlign: "center" }}>
        بعد الإرسال التقرير بيروح للحكيم، ومش هتقدر تعدّله.
      </p>
    </div>
  );
}

function DeliveryConfirm({ item, onDone }: {
  item: CaseItem; onDone: () => void;
}) {
  const ready = readyToDeliver(item);
  const shares = progressShares(
    deliveredQuantity(item), ready, item.targetAmount ?? 0);
  const [quantity, setQuantity] = useState(1);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [located, setLocated] = useState<boolean | null>(null);
  const submitting = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!photo) { setPreview(null); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function position(): Promise<{ lat: number; lon: number } | null> {
    return new Promise((resolve) => {
      if (!navigator.geolocation) { resolve(null); return; }
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
        () => resolve(null),
        { timeout: 8000, maximumAge: 60000 },
      );
    });
  }

  async function submit() {
    if (submitting.current || !item.id) return;
    if (!photo) { setError("صورة إثبات التسليم مطلوبة قبل التأكيد."); return; }
    if (quantity <= 0 || quantity > ready) {
      setError("الكمية أكبر من الجاهز للتسليم على البند ده.");
      return;
    }
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const pos = await position();
      setLocated(!!pos);
      const body = new FormData();
      body.set("deliveredQuantity", String(quantity));
      // الموقع بيتسجل إن كان متاحًا وغيابه لا يمنع التأكيد (نص التطبيق)
      body.set("latitude", String(pos?.lat ?? 0));
      body.set("longitude", String(pos?.lon ?? 0));
      body.set("deliveryPhoto", photo);
      const res = await apiFetch(
        `/api/donations/${item.id}/confirm-delivery`,
        { method: "PATCH", body });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.isSuccess !== false) onDone();
      else setError(apiErrorMessage(data,
        "ما قدرناش نأكد التسليم، راجع الصورة والكمية وجرّب تاني."));
    } catch { setError("الاتصال قطع. جرّب تاني."); }
    finally { submitting.current = false; setBusy(false); }
  }

  return (
    <div className="case-item">
      <div className="case-item-head">
        <b>{item.name}</b>
        <span className="badge">جاهز للتسليم: {ready}</span>
      </div>
      <p className="meta" style={{ color: "#5B6B70", fontSize: 14, marginTop: 4 }}>
        المطلوب {item.targetAmount ?? 0} · اتسلّم {deliveredQuantity(item)}
        {" · "}محجوز جاهز للتسليم {ready}
        {" · "}المتبقي {remainingQuantity(item)}
      </p>
      <TwoToneProgress confirmedPct={shares.confirmedPct}
        pledgedPct={shares.reservedPct} />
      {error && <div className="notice err" role="alert">{error}</div>}
      <div className="qty-counter" aria-label="كمية التسليم">
        <button type="button" disabled={busy || quantity <= 1}
          onClick={() => setQuantity(Math.max(1, quantity - 1))}>−</button>
        <b>{quantity}</b>
        <button type="button" disabled={busy || quantity >= ready}
          onClick={() => setQuantity(Math.min(ready, quantity + 1))}>＋</button>
      </div>
      <div className="field">
        <label>صور إثبات التسليم: <span className="badge urgent">مطلوب</span></label>
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="proof-img" src={preview} alt="" />
        )}
        <button type="button" className="upload-box" disabled={busy}
          onClick={() => fileRef.current?.click()}>
          📷 {photo ? photo.name : "إضافة صورة إثبات التسليم"}
          <small>من غير وشوش، وبلا كشف هوية الأسرة</small>
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            if (f && !f.type.startsWith("image/"))
              setError("صورة إثبات التسليم لازم تكون صورة.");
            else { setPhoto(f); setError(null); }
            e.target.value = "";
          }} />
      </div>
      <p className="field-hint">
        📍 {located
          ? "موقعك اتسجل مع الصورة."
          : "يسجّل الموقع مع الصورة إن كان متاحا، وغيابه لا يمنع التأكيد."}
      </p>
      <button className="btn btn-primary" style={{ width: "100%", marginTop: 12 }}
        disabled={busy} onClick={() => void submit()}>
        {busy ? "بيتأكد…" : `تأكيد استلام (${quantity})`}
      </button>
      <p className="field-hint" style={{ textAlign: "center" }}>
        التأكيد نهائي ويسجّل باسمك
      </p>
    </div>
  );
}

export function ResearcherTaskFlow({ caseId }: { caseId: string }) {
  const { allowed } = useResearcherGate();
  const router = useRouter();
  const [waselCase, setWaselCase] = useState<WaselCase | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error" | "forbidden">("loading");
  const [confirmUnable, setConfirmUnable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submitting = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const res = await apiFetch(`/api/cases/${caseId}`);
      const body = await res.json().catch(() => ({}));
      if (res.status === 403) { setState("forbidden"); return; }
      if (!res.ok || body?.isSuccess === false || !body?.data) {
        if (!silent) setState("error");
        return;
      }
      setWaselCase(body.data as WaselCase);
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, [caseId]);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  // تفاصيل المهمة حية: حالة اتغيرت أو تقرير وصل يعيد الجلب بصمت
  useDebouncedRefresh(() => { if (allowed) void load(true); }, (e) =>
    e.caseId === caseId && (CASE_REFRESH_EVENTS.has(e.eventType)
      || e.eventType === "CaseNoteAdded"));

  async function unable() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const res = await apiFetch(
        `/api/cases/${caseId}/status?status=UnableToResearch&researcherReport=`,
        { method: "PATCH" });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.isSuccess !== false) {
        setConfirmUnable(false);
        setDone("الحالة خرجت من مهامك ورجعت للحكيم يقرر.");
        void load();
      } else {
        setError(apiErrorMessage(body,
          "ما قدرناش نسجل تعذّر البحث، الحالة ممكن تكون اتغيرت. حدّث الصفحة."));
      }
    } catch { setError("الاتصال قطع. جرّب تاني."); }
    finally { submitting.current = false; setBusy(false); }
  }

  if (!allowed) return <GateNotice returnTo={`/researcher/${caseId}`} />;
  if (state === "loading") return <div className="panel">بنحمّل الحالة…</div>;
  if (state === "forbidden") return (
    <div className="panel">
      <div className="notice err">الحالة دي مش من مهام البحث دلوقتي.</div>
      <Link className="btn btn-ghost" href="/researcher">ارجع لمهامي</Link>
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
  const visitRows: [string, string | undefined][] = [
    ["اسم مقدم الطلب", c.creatorName],
    ["اسم المستفيد", extra.beneficiaryName],
    ["بيانات التواصل", c.beneficiaryContact ?? undefined],
    ["العنوان", c.beneficiaryAddress ?? undefined],
    ["عدد أفراد الأسرة", extra.familyMembers],
    ["صلة مقدم الطلب بالحالة", extra.relationToCase],
  ];
  const invoice = extra.HospitalName || extra.InvoiceAmount
    ? [extra.HospitalName, extra.InvoiceAmount ? egp(Number(extra.InvoiceAmount) || 0) : null]
        .filter(Boolean).join(" — ")
    : null;
  const deliverable = (c.items ?? []).filter((i) => i.id && readyToDeliver(i) > 0);
  const displayImages = (c.attachmentUrls ?? []).filter(Boolean);

  return (
    <div>
      <p><Link href="/researcher">← مهامي</Link></p>
      <div className="badges" style={{ margin: "10px 0" }}>
        <span className="badge">{CASE_TYPE_SHORT_LABEL[c.caseType] ?? "مساعدة"}</span>
        <span className="badge review">{CASE_STATUS_LABEL[c.status] ?? c.status}</span>
        {c.isUrgent && <span className="badge urgent">عاجلة</span>}
      </div>
      <h2 style={{ fontSize: 30 }}>{c.title}</h2>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !confirmUnable && <div className="notice err" role="alert">{error}</div>}

      <div className="private-card" style={{ marginTop: 18 }}>
        <b>🔒 بيانات الزيارة — ليك إنت كباحث بس</b>
        {visitRows.filter(([, v]) => v).map(([label, v]) => (
          <p key={label} style={{ marginTop: 6 }}>{label}: {v}</p>
        ))}
        <p style={{ marginTop: 10, color: "#7A5A12", fontSize: 14.5 }}>
          البيانات دي مش بتظهر للزوار ولا للمتبرعين، وممنوع مشاركتها بره شغل البحث.
        </p>
      </div>

      <div className="prose" style={{ marginTop: 16 }}>
        <h2>قصة الحالة</h2>
        <p>{c.description}</p>
      </div>
      {c.caseType !== "PhysicalItem" && (
        <div className="panel wide" style={{ margin: "16px 0" }}>
          <p>المستهدف <b>{egp(c.targetAmount)}</b></p>
          {invoice && <p style={{ marginTop: 6 }}>بيانات الفاتورة: {invoice}</p>}
          {extra.CreditorName && (
            <p style={{ marginTop: 6 }}>جهة الدين: {extra.CreditorName}</p>
          )}
        </div>
      )}
      {displayImages.length > 0 && (
        <div className="gallery">
          {displayImages.map((url) => (
            <ProtectedImage key={url} url={url} alt="" />
          ))}
        </div>
      )}

      {c.status === "NeedsResearch" && (
        <>
          <ReportForm caseId={c.id} onDone={() => {
            setDone("تم بحثها — تقريرك وصل للحكيم");
            void load();
          }} />
          <button className="btn btn-ghost" style={{ width: "100%" }}
            disabled={busy} onClick={() => { setError(null); setConfirmUnable(true); }}>
            تعذّر إجراء البحث
          </button>
        </>
      )}

      {deliverable.length > 0 && (
        <div className="panel wide" style={{ margin: "20px 0" }}>
          <h3 style={{ fontSize: 20 }}>تأكيد التسليم</h3>
          <p style={{ color: "#3E5A60", marginTop: 4 }}>
            بنود عليها تعهدات مقبولة جاهزة تتسلّم للأسرة.
          </p>
          {deliverable.map((item) => (
            <DeliveryConfirm key={item.id} item={item}
              onDone={() => { setDone("اتأكد التسليم واتسجل باسمك."); void load(); }} />
          ))}
        </div>
      )}

      {confirmUnable && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true"
          aria-label="تعذّر إجراء البحث">
          <div className="sheet">
            <h3 style={{ fontSize: 20, marginBottom: 8 }}>تعذّر إجراء البحث؟</h3>
            {error && <div className="notice err" role="alert">{error}</div>}
            <p style={{ color: "#3E5A60" }}>
              الحالة هتخرج من مهامك وترجع للحكيم يقرر: ينشرها، يرفضها،
              أو يطلب بحثها من جديد. الخطوة دي مش هتقدر ترجع فيها بنفسك.
            </p>
            <div className="step-nav">
              <button className="btn btn-ghost" disabled={busy}
                onClick={() => setConfirmUnable(false)}>تراجع</button>
              <button className="btn btn-danger" disabled={busy}
                onClick={() => void unable()}>
                {busy ? "بيتسجل…" : "أيوه، تعذّر البحث"}
              </button>
            </div>
          </div>
        </div>
      )}
      <p style={{ marginTop: 18 }}>
        <button type="button" className="link-button"
          onClick={() => router.push("/researcher")}>ارجع لمهامي</button>
      </p>
    </div>
  );
}
