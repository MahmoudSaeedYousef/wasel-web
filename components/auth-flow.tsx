"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, deviceId, setTokens } from "@/lib/client";
import { useAuth } from "@/lib/auth";
import { isEgyptianMobile, normalizePhone, safeReturnTo } from "@/lib/account";
import { useSupportWhatsApp } from "./account-shared";

// LoginCommand {phoneNumber,password,deviceId?}
// RegisterCommand {fullName,phoneNumber,password,village?,governorate?,deviceId?}
// التسجيل من غير رمز تحقق تنفيذًا لقرار تأجيل OTP.
// الرد Result<AuthResponseDto>: data.{token,refreshToken,fullName,phoneNumber,role}
// والفشل بيرجع 200 بـisSuccess=false، فالفحص على التوكن مش على الحالة بس.
export default function AuthFlow({ mode, returnTo }: {
  mode: "login" | "register";
  returnTo?: string;
}) {
  const { status } = useAuth();
  const router = useRouter();
  const wa = useSupportWhatsApp();
  const destination = safeReturnTo(returnTo);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [name, setName] = useState("");
  const [village, setVillage] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authenticated") router.replace(destination);
  }, [status, router, destination]);

  function validate(): string | null {
    if (mode === "register" && name.trim().length < 2) return "اكتب الاسم الكامل.";
    if (!isEgyptianMobile(phone)) return "اكتب رقم موبايل صحيح بيبدأ بـ01 و11 رقم.";
    if (!password) return "اكتب كلمة السر.";
    if (mode === "register") {
      if (password.length < 6) return "كلمة السر لازم تكون 6 حروف على الأقل.";
      if (password !== confirm) return "كلمة السر وتأكيدها مش زي بعض.";
      if (!village.trim()) return "اكتب اسم القرية.";
      if (!agreed) return "لازم توافق على الخصوصية والشروط عشان تكمل.";
    }
    return null;
  }

  async function submit() {
    if (busy) return;
    const problem = validate();
    if (problem) { setError(problem); return; }
    setBusy(true); setError(null);
    try {
      const res = await apiFetch(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "login"
          ? { phoneNumber: normalizePhone(phone), password, deviceId: deviceId() }
          : {
              fullName: name.trim(),
              phoneNumber: normalizePhone(phone),
              password,
              village: village.trim(),
              deviceId: deviceId(),
            }),
      });
      const body = await res.json().catch(() => ({}));
      const data = body?.data;
      if (!res.ok || body?.isSuccess === false || !data?.token) {
        setError(body?.message || (mode === "login"
          ? "رقم الموبايل أو كلمة السر مش صح."
          : "ما قدرناش نعمل الحساب، راجع البيانات وجرّب تاني."));
        return;
      }
      setTokens(data.token, data.refreshToken, data);
      router.replace(destination);
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { setBusy(false); }
  }

  if (status === "loading" || status === "authenticated")
    return <div className="panel">بنحمّل حسابك…</div>;

  const switchHref = mode === "login"
    ? `/register?returnTo=${encodeURIComponent(destination)}`
    : `/login?returnTo=${encodeURIComponent(destination)}`;

  return (
    <div className="panel">
      {error && <div className="notice err" role="alert" style={{ marginTop: 0 }}>{error}</div>}
      {mode === "register" && (
        <div className="field">
          <label htmlFor="name">الاسم الكامل</label>
          <input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      )}
      <div className="field">
        <label htmlFor="phone">رقم الهاتف</label>
        <input id="phone" inputMode="tel" autoComplete="tel" dir="ltr"
          style={{ textAlign: "right" }} placeholder="رقم الهاتف (01xxxxxxxxx)"
          value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      {mode === "register" && (
        <div className="field">
          <label htmlFor="village">القرية</label>
          <input id="village" value={village} onChange={(e) => setVillage(e.target.value)} />
        </div>
      )}
      <div className="field">
        <label htmlFor="pass">{mode === "register" ? "كلمة المرور" : "كلمة السر"}</label>
        <input id="pass" type="password"
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          value={password} onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && mode === "login") void submit(); }} />
      </div>
      {mode === "register" && (
        <>
          <div className="field">
            <label htmlFor="confirm-pass">تأكيد كلمة المرور</label>
            <input id="confirm-pass" type="password" autoComplete="new-password"
              value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <label className="agree-row">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              أوافق على <Link href="/privacy">الخصوصية</Link> و<Link href="/terms">الشروط</Link>
            </span>
          </label>
        </>
      )}
      {mode === "login" && (
        <p style={{ textAlign: "left", marginBottom: 14 }}>
          <button type="button" className="link-button" onClick={() => setForgotOpen(true)}>
            هل نسيت كلمة المرور؟
          </button>
        </p>
      )}
      <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy} onClick={submit}>
        {busy ? "استنى…" : mode === "login" ? "تسجيل الدخول" : "اعمل حساب"}
      </button>
      <p style={{ marginTop: 14, textAlign: "center" }}>
        {mode === "login"
          ? <>لم تنشئ حسابًا بعد؟ <Link href={switchHref}>الانضمام إلى واصل</Link></>
          : <>هل لديك حساب بالفعل؟ <Link href={switchHref}>تسجيل الدخول</Link></>}
      </p>
      <p style={{ fontSize: 14, color: "#5B6B70", textAlign: "center" }}>
        تقدر تتصفح وتتبرع من غير حساب، الحساب بيخليك تتابع أثرك وتطلب مساعدة.
      </p>

      {forgotOpen && (
        <div className="sheet-backdrop" role="presentation" onClick={() => setForgotOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="إعادة تعيين كلمة المرور"
            onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: 8 }}>إعادة تعيين كلمة المرور</h3>
            <p style={{ color: "#3E5A60", marginBottom: 16 }}>
              تتم إعادة تعيين كلمة المرور من خلال الإدارة؛ تواصل معنا عبر واتساب وسنساعدك.
            </p>
            {wa
              ? <a className="btn btn-primary" style={{ width: "100%" }}
                  href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                  تواصل معنا واتساب
                </a>
              : <div className="notice warn">رقم التواصل مش متاح دلوقتي، جرّب تاني بعد شوية.</div>}
            <button type="button" className="btn btn-ghost" style={{ width: "100%", marginTop: 12 }}
              onClick={() => setForgotOpen(false)}>
              إلغاء
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
