"use client";
import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { apiFetch, deviceId, getRefreshToken, setTokens } from "@/lib/client";
import { GuestGate } from "./account-shared";

export default function ChangePasswordFlow() {
  const { status } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (status === "loading") return <div className="panel">بنحمّل حسابك…</div>;
  if (status === "guest") return <GuestGate returnTo="/account/change-password" />;

  async function submit() {
    if (busy) return;
    setError(null);
    if (!current) { setError("اكتب كلمة السر الحالية."); return; }
    if (next.length < 8) { setError("كلمة السر الجديدة لازم تكون 8 حروف على الأقل."); return; }
    if (next !== confirm) { setError("كلمة السر الجديدة وتأكيدها مش زي بعض."); return; }
    if (next === current) { setError("كلمة السر الجديدة لازم تختلف عن الحالية."); return; }
    setBusy(true);
    try {
      const res = await apiFetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: current,
          newPassword: next,
          refreshToken: getRefreshToken() ?? "",
          deviceId: deviceId(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      const data = body?.data;
      if (!res.ok || body?.isSuccess === false || !data?.token) {
        setError(body?.message || "كلمة السر الحالية مش صح، راجعها وجرّب تاني.");
        return;
      }
      // تدوير الجلسة بالزوج الجديد اللي رجع، وباقي الأجهزة خرجت خلاص.
      setTokens(data.token, data.refreshToken, data);
      setCurrent(""); setNext(""); setConfirm("");
      setDone(true);
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { setBusy(false); }
  }

  return (
    <div className="panel">
      {done ? (
        <>
          <div className="notice ok">اتغيرت كلمة السر، وهتكمل من الجهاز ده عادي.</div>
          <Link className="btn btn-primary" style={{ width: "100%" }} href="/account">ارجع لحسابي</Link>
        </>
      ) : (
        <>
          <div className="field">
            <label htmlFor="cur-pass">كلمة السر الحالية</label>
            <input id="cur-pass" type="password" autoComplete="current-password"
              value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="new-pass">كلمة السر الجديدة</label>
            <input id="new-pass" type="password" autoComplete="new-password"
              value={next} onChange={(e) => setNext(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="confirm-pass">تأكيد كلمة السر الجديدة</label>
            <input id="confirm-pass" type="password" autoComplete="new-password"
              value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <div className="notice info">
            ℹ️ بعد التغيير، أي جهاز تاني مسجل دخول بحسابك هيخرج، وهتكمل من الجهاز ده عادي.
          </div>
          {error && <div className="notice err" role="alert">{error}</div>}
          <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy} onClick={submit}>
            {busy ? "استنى…" : "تغيير كلمة السر"}
          </button>
        </>
      )}
    </div>
  );
}
