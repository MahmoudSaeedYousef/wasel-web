"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/client";
import { hakimAction, jsonInit } from "@/lib/hakim";
import type { CaseAttachment } from "@/lib/types";

// صور الحالة عند الحكيم (الدفعة 6): صور عرض ومستندات إثبات منفصلين
// تمامًا. الإثبات للمراجعة بس، لا يظهر للزوار ولا غلاف أبدًا.
// الملفات المحمية بتتجاب fetch+blob بالتوكن، عمرها ما تبقى رابط مباشر.

export function ProtectedImage({ url, alt, className }: {
  url: string; alt: string; className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true; let objectUrl: string | null = null;
    const path = url.startsWith("http") ? new URL(url).pathname : url;
    apiFetch(path)
      .then(async (r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (!alive) return;
        if (!blob) { setFailed(true); return; }
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [url]);
  if (failed) return <span className="attach-missing">الصورة مش متاحة دلوقتي</span>;
  if (!src) return <span className="attach-loading" aria-label="بتتحمّل" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className ?? "attach-img"} src={src} alt={alt} loading="lazy" />;
}

const MAX_FILES = 10;

type Sheet =
  | { kind: "actions"; att: CaseAttachment }
  | { kind: "order" }
  | { kind: "classify"; att: CaseAttachment }
  | { kind: "blur"; att: CaseAttachment }
  | { kind: "original"; att: CaseAttachment }
  | { kind: "delete"; att: CaseAttachment }
  | null;

export function HakimAttachments({ caseId, attachments, onChanged, notify }: {
  caseId: string;
  attachments: CaseAttachment[];
  onChanged: () => void;
  notify: (msg: string) => void;
}) {
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);

  const display = attachments.filter((a) => a.kind !== "Evidence");
  const evidence = attachments.filter((a) => a.kind === "Evidence");

  async function run(fn: () => Promise<{ ok: boolean; message: string }>,
                     success: string) {
    if (submitting.current) return false;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const r = await fn();
      if (r.ok) { notify(success); setSheet(null); onChanged(); return true; }
      setError(r.message);
      return false;
    } finally { submitting.current = false; setBusy(false); }
  }

  async function addImages(list: FileList | null) {
    if (!list?.length) return;
    const files = Array.from(list);
    if (attachments.length + files.length > MAX_FILES) {
      setError(`الحد الأقصى ${MAX_FILES} ملفات للحالة (صور العرض ومستندات الإثبات معا).`);
      return;
    }
    for (const f of files) {
      if (!f.type.startsWith("image/")) {
        setError("صور الحالة لازم تكون صور بس.");
        return;
      }
    }
    // إضافة الحكيم بتدخل «عرض» دايمًا في الباك إند، وبنعيد الجلب
    // بعدها لأن الرد مش بيرجع معرّفات.
    const body = new FormData();
    files.forEach((f) => body.append("files", f));
    await run(
      () => hakimAction(`/api/cases/${caseId}/attachments`,
        { method: "POST", body },
        "ما قدرناش نضيف الصور، راجع عدد الملفات وجرّب تاني."),
      "اتضافت الصور لصور العرض.");
  }

  const tile = (att: CaseAttachment) => (
    <button key={att.id} type="button" className="attach-tile" disabled={busy}
      onClick={() => { setError(null); setSheet({ kind: "actions", att }); }}>
      {att.kind === "Evidence" ? (
        <span className="attach-lock" aria-hidden="true">🔒</span>
      ) : (
        <ProtectedImage url={att.url} alt="" />
      )}
      <span className="attach-name">
        {att.kind === "Evidence" ? att.fileName : (att.isDefault ? "الغلاف" : att.fileName)}
      </span>
      {att.isDefault && att.kind !== "Evidence" && (
        <span className="badge done attach-cover">الغلاف</span>
      )}
    </button>
  );

  return (
    <div className="panel wide" style={{ margin: "20px 0" }}>
      <h3 style={{ fontSize: 20 }}>صور الحالة</h3>
      {error && !sheet && <div className="notice err" role="alert">{error}</div>}

      <h4 className="attach-head">صور العرض</h4>
      <p className="field-hint">
        صور قد تظهر للزوار بعد نشر الحالة. وإذا لم توجد صورة عرض،
        فتظهر الحالة برسمة شمس القرية.
      </p>
      {display.length > 0
        ? <div className="attach-grid">{display.map(tile)}</div>
        : <p className="field-hint">لسه مفيش صور عرض للحالة دي.</p>}
      <div className="attach-actions">
        <button type="button" className="btn btn-ghost" disabled={busy}
          onClick={() => fileRef.current?.click()}>إضافة صور</button>
        {display.length > 1 && (
          <button type="button" className="btn btn-ghost" disabled={busy}
            onClick={() => { setError(null); setSheet({ kind: "order" }); }}>
            ترتيب الصور
          </button>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden
        onChange={(e) => { void addImages(e.target.files); e.target.value = ""; }} />

      <h4 className="attach-head">مستندات الإثبات — للمراجعة بس</h4>
      <p className="field-hint">
        لا تظهر للزوار أبدًا، ولا تستخدم صورة غلاف للحالة.
      </p>
      {evidence.length > 0
        ? <div className="attach-grid">{evidence.map(tile)}</div>
        : <p className="field-hint">لسه مفيش مستندات إثبات مرفقة.</p>}
      <p className="field-hint">
        الحد الأقصى {MAX_FILES} ملفات للحالة (صور العرض ومستندات الإثبات معا).
      </p>

      {sheet?.kind === "actions" && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="الصورة">
          <div className="sheet">
            <h3 style={{ fontSize: 20, marginBottom: 6 }}>الصورة</h3>
            <p className="field-hint" style={{ marginBottom: 12 }}>
              {sheet.att.fileName} · {sheet.att.kind === "Evidence"
                ? "مستند إثبات — للمراجعة بس" : "صورة عرض"}
            </p>
            {error && <div className="notice err" role="alert">{error}</div>}
            {sheet.att.kind !== "Evidence" && (
              <ProtectedImage url={sheet.att.url} alt="" className="proof-img" />
            )}
            <div className="sheet-menu">
              <button type="button" disabled={busy}
                onClick={() => { setSheet(null); fileRef.current?.click(); }}>
                إضافة صور <span>‹</span>
              </button>
              {sheet.att.kind !== "Evidence" && display.length > 1 && (
                <button type="button" disabled={busy}
                  onClick={() => setSheet({ kind: "order" })}>
                  ترتيب الصور <span>‹</span>
                </button>
              )}
              {sheet.att.kind !== "Evidence" && (
                <button type="button" disabled={busy}
                  onClick={() => setSheet({ kind: "blur", att: sheet.att })}>
                  تمويه صورة <span>‹</span>
                </button>
              )}
              <button type="button" disabled={busy}
                onClick={() => setSheet({ kind: "classify", att: sheet.att })}>
                تصنيف الصورة <span>‹</span>
              </button>
              {sheet.att.kind !== "Evidence" && !sheet.att.isDefault && (
                <button type="button" disabled={busy}
                  onClick={() => void run(
                    () => hakimAction(
                      `/api/cases/${caseId}/attachments/${sheet.att.id}/default`,
                      jsonInit("PATCH"),
                      "ما قدرناش نعيّنها غلافًا. جرّب تاني."),
                    "بقت هي صورة الغلاف.")}>
                  تعيينها كصورة افتراضية <span>‹</span>
                </button>
              )}
              {sheet.att.hasOriginal && (
                <button type="button" disabled={busy}
                  onClick={() => setSheet({ kind: "original", att: sheet.att })}>
                  عرض الصورة الأصلية <span>‹</span>
                </button>
              )}
              {sheet.att.kind === "Evidence" && (
                <EvidenceView caseId={caseId} att={sheet.att} />
              )}
              <button type="button" className="danger" disabled={busy}
                onClick={() => setSheet({ kind: "delete", att: sheet.att })}>
                حذف الصورة <span>‹</span>
              </button>
            </div>
            <button type="button" className="btn btn-ghost"
              style={{ width: "100%", marginTop: 14 }} disabled={busy}
              onClick={() => setSheet(null)}>إلغاء</button>
          </div>
        </div>
      )}

      {sheet?.kind === "delete" && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="حذف الصورة">
          <div className="sheet">
            <h3 style={{ fontSize: 20, marginBottom: 8 }}>حذف الصورة؟</h3>
            {error && <div className="notice err" role="alert">{error}</div>}
            <p style={{ color: "#3E5A60" }}>
              «{sheet.att.fileName}» هتتمسح من الحالة نهائيًا.
              {sheet.att.isDefault && " وهي الغلاف دلوقتي، فالغلاف هيتنقل لصورة تانية."}
            </p>
            <div className="step-nav">
              <button className="btn btn-ghost" disabled={busy}
                onClick={() => setSheet({ kind: "actions", att: sheet.att })}>تراجع</button>
              <button className="btn btn-danger" disabled={busy}
                onClick={() => void run(
                  () => hakimAction(
                    `/api/cases/${caseId}/attachments/${sheet.att.id}`,
                    { method: "DELETE" },
                    "ما قدرناش نحذف الصورة. جرّب تاني."),
                  "اتحذفت الصورة.")}>
                {busy ? "بيتحذف…" : "حذف الصورة"}
              </button>
            </div>
          </div>
        </div>
      )}

      {sheet?.kind === "classify" && (
        <ClassifySheet att={sheet.att} busy={busy} error={error}
          onCancel={() => setSheet({ kind: "actions", att: sheet.att })}
          onConfirm={(kind) => void run(
            () => hakimAction(
              `/api/cases/${caseId}/attachments/${sheet.att.id}/kind`,
              jsonInit("PATCH", { kind }),
              "ما قدرناش نغيّر التصنيف. جرّب تاني."),
            kind === "Evidence"
              ? "بقت مستند إثبات واختفت من العرض."
              : "بقت صورة عرض.")} />
      )}

      {sheet?.kind === "order" && (
        <OrderSheet display={display} evidence={evidence} busy={busy} error={error}
          onCancel={() => setSheet(null)}
          onSave={(ids) => void run(
            () => hakimAction(`/api/cases/${caseId}/attachments/order`,
              jsonInit("PUT", { attachmentIds: ids }),
              "ما قدرناش نحفظ الترتيب. جرّب تاني."),
            "اتحفظ ترتيب الصور.")} />
      )}

      {sheet?.kind === "blur" && (
        <BlurSheet caseId={caseId} att={sheet.att}
          onCancel={() => setSheet({ kind: "actions", att: sheet.att })}
          onDone={() => {
            notify("حفظت الصورة المموّهة، والأصل محفوظ عندك إنت بس ومش بيظهر لحد تاني.");
            setSheet(null); onChanged();
          }} />
      )}

      {sheet?.kind === "original" && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true"
          aria-label="عرض الصورة الأصلية">
          <div className="sheet">
            <h3 style={{ fontSize: 20, marginBottom: 8 }}>عرض الصورة الأصلية</h3>
            <ProtectedImage
              url={`/api/cases/${caseId}/attachments/${sheet.att.id}/original`}
              alt="" className="proof-img" />
            <p className="field-hint">
              الأصل قبل الطمس — للحكيم بس، ومش بيظهر لحد تاني.
            </p>
            <button type="button" className="btn btn-ghost"
              style={{ width: "100%", marginTop: 14 }}
              onClick={() => setSheet({ kind: "actions", att: sheet.att })}>
              رجوع
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// عرض مستند الإثبات للحكيم بس، من شيت أفعاله، بالتوكن.
function EvidenceView({ caseId, att }: { caseId: string; att: CaseAttachment }) {
  const [open, setOpen] = useState(false);
  void caseId;
  if (!open) return (
    <button type="button" onClick={() => setOpen(true)}>
      عرض المستند للمراجعة <span>‹</span>
    </button>
  );
  return (
    <div style={{ padding: "10px 4px" }}>
      <ProtectedImage url={att.url} alt="" className="proof-img" />
      <p className="field-hint">مستند حساس للمراجعة فقط: لا يظهر للزوار، ولا يستخدم أبدا صورة غلاف للحالة.</p>
    </div>
  );
}

function ClassifySheet({ att, busy, error, onCancel, onConfirm }: {
  att: CaseAttachment; busy: boolean; error: string | null;
  onCancel: () => void; onConfirm: (kind: "Display" | "Evidence") => void;
}) {
  const [kind, setKind] = useState<"Display" | "Evidence">(
    att.kind === "Evidence" ? "Evidence" : "Display");
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="تصنيف الصورة">
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 6 }}>تصنيف الصورة</h3>
        <p className="field-hint" style={{ marginBottom: 10 }}>{att.fileName}</p>
        {error && <div className="notice err" role="alert">{error}</div>}
        <div className="type-grid" role="radiogroup" aria-label="تصنيف الصورة">
          <button type="button" disabled={busy}
            className={kind === "Display" ? "sel" : ""}
            onClick={() => setKind("Display")}>صورة عرض</button>
          <button type="button" disabled={busy}
            className={kind === "Evidence" ? "sel" : ""}
            onClick={() => setKind("Evidence")}>مستند إثبات</button>
        </div>
        <p style={{ color: "#3E5A60" }}>
          تحويلها لمستند إثبات هيخفيها من الزوار فورًا، ولو هي الغلاف
          هيفقد الغلاف مكانه. والعكس: مستند الإثبات لو بقى صورة عرض
          هيظهر للزوار بعد النشر.
        </p>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>إلغاء</button>
          <button className="btn btn-primary" disabled={busy || kind === att.kind}
            onClick={() => onConfirm(kind)}>
            {busy ? "بيتحفظ…" : "تأكيد التصنيف"}
          </button>
        </div>
      </div>
    </div>
  );
}

// الترتيب لصور العرض بس في الواجهة، لكن طلب الحفظ لازم يشمل كل
// المرفقات بما فيها الإثبات (الباك إند بيرفض الناقص)، فالإثبات
// بيتبعت في آخر القائمة بترتيبه الحالي.
function OrderSheet({ display, evidence, busy, error, onCancel, onSave }: {
  display: CaseAttachment[]; evidence: CaseAttachment[];
  busy: boolean; error: string | null;
  onCancel: () => void; onSave: (ids: string[]) => void;
}) {
  const [order, setOrder] = useState(display);
  const dragId = useRef<string | null>(null);

  const move = useCallback((id: string, dir: -1 | 1) => {
    setOrder((prev) => {
      const i = prev.findIndex((a) => a.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }, []);

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="ترتيب الصور">
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 6 }}>ترتيب الصور</h3>
        <p className="field-hint" style={{ marginBottom: 12 }}>
          اسحب الصورة من المقبض ورتّبها زي ما تحب، وبعدين اضغط حفظ.
        </p>
        {error && <div className="notice err" role="alert">{error}</div>}
        {order.map((att, i) => (
          <div key={att.id} className="order-row"
            draggable={!busy}
            onDragStart={() => { dragId.current = att.id; }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              const from = dragId.current;
              dragId.current = null;
              if (!from || from === att.id) return;
              setOrder((prev) => {
                const next = prev.filter((a) => a.id !== from);
                const moved = prev.find((a) => a.id === from)!;
                next.splice(next.findIndex((a) => a.id === att.id), 0, moved);
                return next;
              });
            }}>
            <ProtectedImage url={att.url} alt="" className="order-thumb" />
            <span style={{ flex: 1, minWidth: 0 }}>
              صورة {i + 1}{att.isDefault ? " — الغلاف" : ""}
            </span>
            <button type="button" className="order-move" disabled={busy || i === 0}
              aria-label="نقل لأعلى" onClick={() => move(att.id, -1)}>↑</button>
            <button type="button" className="order-move"
              disabled={busy || i === order.length - 1}
              aria-label="نقل لأسفل" onClick={() => move(att.id, 1)}>↓</button>
            <span className="order-handle" aria-hidden="true">☰</span>
          </div>
        ))}
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>إلغاء</button>
          <button className="btn btn-primary" disabled={busy}
            onClick={() => onSave([
              ...order.map((a) => a.id), ...evidence.map((a) => a.id)])}>
            {busy ? "بيتحفظ…" : "حفظ الترتيب"}
          </button>
        </div>
      </div>
    </div>
  );
}

// تمويه الوجوه لصور العرض بس: سحب فوق الوجه، والطمس بيترسم على
// Canvas في المتصفح والنسخة المطموسة بتترفع مكان الصورة، والأصل
// الأول بيتحفظ عند الحكيم بس في الباك إند.
interface BlurRect { x: number; y: number; w: number; h: number }

function BlurSheet({ caseId, att, onCancel, onDone }: {
  caseId: string; att: CaseAttachment;
  onCancel: () => void; onDone: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const [rects, setRects] = useState<BlurRect[]>([]);
  const [draft, setDraft] = useState<BlurRect | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  const draw = useCallback((all: BlurRect[]) => {
    const canvas = canvasRef.current; const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const r of all) {
      // تمويه حقيقي: تصغير المنطقة وتكبيرها مبكسلة فوق نفسها
      const tmp = document.createElement("canvas");
      const px = Math.max(2, Math.round(r.w / 14));
      const py = Math.max(2, Math.round(r.h / 14));
      tmp.width = px; tmp.height = py;
      const tctx = tmp.getContext("2d");
      if (!tctx) continue;
      tctx.drawImage(canvas, r.x, r.y, r.w, r.h, 0, 0, px, py);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, px, py, r.x, r.y, r.w, r.h);
      ctx.imageSmoothingEnabled = true;
      ctx.strokeStyle = "#C79A45"; ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }
  }, []);

  useEffect(() => {
    let alive = true; let objectUrl: string | null = null;
    const path = att.url.startsWith("http") ? new URL(att.url).pathname : att.url;
    apiFetch(path)
      .then(async (r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (!alive) return;
        if (!blob) { setError("الصورة مش متاحة دلوقتي."); return; }
        objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          if (!alive) return;
          imgRef.current = img;
          const canvas = canvasRef.current;
          if (canvas) {
            const scale = Math.min(1, 1200 / img.naturalWidth);
            canvas.width = Math.round(img.naturalWidth * scale);
            canvas.height = Math.round(img.naturalHeight * scale);
          }
          setReady(true);
        };
        img.onerror = () => { if (alive) setError("الصورة مش متاحة دلوقتي."); };
        img.src = objectUrl;
      })
      .catch(() => { if (alive) setError("الصورة مش متاحة دلوقتي."); });
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [att.url]);

  useEffect(() => { if (ready) draw(draft ? [...rects, draft] : rects); },
    [ready, rects, draft, draw]);

  function point(e: React.PointerEvent): { x: number; y: number } {
    const canvas = canvasRef.current!;
    const box = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - box.left) / box.width) * canvas.width,
      y: ((e.clientY - box.top) / box.height) * canvas.height,
    };
  }

  async function save() {
    if (submitting.current || !rects.length) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      // إعادة رسم من غير إطارات ذهبية قبل الرفع
      const img = imgRef.current!;
      const out = document.createElement("canvas");
      out.width = canvas.width; out.height = canvas.height;
      const ctx = out.getContext("2d")!;
      ctx.drawImage(img, 0, 0, out.width, out.height);
      for (const r of rects) {
        const tmp = document.createElement("canvas");
        tmp.width = Math.max(2, Math.round(r.w / 14));
        tmp.height = Math.max(2, Math.round(r.h / 14));
        tmp.getContext("2d")!.drawImage(out, r.x, r.y, r.w, r.h,
          0, 0, tmp.width, tmp.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tmp, 0, 0, tmp.width, tmp.height, r.x, r.y, r.w, r.h);
        ctx.imageSmoothingEnabled = true;
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        out.toBlob(resolve, "image/jpeg", 0.9));
      if (!blob) { setError("ما قدرناش نجهز الصورة المموّهة. جرّب تاني."); return; }
      const body = new FormData();
      body.set("file", new File([blob], att.fileName || "blurred.jpg",
        { type: "image/jpeg" }));
      const r = await hakimAction(
        `/api/cases/${caseId}/attachments/${att.id}/replace`,
        { method: "POST", body },
        "ما قدرناش نحفظ الصورة المموّهة. جرّب تاني.");
      if (r.ok) onDone();
      else setError(r.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="تمويه الوجوه">
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 6 }}>تمويه الوجوه</h3>
        <p className="field-hint" style={{ marginBottom: 12 }}>
          اسحب فوق الوجه لتمويهه. اضغط على المستطيل لإزالته.
        </p>
        {error && <div className="notice err" role="alert">{error}</div>}
        <canvas ref={canvasRef} className="blur-canvas"
          onPointerDown={(e) => {
            if (!ready || busy) return;
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            startRef.current = point(e);
          }}
          onPointerMove={(e) => {
            const s = startRef.current;
            if (!s) return;
            const p = point(e);
            setDraft({
              x: Math.min(s.x, p.x), y: Math.min(s.y, p.y),
              w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y),
            });
          }}
          onPointerUp={(e) => {
            const s = startRef.current;
            startRef.current = null;
            if (!s) return;
            const p = point(e);
            const rect = {
              x: Math.min(s.x, p.x), y: Math.min(s.y, p.y),
              w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y),
            };
            setDraft(null);
            if (rect.w < 12 || rect.h < 12) {
              // ضغطة على مستطيل موجود بتشيله
              setRects((prev) => prev.filter((r) =>
                !(p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h)));
              return;
            }
            setRects((prev) => [...prev, rect]);
          }} />
        {!ready && !error && <p className="field-hint">الصورة بتتحمّل…</p>}
        <div className="attach-actions">
          <button type="button" className="btn btn-ghost"
            disabled={busy || !rects.length}
            onClick={() => setRects((prev) => prev.slice(0, -1))}>تراجع</button>
          <button type="button" className="btn btn-ghost"
            disabled={busy || !rects.length}
            onClick={() => setRects([])}>إزالة الكل</button>
        </div>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>إلغاء</button>
          <button className="btn btn-primary" disabled={busy || !rects.length}
            onClick={() => void save()}>
            {busy ? "بيتحفظ…" : "حفظ"}
          </button>
        </div>
      </div>
    </div>
  );
}
