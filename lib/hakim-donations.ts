"use client";
import { apiFetch } from "./client";
import { fetchReviewNewCount } from "./hakim";

// تبرعات الحكيم (الدفعة 7): معلّقة وتعهدات وصفحة تبرعات وفائض
// وتقرير صناديق. البيانات بتتجاب من المتصفح بتوكن الحكيم حصرًا،
// والفشل بيتفحص بـisSuccess مش حالة HTTP لوحدها، ورد /admin
// من غير غلاف Result أصلًا.

export interface PendingDonation {
  id: string;
  donorId?: string | null;
  donorName: string;
  isGuestDonation?: boolean;
  referenceCode?: string | null;
  isAnonymous?: boolean;
  amount: number;
  purpose: string;
  caseId?: string | null;
  caseTitle?: string | null;
  receiptUrl?: string | null;
  receiptContentType?: string | null;
  createdAt: string;
  confirmDeadline?: string | null;
  hoursLeftToConfirm?: number;
  isExpired?: boolean;
  extendedAt?: string | null;
  transferMethodKind?: string | null;
  transferMethodNumber?: string | null;
  transferMethodRecipientName?: string | null;
  isSurplus?: boolean;
  surplusIntendedCaseTitle?: string | null;
  surplusReason?: string | null;
  paymentCode?: string | null;
  surplusResolution?: string | null;
  needsDonorChoice?: boolean;
  // تعليق عملية الدفع (قرار 5): الحالة بتفضل Pending والمبلغ محجوز
  isSuspended?: boolean;
  suspensionReason?: string | null;
  suspendedAtUtc?: string | null;
  completionDeadlineUtc?: string | null;
  isSuspensionOverdue?: boolean;
  attachmentsCompletedAtUtc?: string | null;
  // طلب دفع معلّق صاحبه حذف حسابه (قرار 18): الحكيم يحسمه بنفسه
  needsHakimSettlement?: boolean;
  donorDeletedAtUtc?: string | null;
}

export interface PendingPledge {
  id: string;
  caseId: string;
  caseItemId: string;
  caseTitle: string;
  itemName: string;
  quantity: number;
  condition?: string;
  evidencePhotoUrl?: string | null;
  donorName: string;
  isAnonymous?: boolean;
  itemTargetAmount?: number;
  itemPledgedAmount?: number;
  itemRemainingAmount?: number;
  createdAt: string;
  // مهمل في الباك إند ودايمًا 0: مفيش إلغاء تلقائي للتعهد العيني
  hoursLeftBeforeAutoCancel?: number;
}

// كل التعهدات عند الحكيم (قرار محمود 2026-12-19): الإدارة تعرض
// الكل بحالة كل تعهد زي صفحة التبرعات، والمنتظر بس مكانه المراجعة.
// العقد: GET /api/donations/admin-pledges?status= اختياري، الأحدث أولًا.
export interface AdminPledge {
  id: string;
  referenceCode?: string | null;
  caseId: string;
  caseItemId: string;
  caseTitle: string;
  itemName: string;
  quantity: number;
  condition?: string | null;
  evidencePhotoUrl?: string | null;
  donorId?: string | null;
  donorName: string;
  isAnonymous?: boolean;
  status: string; // Pending/Verified/Delivered/Rejected/Cancelled
  rejectionReason?: string | null;
  proofPhotoUrl?: string | null;
  proofSubmittedAt?: string | null;
  proofDeadline?: string | null;
  createdAt: string;
}

export interface AdminDonation {
  id: string;
  amount: number;
  purpose: string;
  status: string;
  caseId?: string | null;
  caseTitle?: string | null;
  donorName: string;
  isAnonymous?: boolean;
  isGuest?: boolean;
  referenceCode?: string | null;
  receiptUrl?: string | null;
  receiptContentType?: string | null;
  createdAt: string;
  expiresAt?: string | null;
  rejectReason?: string | null;
  transferMethodKind?: string | null;
  transferMethodNumber?: string | null;
  transferMethodRecipientName?: string | null;
  isSurplus?: boolean;
  surplusIntendedCaseTitle?: string | null;
  surplusReason?: string | null;
  paymentCode?: string | null;
  surplusResolution?: string | null;
  needsDonorChoice?: boolean;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  suspendedAtUtc?: string | null;
  completionDeadlineUtc?: string | null;
  isSuspensionOverdue?: boolean;
  attachmentsCompletedAtUtc?: string | null;
  needsHakimSettlement?: boolean;
  donorDeletedAtUtc?: string | null;
}

export interface PurposeSummary {
  purpose: string;
  pendingCount: number;
  pendingTotal: number;
  verifiedCount: number;
  verifiedTotal: number;
}

export interface AdminDonationsPage {
  items: AdminDonation[];
  page: number;
  pageSize: number;
  totalCount: number;
  summary: {
    pendingCount: number;
    pendingTotal: number;
    verifiedTotal: number;
    byPurpose: PurposeSummary[];
  };
}

export interface FundsReport {
  wallets: { category: string; balance: number; totalIn: number; totalOut: number }[];
  totalBalance: number;
  donationsByPurpose: {
    purpose: string; count: number; total: number;
    pendingCount: number; pendingTotal?: number;
  }[];
}

export const TRANSFER_KIND_LABEL: Record<string, string> = {
  InstaPay: "إنستاباي", VodafoneCash: "فودافون كاش",
};

export const WALLET_LABEL: Record<string, string> = {
  ZakatFund: "صندوق الزكاة",
  SadaqaFund: "صندوق الصدقات",
  CasesFund: "صندوق الحالات",
  OperationsFund: "صندوق تشغيل المنصة",
  GeneralFund: "الصندوق العام",
  EmergencyFund: "صندوق الطوارئ",
};

async function getList<T>(path: string): Promise<T[]> {
  const res = await apiFetch(path);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !Array.isArray(body?.data))
    throw new Error("load-failed");
  return body.data as T[];
}

// المعلّقة أقدم أولًا من الباك إند، والفائض جواها وبيتفصل في الواجهة.
export const fetchPendingDonations = () =>
  getList<PendingDonation>("/api/donations/pending");
export const fetchPendingPledges = () =>
  getList<PendingPledge>("/api/donations/pending-pledges");

// كل التعهدات الأحدث أولًا، وفلتر حالة اختياري من الباك إند نفسه.
// الرد ممكن ييجي مغلّف Result زي المعلّقة أو قائمة مباشرة، فبنقبل
// الشكلين ونفشل بصوت عالٍ لو مفيش قائمة أصلًا.
export async function fetchAdminPledges(
  status?: string): Promise<AdminPledge[]> {
  const q = status ? `?status=${encodeURIComponent(status)}` : "";
  const res = await apiFetch(`/api/donations/admin-pledges${q}`);
  const body = await res.json().catch(() => ({}));
  const list = Array.isArray(body) ? body
    : Array.isArray(body?.data) ? body.data
    : Array.isArray(body?.items) ? body.items : null;
  if (!res.ok || body?.isSuccess === false || !list)
    throw new Error("load-failed");
  return list as AdminPledge[];
}

export async function fetchAdminDonations(params: {
  status?: string; purpose?: string; generalOnly?: boolean;
  search?: string; page?: number; pageSize?: number;
}): Promise<AdminDonationsPage> {
  const q = new URLSearchParams();
  if (params.status) q.set("status", params.status);
  if (params.purpose) q.set("purpose", params.purpose);
  if (params.generalOnly) q.set("generalOnly", "true");
  if (params.search?.trim()) q.set("search", params.search.trim());
  q.set("page", String(params.page ?? 1));
  q.set("pageSize", String(params.pageSize ?? 20));
  const res = await apiFetch(`/api/donations/admin?${q}`);
  const body = await res.json().catch(() => ({}));
  // الرد من غير غلاف: { items, page, pageSize, totalCount, summary }
  if (!res.ok || !Array.isArray(body?.items)) throw new Error("load-failed");
  return body as AdminDonationsPage;
}

export async function fetchFundsReport(): Promise<FundsReport> {
  const res = await apiFetch("/api/donations/funds-report");
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.isSuccess === false || !body?.data)
    throw new Error("load-failed");
  return body.data as FundsReport;
}

export interface HakimQueueCounts {
  newCases: number | null;
  pendingDonations: number | null;
  pendingPledges: number | null;
}

export async function fetchHakimQueueCounts(): Promise<HakimQueueCounts> {
  const [newCases, donations, pledges] = await Promise.allSettled([
    fetchReviewNewCount(), fetchPendingDonations(), fetchPendingPledges(),
  ]);
  return {
    newCases: newCases.status === "fulfilled" ? newCases.value : null,
    pendingDonations: donations.status === "fulfilled"
      ? donations.value.filter((d) => !d.isSurplus).length : null,
    pendingPledges: pledges.status === "fulfilled" ? pledges.value.length : null,
  };
}

// شارة «المراجعة» تجمع الحالات الجديدة والتبرعات والتعهدات المعلقة
// زي التطبيق (قرار محمود في الدفعة 7).
export async function fetchHakimBadgeCount(): Promise<number | null> {
  const c = await fetchHakimQueueCounts();
  if (c.newCases == null && c.pendingDonations == null
      && c.pendingPledges == null) return null;
  return (c.newCases ?? 0) + (c.pendingDonations ?? 0)
    + (c.pendingPledges ?? 0);
}
