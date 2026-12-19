"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/client";
import { useAuth } from "@/lib/auth";
import {
  isRegistrationPending, memberSince, type UserProfile,
} from "@/lib/account";

// جلب البروفايل مرة واحدة لكل صفحة حسابي، مع حالات تحميل وخطأ صريحة.
export function useProfile() {
  const { status } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const load = useCallback(async () => {
    setState("loading");
    try {
      const res = await apiFetch("/api/users/profile");
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.isSuccess === false || !body?.data) { setState("error"); return; }
      setProfile(body.data as UserProfile);
      setState("ok");
    } catch { setState("error"); }
  }, []);
  useEffect(() => { if (status === "authenticated") void load(); }, [status, load]);
  return { profile, state, reload: load, setProfile };
}

export function GuestGate({ returnTo }: { returnTo: string }) {
  return (
    <div className="panel" style={{ textAlign: "center" }}>
      <p style={{ marginBottom: 16 }}>سجّل دخولك عشان تشوف حسابك وتتابع أثرك.</p>
      <Link className="btn btn-primary" href={`/login?returnTo=${encodeURIComponent(returnTo)}`}>
        تسجيل الدخول
      </Link>
      <p style={{ marginTop: 14 }}>
        لم تنشئ حسابًا بعد؟{" "}
        <Link href={`/register?returnTo=${encodeURIComponent(returnTo)}`}>الانضمام إلى واصل</Link>
      </p>
    </div>
  );
}

export function ProfileCard({ profile }: { profile: UserProfile }) {
  const initial = profile.fullName?.trim().charAt(0) || "و";
  return (
    <div className="account-card">
      <div className="avatar" aria-hidden="true">{initial}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <b className="account-name">{profile.fullName}</b>
        <div className="account-since">{memberSince(profile.createdAt)}</div>
        <div className="account-meta">
          {profile.title && <span className="badge">{profile.title}</span>}
          {profile.badges?.map((b) => <span key={b} className="badge">{b}</span>)}
          {isRegistrationPending(profile.registrationStatus) && (
            <span className="badge wait">بانتظار موافقة الحكيم</span>
          )}
          {profile.identityStatus === "Verified"
            ? <span className="badge done">✓ الهوية موثّقة</span>
            : profile.identityStatus === "Pending"
              ? <span className="badge">الهوية بانتظار المراجعة</span>
              : <span className="badge urgent">الهوية لسه ما اتوثقتش</span>}
        </div>
      </div>
      <div className="account-points"><b>{profile.points}</b><span>نقطة</span></div>
    </div>
  );
}

// رقم واتساب الدعم من إعدادات الموقع العامة، مش مكتوب في الكود.
export function useSupportWhatsApp(): string | null {
  const [wa, setWa] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    apiFetch("/api/settings/public")
      .then((r) => r.json())
      .then((b) => { if (alive && b?.data?.supportWhatsAppNumber) setWa(String(b.data.supportWhatsAppNumber)); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  return wa;
}
