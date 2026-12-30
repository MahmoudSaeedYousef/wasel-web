"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { apiFetch, logout } from "@/lib/client";
import { arabicDate, type AccountDeletionStatus } from "@/lib/account";
import { GuestGate } from "./account-shared";
import { useDebouncedRefresh } from "@/lib/realtime";

// طلب حذف الحساب: شرح كامل قبل أي خطوة، تأكيد بكلمة السر، وبعد
// الطلب شاشة الحالة وإلغاء الطلب بس (الشل مقفول عليها).
export default function DeleteAccountFlow() {
  const { status } = useAuth();
  const router = useRouter();
  const [deletion, setDeletion] = useState<AccountDeletionStatus | null>(null);
  const [state, setState] = useState<"loading" | "none" | "scheduled" | "error">("loading");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const res = await apiFetch("/api/account/deletion-request");
      if (res.status === 404) { setDeletion(null); setState("none"); return; }
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.data) { if (!silent) setState("error"); return; }
      setDeletion(body.data as AccountDeletionStatus);
      setState("scheduled");
    } catch { if (!silent) setState("error"); }
  }, []);

  // طلب الحذف اتعمل/اتلغى من جهاز تاني أو الحساب اتوقف: الحالة
  // تتعاد قراءتها صامت وهي مفتوحة (وإعادة الاتصال بتعوّض).
  useDebouncedRefresh(
    () => { if (status === "authenticated") void load(true); },
    (e) => e.eventType === "UserUpdated"
      || e.eventType === "AccountSecurityChanged");

  useEffect(() => { if (status === "authenticated") void load(); }, [status, load]);

  if (status === "loading") return <div className="panel">بنحمّل حسابك…</div>;
  if (status === "guest") return <GuestGate returnTo="/account/delete" />;
  if (state === "loading") return <div className="panel">بنحمّل حسابك…</div>;
  if (state === "error") return (
    <div className="panel">
      <div className="notice err">ما قدرناش نحمّل حالة حسابك دلوقتي. جرّب تاني.</div>
      <button className="btn btn-primary" style={{ width: "100%" }} onClick={() => void load()}>
        حاول تاني
      </button>
    </div>
  );

  if (state === "scheduled" && deletion) {
    return (
      <div className="panel">
        <div className="identity-state">
          <div className="identity-icon wait" aria-hidden="true">⏳</div>
          <h3>حسابك موقوف وطلب الحذف مجدول</h3>
          <p>
            سيكون الحذف النهائي يوم {arabicDate(deletion.scheduledDeletionAt)}.
            وحتى هذا التاريخ، حسابك موقوف وغير متاح للاستخدام العادي.
            إذا غيّرت رأيك، فيمكنك إلغاء الطلب وسيعود حسابك إلى العمل.
          </p>
        </div>
        {error && <div className="notice err" role="alert">{error}</div>}
        <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy}
          onClick={async () => {
            if (busy) return;
            setBusy(true); setError(null);
            try {
              const res = await apiFetch("/api/account/deletion-request", { method: "DELETE" });
              const body = await res.json().catch(() => ({}));
              if (!res.ok || body?.isSuccess === false) {
                setError(body?.message || "ما قدرناش نلغي الطلب، جرّب تاني.");
                return;
              }
              router.replace("/account");
              router.refresh();
            } catch { setError("الاتصال قطع، جرّب تاني."); }
            finally { setBusy(false); }
          }}>
          {busy ? "استنى…" : "إلغاء طلب الحذف"}
        </button>
        <button className="btn btn-ghost" style={{ width: "100%", marginTop: 12 }} disabled={busy}
          onClick={async () => {
            setBusy(true);
            try { await logout(); router.replace("/"); router.refresh(); }
            finally { setBusy(false); }
          }}>
          تسجيل الخروج
        </button>
        <p className="field-hint" style={{ marginTop: 14, textAlign: "center" }}>
          بعد تاريخ الحذف النهائي، الحذف نهائي ولا يمكن التراجع عنه، وستبقى السجلات المالية مجهولة الهوية.
        </p>
      </div>
    );
  }

  async function submit() {
    if (busy) return;
    setError(null);
    if (!password) { setError("اكتب كلمة السر عشان تأكد طلب الحذف."); return; }
    setBusy(true);
    try {
      const res = await apiFetch("/api/account/deletion-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.isSuccess === false || !body?.data) {
        setError(res.status === 401
          ? "كلمة السر مش صح، راجعها وجرّب تاني."
          : body?.message || "ما قدرناش نبعت طلب الحذف، جرّب تاني.");
        return;
      }
      setPassword("");
      setDeletion(body.data as AccountDeletionStatus);
      setState("scheduled");
    } catch { setError("الاتصال قطع، جرّب تاني."); }
    finally { setBusy(false); }
  }

  return (
    <div className="panel">
      <p style={{ color: "#3E5A60", marginBottom: 16 }}>
        قبل أن تطلب الحذف، اقرأ ما سيحدث بالضبط. هذا ليس تسجيل خروج:
        سيتوقف حسابك فورًا، وسيُحذف نهائيًا بعد 30 يومًا.
      </p>
      <h3 className="delete-head">إيقاف فوري</h3>
      <p className="delete-text">
        بمجرد تأكيد الطلب، سيتوقف حسابك ولن تتمكن من استخدامه بشكل عادي.
        أي تسجيل دخول بعد ذلك سيعرض حالة طلب الحذف وزر إلغائه فقط.
      </p>
      <h3 className="delete-head">حذف نهائي بعد 30 يومًا</h3>
      <p className="delete-text">
        إذا طلبت الآن، سيكون الحذف النهائي بعد 30 يومًا من اليوم.
        وبعد هذا التاريخ لا يمكن التراجع عن الحذف.
      </p>
      <h3 className="delete-head">ما الذي سيُحذف</h3>
      <ul className="delete-list">
        <li>اسمك ورقم هاتفك وكلمة المرور وبيانات ملفك الشخصي.</li>
        <li>صورة بطاقتك إن كانت ما تزال موجودة، وحالة تأكيد هويتك.</li>
        <li>نقاطك ونشاطك المرتبط بهويتك، وجلسات دخولك.</li>
      </ul>
      <h3 className="delete-head">ما سيبقى مجهول الهوية</h3>
      <p className="delete-text">
        ستبقى سجلات التبرعات والتعهدات المالية موجودة للمحاسبة والمراجعة،
        لكن من دون اسمك أو رقم هاتفك أو أي بيانات تدل عليك.
      </p>
      <div className="field" style={{ marginTop: 18 }}>
        <label htmlFor="delete-pass">تأكيد بكلمة المرور</label>
        <input id="delete-pass" type="password" autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {error && <div className="notice err" role="alert">{error}</div>}
      <button className="btn btn-danger" style={{ width: "100%" }} disabled={busy} onClick={submit}>
        {busy ? "استنى…" : "طلب حذف الحساب"}
      </button>
      <Link className="btn btn-ghost" style={{ width: "100%", marginTop: 12 }} href="/account">
        لا، الاحتفاظ بحسابي
      </Link>
    </div>
  );
}
