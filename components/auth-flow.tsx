"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  apiFetch, deviceId, getToken, setTokens, updateAuthUser,
} from "@/lib/client";
import { useDebouncedRefresh } from "@/lib/realtime";
import { useAuth } from "@/lib/auth";
import {
  isEgyptianMobile, isRegistrationPending, normalizePhone, safeReturnTo,
} from "@/lib/account";
import { apiErrorMessage } from "@/lib/donation-ui";
import { useSupportWhatsApp } from "./account-shared";

// LoginCommand {phoneNumber,password,deviceId?}
// RegisterCommand {fullName,phoneNumber,password,village?,governorate?,deviceId?}
// التسجيل من غير رمز تحقق خالص (قرار محمود 2026-12-19): الطلب
// بيروح للحكيم يوافق أو يرفض، والمنتظر يتصفح ويتبرع كضيف فقط.
// الرد Result<AuthResponseDto>: data.{token,refreshToken,fullName,
// phoneNumber,role,registrationStatus,registrationRejectedReason,village}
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
  const [forgotPhone, setForgotPhone] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);
  const [registeredPending, setRegisteredPending] = useState(false);
  const [registrationRejected, setRegistrationRejected] = useState<string | null>(null);
  const [suspendedNotice] = useState(() => {
    try {
      const flag = sessionStorage.getItem("wasel-suspended-notice");
      if (flag) sessionStorage.removeItem("wasel-suspended-notice");
      return !!flag
        || new URLSearchParams(window.location.search).has("suspended");
    } catch { return false; }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authenticated" && !registeredPending
        && !registrationRejected)
      router.replace(destination);
  }, [status, router, destination, registeredPending, registrationRejected]);

  // شاشة انتظار موافقة الحكيم: قراره يوصل لحظياً وهي مفتوحة،
  // فالموافقة تفتح الحساب وتودّي للوجهة، والرفض يبان بسببه.
  const refreshPending = useCallback(async () => {
    if (!getToken()) return;
    try {
      const res = await apiFetch("/api/users/profile");
      const profile = (await res.json().catch(() => ({})))?.data;
      if (!profile) return;
      updateAuthUser({
        fullName: profile.fullName, phoneNumber: profile.phoneNumber,
        role: profile.role,
        registrationStatus: profile.registrationStatus,
        village: profile.village,
      });
      if (isRegistrationPending(profile.registrationStatus)) return;
      setRegisteredPending(false);
      if (profile.registrationStatus === "Rejected")
        setRegistrationRejected(profile.registrationRejectedReason
          || "طلب تسجيلك اترفض، تواصل مع إدارة واصل لو محتاج مساعدة.");
    } catch { /* شاشة الانتظار تفضل زي ما هي */ }
  }, []);
  useDebouncedRefresh(
    () => { if (registeredPending) void refreshPending(); },
    (e) => e.eventType === "RegistrationRequestReviewed"
      || e.eventType === "UserUpdated");

  function validate(): string | null {
    if (mode === "register" && name.trim().length < 2) return "اكتب الاسم الكامل.";
    if (!isEgyptianMobile(phone)) return "اكتب رقم موبايل مصري صحيح، زي 01xxxxxxxxx أو +201xxxxxxxxx.";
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
        // رفض التسجيل بيمنع الدخول وسببه بيظهر زي ما الحكيم كتبه.
        setError(apiErrorMessage(body, mode === "login"
          ? "رقم الموبايل أو كلمة السر مش صح."
          : "ما قدرناش نعمل الحساب، راجع البيانات وجرّب تاني."));
        return;
      }
      setTokens(data.token, data.refreshToken, data);
      if (mode === "register" && isRegistrationPending(data.registrationStatus)) {
        setRegisteredPending(true);
        return;
      }
      router.replace(destination);
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { setBusy(false); }
  }

  async function submitForgot() {
    if (forgotBusy) return;
    const target = forgotPhone || phone;
    if (!isEgyptianMobile(target)) {
      setError("اكتب رقم موبايل مصري صحيح عشان نبعت طلب الاسترداد.");
      return;
    }
    setForgotBusy(true); setError(null);
    try {
      // الرد عام دايمًا وما بيكشفش الرقم مسجل ولا لأ، فالرسالة هنا
      // عامة زي السيرفر: الطلب عند الحكيم، ولو وافق الرابط واتساب.
      await apiFetch("/api/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: normalizePhone(target) }),
      });
      setForgotSent(true);
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { setForgotBusy(false); }
  }

  if (registeredPending) return (
    <div className="panel" style={{ textAlign: "center" }}>
      <div className="identity-icon wait" aria-hidden="true">⏳</div>
      <h3 style={{ fontSize: 21 }}>طلب تسجيلك وصل للحكيم</h3>
      <p style={{ color: "#3E5A60", margin: "10px 0 18px" }}>
        حسابك بانتظار موافقة الحكيم. لحد ما يوافق تقدر تتصفح الحالات
        وتتبرع كضيف وتاخد كود متابعة، والتعهد العيني
        والتبرع باسم حسابك بيفتحوا بعد الموافقة. هنبلغك أول ما يقرر.
      </p>
      <p style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
        <Link className="btn btn-primary" href="/cases">تصفح الحالات</Link>
        <Link className="btn btn-ghost" href="/account">حسابي</Link>
      </p>
    </div>
  );

  if (registrationRejected) return (
    <div className="panel" style={{ textAlign: "center" }}>
      <div className="identity-icon bad" aria-hidden="true">✕</div>
      <h3 style={{ fontSize: 21 }}>طلب تسجيلك اترفض</h3>
      <p style={{ color: "#3E5A60", margin: "10px 0 18px" }}>
        {registrationRejected}
      </p>
      <Link className="btn btn-primary" href="/cases">تصفح الحالات</Link>
    </div>
  );

  if (status === "loading" || status === "authenticated")
    return <div className="panel">بنحمّل حسابك…</div>;

  const switchHref = mode === "login"
    ? `/register?returnTo=${encodeURIComponent(destination)}`
    : `/login?returnTo=${encodeURIComponent(destination)}`;

  return (
    <div className="panel">
      {suspendedNotice && mode === "login" && (
        <div className="notice err" role="alert" style={{ marginTop: 0 }}>
          الحساب موقوف حاليًا وخرجت من الجلسة. تواصل مع إدارة واصل لو محتاج مساعدة.
        </div>
      )}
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
          <label htmlFor="village">القرية *</label>
          <input id="village" value={village} onChange={(e) => setVillage(e.target.value)} />
          <p className="field-hint">القرية مطلوبة وبتتحفظ مع حسابك.</p>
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
        تقدر تتصفح وتتبرع وتبلّغ عن أسرة محتاجة من غير حساب، والحساب بيخليك تتابع أثرك ومساهماتك.
      </p>

      {forgotOpen && (
        <div className="sheet-backdrop" role="presentation" onClick={() => setForgotOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="إعادة تعيين كلمة المرور"
            onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: 8 }}>إعادة تعيين كلمة المرور</h3>
            {forgotSent ? (
              <>
                <div className="notice ok">
                  لو الرقم ده مسجل عندنا، طلب الاسترداد وصل للحكيم. لو وافق
                  هيبعتلك على واتساب رابط تعيين كلمة سر جديدة، والرابط صالح
                  ٣٠ دقيقة من لحظة ما يتبعت.
                </div>
                <button type="button" className="btn btn-primary"
                  style={{ width: "100%", marginTop: 12 }}
                  onClick={() => setForgotOpen(false)}>
                  تمام
                </button>
              </>
            ) : (
              <>
                <p style={{ color: "#3E5A60", marginBottom: 16 }}>
                  اكتب رقم موبايلك وهنبعت طلب استرداد للحكيم. لو وافق هيوصلك
                  على واتساب رابط تعيّن بيه كلمة سر جديدة، صالح ٣٠ دقيقة.
                </p>
                <div className="field">
                  <label htmlFor="forgot-phone">رقم الهاتف</label>
                  <input id="forgot-phone" inputMode="tel" autoComplete="tel" dir="ltr"
                    style={{ textAlign: "right" }} placeholder="رقم الهاتف (01xxxxxxxxx)"
                    value={forgotPhone || phone}
                    onChange={(e) => setForgotPhone(e.target.value)} />
                </div>
                <button type="button" className="btn btn-primary"
                  style={{ width: "100%" }} disabled={forgotBusy}
                  onClick={() => void submitForgot()}>
                  {forgotBusy ? "استنى…" : "ابعت طلب الاسترداد للحكيم"}
                </button>
                {wa && (
                  <p style={{ textAlign: "center", marginTop: 12 }}>
                    <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                      أو تواصل معنا واتساب
                    </a>
                  </p>
                )}
                <button type="button" className="btn btn-ghost" style={{ width: "100%", marginTop: 12 }}
                  onClick={() => setForgotOpen(false)}>
                  إلغاء
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
