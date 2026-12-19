"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import {
  AUTH_CHANGED_EVENT,
  AUTH_STORAGE_KEYS,
  apiFetch,
  getAuthUser,
  getToken,
  updateAuthUser,
  type AuthUser,
} from "./client";

export type AuthStatus = "loading" | "authenticated" | "guest";

type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;
  refreshAuth: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

function readAuth(): Pick<AuthState, "status" | "user"> {
  return getToken()
    ? { status: "authenticated", user: getAuthUser() }
    : { status: "guest", user: null };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [auth, setAuth] = useState<Pick<AuthState, "status" | "user">>({
    status: "loading",
    user: null,
  });
  const pathname = usePathname();

  const refreshAuth = useCallback(() => {
    setAuth((current) => {
      const next = readAuth();
      return current.status === next.status
        && current.user?.fullName === next.user?.fullName
        && current.user?.phoneNumber === next.user?.phoneNumber
        && current.user?.role === next.user?.role
        && current.user?.registrationStatus === next.user?.registrationStatus
        ? current
        : next;
    });
  }, []);

  useEffect(() => {
    refreshAuth();
    const onStorage = (event: StorageEvent) => {
      if (!event.key || (AUTH_STORAGE_KEYS as readonly string[]).includes(event.key)) refreshAuth();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshAuth();
    };
    window.addEventListener(AUTH_CHANGED_EVENT, refreshAuth);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", refreshAuth);
    window.addEventListener("focus", refreshAuth);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, refreshAuth);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", refreshAuth);
      window.removeEventListener("focus", refreshAuth);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshAuth]);

  // التنقل بين الصفحات والرجوع بزر المتصفح ما يعملوش لقطة قديمة.
  useEffect(() => { refreshAuth(); }, [pathname, refreshAuth]);

  // الدور المحفوظ ممكن يضيع أو يتغير بره المتصفح؛ البروفايل هو
  // المرجع، فبنتزامن معاه مرة عند كل جلسة دخول.
  useEffect(() => {
    if (auth.status !== "authenticated") return;
    let alive = true;
    apiFetch("/api/users/profile")
      .then((r) => r.json())
      .then((b) => {
        if (alive && b?.data) updateAuthUser({
          fullName: b.data.fullName, phoneNumber: b.data.phoneNumber,
          role: b.data.role,
          registrationStatus: b.data.registrationStatus,
          village: b.data.village,
        });
      })
      .catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status]);

  const value = useMemo<AuthState>(
    () => ({ ...auth, refreshAuth }),
    [auth, refreshAuth],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}
