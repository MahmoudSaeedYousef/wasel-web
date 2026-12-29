"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, getToken } from "@/lib/client";
import { egp, itemTotals } from "@/lib/format";
import { CASE_STATUS_LABEL, CASE_TYPE_SHORT_LABEL, type WaselCase } from "@/lib/types";
import { CaseAmounts } from "./case-card";
import { useDebouncedRefresh } from "@/lib/realtime";
import {
  ACCOUNT_EVENTS, CASE_REFRESH_EVENTS,
} from "@/lib/realtime-logic";

// منظور صاحب الحالة في صفحة التفاصيل: شريط «طلبك» بدل نموذج التبرع
// (صاحب الحالة ما يتبرعش لحالته)، وبيانات التواصل الخاصة بيه في كارت
// «لا تظهر للعامة». التحقق بجلب موثّق: البروفايل + الحالة، والمالك هو
// اللي createdBy بتاعه يطابق حسابه. البيانات الخاصة ما بتتجابش أبدًا
// في نسخة الخادم العامة.
const OWNER_STATUS_TEXT: Record<string, string> = {
  Pending: "تم استلام طلبك، وهو قيد المراجعة لدى فريق البحث. وإذا احتجنا إلى بيانات إضافية، فسنتواصل معك عبر رقم هاتفك.",
  NeedsResearch: "طلبك في مرحلة البحث الميداني، والباحث هيتواصل معك للتحقق من الحالة.",
  Researched: "البحث الميداني خلص، وطلبك بانتظار اعتماد الحكيم قبل النشر.",
  UnableToResearch: "تعذّر البحث الميداني لطلبك دلوقتي، واللجنة هتتواصل معك لو احتاجت بيانات إضافية.",
  Published: "حالتك منشورة دلوقتي والناس تقدر تتبرع لها. تقدر تتابع اللي وصل من هنا ومن طلباتي.",
  Fulfilled: "حالتك اكتملت. شكرًا لثقتك في واصل، والتسليم بيتم بإثبات من اللجنة.",
  Rejected: "طلبك اترفض، وسبب الرفض ظاهر لك تحت. تقدر تقدم طلب جديد بمستندات أوضح.",
};

const ownerCache = new Map<string, Promise<WaselCase | null>>();

function fetchOwnerCase(
  caseId: string, force = false,
): Promise<WaselCase | null> {
  if (force) ownerCache.delete(caseId);
  const hit = ownerCache.get(caseId);
  if (hit) return hit;
  const pending = fetchOwnerCaseUncached(caseId);
  ownerCache.set(caseId, pending);
  return pending;
}

async function fetchOwnerCaseUncached(caseId: string): Promise<WaselCase | null> {
  try {
    const [profileRes, caseRes] = await Promise.all([
      apiFetch("/api/users/profile"),
      apiFetch(`/api/cases/${caseId}`),
    ]);
    const profile = (await profileRes.json().catch(() => ({})))?.data;
    const waselCase = (await caseRes.json().catch(() => ({})))?.data;
    if (!profile?.id || !waselCase?.id) return null;
    return waselCase.createdBy === profile.id ? (waselCase as WaselCase) : null;
  } catch { return null; }
}

function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button className="btn btn-ghost" onClick={async () => {
      const url = window.location.href;
      try {
        if (navigator.share) { await navigator.share({ title, url }); return; }
        throw new Error("no share");
      } catch {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        } catch { /* النسخ مش متاح، الرابط في شريط العنوان */ }
      }
    }}>{copied ? "اتنسخ الرابط ✓" : "مشاركة الحالة"}</button>
  );
}

export function OwnerStrip({ waselCase }: { waselCase: WaselCase }) {
  const c = waselCase;
  return (
    <div>
      <div className="owner-strip">
        <b>طلبك</b>
        <p style={{ marginTop: 6 }}>
          {c.isAwaitingIdentity
            ? "حالتك محفوظة وبانتظار تأكيد هويتك، ومش ظاهرة للناس لحد ما الهوية تتأكد وتجتاز الحالة المراجعة."
            : OWNER_STATUS_TEXT[c.status] ?? "طلبك عند اللجنة، وتقدر تتابعه من طلباتي."}
        </p>
        {c.status === "Rejected" && c.rejectionReason && (
          <p className="reject-reason"><b>سبب الرفض:</b> {c.rejectionReason}</p>
        )}
      </div>
      {(c.beneficiaryContact || c.beneficiaryAddress) && (
        <div className="private-card">
          <b>بياناتك الخاصة — لا تظهر للعامة:</b>
          {c.beneficiaryContact && <p style={{ marginTop: 6 }}>وسيلة التواصل: {c.beneficiaryContact}</p>}
          {c.beneficiaryAddress && <p>العنوان: {c.beneficiaryAddress}</p>}
        </div>
      )}
      <p style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
        <ShareButton title={c.title} />
        <Link className="btn btn-ghost" href="/my?tab=requests">حالاتي</Link>
      </p>
    </div>
  );
}

// شريط «طلبك» في مكانه المتناسق تحت عنوان الحالة وأزرارها، بعرض
// الصفحة، بدل ما يتحشر في العمود الجانبي مكان نموذج التبرع.
// لا يظهر إلا لصاحب الحالة، والبيانات الخاصة له وحده كما هي.
export function OwnerStripSlot({ caseId }: { caseId: string }) {
  const [owner, setOwner] = useState<WaselCase | null>(null);
  const load = useCallback((force = false) => {
    if (!getToken()) return;
    void fetchOwnerCase(caseId, force).then(setOwner);
  }, [caseId]);
  useEffect(() => { load(); }, [load]);
  // مرحلة طلبك أو هويتك اتغيرت وانت واقف: الشريط يتحدث بصمت
  // متجاوزًا كاش الجلسة اللي كان بيجمّد الحالة القديمة.
  useDebouncedRefresh(() => load(true), (e) =>
    (e.caseId === caseId && CASE_REFRESH_EVENTS.has(e.eventType))
    || ACCOUNT_EVENTS.has(e.eventType)
    || e.eventType === "NotificationCreated");
  if (!owner) return null;
  return <OwnerStrip waselCase={owner} />;
}

// بيغلّف قسم التبرع: الزائر والمتبرع يشوفوه زي ما هو، وصاحب الحالة
// ما يشوفش نموذج تبرع لحالته (شريطه في OwnerStripSlot فوق).
// أثناء التحقق للمسجل بنستنى لحظة بدل ما نموذج التبرع يظهر
// لصاحب الحالة ويختفي.
export default function OwnerCaseGate({ caseId, children }: {
  caseId: string; children: React.ReactNode;
}) {
  const [owner, setOwner] = useState<WaselCase | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;
    setChecking(true);
    void fetchOwnerCase(caseId).then((c) => {
      if (cancelled) return;
      setOwner(c);
      setChecking(false);
    });
    return () => { cancelled = true; };
  }, [caseId]);

  if (owner) return null;
  if (checking) return <div className="panel wide" style={{ margin: "20px 0" }}>بنحمّل…</div>;
  return <>{children}</>;
}

// الحالة غير المنشورة ما بتظهرش في الجلب العام أصلًا؛ صاحبها بس يقدر
// يشوفها بجلب موثّق. لو مش صاحبها أو مش مسجل، رسالة المشكلة المؤقتة
// الأصلية بتفضل زي ما هي.
export function OwnerCaseFallback({ caseId }: { caseId: string }) {
  const [owner, setOwner] = useState<WaselCase | null>(null);
  const [checked, setChecked] = useState(false);

  const load = useCallback((force = false) => {
    if (!getToken()) { setChecked(true); return; }
    void fetchOwnerCase(caseId, force).then((c) => {
      setOwner(c);
      setChecked(true);
    });
  }, [caseId]);
  useEffect(() => { load(); }, [load]);
  useDebouncedRefresh(() => load(true), (e) =>
    (e.caseId === caseId && CASE_REFRESH_EVENTS.has(e.eventType))
    || ACCOUNT_EVENTS.has(e.eventType)
    || e.eventType === "NotificationCreated");

  if (!checked) return <div className="panel wide">بنحمّل…</div>;
  if (!owner) return (
    <div className="notice err">
      <b>في مشكلة مؤقتة في تحميل الحالة دي.</b> ده مش معناه إنها مش موجودة،
      حدّث الصفحة بعد شوية أو شوف <Link href="/cases">حالات تانية محتاجة</Link>.
    </div>
  );
  const c = owner;
  return (
    <div>
      <p><Link href="/my?tab=requests">← طلباتي</Link></p>
      <div className="badges" style={{ margin: "10px 0" }}>
        <span className={`badge ${c.isAwaitingIdentity ? "wait" : c.status === "Rejected" ? "rejected" : "review"}`}>
          {c.isAwaitingIdentity ? "بانتظار تأكيد الهوية" : CASE_STATUS_LABEL[c.status] ?? c.status}
        </span>
        <span className="badge">{CASE_TYPE_SHORT_LABEL[c.caseType] ?? "مساعدة"}</span>
      </div>
      <h2 style={{ fontSize: 32 }}>{c.title}</h2>
      <div className="prose" style={{ marginTop: 16 }}><p>{c.description}</p></div>
      {(c.targetAmount > 0
        || (c.caseType === "PhysicalItem" && (c.items?.length ?? 0) > 0)) && (
        <div className="panel wide" style={{ margin: "20px 0" }}>
          <CaseAmounts c={c} />
          <p style={{ marginTop: 10, color: "#3E5A60", fontSize: 15 }}>
            {c.caseType === "PhysicalItem" && (c.items?.length ?? 0) > 0
              ? <>المطلوب <b>{itemTotals(c.items ?? []).target} وحدة</b></>
              : <>الهدف <b>{egp(c.targetAmount)}</b></>}
          </p>
        </div>
      )}
      <OwnerStrip waselCase={c} />
    </div>
  );
}

