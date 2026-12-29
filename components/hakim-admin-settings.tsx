"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { arabicDate, normalizePhone } from "@/lib/account";
import {
  instaPayNumberError, paymentLinkError, safePaymentLink,
} from "@/lib/format";
import { hakimAction, jsonInit } from "@/lib/hakim";
import {
  addTestExemption, fetchAppSettings, fetchDeliveryLocationEnabled,
  fetchErrorLogs, fetchRateLimitEnabled, fetchTestExemptions,
  fetchTransferChangeLogs, fetchTransferMethods, LOG_CATEGORIES,
  LOG_CATEGORY_LABEL, removeTestExemption, setDeliveryLocationEnabled,
  setRateLimitEnabled, TRANSFER_KINDS, transferKindLabel,
  updateAppSetting,
  type AppSetting, type ErrorLog, type TestExemption,
  type TransferChangeLog, type TransferMethod,
} from "@/lib/hakim-admin";
import { AdminGateNotice, ConfirmSheet, useAdminGate } from "./hakim-admin";
import { useProfile } from "./account-shared";
import { useDebouncedRefresh } from "@/lib/realtime";

// إعدادات الحكيم (الدفعة 8): إعدادات واصل، طرق تحويل وسجل تغييرها،
// استثناءات تجربة ومفتاح حدود بتحذير أصفر، مفتاح موقع تسليم، وسجل
// أخطاء ببوابة canViewLogs. تأكيد قبل إيقاف المفاتيح (قرار محمود)،
// والتفعيل بلا تأكيد.

function Switch({ on, disabled, label, onToggle }: {
  on: boolean; disabled: boolean; label: string;
  onToggle: () => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label}
      className={`switch ${on ? "on" : ""}`} disabled={disabled}
      onClick={onToggle}><span /></button>
  );
}

export function HakimAppSettingsFlow() {
  const { allowed } = useAdminGate();
  const [settings, setSettings] = useState<AppSetting[]>([]);
  const [whatsapp, setWhatsapp] = useState("");
  const [village, setVillage] = useState("");
  const [committee, setCommittee] = useState("");
  const [locationOn, setLocationOn] = useState<boolean | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [confirmLocationOff, setConfirmLocationOff] = useState(false);
  const submitting = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const [list, loc] = await Promise.all([
        fetchAppSettings(),
        fetchDeliveryLocationEnabled().catch(() => null),
      ]);
      setSettings(list);
      // الصامت ما يكتبش فوق اللي الحكيم بيعدّله في الحقول
      if (!silent) {
        const get = (key: string) =>
          list.find((s) => s.key === key)?.value ?? "";
        const display = get("support.whatsappDisplay");
        const number = get("support.whatsappNumber");
        setWhatsapp(display || (number.startsWith("20")
          ? "0" + number.slice(2) : number));
        setVillage(get("village.name"));
        setCommittee(get("committee.name"));
      }
      setLocationOn(loc);
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, []);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  // إعداد اتغير من حكيم تاني: القائمة والمفاتيح تتحدث بصمت
  useDebouncedRefresh(() => {
    if (allowed) void load(true);
  }, (e) => e.eventType === "AppSettingChanged");

  async function save() {
    if (submitting.current) return;
    const local = normalizePhone(whatsapp);
    const intl = local.startsWith("0") ? "20" + local.slice(1) : local;
    if (!/^[1-9]\d{7,14}$/.test(intl) || !village.trim()
        || !committee.trim()) {
      setError("اكتب رقم واتساب صحيح واسم القرية واللجنة.");
      return;
    }
    submitting.current = true;
    setBusy(true); setError(null); setDone(null);
    try {
      // حفظ متسلسل للمفاتيح التلاتة القابلة للتعديل بس.
      const steps = [
        () => updateAppSetting(
          "support.whatsappNumber", intl, local),
        () => updateAppSetting("village.name", village.trim()),
        () => updateAppSetting("committee.name", committee.trim()),
      ];
      for (const step of steps) {
        const r = await step();
        if (!r.ok) { setError(r.message); return; }
      }
      setDone("اتحفظت إعدادات واصل.");
      await load();
    } finally { submitting.current = false; setBusy(false); }
  }

  async function toggleLocation(next: boolean) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const r = await setDeliveryLocationEnabled(next);
      if (r.ok) {
        setLocationOn(next);
        setConfirmLocationOff(false);
        setDone(next
          ? "اتفعّل التحقق من موقع التسليم."
          : "اتوقف التحقق من موقع التسليم مؤقتًا.");
      } else setError(r.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  if (!allowed) return <AdminGateNotice returnTo="/hakim/admin/settings" />;
  if (state === "loading") return <div className="panel">بنحمّل الإعدادات…</div>;
  if (state === "error") return (
    <div className="panel">
      <div className="notice err">ما قدرناش نحمّل إعدادات واصل دلوقتي.</div>
      <button className="btn btn-primary" style={{ width: "100%" }}
        onClick={() => void load()}>حاول تاني</button>
    </div>
  );

  return (
    <div className="account-wrap">
      <h2 style={{ fontSize: 28 }}>إعدادات واصل</h2>
      <p className="section-sub">رقم الدعم وأسماء القرية واللجنة</p>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !confirmLocationOff && (
        <div className="notice err" role="alert">{error}</div>
      )}

      <div className="panel wide" style={{ margin: "16px 0" }}>
        <h3 style={{ fontSize: 19 }}>التواصل</h3>
        <div className="field">
          <label htmlFor="admin-whatsapp">رقم واتساب الدعم</label>
          <input id="admin-whatsapp" value={whatsapp} disabled={busy}
            inputMode="tel" dir="ltr" style={{ textAlign: "right" }}
            onChange={(e) => setWhatsapp(e.target.value)} />
          <p className="field-hint">
            سيظهر للمستخدمين بصيغة {normalizePhone(whatsapp) || "01xxxxxxxxx"}
          </p>
        </div>
        <h3 style={{ fontSize: 19 }}>الأسماء</h3>
        <div className="field">
          <label htmlFor="admin-village">اسم القرية</label>
          <input id="admin-village" value={village} disabled={busy}
            onChange={(e) => setVillage(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="admin-committee">اسم اللجنة</label>
          <input id="admin-committee" value={committee} disabled={busy}
            onChange={(e) => setCommittee(e.target.value)} />
          <p className="field-hint">
            يقرأ التطبيق هذه القيم من الخادم عند فتحه.
          </p>
        </div>
        <button className="btn btn-primary" style={{ width: "100%" }}
          disabled={busy} onClick={() => void save()}>
          {busy ? "استنى…" : "حفظ"}
        </button>
        {settings.length > 0 && (
          <p className="field-hint" style={{ marginTop: 10 }}>
            آخر تحديث {arabicDate(settings[0].updatedAt)}
          </p>
        )}
      </div>

      <div className="panel wide" style={{ margin: "16px 0" }}>
        <div className="admin-switch-row">
          <span style={{ flex: 1 }}>
            <b>التحقق من موقع التسليم</b>
            <small>
              يفعّل شرط الـ500 متر أو يوقفه عند تأكيد التسليم. يسجّل
              الموقع مع الصورة إن كان متاحا، وغيابه لا يمنع التأكيد.
            </small>
          </span>
          {locationOn !== null && (
            <Switch on={locationOn} disabled={busy}
              label="التحقق من موقع التسليم"
              onToggle={() => {
                setError(null);
                if (locationOn) setConfirmLocationOff(true);
                else void toggleLocation(true);
              }} />
          )}
        </div>
        {locationOn === null && (
          <p className="field-hint">حالة المفتاح مش متاحة دلوقتي.</p>
        )}
      </div>

      <div className="account-list">
        <Link className="account-row"
          href="/hakim/admin/settings/transfer-methods">
          <span className="account-row-icon" aria-hidden="true">💳</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>طرق التحويل</b>
            <small>طرق التحويل التي يختار منها المتبرع ويحوّل من خلالها</small>
          </span>
          <span className="account-row-arrow" aria-hidden="true">‹</span>
        </Link>
        <Link className="account-row"
          href="/hakim/admin/settings/test-exemptions">
          <span className="account-row-icon" aria-hidden="true">🧪</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>استثناءات التجربة</b>
            <small>أجهزة وحسابات معتمدة ومفتاح حدود المحاولات</small>
          </span>
          <span className="account-row-arrow" aria-hidden="true">‹</span>
        </Link>
      </div>

      {confirmLocationOff && (
        <ConfirmSheet title="إيقاف التحقق من موقع التسليم؟"
          busy={busy} error={error} confirmLabel="أوقف التحقق" danger
          onCancel={() => setConfirmLocationOff(false)}
          onConfirm={() => void toggleLocation(false)}>
          <p>
            تأكيد التسليم هيعدي من غير شرط الـ500 متر لحد ما ترجّع تفعيله.
          </p>
        </ConfirmSheet>
      )}
    </div>
  );
}

type MethodSheet =
  | { kind: "edit"; method: TransferMethod | null }
  | null;

export function HakimTransferMethodsFlow() {
  const { allowed } = useAdminGate();
  const [methods, setMethods] = useState<TransferMethod[]>([]);
  const [logs, setLogs] = useState<TransferChangeLog[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [sheet, setSheet] = useState<MethodSheet>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submitting = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const [list, changeLogs] = await Promise.all([
        fetchTransferMethods(),
        fetchTransferChangeLogs().catch(() => [] as TransferChangeLog[]),
      ]);
      setMethods(list); setLogs(changeLogs); setState("ok");
    } catch { if (!silent) setState("error"); }
  }, []);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  // تغيير طرق التحويل بحدثه المستقل TransferMethodsChanged
  // (للعامة والحكيم)، والرجوع للتبويب وإعادة الاتصال شبكة أمان
  useEffect(() => {
    if (!allowed) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [allowed, load]);
  useDebouncedRefresh(() => {
    if (allowed) void load(true);
  }, (e) => e.eventType === "AppSettingChanged"
    || e.eventType === "TransferMethodsChanged");

  async function run(action: () => Promise<{ ok: boolean; message: string }>,
    success: string) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const r = await action();
      if (r.ok) { setSheet(null); setDone(success); await load(); }
      else setError(r.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  if (!allowed)
    return <AdminGateNotice returnTo="/hakim/admin/settings/transfer-methods" />;
  if (state === "loading") return <div className="panel">بنحمّل طرق التحويل…</div>;
  if (state === "error") return (
    <div className="panel">
      <div className="notice err">ما قدرناش نحمّل طرق التحويل دلوقتي.</div>
      <button className="btn btn-primary" style={{ width: "100%" }}
        onClick={() => void load()}>حاول تاني</button>
    </div>
  );

  const hasInstaPay = methods.some((m) => m.kind === "InstaPay");

  return (
    <div className="account-wrap">
      <p><Link href="/hakim/admin/settings">‹ إعدادات واصل</Link></p>
      <h2 style={{ fontSize: 28 }}>طرق التحويل</h2>
      <p className="section-sub">
        طرق التحويل التي يختار منها المتبرع ويحوّل من خلالها
      </p>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !sheet && <div className="notice err" role="alert">{error}</div>}

      {!hasInstaPay && (
        <div className="notice warn">
          <b>إنستاباي غير مضافة بعد</b>
          <p>
            لن يظهر إنستاباي للمتبرعين ضمن طرق التحويل حتى تضيف رقم
            إنستاباي واسم المستلم هنا وتفعّل الطريقة.
          </p>
          <button className="btn btn-primary" disabled={busy}
            onClick={() => { setError(null); setSheet({ kind: "edit", method: null }); }}>
            إضافة إنستاباي
          </button>
        </div>
      )}

      {methods.map((m, i) => (
        <div key={m.id} className="panel wide" style={{ margin: "14px 0" }}>
          <div className="admin-switch-row">
            <span style={{ flex: 1, minWidth: 0 }}>
              <b>{transferKindLabel(m.kind)}</b>
              <small>{m.isEnabled ? "مفعّلة" : "موقوفة"}</small>
            </span>
            <Switch on={m.isEnabled} disabled={busy}
              label={`تفعيل ${transferKindLabel(m.kind)}`}
              onToggle={() => void run(
                () => hakimAction(
                  `/api/admin/settings/transfer-methods/${m.id}/enabled`,
                  jsonInit("PATCH", { isEnabled: !m.isEnabled }),
                  "ما قدرناش نغيّر حالة الطريقة. جرّب تاني."),
                m.isEnabled
                  ? `اتوقفت طريقة ${transferKindLabel(m.kind)}.`
                  : `اتفعّلت طريقة ${transferKindLabel(m.kind)}.`)} />
          </div>
          <p dir="ltr" style={{ textAlign: "right", margin: "8px 0 2px" }}>
            {m.number}
          </p>
          {m.recipientName && (
            <p className="field-hint">اسم المستلم: {m.recipientName}</p>
          )}
          {m.kind === "InstaPay" && (
            <p className="field-hint">
              {safePaymentLink(m.paymentLink)
                ? "رابط الدفع مضاف، وزرار «افتح InstaPay وحوّل» هيظهر للمتبرع."
                : "رابط الدفع غير مضاف، مفيش زرار فتح، والمتبرع هيشوف سطر النسخ ورقم إنستاباي وباسم."}
            </p>
          )}
          <div className="notice info">
            <b>ما سيظهر للمتبرع</b>
            <p>{donorPreview(m)}</p>
          </div>
          <div className="admin-method-actions">
            <button className="btn btn-ghost" disabled={busy}
              onClick={() => { setError(null); setSheet({ kind: "edit", method: m }); }}>
              تعديل طريقة التحويل
            </button>
            <button className="btn btn-ghost"
              disabled={busy || i === 0}
              onClick={() => void move(m, methods[i - 1], run)}>
              نقل لأعلى
            </button>
            <button className="btn btn-ghost"
              disabled={busy || i === methods.length - 1}
              onClick={() => void move(m, methods[i + 1], run)}>
              نقل لأسفل
            </button>
          </div>
        </div>
      ))}

      <button className="btn btn-primary" style={{ width: "100%" }}
        disabled={busy}
        onClick={() => { setError(null); setSheet({ kind: "edit", method: null }); }}>
        إضافة طريقة تحويل
      </button>
      <p className="field-hint" style={{ marginTop: 10 }}>
        مفيش حذف لطريقة تحويل؛ إيقافها هو البديل، والرجوع بضغطة.
      </p>

      {logs.length > 0 && (
        <>
          <h3 className="account-group">سجل التغييرات</h3>
          <div className="account-list">
            {logs.map((log) => (
              <div key={log.id} className="account-row">
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b>{changeLogText(log)}</b>
                  <small>{arabicDate(log.changedAt)}</small>
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {sheet?.kind === "edit" && (
        <TransferMethodSheet method={sheet.method} busy={busy} error={error}
          nextOrder={methods.length + 1}
          onCancel={() => setSheet(null)}
          onSave={(payload) => void run(
            () => hakimAction(
              sheet.method
                ? `/api/admin/settings/transfer-methods/${sheet.method.id}`
                : "/api/admin/settings/transfer-methods",
              jsonInit(sheet.method ? "PUT" : "POST", payload),
              "ما قدرناش نحفظ طريقة التحويل. اتأكد من البيانات وجرّب تاني."),
            sheet.method
              ? "اتحفظ تعديل طريقة التحويل."
              : "اتضافت طريقة التحويل.")} />
      )}
    </div>
  );
}

async function move(a: TransferMethod, b: TransferMethod | undefined,
  run: (action: () => Promise<{ ok: boolean; message: string }>,
    success: string) => Promise<void>) {
  if (!b) return;
  // الترتيب حقل في كل طريقة؛ التبديل حفظين متسلسلين بترتيب بعض.
  await run(async () => {
    const first = await hakimAction(
      `/api/admin/settings/transfer-methods/${a.id}`,
      jsonInit("PUT", {
        kind: a.kind, number: a.number,
        recipientName: a.recipientName,
        displayOrder: b.displayOrder,
        noteInstruction: a.noteInstruction,
        paymentLink: a.paymentLink,
      }), "ما قدرناش نغيّر الترتيب. جرّب تاني.");
    if (!first.ok) return first;
    return hakimAction(
      `/api/admin/settings/transfer-methods/${b.id}`,
      jsonInit("PUT", {
        kind: b.kind, number: b.number,
        recipientName: b.recipientName,
        displayOrder: a.displayOrder,
        noteInstruction: b.noteInstruction,
        paymentLink: b.paymentLink,
      }), "ما قدرناش نكمل تغيير الترتيب. حدّث الصفحة وجرّب تاني.");
  }, "اتغيّر ترتيب طرق التحويل.");
}

function donorPreview(m: {
  kind: string; number: string; recipientName?: string | null;
  noteInstruction: string | null; paymentLink?: string | null;
}): string {
  if (m.kind === "InstaPay")
    return (safePaymentLink(m.paymentLink)
      ? "هيظهر زرار «افتح InstaPay وحوّل» بيفتح صفحة التحويل على طول، وتحته سطر: "
      : "مفيش زرار فتح، وهيظهر سطر: ")
      + "لو الرابط ما فتحش معاك، انسخ الرقم والصقه في تطبيق InstaPay وحوّل بنفسك. "
      + `رقم إنستاباي: ${m.number}`
      + (m.recipientName ? `، باسم: ${m.recipientName}.` : ".");
  return `تعليمات التحويل — حوّل إلى هذا الرقم: ${m.number}، وصوّر إيصال`
    + " التحويل وعد إلى هنا لرفعه في الخطوة التالية."
    + (m.noteInstruction
      ? ` واكتب «${m.noteInstruction}» في ملاحظة التحويل.` : "");
}

function changeLogText(log: TransferChangeLog): string {
  const kind = transferKindLabel(log.new.kind);
  if (!log.old) return `اتضافت طريقة ${kind}`;
  if (log.old.isEnabled && !log.new.isEnabled)
    return `اتوقفت طريقة ${kind}`;
  if (!log.old.isEnabled && log.new.isEnabled)
    return `اتفعّلت طريقة ${kind}`;
  return `اتعدّلت طريقة ${kind}`;
}

function TransferMethodSheet({ method, busy, error, nextOrder,
  onCancel, onSave }: {
  method: TransferMethod | null; busy: boolean; error: string | null;
  nextOrder: number; onCancel: () => void;
  onSave: (payload: {
    kind: string; number: string; recipientName: string | null;
    displayOrder: number; noteInstruction: string | null;
    paymentLink: string | null;
  }) => void;
}) {
  const [kind, setKind] = useState(method?.kind ?? "InstaPay");
  const [number, setNumber] = useState(method?.number ?? "");
  const [recipient, setRecipient] = useState(method?.recipientName ?? "");
  const [note, setNote] = useState(method?.noteInstruction ?? "");
  const [paymentLink, setPaymentLink] = useState(method?.paymentLink ?? "");
  const [order, setOrder] = useState(
    String(method?.displayOrder ?? nextOrder));
  const [localError, setLocalError] = useState<string | null>(null);

  function save() {
    const displayOrder = Number.parseInt(order, 10);
    if (!number.trim() || !recipient.trim()
        || !Number.isInteger(displayOrder) || displayOrder < 1) {
      setLocalError("اكتب الرقم واسم المستلم وترتيب العرض.");
      return;
    }
    // رقم إنستاباي بقى الرقم نفسه مش اسم المستخدم؛ الحفظ بيترفض
    // محليًا لو اتكتب اسم مستخدم أو حروف.
    if (kind === "InstaPay") {
      const numberError = instaPayNumberError(number);
      if (numberError) { setLocalError(numberError); return; }
    }
    // رابط الدفع اختياري ولإنستاباي بس في الواجهة؛ أي رابط محفوظ
    // لطريقة تانية يفضل زي ما هو وما يتمسحش بالحفظ.
    const linkError = kind === "InstaPay" ? paymentLinkError(paymentLink) : null;
    if (linkError) { setLocalError(linkError); return; }
    onSave({
      kind,
      number: number.trim(),
      recipientName: recipient.trim(),
      displayOrder,
      noteInstruction: note.trim() || null,
      paymentLink: kind === "InstaPay"
        ? paymentLink.trim() || null
        : method?.paymentLink ?? null,
    });
  }

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true"
      aria-label={method ? "تعديل طريقة تحويل" : "إضافة طريقة تحويل"}>
      <div className="sheet sheet-tall">
        <h3 style={{ fontSize: 20, marginBottom: 8 }}>
          {method ? "تعديل طريقة تحويل" : "إضافة طريقة تحويل"}
        </h3>
        {(error || localError) && (
          <div className="notice err" role="alert">{error ?? localError}</div>
        )}
        <div className="field">
          <span>النوع</span>
          <div className="chips" role="group" aria-label="نوع طريقة التحويل">
            {TRANSFER_KINDS.map((k) => (
              <button key={k.value} type="button" disabled={busy}
                className={`chip ${kind === k.value ? "sel" : ""}`}
                onClick={() => setKind(k.value)}>{k.label}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="admin-method-number">
            {kind === "InstaPay" ? "رقم إنستاباي" : "رقم التحويل"}
          </label>
          <input id="admin-method-number" value={number} disabled={busy}
            dir="ltr" style={{ textAlign: "right" }} inputMode="tel"
            placeholder="01xxxxxxxxx"
            onChange={(e) => setNumber(e.target.value)} />
          {kind === "InstaPay" && (
            <p className="field-hint">
              الرقم اللي المتبرع هينسخه ويلصقه في تطبيق InstaPay،
              مش اسم المستخدم.
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="admin-method-recipient">اسم المستلم</label>
          <input id="admin-method-recipient" value={recipient} disabled={busy}
            placeholder="الاسم اللي يظهر للمتبرع بعد «باسم:»"
            onChange={(e) => setRecipient(e.target.value)} />
        </div>
        {/* كلمة الملاحظة ما بقتش تظهر للمتبرع في إنستاباي بالشكل
            المعدّل، فخانتها بتختفي هنا وأي قيمة محفوظة بتفضل زي
            ما هي من غير ما تتمسح بالحفظ. باقي الطرق زي ما هي. */}
        {kind !== "InstaPay" && (
          <div className="field">
            <label htmlFor="admin-method-note">كلمة الملاحظة</label>
            <input id="admin-method-note" value={note} disabled={busy}
              placeholder="الكلمة التي يكتبها المتبرع في ملاحظة التحويل (اختياري)"
              onChange={(e) => setNote(e.target.value)} />
          </div>
        )}
        {kind === "InstaPay" && (
          <div className="field">
            <label htmlFor="admin-method-payment-link">رابط الدفع (اختياري)</label>
            <input id="admin-method-payment-link" value={paymentLink}
              disabled={busy} dir="ltr" style={{ textAlign: "right" }}
              inputMode="url" autoComplete="off"
              placeholder="https://ipn.eg/…"
              aria-describedby="admin-method-payment-link-hint"
              onChange={(e) => setPaymentLink(e.target.value)} />
            <p className="field-hint" id="admin-method-payment-link-hint">
              رابط التحويل الحقيقي من إنستاباي نفسه. لو اتكتب، هيظهر
              للمتبرع زرار «افتح InstaPay وحوّل» بيفتح صفحة التحويل على
              طول. ولو فضل فاضي، مفيش زرار، والمتبرع هينسخ رقم
              إنستاباي ويحوّل بنفسه.
            </p>
          </div>
        )}
        <div className="field">
          <label htmlFor="admin-method-order">ترتيب العرض</label>
          <input id="admin-method-order" value={order} disabled={busy}
            inputMode="numeric"
            onChange={(e) => setOrder(e.target.value)} />
        </div>
        <div className="notice info">
          <b>ما سيظهر للمتبرع</b>
          <p>{donorPreview({
            kind, number: number.trim() || "…",
            recipientName: recipient.trim() || null,
            noteInstruction: note.trim() || null,
            paymentLink: kind === "InstaPay" ? paymentLink : null,
          })}</p>
        </div>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={save}>
            {busy ? "استنى…" : "حفظ"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function HakimTestExemptionsFlow() {
  const { allowed } = useAdminGate();
  const [items, setItems] = useState<TestExemption[]>([]);
  const [rateOn, setRateOn] = useState<boolean | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [deviceId, setDeviceId] = useState("");
  const [deviceLabel, setDeviceLabel] = useState("");
  const [accountId, setAccountId] = useState("");
  const [accountLabel, setAccountLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [confirmRateOff, setConfirmRateOff] = useState(false);
  const submitting = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const [list, rate] = await Promise.all([
        fetchTestExemptions(),
        fetchRateLimitEnabled().catch(() => null),
      ]);
      setItems(list); setRateOn(rate); setState("ok");
    } catch { if (!silent) setState("error"); }
  }, []);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  useDebouncedRefresh(() => {
    if (allowed) void load(true);
  }, (e) => e.eventType === "AppSettingChanged");

  async function run(action: () => Promise<{ ok: boolean; message: string }>,
    success: string) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const r = await action();
      if (r.ok) {
        setDone(success); setConfirmRateOff(false);
        setDeviceId(""); setDeviceLabel("");
        setAccountId(""); setAccountLabel("");
        await load();
      } else setError(r.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  if (!allowed)
    return <AdminGateNotice returnTo="/hakim/admin/settings/test-exemptions" />;
  if (state === "loading")
    return <div className="panel">بنحمّل استثناءات التجربة…</div>;
  if (state === "error") return (
    <div className="panel">
      <div className="notice err">ما قدرناش نحمّل استثناءات التجربة دلوقتي.</div>
      <button className="btn btn-primary" style={{ width: "100%" }}
        onClick={() => void load()}>حاول تاني</button>
    </div>
  );

  return (
    <div className="account-wrap">
      <p><Link href="/hakim/admin/settings">‹ إعدادات واصل</Link></p>
      <h2 style={{ fontSize: 28 }}>استثناءات التجربة</h2>
      <p className="section-sub">
        استثناء للتجربة فقط من حدود محاولات الزائر (5 في الساعة و10 في
        اليوم) للأجهزة والحسابات المعتمدة هنا، حتى لا تتوقف محاولات
        التجربة. هذا القسم للحكيم فقط.
      </p>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !confirmRateOff && (
        <div className="notice err" role="alert">{error}</div>
      )}

      <div className="panel wide" style={{ margin: "16px 0" }}>
        <div className="admin-switch-row">
          <span style={{ flex: 1 }}>
            <b>تطبيق قواعد الحظر والحدود (مؤقت)</b>
            <small>
              يوقف حدود المحاولات والحظر المؤقت أثناء التجربة؛ أعد تفعيله
              بعدها. قواعد أمان المبالغ (سقف المتبقي، الطابور، إيصال
              التحويل وطريقة التحويل) تظل مفعّلة دائما.
            </small>
          </span>
          {rateOn !== null && (
            <Switch on={rateOn} disabled={busy}
              label="تطبيق قواعد الحظر والحدود"
              onToggle={() => {
                setError(null);
                if (rateOn) setConfirmRateOff(true);
                else void run(() => setRateLimitEnabled(true),
                  "رجعت قواعد الحظر والحدود شغالة.");
              }} />
          )}
        </div>
        {rateOn === false && (
          <div className="notice warn" role="alert">
            تنبيه: قواعد الحظر والحدود متوقفة مؤقتا الآن، وقواعد أمان
            المبالغ ما تزال مفعّلة. أعد تفعيل القواعد بعد انتهاء التجربة.
          </div>
        )}
        {rateOn === null && (
          <p className="field-hint">حالة المفتاح مش متاحة دلوقتي.</p>
        )}
      </div>

      <div className="panel wide" style={{ margin: "16px 0" }}>
        <h3 style={{ fontSize: 19 }}>إضافة جهاز بمعرّفه</h3>
        <div className="field">
          <label htmlFor="admin-exemption-device">معرّف الجهاز</label>
          <input id="admin-exemption-device" value={deviceId} disabled={busy}
            dir="ltr" style={{ textAlign: "right" }}
            placeholder="الصق معرّف جهاز التجربة من الإعدادات العامة في الهاتف الآخر"
            onChange={(e) => setDeviceId(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="admin-exemption-device-label">اسم الجهاز</label>
          <input id="admin-exemption-device-label" value={deviceLabel}
            disabled={busy} placeholder="مثال: هاتف محمود"
            onChange={(e) => setDeviceLabel(e.target.value)} />
        </div>
        <button className="btn btn-primary" style={{ width: "100%" }}
          disabled={busy || !deviceId.trim()}
          onClick={() => void run(
            () => addTestExemption({
              type: "device", fingerprint: deviceId.trim(),
              label: deviceLabel.trim() || null,
            }), "اتضاف الجهاز لاستثناءات التجربة.")}>
          {busy ? "استنى…" : "إضافة الجهاز للتجربة"}
        </button>
      </div>

      <div className="panel wide" style={{ margin: "16px 0" }}>
        <h3 style={{ fontSize: 19 }}>إضافة حساب للتجربة</h3>
        <div className="field">
          <label htmlFor="admin-exemption-account">
            رقم هاتف الحساب أو معرّف المستخدم
          </label>
          <input id="admin-exemption-account" value={accountId} disabled={busy}
            dir="ltr" style={{ textAlign: "right" }}
            placeholder="01xxxxxxxxx"
            onChange={(e) => setAccountId(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="admin-exemption-account-label">اسم الحساب</label>
          <input id="admin-exemption-account-label" value={accountLabel}
            disabled={busy} placeholder="مثال: حساب محمود"
            onChange={(e) => setAccountLabel(e.target.value)} />
        </div>
        <button className="btn btn-primary" style={{ width: "100%" }}
          disabled={busy || !accountId.trim()}
          onClick={() => void run(
            () => addTestExemption({
              type: "account", accountIdentifier: accountId.trim(),
              label: accountLabel.trim() || null,
            }), "اتضاف الحساب لاستثناءات التجربة.")}>
          {busy ? "استنى…" : "إضافة الحساب للتجربة"}
        </button>
      </div>

      <h3 className="account-group">الأجهزة والحسابات المعتمدة</h3>
      {items.length === 0 ? (
        <div className="panel" style={{ textAlign: "center" }}>
          <p>مفيش أجهزة أو حسابات معتمدة للتجربة لسه.</p>
        </div>
      ) : (
        <div className="account-list">
          {items.map((item) => (
            <div key={item.id} className="account-row">
              <span style={{ flex: 1, minWidth: 0 }}>
                <b>{item.label || "من غير اسم"}</b>
                <small>
                  {item.type === "device" ? "جهاز" : "حساب"} · {item.preview}
                </small>
              </span>
              <button className="btn btn-ghost" disabled={busy}
                onClick={() => void run(
                  () => removeTestExemption(item.id),
                  "اتشال الاستثناء من القائمة.")}>
                إزالة
              </button>
            </div>
          ))}
        </div>
      )}

      {confirmRateOff && (
        <ConfirmSheet title="إيقاف قواعد الحظر والحدود؟"
          busy={busy} error={error} confirmLabel="أوقف مؤقتًا" danger
          onCancel={() => setConfirmRateOff(false)}
          onConfirm={() => void run(() => setRateLimitEnabled(false),
            "اتوقفت قواعد الحظر والحدود مؤقتًا. أعد تفعيلها بعد التجربة.")}>
          <p>
            حدود محاولات الزائر هتتوقف عن الكل مؤقتًا أثناء التجربة. قواعد
            أمان المبالغ ما تزال مفعّلة، وأعد تفعيل القواعد بعد انتهاء التجربة.
          </p>
        </ConfirmSheet>
      )}
    </div>
  );
}

export function HakimErrorLogsFlow() {
  const { profile, state: profileState } = useProfile();
  const { status } = useAuthGateStatus();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [items, setItems] = useState<ErrorLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [state, setState] = useState<
    "loading" | "ok" | "error" | "forbidden">("loading");
  const [paging, setPaging] = useState(false);
  const [selected, setSelected] = useState<ErrorLog | null>(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const canView = profile?.canViewLogs === true;

  const load = useCallback(async (p: number, silent = false) => {
    if (!silent) setState("loading");
    try {
      const r = await fetchErrorLogs({
        pageNumber: p, pageSize: 25, category, search,
      });
      setItems(r.items); setTotal(r.totalCount);
      setTotalPages(r.totalPages); setPage(r.pageNumber);
      setState("ok");
    } catch (e) {
      if (!silent || (e instanceof Error
          && e.message === "logs-forbidden"))
        setState(e instanceof Error && e.message === "logs-forbidden"
          ? "forbidden" : "error");
    }
  }, [category, search]);

  useEffect(() => {
    if (!canView) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(1), search ? 400 : 0);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [canView, load, search]);

  // سطر خطأ جديد: الصفحة الحالية تتحدث بصمت بنفس البحث والتصنيف
  useDebouncedRefresh(() => {
    if (canView) void load(page, true);
  }, (e) => e.eventType === "ErrorLogCreated");

  if (status === "loading" || profileState === "loading")
    return <div className="panel">بنحمّل…</div>;
  if (status === "guest")
    return <AdminGateNotice returnTo="/hakim/admin/logs" />;
  if (!canView) return (
    <div className="panel" style={{ textAlign: "center" }}>
      <p>الحساب ده مش مسموح له يفتح سجل الأخطاء.</p>
      <p style={{ marginTop: 12 }}>
        <Link className="btn btn-ghost" href="/account">ارجع لحسابي</Link>
      </p>
    </div>
  );

  const groups = groupByDay(items);

  return (
    <div className="account-wrap">
      <h2 style={{ fontSize: 28 }}>سجل الأخطاء</h2>
      <p className="section-sub">
        {total} سجل · ظاهر {items.length}
      </p>
      <div className="field">
        <label htmlFor="admin-log-search">دوّر في المسار</label>
        <input id="admin-log-search" value={search} dir="ltr"
          style={{ textAlign: "right" }} placeholder="مثال cases"
          onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="chips" role="group" aria-label="تصنيف السجل">
        {LOG_CATEGORIES.map((c) => (
          <button key={c.value} type="button"
            className={`chip ${category === c.value ? "sel" : ""}`}
            onClick={() => setCategory(c.value)}>{c.label}</button>
        ))}
      </div>

      {state === "loading" && <div className="panel">بنحمّل السجل…</div>}
      {state === "forbidden" && (
        <div className="panel" style={{ textAlign: "center" }}>
          <p>الحساب ده مش مسموح له يفتح سجل الأخطاء.</p>
        </div>
      )}
      {state === "error" && (
        <div className="panel">
          <div className="notice err">ما قدرناش نحمّل سجل الأخطاء دلوقتي.</div>
          <button className="btn btn-primary" style={{ width: "100%" }}
            onClick={() => void load(1)}>حاول تاني</button>
        </div>
      )}
      {state === "ok" && items.length === 0 && (
        <div className="panel" style={{ textAlign: "center" }}>
          <p>مفيش سجلات مطابقة للبحث أو التصنيف ده.</p>
        </div>
      )}
      {state === "ok" && groups.map(([day, logs]) => (
        <div key={day}>
          <h3 className="account-group">{day}</h3>
          <div className="account-list">
            {logs.map((log) => (
              <button key={log.id} type="button" className="account-row admin-log-row"
                onClick={() => { setSelected(log); setCopied(false); }}>
                <span style={{ flex: 1, minWidth: 0, textAlign: "right" }}>
                  <b dir="ltr" style={{ display: "block", textAlign: "right" }}>
                    {log.method} {log.path}
                  </b>
                  <small>
                    {LOG_CATEGORY_LABEL[log.category ?? ""] ?? log.category}
                    {log.durationMs != null ? ` · ${log.durationMs}ms` : ""}
                    {log.userRole ? ` · ${log.userRole}` : ""}
                    {" · "}{logTime(log.timeStamp)}
                  </small>
                </span>
                <span className={`badge ${(log.statusCode ?? 0) >= 500
                  ? "urgent" : ""}`}>
                  {log.level === "Error" ? "خطأ" : "تحذير"} {log.statusCode ?? ""}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
      {state === "ok" && totalPages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={paging || page <= 1}
            onClick={async () => {
              setPaging(true);
              try { await load(page - 1); } finally { setPaging(false); }
            }}>السابق</button>
          <span>صفحة {page} من {totalPages}</span>
          <button className="btn btn-ghost"
            disabled={paging || page >= totalPages}
            onClick={async () => {
              setPaging(true);
              try { await load(page + 1); } finally { setPaging(false); }
            }}>التالي</button>
        </div>
      )}

      {selected && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true"
          aria-label="تفاصيل السجل">
          <div className="sheet">
            <h3 style={{ fontSize: 20, marginBottom: 8 }}>تفاصيل السجل</h3>
            <div className="admin-meta-grid">
              <span>كود الحالة<b>{selected.statusCode ?? "—"}</b></span>
              <span>المدة<b>
                {selected.durationMs != null
                  ? `${selected.durationMs}ms` : "—"}
              </b></span>
              <span>الدور<b>{selected.userRole ?? "—"}</b></span>
              <span>التصنيف<b>
                {LOG_CATEGORY_LABEL[selected.category ?? ""]
                  ?? selected.category ?? "—"}
              </b></span>
            </div>
            <p dir="ltr" style={{ textAlign: "right" }}>
              {selected.method} {selected.path}
            </p>
            <div className="field">
              <label htmlFor="admin-log-trace">الربط بملف اللوج</label>
              <input id="admin-log-trace" readOnly dir="ltr"
                style={{ textAlign: "right" }}
                value={selected.traceId ?? ""} />
              <p className="field-hint">
                الرسالة والـstack مش محفوظين في الداتابيز. دوّر بالـTraceId
                في ملف اللوج على السيرفر وهتلاقي التفاصيل كاملة.
              </p>
            </div>
            <div className="step-nav">
              <button className="btn btn-ghost"
                onClick={() => setSelected(null)}>إغلاق</button>
              <button className="btn btn-primary" disabled={!selected.traceId}
                onClick={async () => {
                  if (!selected.traceId) return;
                  try {
                    await navigator.clipboard.writeText(selected.traceId);
                    setCopied(true);
                  } catch { setCopied(false); }
                }}>
                {copied ? "اتنسخ ✓" : "انسخ"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function useAuthGateStatus() {
  const { status } = useAdminGate();
  return { status };
}

function logTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("ar-EG", {
    hour: "numeric", minute: "2-digit",
  }).format(d);
}

function groupByDay(items: ErrorLog[]): [string, ErrorLog[]][] {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  const groups = new Map<string, ErrorLog[]>();
  for (const item of items) {
    const d = new Date(item.timeStamp);
    const day = new Date(d); day.setHours(0, 0, 0, 0);
    const label = day.getTime() === today.getTime() ? "النهاردة"
      : day.getTime() === yesterday.getTime() ? "أمس"
      : arabicDate(item.timeStamp);
    groups.set(label, [...(groups.get(label) ?? []), item]);
  }
  return [...groups.entries()];
}
