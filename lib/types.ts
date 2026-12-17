export interface WaselCase {
  id: string;
  title: string;
  description: string;
  targetAmount: number;
  collectedAmount: number;
  pledgedAmount: number;
  remainingToPledge: number;
  status: string;
  // قيم CaseItemType في الباك إند
  caseType: "Monetary" | "PhysicalItem" | "DebtType" | "HospitalityType" | string;
  createdAt: string;
  attachmentUrls: string[];
  defaultImageUrl: string | null;
  donorsCount: number;
  isUrgent: boolean;
  isAwaitingConfirmation: boolean;
  village?: string | null;
  governorate?: string | null;
  // حقول صاحب الحالة: التواصل والعنوان بيوصلوا للمالك والمختصين بس،
  // وnull لأي حد تاني. سبب الرفض وبانتظار الهوية لصاحبها.
  rejectionReason?: string | null;
  isAwaitingIdentity?: boolean;
  isPublished?: boolean;
  beneficiaryContact?: string | null;
  beneficiaryAddress?: string | null;
  createdBy?: string;
  extraDetails?: Record<string, string>;
  items?: {
    name: string; description?: string; type?: string;
    targetAmount?: number; pledgedAmount?: number; fulfilledAmount?: number; status?: string;
  }[];
}
export interface TransferMethod {
  id: string; kind: string; number: string;
  recipientName: string | null; noteInstruction: string | null; isEnabled: boolean;
}
export interface PublicSettings {
  supportWhatsAppNumber: string; supportWhatsAppDisplay: string;
  villageName: string; committeeName: string;
}
export interface VillageStats { totalDeliveredItems: number; totalClosedCases: number; totalDonationAmount: number; }

// DonationQueueStatusDto — الرد بييجي مباشرة من غير غلاف Result
export interface DonationQueueStatus {
  caseId: string;
  queueRequired: boolean;
  controlsLocked: boolean;
  state: "open" | "active" | "waiting" | "expired" | "left" | "completed" | "awaiting_confirmation" | "case_completed" | string;
  queueEntryId: string | null;
  position: number | null;
  peopleAhead: number;
  isActive: boolean;
  expiresAtUtc: string | null;
  turnSecondsRemaining: number;
  targetAmount: number;
  remainingAmount: number;
  queueLength: number;
  hasActiveDonor: boolean;
  activeExpiresAtUtc: string | null;
  isAwaitingConfirmation: boolean;
  isCompleted: boolean;
  suggestedCaseId: string | null;
  suggestedCaseTitle: string | null;
  canRegisterAlreadyPaid: boolean;
  message: string;
  temporaryPaymentNotice: string;
}

// قيم DonationPurpose في الباك إند (مفيش SadaqaJariya)
export const PURPOSE_LABEL: Record<string, string> = {
  Sadaqa: "صدقة",
  ZakatMal: "زكاة مال",
  ZakatFitr: "زكاة فطر",
  Feeding: "إطعام",
  KaffaratYameen: "كفارة يمين",
  PlatformOperations: "تشغيل المنصة",
};
export const CASE_TYPE_LABEL: Record<string, string> = {
  Monetary: "مساعدة مالية",
  PhysicalItem: "تبرع عيني",
  DebtType: "غارمات",
  HospitalityType: "حالة طبية",
};
// قيم DonationStatus في الباك إند
export const DONATION_STATUS_LABEL: Record<string, string> = {
  Pending: "الحكيم بيراجع الإيصال",
  Verified: "اتأكد، والتسليم بيتم",
  Delivered: "وصل واتوثق",
  Rejected: "اترفض، كلمنا واتساب بالكود",
  Cancelled: "اتلغى",
};

// قيم CaseStatus في الباك إند، بصياغة صاحب الطلب
export const CASE_STATUS_LABEL: Record<string, string> = {
  Pending: "قيد المراجعة",
  NeedsResearch: "قيد البحث الميداني",
  Researched: "اتبحثت وبانتظار الاعتماد",
  UnableToResearch: "تعذّر البحث الميداني",
  Published: "منشورة",
  Fulfilled: "مكتملة",
  Rejected: "مرفوضة",
};
export const CASE_TYPE_SHORT_LABEL: Record<string, string> = {
  Monetary: "مالية",
  PhysicalItem: "عينية",
  DebtType: "غارمين",
  HospitalityType: "طبية",
};
