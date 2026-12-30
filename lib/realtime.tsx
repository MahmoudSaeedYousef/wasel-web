"use client";

// عميل SignalR ومركز الإشعارات الداخلية (الدفعة 4).
// الاتصال على /hubs/cases بنفس الأصل للزائر والمسجل، والتوكن
// query access_token وبيتجدد مع كل إعادة تفاوض. إشعارات داخلية
// بس، من غير push بقرار محمود. الأحداث ما بتحدّثش الأرقام من
// حمولتها (إلا الإحصاءات): المشتركون بيعيدوا الجلب بصمت.

import {
  createContext, useCallback, useContext, useEffect, useMemo,
  useRef, useState,
} from "react";
import Link from "next/link";
import * as signalR from "@microsoft/signalr";
import { API_BASE } from "./api";
import { apiFetch, getToken, updateAuthUser } from "./client";
import { useAuth } from "./auth";
import { egp } from "./format";
import { fetchHakimQueueCounts } from "./hakim-donations";
import {
  DONATION_PLEDGE_EVENTS, eventDedupeKey, NO_DEDUPE_EVENTS,
  parseCaseEvent, RECONNECTED_EVENT, toastForEvent,
  type AppNotification, type CaseEvent, type LiveToast,
} from "./realtime-logic";

type EventHandler = (e: CaseEvent) => void;

interface RealtimeState {
  subscribe: (handler: EventHandler) => () => void;
  joinCase: (caseId: string) => void;
  leaveCase: (caseId: string) => void;
  joinDonationByCode: (code: string) => void;
  leaveDonation: () => void;
  notifications: AppNotification[];
  unreadCount: number;
  notificationsEnabled: boolean;
  refreshNotifications: () => Promise<boolean>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  // قمع التكرار عبر الأسطح: بانر ظاهر أو تنبيه فوري لسه ظاهر
  suppressedKeys: Set<string>;
  setBannerSurfaceKey: (key: string | null) => void;
  hakimQueueCount: number;
  clearHakimQueueCount: () => void;
}

const RealtimeContext = createContext<RealtimeState | null>(null);

export function useRealtime(): RealtimeState {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error("useRealtime must be used inside RealtimeProvider");
  return ctx;
}

const TOAST_MS = 8000;
const SUPPRESS_MS = 45000;

// إعادة قراءة جلسة الواجهة من البروفايل: الاسم والدور وحالة
// التسجيل والقرية تتزامن فالهيدر والبوابات ما تفضلش على القديم.
// لو الحساب اتوقف أثناء الانقطاع، apiFetch بيخرج بأمان ويودي
// لصفحة الدخول برسالة الإيقاف؛ ولو الجلب فشل بنفضل على آخر
// قيمة معروفة لحد إعادة الاتصال أو الحدث الجاي. الزائر ما عندوش
// جلسة، فما فيش طلب أصلًا.
async function refreshSessionProfile(): Promise<void> {
  if (!getToken()) return;
  try {
    const res = await apiFetch("/api/users/profile");
    const body = await res.json().catch(() => null);
    if (body?.data) updateAuthUser({
      fullName: body.data.fullName,
      phoneNumber: body.data.phoneNumber,
      role: body.data.role,
      registrationStatus: body.data.registrationStatus,
      village: body.data.village,
    });
  } catch { /* آخر جلسة معروفة بتفضل لحد المحاولة الجاية */ }
}

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { status: authStatus, user } = useAuth();
  const isHakim = user?.role === "Hakim";
  const handlers = useRef(new Set<EventHandler>());
  const connectionRef = useRef<signalR.HubConnection | null>(null);
  const joinedCases = useRef(new Set<string>());
  const joinedDonation = useRef<string | null>(null);
  const joinedCode = useRef<string | null>(null);
  const seenEvents = useRef(new Map<string, number>());
  const [toasts, setToasts] = useState<LiveToast[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [bannerKey, setBannerKey] = useState<string | null>(null);
  const [toastSuppressed, setToastSuppressed] = useState<Set<string>>(new Set());
  const [hakimQueueCount, setHakimQueueCount] = useState(0);
  const hasConnected = useRef(false);
  const hakimRef = useRef(isHakim);
  hakimRef.current = isHakim;
  const enabledRef = useRef(notificationsEnabled);
  enabledRef.current = notificationsEnabled;

  const subscribe = useCallback((handler: EventHandler) => {
    handlers.current.add(handler);
    return () => { handlers.current.delete(handler); };
  }, []);

  const pushToast = useCallback((toast: LiveToast) => {
    if (!enabledRef.current) return;
    setToasts((prev) => [...prev.filter((t) => t.id !== toast.id), toast].slice(-3));
    if (toast.surfaceKey) {
      const key = toast.surfaceKey;
      setToastSuppressed((prev) => new Set(prev).add(key));
      setTimeout(() => {
        setToastSuppressed((prev) => {
          const next = new Set(prev); next.delete(key); return next;
        });
      }, SUPPRESS_MS);
    }
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, TOAST_MS);
  }, []);

  const refreshNotifications = useCallback(async (): Promise<boolean> => {
    if (!getToken()) { setNotifications([]); return true; }
    try {
      const [listRes, prefRes] = await Promise.all([
        apiFetch("/api/notifications"),
        apiFetch("/api/notifications/preferences"),
      ]);
      const listBody = await listRes.json().catch(() => ({}));
      const listOk = listRes.ok && Array.isArray(listBody?.data);
      if (listOk) setNotifications(listBody.data as AppNotification[]);
      const prefBody = await prefRes.json().catch(() => ({}));
      if (prefRes.ok && prefBody?.data
          && typeof prefBody.data.enabled === "boolean") {
        setNotificationsEnabled(prefBody.data.enabled);
      }
      return listOk;
    } catch { return false; /* الشارة بتفضل على آخر قيمة معروفة */ }
  }, []);

  // عدّاد طابور الحكيم بيتحسب من القائمة الفعلية (تبرعات وتعهدات
  // معلقة) وبيتصالح مع كل حدث وإعادة اتصال، مش زيادة بس: لو طلب
  // اتحسم من جهاز تاني العداد ينقص. فشل الجلب بيخلي آخر قيمة.
  const queueTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshHakimQueueCount = useCallback(async () => {
    if (!hakimRef.current || !getToken()) return;
    const c = await fetchHakimQueueCounts().catch(() => null);
    if (c && c.pendingDonations !== null && c.pendingPledges !== null) {
      setHakimQueueCount(c.pendingDonations + c.pendingPledges);
    }
  }, []);
  const scheduleHakimQueueRefresh = useCallback(() => {
    if (queueTimer.current) clearTimeout(queueTimer.current);
    queueTimer.current = setTimeout(() => {
      void refreshHakimQueueCount();
    }, 600);
  }, [refreshHakimQueueCount]);

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      const res = await apiFetch(`/api/notifications/${id}/read`,
        { method: "PATCH" });
      if (!res.ok) await refreshNotifications();
    } catch { await refreshNotifications(); }
  }, [refreshNotifications]);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      const res = await apiFetch("/api/notifications/read-all",
        { method: "PATCH" });
      if (!res.ok) await refreshNotifications();
    } catch { await refreshNotifications(); }
  }, [refreshNotifications]);

  // الاتصال بيتبني من جديد عند الدخول والخروج عشان مجموعات
  // user/role تتلقط من التوكن الجديد.
  useEffect(() => {
    if (authStatus === "loading") return;
    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let backoff = 4000;

    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${API_BASE}/hubs/cases`, {
        accessTokenFactory: () => getToken() ?? "",
      })
      .configureLogging(signalR.LogLevel.None)
      .build();
    connectionRef.current = connection;

    const rejoin = async () => {
      for (const caseId of joinedCases.current) {
        try { await connection.invoke("JoinCase", caseId); } catch { /* الحالة اتقفلت */ }
      }
      if (joinedCode.current) {
        try {
          joinedDonation.current =
            await connection.invoke<string>("JoinDonationByCode", joinedCode.current);
        } catch { /* الكود ما بقاش صالح */ }
      }
    };

    connection.on("ReceiveCaseEvent", (raw: unknown) => {
      const event = parseCaseEvent(raw);
      if (!event) return;
      const key = eventDedupeKey(event);
      const now = Date.now();
      // النسخة التانية من نفس الحدث بنفس الرقم (منقّاة بعد
      // خاصة) بتتلغي. حدث بلا رقم ما يتقمعش: حدثين حقيقيين
      // مختلفين ورا بعض لازم الاتنين يعدّوا.
      if (key !== null) {
        const last = seenEvents.current.get(key);
        if (last !== undefined && now - last < 15000
            && !NO_DEDUPE_EVENTS.has(event.eventType)) return;
        seenEvents.current.set(key, now);
      }
      if (seenEvents.current.size > 300) {
        for (const [k, t] of seenEvents.current) {
          if (now - t > 60000) seenEvents.current.delete(k);
        }
      }
      // إشعار جديد، أو قراءة/تفضيلات اتغيرت من جهاز تاني لنفس
      // الحساب: القائمة والشارة وحالة التفعيل يتزامنوا من REST.
      if (event.eventType === "NotificationCreated"
          || event.eventType === "NotificationReadChanged"
          || event.eventType === "NotificationPreferencesChanged") {
        void refreshNotifications();
      }
      // هوية اتحسمت أو حساب اتعدل (دور/تسجيل): جلسة الواجهة
      // تتزامن مع البروفايل فالهيدر والبوابات ما تفضلش قديمة
      if (event.eventType === "IdentityReviewed"
          || event.eventType === "UserUpdated"
          || event.eventType === "RegistrationRequestReviewed"
          || event.eventType === "AccountSecurityChanged") {
        void refreshSessionProfile();
      }
      if (hakimRef.current && DONATION_PLEDGE_EVENTS.has(event.eventType)) {
        scheduleHakimQueueRefresh();
      }
      const toast = toastForEvent(event, { isHakim: hakimRef.current }, egp);
      if (toast) pushToast(toast);
      for (const handler of handlers.current) {
        try { handler(event); } catch { /* مشترك واحد ما يوقعش الباقي */ }
      }
    });

    const start = async () => {
      if (stopped) return;
      try {
        await connection.start();
        backoff = 4000;
        await rejoin();
        // إعادة اتصال بعد انقطاع: الأحداث اللي فاتت ما بتتلعبش،
        // فبننبه كل المشتركين يعيدوا الجلب بصمت مرة واحدة،
        // والشارة كمان، والجلسة نفسها تتعاد قراءتها زي باقي
        // البيانات: لو الحساب اتغير أو اتوقف والصفحة مفتوحة
        // ما تفضلش على القديم. أول اتصال ما بيبعتش: البيانات
        // والجلسة لسه متجابين.
        if (hasConnected.current && !stopped) {
          void refreshSessionProfile();
          void refreshNotifications();
          scheduleHakimQueueRefresh();
          const event: CaseEvent = {
            eventType: RECONNECTED_EVENT, caseId: null,
            occurredAt: new Date().toISOString(), version: 1, data: {},
          };
          for (const handler of handlers.current) {
            try { handler(event); } catch { /* مشترك واحد ما يوقعش الباقي */ }
          }
        }
        hasConnected.current = true;
      } catch {
        if (stopped) return;
        // رفض التوكن ما بيتصلحش بإعادة المحاولة بنفس التوكن؛
        // الباك أوف بيطوّل لحد 30 ثانية والدخول/الخروج بيبني اتصال جديد
        retryTimer = setTimeout(start, backoff);
        backoff = Math.min(backoff * 2, 30000);
      }
    };
    connection.onclose(() => {
      if (stopped) return;
      retryTimer = setTimeout(start, backoff);
      backoff = Math.min(backoff * 2, 30000);
    });
    void start();

    return () => {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (connectionRef.current === connection) connectionRef.current = null;
      void connection.stop().catch(() => {});
    };
  }, [authStatus, user?.phoneNumber, pushToast, refreshNotifications,
    scheduleHakimQueueRefresh]);

  // العدّاد بيتصالح أول ما الحكيم يدخل، ومع رجوع التبويب للواجهة
  useEffect(() => {
    if (!isHakim) { setHakimQueueCount(0); return; }
    void refreshHakimQueueCount();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshHakimQueueCount();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [isHakim, refreshHakimQueueCount]);

  // الشارة بتتجدد عند الدخول ورجوع التبويب للواجهة وحدث إشعار جديد
  useEffect(() => {
    if (authStatus !== "authenticated") {
      setNotifications([]);
      setHakimQueueCount(0);
      return;
    }
    void refreshNotifications();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshNotifications();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [authStatus, user?.phoneNumber, refreshNotifications]);

  const joinCase = useCallback((caseId: string) => {
    joinedCases.current.add(caseId);
    const c = connectionRef.current;
    if (c?.state === signalR.HubConnectionState.Connected) {
      void c.invoke("JoinCase", caseId).catch(() => {});
    }
  }, []);
  const leaveCase = useCallback((caseId: string) => {
    joinedCases.current.delete(caseId);
    const c = connectionRef.current;
    if (c?.state === signalR.HubConnectionState.Connected) {
      void c.invoke("LeaveCase", caseId).catch(() => {});
    }
  }, []);
  const joinDonationByCode = useCallback((code: string) => {
    joinedCode.current = code;
    const c = connectionRef.current;
    if (c?.state === signalR.HubConnectionState.Connected) {
      void c.invoke<string>("JoinDonationByCode", code)
        .then((id) => { joinedDonation.current = id; })
        .catch(() => {});
    }
  }, []);
  const leaveDonation = useCallback(() => {
    joinedCode.current = null;
    const id = joinedDonation.current;
    joinedDonation.current = null;
    const c = connectionRef.current;
    if (id && c?.state === signalR.HubConnectionState.Connected) {
      void c.invoke("LeaveDonation", id).catch(() => {});
    }
  }, []);

  // فتح صفحة المعلّق ما بيصفّرش العدّاد: هو عدد فعلي، فبيتصالح
  // من القائمة بدل ما يختفي ولسه فيه طلبات مستنية.
  const clearHakimQueueCount = useCallback(() => {
    scheduleHakimQueueRefresh();
  }, [scheduleHakimQueueRefresh]);

  const suppressedKeys = useMemo(() => {
    const set = new Set(toastSuppressed);
    if (bannerKey) set.add(bannerKey);
    return set;
  }, [toastSuppressed, bannerKey]);

  const unreadCount = useMemo(() => {
    if (!notificationsEnabled) return 0;
    return notifications.filter((n) =>
      !n.isRead && !(n.surfaceKey && suppressedKeys.has(n.surfaceKey)),
    ).length;
  }, [notifications, notificationsEnabled, suppressedKeys]);

  const value = useMemo<RealtimeState>(() => ({
    subscribe, joinCase, leaveCase, joinDonationByCode, leaveDonation,
    notifications, unreadCount, notificationsEnabled,
    refreshNotifications, markNotificationRead, markAllNotificationsRead,
    suppressedKeys, setBannerSurfaceKey: setBannerKey, hakimQueueCount,
    clearHakimQueueCount,
  }), [subscribe, joinCase, leaveCase, joinDonationByCode, leaveDonation,
    notifications, unreadCount, notificationsEnabled, refreshNotifications,
    markNotificationRead, markAllNotificationsRead, suppressedKeys,
    hakimQueueCount, clearHakimQueueCount]);

  return (
    <RealtimeContext.Provider value={value}>
      {children}
      <div className="live-toasts" aria-live="polite">
        {toasts.map((t) => {
          const inner = (
            <>
              <span className="live-toast-icon" aria-hidden="true">{t.icon}</span>
              <span className="live-toast-text">
                <b>{t.title}</b>
                {t.body && <small>{t.body}</small>}
              </span>
              <span className="live-toast-bar" aria-hidden="true" />
            </>
          );
          return t.href ? (
            <Link key={t.id} className="live-toast" href={t.href}
              onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))}>
              {inner}
            </Link>
          ) : (
            <div key={t.id} className="live-toast">{inner}</div>
          );
        })}
      </div>
    </RealtimeContext.Provider>
  );
}

// إعادة جلب صامتة مجمعة: أحداث متتالية لنفس السطح بتعمل طلب
// واحد بعد 500ms، فلا وميض ولا موجة طلبات.
export function useDebouncedRefresh(
  refresh: () => void, shouldRefresh: (e: CaseEvent) => boolean,
) {
  const { subscribe } = useRealtime();
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const shouldRef = useRef(shouldRefresh);
  shouldRef.current = shouldRefresh;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = subscribe((e) => {
      if (e.eventType !== RECONNECTED_EVENT && !shouldRef.current(e)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => refreshRef.current(), 500);
    });
    return () => { off(); if (timer) clearTimeout(timer); };
  }, [subscribe]);
}

