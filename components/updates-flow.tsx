"use client";

// «تحديثاتك»: كل ما تغيّر على مساهماتك وطلباتك، بتتبني من
// بياناتك نفسها من غير endpoint جديد. الجديد بنقطة خضراء،
// وفتح الشاشة بيعلّم الكل اتشاف (محلي ومتزامن على الحساب).

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { egp } from "@/lib/format";
import { useDebouncedRefresh } from "@/lib/realtime";
import {
  ACCOUNT_EVENTS, arabicDateSafe, buildPersonalUpdates,
  CASE_STAGE_EVENTS, DONATION_PLEDGE_EVENTS, type PersonalUpdate,
} from "@/lib/realtime-logic";
import {
  fetchPersonalData, pullBannerState, recordBannerActions,
  seenUpdateIds,
} from "@/lib/personal";

export default function UpdatesFlow() {
  const { status: authStatus } = useAuth();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [items, setItems] = useState<PersonalUpdate[]>([]);

  const load = useCallback(async (markSeen: boolean) => {
    const [data, bannerState] = await Promise.all([
      fetchPersonalData(), pullBannerState(),
    ]);
    if (!data.ok) { setState("error"); return; }
    const updates = buildPersonalUpdates(
      data.pledges, data.history, data.myCases,
      seenUpdateIds(bannerState), egp);
    setItems(updates);
    setState("ready");
    if (markSeen) {
      // فتح الشاشة بيعلّم الكل اتشاف، والمفاتيح نفس مفاتيح البانر
      recordBannerActions(updates.filter((u) => u.unread).map((u) => ({
        eventKey: u.kind === "pledgeConfirm"
          ? `confirm:${u.id.slice("pledge:".length)}` : u.id,
        kind: "seen" as const,
      })));
    }
  }, []);

  useEffect(() => {
    if (authStatus === "authenticated") void load(true);
  }, [authStatus, load]);
  useDebouncedRefresh(() => { void load(false); }, (e) =>
    e.eventType === "NotificationCreated"
    || DONATION_PLEDGE_EVENTS.has(e.eventType)
    || CASE_STAGE_EVENTS.has(e.eventType)
    || ACCOUNT_EVENTS.has(e.eventType));

  if (authStatus === "guest") {
    return (
      <div className="panel">
        <div style={{ textAlign: "center" }}>
          <p>سجّل دخولك عشان تشوف تحديثات مساهماتك وطلباتك.</p>
          <p style={{ marginTop: 14 }}>
            <Link className="btn btn-primary"
              href="/login?returnTo=%2Fupdates">سجّل دخول</Link>
          </p>
        </div>
      </div>
    );
  }
  if (authStatus === "loading" || state === "loading") {
    return <div className="panel">بنحمّل تحديثاتك…</div>;
  }
  if (state === "error") {
    return (
      <div className="panel">
        <div className="notice err">
          <b>ما قدرناش نحمّل تحديثاتك دلوقتي.</b> جرّب تاني بعد شوية.
        </div>
        <button className="btn btn-primary" onClick={() => void load(false)}>
          حاول تاني
        </button>
      </div>
    );
  }

  return (
    <div className="account-wrap">
      <h2>تحديثاتك</h2>
      <p className="section-sub">كل ما تغيّر على مساهماتك وطلباتك</p>
      {items.length === 0 ? (
        <div className="panel" style={{ textAlign: "center" }}>
          <p>لم تساهم بعد. ابدأ بحالة واحدة.</p>
          <p style={{ marginTop: 14 }}>
            <Link className="btn btn-primary" href="/cases">شوف الحالات</Link>
          </p>
        </div>
      ) : (
        <div className="account-list">
          {items.map((u) => (
            <div key={u.id} className="update-row">
              {u.unread && <span className="update-dot" aria-label="جديد" />}
              <span style={{ flex: 1, minWidth: 0 }}>
                <b>{u.text}</b>
                <small>
                  {[u.detail,
                    u.date ? `آخر تحديث ${arabicDateSafe(u.date)}` : null]
                    .filter(Boolean).join(" • ")}
                </small>
              </span>
              {u.actionLabel && u.actionHref && (
                <Link className="btn btn-ghost update-action" href={u.actionHref}>
                  {u.actionLabel}
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
