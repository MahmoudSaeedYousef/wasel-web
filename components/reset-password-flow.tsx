"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/client";
import { apiErrorCode, apiErrorMessage } from "@/lib/donation-ui";
import { useDebouncedRefresh } from "@/lib/realtime";

// صفحة رابط استرداد كلمة السر (قرار 12): الحكيم يوافق على الطلب
// ويبعت الرابط واتساب، والرابط صالح ٣٠ دقيقة ولمرة واحدة. بنتحقق
// بـvalidate قبل ما نعرض نموذج كلمة السر الجديدة.
type State = "checking" | "valid" | "expired" | "invalid" | "done";

export default function ResetPasswordFlow() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<State>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checked = useRef(false);

  const validate = useCallback(async (silent = false) => {
    if (!token) { setState("invalid"); return; }
    try {
      const res = await apiFetch("/api/auth/password-reset/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const body = await res.json().catch(() => ({}));
      const data = body?.data ?? body;
      // ما نرجعش من «اتعيّنت» ولا نمس نموذج بيتبعت دلوقتي.
      setState((s) => {
        if (s === "done") return s;
        if (data?.valid) return "valid";
        if (data?.expired) return "expired";
        return "invalid";
      });
    } catch { if (!silent) setState("invalid"); }
  }, [token]);

  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    void validate();
  }, [validate]);

  // الرابط اتستخدم/اتلغى من جهاز تاني أو كلمة السر اتغيّرت:
  // صلاحية الرابط تتعاد قراءتها والصفحة مفتوحة (وإعادة الاتصال
  // بتعوّض اللي فات أثناء الانقطاع).
  useDebouncedRefresh(() => { if (!busy) void validate(true); },
    (e) => e.eventType === "PasswordResetRequestReviewed"
      || e.eventType === "AccountSecurityChanged");

  async function submit() {
    if (busy) return;
    if (password.length < 6) {
      setError("كلمة السر الجديدة لازم تكون 6 حروف على الأقل.");
      return;
    }
    if (password !== confirm) {
      setError("كلمة السر الجديدة وتأكيدها مش زي بعض.");
      return;
    }
    setBusy(true); setError(null);
    try {
      const res = await apiFetch("/api/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.isSuccess !== false) { setState("done"); return; }
      const code = apiErrorCode(body);
      if (code === "RESET_LINK_EXPIRED") { setState("expired"); return; }
      if (code === "RESET_LINK_INVALID" || code === "RESET_LINK_USED") {
        setState("invalid");
        return;
      }
      setError(apiErrorMessage(body,
        "ما قدرناش نعيّن كلمة السر الجديدة، جرّب تاني."));
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { setBusy(false); }
  }

  if (state === "checking")
    return <div className="panel">بنتأكد من الرابط…</div>;

  if (state === "expired" || state === "invalid") return (
    <div className="panel" style={{ textAlign: "center" }}>
      <div className="identity-icon bad" aria-hidden="true">✕</div>
      <h3 style={{ fontSize: 21 }}>
        {state === "expired" ? "مهلة الرابط خلصت" : "الرابط ده مش صالح"}
      </h3>
      <p style={{ color: "#3E5A60", margin: "10px 0 18px" }}>
        {state === "expired"
          ? "رابط تعيين كلمة السر صالح ٣٠ دقيقة بس، ومهلته خلصت. اعمل طلب جديد من صفحة الدخول، ولو الحكيم وافق هيبعتلك رابط جديد على واتساب."
          : "الرابط ده مش صالح أو اتستخدم قبل كده. اعمل طلب جديد من صفحة الدخول، ولو الحكيم وافق هيبعتلك رابط جديد على واتساب."}
      </p>
      <Link className="btn btn-primary" href="/login">روح لصفحة الدخول واعمل طلب جديد</Link>
    </div>
  );

  if (state === "done") return (
    <div className="panel" style={{ textAlign: "center" }}>
      <div className="identity-icon ok" aria-hidden="true">✓</div>
      <h3 style={{ fontSize: 21 }}>اتعيّنت كلمة السر الجديدة</h3>
      <p style={{ color: "#3E5A60", margin: "10px 0 18px" }}>
        سجّل دخولك بكلمة السر الجديدة. أي جلسة قديمة على أجهزة تانية اتقفلت.
      </p>
      <Link className="btn btn-primary" href="/login">تسجيل الدخول</Link>
    </div>
  );

  return (
    <div className="panel">
      {error && <div className="notice err" role="alert" style={{ marginTop: 0 }}>{error}</div>}
      <p style={{ color: "#3E5A60", marginBottom: 16 }}>
        اكتب كلمة سر جديدة لحسابك. الرابط ده صالح ٣٠ دقيقة ولمرة واحدة بس.
      </p>
      <div className="field">
        <label htmlFor="reset-pass">كلمة السر الجديدة</label>
        <input id="reset-pass" type="password" autoComplete="new-password"
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="reset-confirm">تأكيد كلمة السر الجديدة</label>
        <input id="reset-confirm" type="password" autoComplete="new-password"
          value={confirm} onChange={(e) => setConfirm(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") void submit(); }} />
      </div>
      <button className="btn btn-primary" style={{ width: "100%" }}
        disabled={busy} onClick={() => void submit()}>
        {busy ? "استنى…" : "حفظ كلمة السر الجديدة"}
      </button>
    </div>
  );
}
