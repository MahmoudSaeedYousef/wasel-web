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
  creatorName?: string;
  // تواريخ الحالة: الإنشاء والموعد والاكتمال في الرد العام،
  // والاعتماد/النشر وقائمة المساهمات في الرد الموثّق للمسجل بس.
  deadline?: string | null;
  fulfilledAt?: string | null;
  approvedAt?: string | null;
  donations?: CaseContribution[];
  // للحكيم بس: حالة هوية صاحب الحالة، وتقارير البحث، ولوحة الحجب
  creatorIdentityStatus?: string | null;
  hideName?: boolean;
  hideContact?: boolean;
  attachments?: CaseAttachment[];
  verificationReports?: ResearcherReport[];
  extraDetails?: Record<string, string>;
  items?: CaseItem[];
}

// مرفق حالة بتصنيفه: Display صورة عرض قد تظهر للزوار، Evidence
// مستند إثبات حساس للمختصين بس ولا غلاف أبدًا.
export interface CaseAttachment {
  id: string;
  url: string;
  fileName: string;
  contentType: string;
  uploadDate?: string;
  kind: "Display" | "Evidence" | string;
  isDefault?: boolean;
  hasOriginal?: boolean;
}

export interface ResearcherReport {
  id: string;
  caseId: string;
  researcherId: string;
  fieldNotes: string;
  isUrgent: boolean;
  createdAt: string;
  attachmentUrls?: string[];
}

// بند حالة عينية: الرد العام للزائر من غير معرّف، والرد الموثّق للمسجل
// فيه id البند وهو اللي التعهد بيتبعت بيه. pledgedAmount هي الكمية
// المحجوزة بعد قبول الحكيم بس، والتعهد المعلّق ما بيحجزش لحد القبول.
export interface CaseItem {
  id?: string;
  name: string;
  description?: string;
  type?: string;
  targetAmount?: number;
  pledgedAmount?: number;
  fulfilledAmount?: number;
  status?: string;
}

// MyPledgeDto من GET /api/donations/my-pledges
export interface MyPledge {
  id: string;
  caseId: string;
  caseItemId?: string | null;
  caseTitle: string;
  itemName?: string;
  quantity?: number;
  amount?: number | null;
  status: string;
  createdAt: string;
  confirmDeadline?: string | null;
  hoursLeftToConfirm?: number | null;
  rejectionReason?: string | null;
  requiresProof?: boolean;
  proofDeadline?: string | null;
  proofSubmitted?: boolean;
  proofPhotoUrl?: string | null;
}

export const PLEDGE_STATUS_LABEL: Record<string, string> = {
  Pending: "قيد المراجعة",
  Verified: "مقبول",
  Delivered: "تم التسليم",
  Rejected: "مرفوض",
  Cancelled: "ملغي",
};
export interface TransferMethod {
  id: string; kind: string; number: string;
  recipientName: string | null; noteInstruction: string | null; isEnabled: boolean;
  // رابط دفع إنستاباي الاختياري اللي الحكيم دخّله؛ غيابه من باك إند
  // أقدم = null، ومفيش زرار فتح من غيره.
  paymentLink: string | null;
}
export interface PublicSettings {
  supportWhatsAppNumber: string; supportWhatsAppDisplay: string;
  villageName: string; committeeName: string;
  // مفتاح استقبال «بلّغ عن حالة»؛ اختياري لحد ما الباك إند يدمجه
  caseReportsEnabled?: boolean;
  // استقبال «شكوى أو اقتراح» مفتوح ولا مقفول من الحكيم.
  feedbackEnabled?: boolean;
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

// مساهمة على حالة من رد الحالة الموثّق: الاسم جاهز للعرض من السيرفر
// (المجهول «تبرع جديد بـ»)، والإيصال للحكيم بس ومش بيظهر هنا أبدًا.
export interface CaseContribution {
  id: string;
  donorName: string;
  isAnonymous?: boolean;
  type: string;
  status: string;
  amount?: number | null;
  createdAt: string;
}
