"use client";

// تفضيلات الإشعارات بنصوص التطبيق حرفيًا. الحفظ فوري مع كل
// تعديل. التصنيفات والهدوء والملخص وسقف 10 بيحكموا إشعار
// الهاتف، والسويتش العام وحده بيخفي شارة الموقع وبيوقف
// التنبيه الفوري فيه. الحرجة بقفل ومش بتتكتم منفردة.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { apiFetch } from "@/lib/client";
import { useRealtime, useDebouncedRefresh } from "@/lib/realtime";

interface Prefs {
  enabled: boolean;
  criticalEnabled: boolean;
  personalEnabled: boolean;
  remindersEnabled: boolean;
  reviewQueueEnabled: boolean;
  generalEnabled: boolean;
  quietStartHour: number;
  quietEndHour: number;
  deliveryMode: string;
}

const CATEGORIES: {
  key: keyof Prefs; icon: string; title: string; sub: string; locked?: boolean;
}[] = [
  { key: "criticalEnabled", icon: "⏰", title: "حرجة بموعد", locked: true,
    sub: "آخر تذكير قبل انتهاء تعهد أو تبرع. لا يمكن كتمه منفردا حتى لا يفوت موعده، ويصل حتى أثناء ساعات الهدوء" },
  { key: "personalEnabled", icon: "👤", title: "تحديثاتي الشخصية",
    sub: "تبرعك وتعهدك وحالتك وهويتك: تم تأكيدها، أو رفضها، أو نشرها، أو تم التسليم" },
  { key: "remindersEnabled", icon: "🕐", title: "التذكيرات",
    sub: "تذكير بإكمال مرفقات معلّقة أو إثبات تعهد عيني، غير التذكير الأخير الحرج" },
  { key: "reviewQueueEnabled", icon: "📋", title: "طوابير المراجعة",
    sub: "للحكيم والباحث: ما ينتظر مراجعتك، مجمّعا في تنبيه واحد" },
  { key: "generalEnabled", icon: "📣", title: "عامة واجتماعية",
    sub: "تحديثات عامة واجتماعية، وهي هادئة بطبيعتها ولا تظهر إشعارا على هاتفك إلا إذا كنت تتابعها صراحة." },
];

function hourLabel(h: number): string {
  if (h === 0) return "12:00 ص";
  if (h === 12) return "12:00 م";
  return h < 12 ? `${h}:00 ص` : `${h - 12}:00 م`;
}

function Switch({ checked, disabled, label, onChange }: {
  checked: boolean; disabled?: boolean; label: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked}
      aria-label={label} disabled={disabled}
      className={`switch ${checked ? "on" : ""}`}
      onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

export default function NotificationPreferences() {
  const { status: authStatus } = useAuth();
  const { refreshNotifications } = useRealtime();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const res = await apiFetch("/api/notifications/preferences");
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.data) {
        if (!silent) setState("error");
        return;
      }
      setPrefs(body.data as Prefs);
      setState("ready");
    } catch { if (!silent) setState("error"); }
  }, []);

  useEffect(() => {
    if (authStatus === "authenticated") void load();
  }, [authStatus, load]);
  // تغيير من جهاز تاني بييجي بـNotificationPreferencesChanged،
  // والرجوع للتبويب وإعادة الاتصال شبكة أمان.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible"
          && authStatus === "authenticated") void load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [authStatus, load]);
  useDebouncedRefresh(() => {
    if (authStatus === "authenticated") void load(true);
  }, (e) => e.eventType === "NotificationPreferencesChanged");

  const save = async (next: Prefs) => {
    const prev = prefs;
    setPrefs(next);
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch("/api/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!res.ok) throw new Error("save failed");
      const body = await res.json().catch(() => ({}));
      if (body?.data) setPrefs(body.data as Prefs);
      void refreshNotifications();
    } catch {
      setPrefs(prev);
      setError("ما قدرناش نحفظ التعديل، جرّب تاني.");
    } finally { setSaving(false); }
  };

  if (authStatus === "guest") {
    return (
      <div className="panel">
        <div style={{ textAlign: "center" }}>
          <p>تحفظ التفضيلات على حسابك؛ سجّل الدخول لضبطها.</p>
          <p style={{ marginTop: 14 }}>
            <Link className="btn btn-primary"
              href="/login?returnTo=%2Fnotifications%2Fpreferences">سجّل دخول</Link>
          </p>
        </div>
      </div>
    );
  }
  if (authStatus === "loading" || state === "loading") {
    return <div className="panel">بنحمّل تفضيلاتك…</div>;
  }
  if (state === "error" || !prefs) {
    return (
      <div className="panel">
        <div className="notice err">
          <b>ما قدرناش نحمّل تفضيلات الإشعارات دلوقتي.</b> جرّب تاني.
        </div>
        <button className="btn btn-primary" onClick={() => void load()}>
          حاول تاني
        </button>
      </div>
    );
  }

  const quietOff = prefs.quietStartHour === prefs.quietEndHour;
  const hourOptions = Array.from({ length: 24 }, (_, h) => h);

  return (
    <div className="account-wrap">
      <h2>تفضيلات الإشعارات</h2>
      <p className="section-sub">اختر ما يصلك ومتى، على حسابك</p>
      {error && <div className="notice err">{error}</div>}

      <div className="account-list">
        <div className="pref-row">
          <span className="account-row-icon" aria-hidden="true">🔔</span>
          <span style={{ flex: 1 }}>
            <b>الإشعارات كلها</b>
            <small>
              إيقافها يوقف كل التنبيهات التي تظهر إشعارا على هاتفك، حتى
              الحرجة منها، وبيخفي شارة العدد والتنبيه الفوري في الموقع.
            </small>
          </span>
          <Switch label="الإشعارات كلها" checked={prefs.enabled}
            disabled={saving}
            onChange={(v) => void save({ ...prefs, enabled: v })} />
        </div>
      </div>

      <h3 className="account-group">أنواع التنبيهات</h3>
      <div className="account-list">
        {CATEGORIES.map((c) => (
          <div key={c.key} className="pref-row">
            <span className="account-row-icon" aria-hidden="true">{c.icon}</span>
            <span style={{ flex: 1 }}>
              <b>{c.title}</b>
              <small>{c.sub}</small>
            </span>
            {c.locked ? (
              <span aria-label="لا يمكن كتمه منفردا" title="لا يمكن كتمه منفردا">🔒</span>
            ) : (
              <Switch label={c.title} checked={!!prefs[c.key]}
                disabled={saving || !prefs.enabled}
                onChange={(v) => void save({ ...prefs, [c.key]: v })} />
            )}
          </div>
        ))}
      </div>

      <h3 className="account-group">ساعات الهدوء</h3>
      <div className="panel" style={{ maxWidth: "none" }}>
        <p style={{ color: "#3E5A60", marginBottom: 14 }}>
          التنبيهات غير الحرجة تنتظر حتى نهاية ساعات الهدوء. تضبط
          بالساعة، بتوقيت القاهرة
        </p>
        {quietOff ? (
          <p><b>الهدوء مقفول.</b> التنبيهات بتوصل في أي وقت.</p>
        ) : (
          <div className="quiet-row">
            <label>من
              <select value={prefs.quietStartHour} disabled={saving}
                onChange={(e) => void save(
                  { ...prefs, quietStartHour: Number(e.target.value) })}>
                {hourOptions.map((h) => (
                  <option key={h} value={h}>{hourLabel(h)}</option>
                ))}
              </select>
            </label>
            <label>إلى
              <select value={prefs.quietEndHour} disabled={saving}
                onChange={(e) => void save(
                  { ...prefs, quietEndHour: Number(e.target.value) })}>
                {hourOptions.map((h) => (
                  <option key={h} value={h}>{hourLabel(h)}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div style={{ display: "flex", gap: 18, marginTop: 14, flexWrap: "wrap" }}>
          {!quietOff && (
            <button type="button" className="link-button" disabled={saving}
              onClick={() => void save(
                { ...prefs, quietStartHour: 0, quietEndHour: 0 })}>
              إيقاف الهدوء
            </button>
          )}
          <button type="button" className="link-button" disabled={saving}
            onClick={() => void save(
              { ...prefs, quietStartHour: 0, quietEndHour: 8 })}>
            العودة إلى الافتراضي 12–8
          </button>
        </div>
      </div>

      <h3 className="account-group">طريقة الوصول</h3>
      <div className="my-tabs" role="tablist" aria-label="طريقة الوصول">
        <button type="button" role="tab" disabled={saving}
          aria-selected={prefs.deliveryMode === "instant"}
          className={prefs.deliveryMode === "instant" ? "sel" : ""}
          onClick={() => void save({ ...prefs, deliveryMode: "instant" })}>
          فوري
        </button>
        <button type="button" role="tab" disabled={saving}
          aria-selected={prefs.deliveryMode === "summary"}
          className={prefs.deliveryMode === "summary" ? "sel" : ""}
          onClick={() => void save({ ...prefs, deliveryMode: "summary" })}>
          ملخص
        </button>
      </div>
      <p className="field-hint">
        {prefs.deliveryMode === "summary"
          ? "الملخص بيوصلك 9 صباحًا و8 مساءً."
          : "يصل كل تنبيه وقت حدوثه"}
      </p>
      <div className="notice info">
        مهما كان اختيارك: الحد الأقصى 10 تنبيهات منبّهة على هاتفك في
        اليوم، ويبقى كل إشعار في قائمة الإشعارات وشارة العدد حتى لو
        كتمت تصنيفه.
      </div>
    </div>
  );
}
