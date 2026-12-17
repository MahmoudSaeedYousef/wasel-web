"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, deviceId, setTokens } from "@/lib/client";
import { useAuth } from "@/lib/auth";

// LoginCommand {phoneNumber,password,deviceId?}
// RegisterCommand {fullName,phoneNumber,password,deviceId?}
// الرد Result<AuthResponseDto>: data.{token,refreshToken,fullName,phoneNumber,role}
// والفشل بيرجع 200 بـisSuccess=false، فالفحص على التوكن مش على الحالة بس.
export default function AuthFlow({ mode }: { mode: "login" | "register" }) {
  const { status } = useAuth();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (status === "authenticated") router.replace("/my");
  }, [status, router]);
  async function submit() {
    setBusy(true); setError(null);
    try {
      const res = await apiFetch(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "login"
          ? { phoneNumber: phone.trim(), password, deviceId: deviceId() }
          : { fullName: name.trim(), phoneNumber: phone.trim(), password, deviceId: deviceId() }),
      });
      const body = await res.json().catch(() => ({}));
      const data = body?.data;
      if (!res.ok || body?.isSuccess === false || !data?.token) {
        setError(body?.message || (mode === "login" ? "رقم الموبايل أو كلمة السر مش صح." : "ما قدرناش نعمل الحساب، راجع البيانات وجرّب تاني."));
        return;
      }
      setTokens(data.token, data.refreshToken, data);
      router.replace("/my");
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { setBusy(false); }
  }
  if (status === "loading" || status === "authenticated") return <div className="panel">بنحمّل حسابك…</div>;
  return (
    <div className="panel">
      {mode === "register" && <div className="field"><label htmlFor="name">الاسم بالكامل</label><input id="name" value={name} onChange={(e) => setName(e.target.value)} /></div>}
      <div className="field"><label htmlFor="phone">رقم الموبايل</label><input id="phone" inputMode="tel" dir="ltr" style={{ textAlign: "right" }} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      <div className="field"><label htmlFor="pass">كلمة السر</label><input id="pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      {error && <div className="notice err">{error}</div>}
      <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy} onClick={submit}>
        {busy ? "استنى…" : mode === "login" ? "سجّل دخول" : "اعمل حساب"}
      </button>
      <p style={{ marginTop: 14, textAlign: "center" }}>
        {mode === "login" ? <>لسه معندكش حساب؟ <Link href="/register">اعمل حساب</Link></> : <>عندك حساب؟ <Link href="/login">سجّل دخول</Link></>}
      </p>
      <p style={{ fontSize: 14, color: "#5B6B70", textAlign: "center" }}>تقدر تتصفح وتتبرع من غير حساب، الحساب بيخليك تتابع أثرك وتطلب مساعدة.</p>
    </div>
  );
}
