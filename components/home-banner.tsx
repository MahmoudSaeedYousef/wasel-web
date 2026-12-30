"use client";

// بانر الرئيسية الذكي: مرشحون بيتنافسوا وواحد بس يظهر بالأولوية
// (استكمال إيصال معلّق، رفع إثبات، تعهد راجع، تعهد مستني الحكيم،
// نتيجة موثقة، طلب في المراجعة، تعريف، أقرب حالة للاكتمال).
// الإغلاق أو «ذكّرني لاحقا» بيكشف اللي بعده.
// حالة الإغلاق والتأجيل و«اتشاف» محلية بنطاق الحساب ومتزامنة
// على الحساب، فاللي اتقفل على الموبايل ما يظهرش هنا.

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { apiFetch } from "@/lib/client";
import { buildCasesPath, parseCasesPage } from "@/lib/api";
import { egp } from "@/lib/format";
import { useRealtime, useDebouncedRefresh } from "@/lib/realtime";
import {
  ACCOUNT_EVENTS, bannerCandidatesFromUpdates, bannerSnoozeMs,
  buildPersonalUpdates, CASE_STAGE_EVENTS, DONATION_PLEDGE_EVENTS,
  resolveBanner, type BannerCandidate, type BannerState,
} from "@/lib/realtime-logic";
import {
  fetchPersonalData, loadLocalBannerState, pullBannerState,
  recordBannerAction, seenUpdateIds,
} from "@/lib/personal";

const INTRO_TEXT =
  "مرحبا بك في واصل. يجمع واصل أهل القرية على الخير: تظهر هنا الحالات التي تحتاج إلى مساهمة، ويمكنك المساهمة بالطريقة المناسبة لك ومتابعة حالة مساهمتك من تفاصيل الحالة.";

export default function HomeBanner() {
  const { status: authStatus } = useAuth();
  const { suppressedKeys, setBannerSurfaceKey } = useRealtime();
  const [winner, setWinner] = useState<BannerCandidate | null>(null);
  const [updatesNew, setUpdatesNew] = useState(0);
  const sessionKeep = useRef(new Set<string>());
  const suppressedRef = useRef(suppressedKeys);
  suppressedRef.current = suppressedKeys;

  const evaluate = useCallback(async () => {
    if (authStatus === "loading") return;
    const state: BannerState = authStatus === "authenticated"
      ? await pullBannerState() : loadLocalBannerState();
    const candidates: BannerCandidate[] = [];

    if (authStatus === "authenticated") {
      const data = await fetchPersonalData();
      const updates = buildPersonalUpdates(
        data.pledges, data.history, data.myCases, seenUpdateIds(state), egp);
      candidates.push(...bannerCandidatesFromUpdates(updates));
      const winnerKey = resolveBanner(
        candidates, state, suppressedRef.current, sessionKeep.current,
        Date.now())?.eventKey;
      setUpdatesNew(updates.filter((u) =>
        u.unread && u.kind !== "archived"
        && u.id !== winnerKey
        && !(winnerKey?.startsWith("confirm:")
          && u.id === `pledge:${winnerKey.slice(8)}`)).length);
    } else {
      setUpdatesNew(0);
    }

    candidates.push({
      kind: "intro", eventKey: "intro", seenKey: "intro", sortValue: 0,
      text: INTRO_TEXT, actionLabel: "تعرّف على واصل في 3 خطوات",
      actionHref: "#how",
    });

    // أقرب حالة للاكتمال: أعلى نسبة مؤكد+تعهدات من المفتوحة
    try {
      const res = await apiFetch(buildCasesPath(
        { statuses: "Published", page: 1, pageSize: 30 }));
      const body = await res.json().catch(() => ({}));
      const page = parseCasesPage(body, 1);
      const open = page.cases.filter((c) =>
        c.caseType !== "PhysicalItem" && c.remainingToPledge > 0
        && c.targetAmount > 0);
      open.sort((a, b) =>
        (b.collectedAmount + b.pledgedAmount) / b.targetAmount
        - (a.collectedAmount + a.pledgedAmount) / a.targetAmount);
      const near = open[0];
      if (near) {
        candidates.push({
          kind: "noHistory", eventKey: `near:${near.id}`,
          seenKey: null,
          sortValue: -((near.collectedAmount + near.pledgedAmount)
            / near.targetAmount),
          text: `حالة «${near.title}» قريبة من الاكتمال وتحتاج إلى مساهمتك، المتبقي ${egp(near.remainingToPledge)}`,
          actionLabel: "ساهم", actionHref: `/cases/${near.id}#donate`,
        });
      }
    } catch { /* البانر من غير مرشح القرب عادي */ }

    const next = resolveBanner(
      candidates, state, suppressedRef.current, sessionKeep.current,
      Date.now());
    setWinner(next);
    setBannerSurfaceKey(next?.eventKey ?? null);
    // طلب المراجعة والنتيجة والتعريف بيبقوا «اتشاف» بعد العرض،
    // بس ما يختفوش في نفس الزيارة.
    if (next?.seenKey) {
      sessionKeep.current.add(next.eventKey);
      if (!state.seen.has(next.seenKey)) {
        recordBannerAction(next.seenKey, "seen");
      }
    }
  }, [authStatus, setBannerSurfaceKey]);

  useEffect(() => { void evaluate(); }, [evaluate]);
  useEffect(() => () => setBannerSurfaceKey(null), [setBannerSurfaceKey]);
  // حدث شخصي أو حالة بانر من جهاز تاني: إعادة تقييم صامتة
  useDebouncedRefresh(() => { void evaluate(); }, (e) =>
    e.eventType === "NotificationCreated"
    || e.eventType === "HomeBannerStateChanged"
    || DONATION_PLEDGE_EVENTS.has(e.eventType)
    || CASE_STAGE_EVENTS.has(e.eventType)
    || ACCOUNT_EVENTS.has(e.eventType));

  if (!winner && updatesNew === 0) return null;

  const dismiss = () => {
    if (!winner) return;
    recordBannerAction(winner.eventKey, "dismissed");
    setBannerSurfaceKey(null);
    void evaluate();
  };
  const snooze = () => {
    if (!winner) return;
    recordBannerAction(winner.eventKey, "snoozed",
      Date.now() + bannerSnoozeMs(winner.kind));
    setBannerSurfaceKey(null);
    void evaluate();
  };

  return (
    <div className="home-banner-wrap">
      {winner && (
        <div className={`home-banner kind-${winner.kind}`} role="status">
          <span className="home-banner-dot" aria-hidden="true" />
          <p>{winner.text}</p>
          <div className="home-banner-actions">
            {winner.actionLabel && winner.actionHref && (
              <Link className="btn btn-primary" href={winner.actionHref}>
                {winner.actionLabel}
              </Link>
            )}
            <button type="button" className="link-button" onClick={snooze}>
              ذكّرني لاحقا
            </button>
          </div>
          <button type="button" className="home-banner-close"
            aria-label="إغلاق" onClick={dismiss}>×</button>
        </div>
      )}
      {authStatus === "authenticated" && updatesNew > 0 && (
        <Link className="updates-row" href="/updates">
          <span><b>تحديثاتك</b><small>كل ما تغيّر على مساهماتك وطلباتك</small></span>
          <span className="updates-new">{updatesNew} جديد ›</span>
        </Link>
      )}
    </div>
  );
}
