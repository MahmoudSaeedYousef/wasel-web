// منطق الدفعة 4 النقي: أحداث SignalR، التنبيه الفوري، قرار بانر
// الرئيسية، وبناء «تحديثاتك». منقول من منطق الموبايل
// (home_banner_decision.dart وpersonal_updates.dart) عشان السطحين
// يتكلموا عن نفس الحدث بنفس المفتاح، وقابل للفحص في السموك.

export interface CaseEvent {
  eventType: string;
  caseId: string | null;
  occurredAt: string;
  version: number;
  data: Record<string, unknown>;
}

export function parseCaseEvent(raw: unknown): CaseEvent | null {
  const e = raw as Partial<CaseEvent> | null;
  if (!e || typeof e.eventType !== "string" || !e.eventType) return null;
  return {
    eventType: e.eventType,
    caseId: typeof e.caseId === "string" ? e.caseId : null,
    occurredAt: typeof e.occurredAt === "string" ? e.occurredAt : "",
    version: typeof e.version === "number" ? e.version : 1,
    data: e.data && typeof e.data === "object"
      ? (e.data as Record<string, unknown>) : {},
  };
}

const str = (v: unknown): string | null =>
  typeof v === "string" && v ? v : null;
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

// أحداث التبرع والتعهد بتوصل بنسختين لمن ينتمي للمجموعتين:
// خاصة الأول (فيها الاسم/المعرّف) ثم منقّاة. أول نسخة تكسب
// والتانية بتتلغي، فلا تنبيه مكرر ولا تحديث مزدوج.
// القمع على نفس الحدث بنفس الرقم بس: حدث بلا رقم يميّزه
// (زي ErrorLogCreated) مفتاحه null وما يتقمعش أصلًا، عشان
// حدثين حقيقيين ورا بعض ما يبتلعش التاني في نافذة الـ15 ثانية.
export function eventDedupeKey(e: CaseEvent): string | null {
  const d = e.data;
  const id = str(d.donationId) ?? str(d.pledgeId) ?? str(d.notificationId)
    ?? str(d.itemId) ?? str(d.attachmentId) ?? str(d.reportId)
    ?? str(d.feedbackId) ?? str(d.requestId) ?? str(d.userId)
    ?? str(d.errorLogId) ?? str(d.surplusId) ?? str(d.noteId)
    ?? str(d.eventKey) ?? str(d.id) ?? str(d.key)
    ?? str(d.channel) ?? e.caseId ?? str(d.caseId);
  if (!id) return null;
  const change = str(d.change);
  return `${e.eventType}:${e.caseId ?? ""}:${id}${change ? `:${change}` : ""}`;
}

// أحداث إشارة واحدة النشر (مش نسخة خاصة ومنقّاة): تكرارها
// الحقيقي لازم يعدي، فمفيش قمع 15 ثانية عليها.
export const NO_DEDUPE_EVENTS = new Set([
  "VillageStatsUpdated", "DonationQueueChanged",
  "CaseChanged", "CaseNoteAdded", "TransferMethodsChanged",
  "AppReleaseChanged", "AppSettingChanged",
  "NotificationReadChanged", "NotificationPreferencesChanged",
  "PointsUpdated", "AccountSecurityChanged",
  "CaseNeedReportCreated", "CaseNeedReportStatusChanged",
  "FeedbackMessageCreated", "FeedbackMessageStatusChanged",
  "RegistrationRequestCreated", "RegistrationRequestReviewed",
  "PasswordResetRequestCreated", "PasswordResetRequestReviewed",
  "SurplusRedirected", "SurplusRefundRequested", "SurplusRefunded",
]);

// AppSettingChanged بييجي بالمفتاح بس (باك إند #87): المفاتيح
// العامة بتوصل للعامة، والداخلية للحكيم. من غير مفاتيح = أي مفتاح.
export function isAppSettingChanged(e: CaseEvent, ...keys: string[]): boolean {
  if (e.eventType !== "AppSettingChanged") return false;
  return keys.length === 0 || keys.includes(String(e.data.key ?? ""));
}

// تغيير مرفقات بس من CaseChanged: عضوية القوائم ما اتغيرتش،
// وكارت الحالة نفسه بيجدد صورته من حدثه الخاص.
export function isAttachmentOnlyCaseChange(e: CaseEvent): boolean {
  return e.eventType.startsWith("CaseAttachment")
    || e.eventType === "CaseDefaultImageChanged"
    || (e.eventType === "CaseChanged"
      && (e.data.change === "Attachments"
        || e.data.change === "AttachmentKind"));
}

// حدث محلي مصطنع بيتبعت للمشتركين بعد إعادة اتصال SignalR
// وانضمام المجموعات من جديد: اللي فات أثناء الانقطاع ما بيتلعبش،
// فكل سطح يعيد الجلب بصمت مرة واحدة. مش حدث باك إند.
export const RECONNECTED_EVENT = "RealtimeReconnected";

export const CASE_REFRESH_EVENTS = new Set([
  "DonationPendingCreated", "DonationVerified", "DonationRejected",
  "PledgeCreated", "PledgeAccepted", "PledgeRejected", "PledgeCancelled",
  "DeliveryConfirmed", "CaseFulfilled", "CaseAwaitingConfirmation",
  // حسم الفائض: التحويل بيحرّك أرقام الحالة المستقبلة (ومعه
  // DonationPendingCreated)، والاسترداد بيقفل العملية عند الحكيم
  // وصاحبها — الكروت وحملة الأسبوع يعيدوا الجلب زي الموبايل.
  "SurplusRedirected", "SurplusRefundRequested", "SurplusRefunded",
  "CasePublished", "CaseUpdated", "CaseStatusChanged",
  "CaseDefaultImageChanged", "CaseAttachmentAdded",
  "CaseAttachmentRemoved", "CaseAttachmentsReordered",
  "DonationQueueChanged", "CaseCreated", "CaseResearchRequested",
  "CaseReportSubmitted",
  // إشارة الحالة العامة (باك إند #87): تفاصيل/نشر/حجب/استعجال/
  // مرفقات/حذف/حالة، للعامة لو ظاهرة وللحكيم والباحث دايمًا.
  "CaseChanged",
]);

// أحداث مرحلة الحالة لأسطح الحكيم والباحث وعدّاداتهم.
export const CASE_STAGE_EVENTS = new Set([
  "CaseCreated", "CaseStatusChanged", "CaseResearchRequested",
  "CaseReportSubmitted", "CasePublished", "CaseUpdated",
  "CaseFulfilled", "CaseAwaitingConfirmation", "CaseChanged",
]);

// أحداث الحساب والهوية: صاحبها والحكيم يعيدوا جلب البروفايل/القوائم.
export const ACCOUNT_EVENTS = new Set([
  "IdentitySubmitted", "IdentityReviewed", "UserUpdated",
  // لصاحب الحساب (والحكيم في النقاط والتسجيل): نقاط، أمان،
  // وحسم طلب التسجيل/استرداد كلمة السر (باك إند #87).
  "PointsUpdated", "AccountSecurityChanged",
  "RegistrationRequestReviewed", "PasswordResetRequestReviewed",
]);

export const TRACKING_EVENTS = new Set([
  "DonationPendingCreated", "DonationVerified", "DonationRejected",
  "FundDonationCreated", "PledgeAccepted", "PledgeRejected",
  "PledgeCancelled", "DeliveryConfirmed",
  // تعليق لاستكمال المرفقات وإعادة الرفع وما يتبعهما (باك إند #84):
  // إشارة بس، والحقيقة بتتجاب من REST بعدها.
  "DonationSuspended", "DonationReceiptUploaded",
  "DonationDeadlineExtended", "DonationSuspensionReturned",
  "PledgeProofSubmitted",
  // حسم الفائض (باك إند #87): للحكيم وصاحبه ومتابع الكود.
  "SurplusRedirected", "SurplusRefundRequested", "SurplusRefunded",
]);

// قائمة مشتركة لأسطح التبرعات والتعهدات (مراجعة الحكيم وعدّاداتها
// و«أثري»): أي حدث منها يعيد الجلب بصمت من REST.
export const DONATION_PLEDGE_EVENTS = new Set([
  "DonationPendingCreated", "DonationVerified", "DonationRejected",
  "DonationSuspended", "DonationReceiptUploaded",
  "DonationDeadlineExtended", "DonationSuspensionReturned",
  "PledgeCreated", "PledgeAccepted", "PledgeRejected",
  "PledgeCancelled", "PledgeProofSubmitted", "DeliveryConfirmed",
  "FundDonationCreated",
  "SurplusRedirected", "SurplusRefundRequested", "SurplusRefunded",
]);

// أحداث إدارة الحكيم (باك إند #87 بالأسماء النهائية): بلّغ عن
// حالة، شكاوى، طلبات تسجيل واسترداد كلمة سر، إعدادات وقنوات دفع.
export const ADMIN_INBOX_EVENTS = new Set([
  "CaseNeedReportCreated", "CaseNeedReportStatusChanged",
  "FeedbackMessageCreated", "FeedbackMessageStatusChanged",
  "RegistrationRequestCreated", "RegistrationRequestReviewed",
  "PasswordResetRequestCreated", "PasswordResetRequestReviewed",
  "AppSettingChanged", "TransferMethodsChanged",
]);

// إشارات عامة بتوصل للزائر كمان: إعدادات عامة بالمفتاح، قنوات
// دفع بحدث مستقل، ونشر/إيقاف إصدار التطبيق (باك إند #87).
export const PUBLIC_SETTINGS_EVENTS = new Set([
  "AppSettingChanged", "TransferMethodsChanged", "AppReleaseChanged",
]);

export interface LiveToast {
  id: string;
  icon: string;
  title: string;
  body: string;
  href: string | null;
  // مفتاح سطح البانر لنفس الحدث لو له مرشح، لقمع التكرار
  surfaceKey: string | null;
  hakimQueue?: boolean;
}

export interface ToastContext {
  isHakim: boolean;
  // عنوان الحالة المعروف محليًا لو الحدث ما جابش عنوان
  knownCaseTitle?: string | null;
}

// التنبيه الفوري داخل الموقع. اسم المتبرع المجهول ما يظهرش أبدًا:
// الباك إند بيبعت الاسم البديل في النسخة العامة، وإحنا ما بنعرضش
// donorName أصلًا في التنبيهات العامة.
export function toastForEvent(
  e: CaseEvent, ctx: ToastContext, egp: (n: number) => string,
): LiveToast | null {
  const d = e.data;
  const title = str(d.title) ?? ctx.knownCaseTitle ?? null;
  const caseHref = e.caseId ? `/cases/${e.caseId}` : null;
  const id = eventDedupeKey(e) ?? `${e.eventType}:${e.caseId ?? ""}`;
  const mine = !!str(d.donorId); // النسخة الخاصة: أنا المتبرع أو الحكيم

  switch (e.eventType) {
    case "CasePublished":
      return { id, icon: "📣", title: "حالة جديدة بانتظار مساهمتك",
        body: title ?? "اتنشرت حالة جديدة في القرية",
        href: caseHref, surfaceKey: null };
    case "CaseFulfilled":
      return { id, icon: "🎉",
        title: title ? `حالة «${title}» اكتملت` : "حالة اكتملت",
        body: "شكرا لكل من شارك", href: caseHref, surfaceKey: null };
    case "DonationVerified": {
      if (ctx.isHakim && mine) return null; // الحكيم هو اللي أكّد
      if (!mine) return null; // نسخة عامة: الأرقام تتحدث من غير تنبيه
      const amount = num(d.amount);
      return { id, icon: "💚", title: "تبرعك وصل، شكرا",
        body: [amount ? egp(amount) : null,
          title ? `لحالة ${title}` : null].filter(Boolean).join(" "),
        href: caseHref,
        surfaceKey: str(d.donationId) ? `result:${d.donationId}` : null };
    }
    case "DonationRejected": {
      if (!mine || ctx.isHakim) return null;
      return { id, icon: "🔔", title: "تبرعك ما اتقبلش",
        body: str(d.reason) ?? "كلمنا واتساب بالكود وهنساعدك",
        href: "/track", surfaceKey: null };
    }
    case "DonationSuspended": {
      // النسخة الخاصة بس: المتبرع نفسه يعرف إن طلبه معلّق والمبلغ
      // محجوز، والحكيم هو اللي علّق فما يتنبهش بفعله.
      if (!mine || ctx.isHakim) return null;
      return { id, icon: "📎", title: "تبرعك معلّق لاستكمال المرفقات",
        body: str(d.reason)
          ?? "ارفع المرفق الناقص من أثري، والمبلغ يفضل محجوز لحد ما تكمله.",
        href: str(d.donationId) ? `/my?donation=${d.donationId}` : "/my",
        surfaceKey: str(d.donationId) ? `suspended:${d.donationId}` : null };
    }
    case "DonationReceiptUploaded": {
      // إعادة رفع بعد تعليق: الطلب رجع للحكيم يراجعه.
      if (!ctx.isHakim) return null;
      const amount = num(d.amount);
      return { id, icon: "📎",
        title: "مرفق جديد بانتظار مراجعتك",
        body: [amount ? egp(amount) : null,
          title ? `لحالة ${title}` : null].filter(Boolean).join(" ")
          || "المتبرع رفع المرفق الناقص ورجع الطلب لمراجعتك",
        href: "/hakim/donations?tab=pending", surfaceKey: null, hakimQueue: true };
    }
    case "DonationPendingCreated": {
      if (!ctx.isHakim) return null;
      // تبرع الصندوق بييجي معاه FundDonationCreated بتنبيهه الخاص،
      // فالعام من غير حالة ما يعملش تنبيه تاني مكرر.
      if (!e.caseId) return null;
      const amount = num(d.amount);
      return { id, icon: "🎁",
        title: "تبرع جديد بانتظار مراجعتك",
        body: [amount ? egp(amount) : null,
          title ? `لحالة ${title}` : null].filter(Boolean).join(" ")
          || "تبرع مالي جديد مستني تأكيدك",
        href: "/hakim/donations?tab=pending", surfaceKey: null, hakimQueue: true };
    }
    case "PledgeCreated": {
      if (!ctx.isHakim) return null;
      const item = str(d.itemName);
      const qty = num(d.quantity);
      return { id, icon: "🎁", title: "تعهد عيني جديد بانتظار مراجعتك",
        body: [item, qty ? `× ${qty}` : null].filter(Boolean).join(" ")
          || "تعهد جديد مستني موافقتك",
        href: "/hakim/donations?tab=pledges&status=Pending", surfaceKey: null, hakimQueue: true };
    }
    case "PledgeAccepted": {
      if (!mine || ctx.isHakim) return null;
      return { id, icon: "✅", title: "قُبل تعهدك",
        body: "سلّم وارفع صورة الإثبات خلال ٤٨ ساعة، وهنفكرك قبل ما تخلص. ولو اتأخرت الإثبات بيتقبل.",
        href: "/my", surfaceKey: str(d.pledgeId) ? `proof:${d.pledgeId}` : null };
    }
    case "PledgeRejected": {
      if (!mine || ctx.isHakim) return null;
      return { id, icon: "🔔", title: "تعهدك رجع",
        body: str(d.reason) ?? "شوف السبب في أثري",
        href: "/my",
        surfaceKey: str(d.pledgeId) ? `returned:${d.pledgeId}` : null };
    }
    case "PledgeCancelled": {
      if (!ctx.isHakim) return null;
      return { id, icon: "🔔", title: "تعهد اتلغى",
        body: str(d.itemName) ?? "اتلغى تعهد عيني قبل مراجعتك",
        href: "/notifications", surfaceKey: null, hakimQueue: true };
    }
    case "DeliveryConfirmed": {
      if (!mine || ctx.isHakim) return null;
      return { id, icon: "💚", title: "تم التسليم",
        body: title ? `وصلت مساهمتك في حالة «${title}»` : "وصلت مساهمتك وتم تأكيد التسليم",
        href: "/my", surfaceKey: null };
    }
    // صندوق الإدارة: تنبيه فوري للحكيم زي باقي أحداث المراجعة،
    // بيفتح القائمة اللي فيها الشغل نفسه. من غير أي بيانات حساسة
    // في النص: لا اسم ولا رقم ولا نص بلاغ أو شكوى.
    case "FundDonationCreated": {
      if (!ctx.isHakim) return null;
      const amount = num(d.amount);
      return { id, icon: "🎁", title: "تبرع صندوق جديد بانتظار مراجعتك",
        body: amount ? egp(amount) : "تبرع عام جديد مستني تأكيدك",
        href: "/hakim/donations?tab=pending", surfaceKey: null,
        hakimQueue: true };
    }
    case "CaseNeedReportCreated":
      if (!ctx.isHakim) return null;
      return { id, icon: "📣", title: "بلاغ حالة جديد",
        body: "أسرة اتبلّغ عنها وبانتظار تواصلك",
        href: "/hakim/admin/case-reports", surfaceKey: null };
    case "FeedbackMessageCreated":
      if (!ctx.isHakim) return null;
      return { id, icon: "✉️", title: "شكوى أو اقتراح جديد",
        body: "رسالة جديدة وصلت للإدارة",
        href: "/hakim/admin/feedback", surfaceKey: null };
    case "RegistrationRequestCreated":
      if (!ctx.isHakim) return null;
      return { id, icon: "📝", title: "طلب تسجيل جديد",
        body: "حساب جديد بانتظار موافقتك",
        href: "/hakim/admin/registration-requests", surfaceKey: null };
    case "PasswordResetRequestCreated":
      if (!ctx.isHakim) return null;
      return { id, icon: "🔑", title: "طلب استرداد كلمة سر جديد",
        body: "موافقتك بتطلع رابط تعيين جديد لصاحبه",
        href: "/hakim/admin/password-reset-requests", surfaceKey: null };
    case "DonationQueueTurnStarted":
      return { id, icon: "⏰", title: "دورك دلوقتي",
        body: str(d.message) ?? "عندك ٣ دقائق تكمل الدفع فيهم.",
        href: caseHref, surfaceKey: null };
    default:
      return null;
  }
}

// ── بانر الرئيسية الذكي ──────────────────────────────────────────
// ترتيب النوع هو ترتيب الأولوية نفسه: الإجراء المطلوب من المستخدم
// الأول (استكمال إيصال معلّق، رفع إثبات، تعهد راجع)، وبعده اللي
// مستني غيره (تعهد عند الحكيم)، ثم النتيجة والمراجعة والتعريف
// وأقرب حالة.
export type BannerKind =
  | "suspendedDonation" | "urgentProof" | "urgentReturned"
  | "urgentConfirm" | "newResult" | "inReview" | "intro" | "noHistory";

export const BANNER_PRIORITY: Record<BannerKind, number> = {
  suspendedDonation: 0, urgentProof: 1, urgentReturned: 2,
  urgentConfirm: 3, newResult: 4, inReview: 5, intro: 6, noHistory: 7,
};

export function bannerSnoozeMs(kind: BannerKind): number {
  const hour = 3600_000;
  if (kind === "suspendedDonation" || kind === "urgentConfirm"
      || kind === "urgentProof") return 2 * hour;
  if (kind === "urgentReturned" || kind === "newResult") return 12 * hour;
  return 24 * hour;
}

export interface BannerCandidate {
  kind: BannerKind;
  eventKey: string;
  seenKey: string | null;
  sortValue: number;
  text: string;
  actionLabel: string | null;
  actionHref: string | null;
}

export interface BannerState {
  seen: Set<string>;
  dismissed: Set<string>;
  snoozedUntil: Map<string, number>;
}

export function resolveBanner(
  candidates: BannerCandidate[],
  state: BannerState,
  suppressedKeys: Set<string>,
  sessionKeepKeys: Set<string>,
  now: number,
): BannerCandidate | null {
  const eligible = candidates.filter((c) => {
    if (state.dismissed.has(c.eventKey)) return false;
    if (suppressedKeys.has(c.eventKey)) return false;
    const snoozed = state.snoozedUntil.get(c.eventKey);
    if (snoozed !== undefined && snoozed > now) return false;
    if (c.seenKey && state.seen.has(c.seenKey)
        && !sessionKeepKeys.has(c.eventKey)) return false;
    return true;
  }).sort((a, b) =>
    BANNER_PRIORITY[a.kind] - BANNER_PRIORITY[b.kind]
    || a.sortValue - b.sortValue
    || a.eventKey.localeCompare(b.eventKey));
  const keys = new Set<string>();
  for (const c of eligible) {
    if (keys.has(c.eventKey)) continue;
    keys.add(c.eventKey);
    return c;
  }
  return null;
}

// ── تحديثاتك ─────────────────────────────────────────────────────
export interface PersonalUpdate {
  id: string;
  kind: "suspendedDonation" | "pledgeConfirm" | "pledgeProof"
    | "pledgeReturned" | "newResult" | "inReview" | "archived";
  date: string;
  unread: boolean;
  text: string;
  detail: string | null;
  actionLabel: string | null;
  actionHref: string | null;
}

export interface PledgeLike {
  id: string; caseId: string; caseTitle: string;
  itemName?: string; quantity?: number; amount?: number | null;
  status: string; createdAt: string;
  confirmDeadline?: string | null; hoursLeftToConfirm?: number | null;
  rejectionReason?: string | null; requiresProof?: boolean;
  proofDeadline?: string | null;
}
export interface HistoryLike {
  id: string; status: string; date?: string; createdAt?: string;
  caseTitle?: string | null; caseId?: string | null;
  amount?: number | null; itemName?: string | null;
  // حقول التعليق لاستكمال المرفقات من نفس سجل «أثري»
  // (/api/donations/my-history)، من غير endpoint أو باك إند جديد.
  type?: string | null; isSuspended?: boolean;
  suspensionReason?: string | null; suspendedAtUtc?: string | null;
  completionDeadlineUtc?: string | null; isSuspensionOverdue?: boolean;
}
export interface MyCaseLike {
  id: string; title: string; status: string; createdAt: string;
  lastUpdatedAt?: string | null; closedAt?: string | null;
}

const IN_REVIEW = new Set(["pending", "needsresearch", "researched"]);
export const inReviewKey = (caseId: string, status: string) =>
  `request:${caseId}:${status.trim().toLowerCase()}`;

export function buildPersonalUpdates(
  pledges: PledgeLike[], history: HistoryLike[], myCases: MyCaseLike[],
  seen: Set<string>, egp: (n: number) => string,
): PersonalUpdate[] {
  const items: PersonalUpdate[] = [];
  for (const p of pledges) {
    const itemDetail = [p.itemName, p.quantity ? `× ${p.quantity}` : null]
      .filter(Boolean).join(" ") || null;
    if (p.status === "Pending" && p.confirmDeadline) {
      const id = `pledge:${p.id}`;
      items.push({ id, kind: "pledgeConfirm", date: p.confirmDeadline,
        unread: !seen.has(id),
        text: `تعهدك في حالة «${p.caseTitle}» بانتظار مراجعة الحكيم`,
        detail: itemDetail, actionLabel: "شوف التعهد", actionHref: "/my" });
    }
    if (p.status === "Verified" && p.requiresProof) {
      const id = `proof:${p.id}`;
      items.push({ id, kind: "pledgeProof",
        date: p.proofDeadline ?? p.createdAt, unread: !seen.has(id),
        text: `ارفع صورة الإثبات الخاصة بتعهدك في حالة «${p.caseTitle}»`,
        detail: itemDetail, actionLabel: "ارفع الإثبات", actionHref: "/my" });
    }
    const reason = (p.rejectionReason ?? "").trim();
    if (p.status === "Rejected" && reason) {
      const id = `returned:${p.id}`;
      items.push({ id, kind: "pledgeReturned", date: p.createdAt,
        unread: !seen.has(id),
        text: `تعهدك في حالة «${p.caseTitle}» رجع: ${reason}`,
        detail: itemDetail, actionLabel: "عرض الأثر", actionHref: "/my" });
    }
  }
  for (const d of history) {
    const status = d.status.trim().toLowerCase();
    const date = d.date ?? d.createdAt ?? "";
    if (status === "pending" && d.isSuspended && d.type !== "InKind") {
      // معلّق لاستكمال المرفقات: إجراء على المستخدم ومهلته ٧٢ ساعة،
      // فهو أول مرشح بانر، والأقرب لنهاية المهلة الأول.
      const id = `suspended:${d.id}`;
      const deadline = d.completionDeadlineUtc ?? null;
      const reason = (d.suspensionReason ?? "").trim();
      const where = d.caseTitle ? ` لحالة «${d.caseTitle}»` : "";
      const when = d.isSuspensionOverdue
        ? "عدت مهلة الإكمال (٧٢ ساعة) والطلب رجع للحكيم يحسمه، ومفيش رفض تلقائي."
        : deadline
          ? `كمّل المرفق قبل ${arabicDateSafe(deadline)} (٧٢ ساعة من التعليق).`
          : "كمّل المرفق الناقص عشان الطلب يرجع للحكيم.";
      items.push({ id, kind: "suspendedDonation",
        date: deadline ?? d.suspendedAtUtc ?? date,
        unread: !seen.has(id),
        text: `تبرعك${where} معلّق لاستكمال المرفقات والمبلغ محجوز.`
          + (reason ? ` الناقص: ${reason}.` : "") + ` ${when}`,
        detail: d.amount ? egp(d.amount) : null,
        actionLabel: "كمّل إرفاق الإيصال",
        actionHref: `/my?donation=${d.id}` });
    } else if (status === "delivered" || status === "verified") {
      const id = `result:${d.id}`;
      items.push({ id, kind: "newResult", date, unread: !seen.has(id),
        text: status === "delivered"
          ? `وصلت مساهمتك في حالة «${d.caseTitle ?? ""}»: تم التسليم`
          : `تم تأكيد تبرعك لحالة «${d.caseTitle ?? ""}»`,
        detail: d.amount ? egp(d.amount) : d.itemName ?? null,
        actionLabel: "عرض الأثر", actionHref: "/my" });
    } else if (status === "rejected" || status === "cancelled") {
      items.push({ id: `archive:${d.id}`, kind: "archived", date,
        unread: false,
        text: status === "rejected"
          ? `تبرعك لحالة «${d.caseTitle ?? ""}» ما اتقبلش`
          : `تبرعك لحالة «${d.caseTitle ?? ""}» اتلغى`,
        detail: d.amount ? egp(d.amount) : null,
        actionLabel: null, actionHref: null });
    }
  }
  for (const c of myCases) {
    const status = c.status.trim().toLowerCase();
    const date = c.lastUpdatedAt ?? c.createdAt;
    if (IN_REVIEW.has(status)) {
      const id = inReviewKey(c.id, status);
      const stage = status === "needsresearch"
        ? "تحتاج إلى بحث ميداني"
        : status === "researched" ? "اتبحثت وبانتظار الاعتماد" : "قيد المراجعة";
      items.push({ id, kind: "inReview", date, unread: !seen.has(id),
        text: `طلبك «${c.title}» في مرحلة ${stage} لدى فريق واصل`,
        detail: null, actionLabel: null, actionHref: null });
    } else if (status === "closed" || status === "rejected") {
      items.push({ id: `archive:${c.id}`, kind: "archived",
        date: c.closedAt ?? date, unread: false,
        text: status === "rejected"
          ? `طلبك «${c.title}» اترفض` : `طلبك «${c.title}» اتقفل`,
        detail: null, actionLabel: null, actionHref: null });
    }
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

export function bannerCandidatesFromUpdates(
  updates: PersonalUpdate[],
): BannerCandidate[] {
  const out: BannerCandidate[] = [];
  for (const u of updates) {
    if (u.kind === "suspendedDonation") {
      out.push({ kind: "suspendedDonation", eventKey: u.id, seenKey: null,
        sortValue: Date.parse(u.date) || Number.MAX_SAFE_INTEGER,
        text: u.text, actionLabel: u.actionLabel, actionHref: u.actionHref });
    } else if (u.kind === "pledgeConfirm") {
      const pledgeId = u.id.slice("pledge:".length);
      out.push({ kind: "urgentConfirm", eventKey: `confirm:${pledgeId}`,
        seenKey: null, sortValue: Date.parse(u.date) || 0,
        text: u.text, actionLabel: u.actionLabel, actionHref: u.actionHref });
    } else if (u.kind === "pledgeProof") {
      out.push({ kind: "urgentProof", eventKey: u.id, seenKey: null,
        sortValue: Date.parse(u.date) || 0, text: u.text,
        actionLabel: u.actionLabel, actionHref: u.actionHref });
    } else if (u.kind === "pledgeReturned") {
      out.push({ kind: "urgentReturned", eventKey: u.id, seenKey: u.id,
        sortValue: -(Date.parse(u.date) || 0), text: u.text,
        actionLabel: u.actionLabel, actionHref: u.actionHref });
    } else if (u.kind === "newResult") {
      out.push({ kind: "newResult", eventKey: u.id, seenKey: u.id,
        sortValue: -(Date.parse(u.date) || 0), text: u.text,
        actionLabel: u.actionLabel, actionHref: u.actionHref });
    } else if (u.kind === "inReview") {
      out.push({ kind: "inReview", eventKey: u.id, seenKey: u.id,
        sortValue: -(Date.parse(u.date) || 0), text: u.text,
        actionLabel: null, actionHref: null });
    }
  }
  return out;
}

// ── إشعارات ──────────────────────────────────────────────────────
export interface AppNotification {
  id: string; title: string; message: string; isRead: boolean;
  createdAt: string; caseId: string | null; type: string | null;
  eventKey: string | null; surfaceKey: string | null;
}

export function relativeArabicTime(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const mins = Math.max(0, Math.floor((now - t) / 60000));
  if (mins < 1) return "الآن";
  if (mins < 60) return `منذ ${mins} دقيقة`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "منذ 1 يوم";
  if (days < 30) return `منذ ${days} يوم`;
  return new Intl.DateTimeFormat("ar-EG",
    { day: "numeric", month: "long", year: "numeric" }).format(new Date(t));
}

export function notificationGroup(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "قبل ذلك";
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff <= 0) return "اليوم";
  if (diff === 1) return "أمس";
  return "قبل ذلك";
}

export function arabicDateSafe(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("ar-EG",
    { day: "numeric", month: "long", year: "numeric" }).format(d);
}
