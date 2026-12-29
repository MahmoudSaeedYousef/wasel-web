"use client";

// قائمة الإشعارات: عنوان ومتن جاهزين من السيرفر، تجميع
// اليوم/أمس/قبل ذلك، صف «تحديثاتك» دائم فوق، والضغط بيعلّم
// مقروء ويودّي لمكان الإجراء المطلوب (تعليق التبرع مثلًا
// يودّي «أثري» على الطلب المعلّق نفسه عشان يرفق الإيصال،
// مش صفحة الحالة)، و«تعليم الكل كمقروء» ظاهر.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useRealtime, useDebouncedRefresh } from "@/lib/realtime";
import {
  notificationGroup, notificationHref, relativeArabicTime,
} from "@/lib/realtime-logic";
import { fetchPersonalData, loadLocalBannerState, seenUpdateIds }
  from "@/lib/personal";
import {
  buildPersonalUpdates, CASE_STAGE_EVENTS, DONATION_PLEDGE_EVENTS,
} from "@/lib/realtime-logic";
import { egp } from "@/lib/format";

export default function NotificationsFlow() {
  const { status: authStatus } = useAuth();
  const router = useRouter();
  const {
    notifications, refreshNotifications, markNotificationRead,
    markAllNotificationsRead, hakimQueueCount,
  } = useRealtime();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [updatesNew, setUpdatesNew] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const ok = await refreshNotifications();
      if (!ok) { setState("error"); return; }
      const data = await fetchPersonalData();
      const updates = buildPersonalUpdates(
        data.pledges, data.history, data.myCases,
        seenUpdateIds(loadLocalBannerState()), egp);
      setUpdatesNew(updates.filter((u) => u.unread && u.kind !== "archived").length);
      setState("ready");
    } catch { setState("error"); }
  }, [refreshNotifications]);

  useEffect(() => {
    if (authStatus === "authenticated") void load();
  }, [authStatus, load]);

  // عدّاد «تحديثاتك» فوق القائمة يتحدث بصمت مع أي حدث شخصي،
  // وقائمة الإشعارات نفسها من مركز الإشعارات الحي.
  const refreshUpdatesCount = useCallback(async () => {
    try {
      const data = await fetchPersonalData();
      if (!data.ok) return;
      const updates = buildPersonalUpdates(
        data.pledges, data.history, data.myCases,
        seenUpdateIds(loadLocalBannerState()), egp);
      setUpdatesNew(updates.filter((u) =>
        u.unread && u.kind !== "archived").length);
    } catch { /* العدّاد القديم أفضل من صفر كاذب */ }
  }, []);
  useDebouncedRefresh(() => { void refreshUpdatesCount(); }, (e) =>
    e.eventType === "NotificationCreated"
    || DONATION_PLEDGE_EVENTS.has(e.eventType)
    || CASE_STAGE_EVENTS.has(e.eventType));

  if (authStatus === "guest") {
    return (
      <div className="panel">
        <div style={{ textAlign: "center" }}>
          <p>سجّل دخولك عشان تشوف إشعاراتك هنا.</p>
          <p style={{ marginTop: 14 }}>
            <Link className="btn btn-primary"
              href="/login?returnTo=%2Fnotifications">سجّل دخول</Link>
          </p>
        </div>
      </div>
    );
  }
  if (authStatus === "loading" || state === "loading") {
    return <div className="panel">بنحمّل إشعاراتك…</div>;
  }
  if (state === "error") {
    return (
      <div className="panel">
        <div className="notice err">
          <b>ما قدرناش نحمّل إشعاراتك دلوقتي.</b> جرّب تاني بعد شوية.
        </div>
        <button className="btn btn-primary" onClick={() => void load()}>
          حاول تاني
        </button>
      </div>
    );
  }

  const unread = notifications.filter((n) => !n.isRead).length;
  const groups = ["اليوم", "أمس", "قبل ذلك"]
    .map((label) => ({
      label,
      items: notifications.filter(
        (n) => notificationGroup(n.createdAt) === label),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="account-wrap">
      <div className="notif-head">
        <h2>الإشعارات</h2>
        {unread > 0 && <span className="notif-count">● {unread} غير مقروءة</span>}
      </div>
      <div className="account-list" style={{ marginBottom: 16 }}>
        <Link className="account-row" href="/updates">
          <span className="account-row-icon" aria-hidden="true">🌱</span>
          <span style={{ flex: 1 }}>
            <b>تحديثاتك</b>
            <small>كل ما تغيّر على مساهماتك وطلباتك</small>
          </span>
          {updatesNew > 0 && (
            <span className="updates-new">{updatesNew} جديد ›</span>
          )}
          <span className="account-row-arrow" aria-hidden="true">‹</span>
        </Link>
        <Link className="account-row" href="/notifications/preferences">
          <span className="account-row-icon" aria-hidden="true">🔔</span>
          <span style={{ flex: 1 }}>
            <b>تفضيلات الإشعارات</b>
            <small>اختر ما يصلك ومتى، على حسابك</small>
          </span>
          <span className="account-row-arrow" aria-hidden="true">‹</span>
        </Link>
      </div>

      {hakimQueueCount > 0 && (
        <Link className="notice info" href="/hakim/donations?tab=pending"
          style={{ display: "block", textDecoration: "none" }}>
          🔔 <b>طابور المراجعة:</b> {hakimQueueCount} بانتظار مراجعتك من
          ساعة ما فتحت الموقع. افتح المعلّق ‹
        </Link>
      )}

      {notifications.length === 0 ? (
        <div className="panel" style={{ textAlign: "center" }}>
          <div className="identity-icon wait" aria-hidden="true">🔔</div>
          <h3>لا توجد تنبيهات</h3>
          <p style={{ color: "#3E5A60" }}>
            سنعلمك هنا فور وجود جديد يخص حالاتك أو تعهداتك أو نقاطك.
          </p>
        </div>
      ) : (
        <>
          {unread > 0 && (
            <p style={{ textAlign: "end", marginBottom: 10 }}>
              <button type="button" className="link-button"
                disabled={markingAll}
                onClick={async () => {
                  setMarkingAll(true);
                  try { await markAllNotificationsRead(); }
                  finally { setMarkingAll(false); }
                }}>
                {markingAll ? "استنى…" : "تعليم الكل كمقروء"}
              </button>
            </p>
          )}
          {groups.map((g) => (
            <div key={g.label}>
              <h3 className="account-group">{g.label}</h3>
              <div className="account-list">
                {g.items.map((n) => (
                  <button key={n.id} type="button"
                    className={`notif-row ${n.isRead ? "read" : "unread"}`}
                    onClick={async () => {
                      await markNotificationRead(n.id);
                      const href = notificationHref(n)
                        ?? (((n.type ?? "").includes("research")
                            || n.title.includes("طلبات بحث"))
                          ? "/researcher" : null);
                      if (href) router.push(href);
                    }}>
                    <span className="account-row-icon" aria-hidden="true">🔔</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b>{n.title}</b>
                      <small>{n.message}</small>
                      <small className="notif-time">
                        {relativeArabicTime(n.createdAt)}
                      </small>
                    </span>
                    {!n.isRead && <span className="notif-dot" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className="field-hint" style={{ marginTop: 14, textAlign: "center" }}>
            اضغط على أي تنبيه لتعليمه كمقروء والذهاب لمكان الإجراء المطلوب.
          </p>
        </>
      )}
    </div>
  );
}
