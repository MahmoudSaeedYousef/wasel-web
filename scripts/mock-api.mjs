// محاكاة محلية لباك إند واصل — للاختبار بس، عمرها ما تلمس الإنتاج.
// بتحاكي أشكال الردود الموثقة من فرع pre-test وبتسجل الطلبات اللي وصلتها.
import { createServer } from "node:http";

export const requests = [];
const caseId = "11111111-1111-1111-1111-111111111111";
const waselCase = {
  id: caseId, title: "حالة اختبار محلية", description: "وصف تجريبي",
  targetAmount: 10000, collectedAmount: 6000, pledgedAmount: 500,
  remainingToPledge: 3500, status: "Published", caseType: "Monetary",
  createdAt: "2026-12-17T00:00:00Z", attachmentUrls: ["http://127.0.0.1:4010/uploads/cases/mock.jpg"],
  defaultImageUrl: "http://127.0.0.1:4010/uploads/cases/mock.jpg",
  donorsCount: 12, isUrgent: false, isAwaitingConfirmation: false,
  village: "زاوية البقلي", governorate: null, items: [],
  deadline: "2026-12-25T00:00:00Z", fulfilledAt: null,
  approvedAt: "2026-12-17T12:00:00Z",
  donations: [
    { id: "66666666-6666-6666-6666-666666666661", donorName: "جار الخير",
      isAnonymous: false, type: "Financial", status: "Verified",
      amount: 500, createdAt: "2026-12-17T13:00:00Z" },
    { id: "66666666-6666-6666-6666-666666666662", donorName: "تبرع جديد بـ",
      isAnonymous: true, type: "Financial", status: "Pending",
      amount: 200, createdAt: "2026-12-18T13:00:00Z" },
  ],
};
const coveredId = "55555555-5555-5555-5555-555555555555";
const coveredCase = {
  ...waselCase, id: coveredId, title: "حالة مكتملة التعهدات للاختبار",
  collectedAmount: 6000, pledgedAmount: 4000, remainingToPledge: 0,
  isAwaitingConfirmation: true,
};
const urgentCase = {
  ...waselCase, id: "66666666-6666-6666-6666-666666666666",
  title: "حالة عاجلة للاختبار", caseType: "HospitalityType", isUrgent: true,
};
const inKindId = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const item1 = "dddddddd-dddd-dddd-dddd-dddddddddddd";
const item2 = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
const item3 = "ffffffff-ffff-ffff-ffff-ffffffffffff";
// الرد العام للزائر: بنود من غير معرّفات. الرد الموثّق: بالمعرّفات.
const inKindItems = (withIds) => [
  { ...(withIds ? { id: item1 } : {}), name: "بطانية شتوية", description: "",
    type: "PhysicalItem", targetAmount: 10, pledgedAmount: 6, fulfilledAmount: 0,
    status: "Available" },
  { ...(withIds ? { id: item2 } : {}), name: "جاكيت أطفال", description: "",
    type: "PhysicalItem", targetAmount: 6, pledgedAmount: 6, fulfilledAmount: 6,
    status: "Delivered" },
  { ...(withIds ? { id: item3 } : {}), name: "حذاء شتوي", description: "",
    type: "PhysicalItem", targetAmount: 4, pledgedAmount: 2, fulfilledAmount: 0,
    status: "Available" },
];
const inKindCase = {
  ...waselCase, id: inKindId, title: "كسوة شتاء لأسر القرية للاختبار",
  caseType: "PhysicalItem", targetAmount: 0, collectedAmount: 0,
  pledgedAmount: 0, remainingToPledge: 0, items: inKindItems(false),
};
const similarCase = {
  ...waselCase, id: "12121212-1212-1212-1212-121212121212",
  title: "عملية جراحية لطفل للاختبار", remainingToPledge: 2000, isUrgent: true,
};
const allCases = [coveredCase, waselCase, urgentCase, inKindCase, similarCase];
const queue = {
  caseId, queueRequired: true, controlsLocked: false, state: "active",
  queueEntryId: "22222222-2222-2222-2222-222222222222", position: 1,
  peopleAhead: 0, isActive: true, expiresAtUtc: new Date(Date.now() + 180000).toISOString(),
  turnSecondsRemaining: 180, targetAmount: 10000, remainingAmount: 2000,
  queueLength: 1, hasActiveDonor: true, activeExpiresAtUtc: null,
  isAwaitingConfirmation: false, isCompleted: false, suggestedCaseId: null,
  suggestedCaseTitle: null, canRegisterAlreadyPaid: true,
  message: "دورك دلوقتي", temporaryPaymentNotice: "الدفع مؤقت لحد تأكيد الحكيم",
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

// حالة حسابي في المحاكاة: هوية وحذف بيتبدلوا مع الطلبات زي الباك إند
let identityStatus = "NotSubmitted";
let deletion = null;
const profile = () => ({
  id: "77777777-7777-7777-7777-777777777777", fullName: "مستخدم اختبار",
  phoneNumber: "01000000000", createdAt: "2026-12-01T00:00:00Z", points: 120,
  title: "حارس القرية", role: "GeneralUser", identityStatus,
  identityRejectedReason: identityStatus === "Rejected" ? "الصورة مش واضحة" : null,
  totalDonationsCount: 3, badges: [], identityReviewedAt: null,
  canViewLogs: false, governorate: null, village: "زاوية البقلي",
  registrationStatus: "Approved", registrationRejectedReason: null,
});
const ownerCaseId = "88888888-8888-8888-8888-888888888888";
const ownerCase = {
  ...waselCase, id: ownerCaseId, title: "طلب صاحب حالة للاختبار",
  status: "Pending", collectedAmount: 0, pledgedAmount: 0,
  remainingToPledge: 10000, donorsCount: 0, isPublished: false,
  isAwaitingIdentity: false, rejectionReason: null,
  createdBy: "77777777-7777-7777-7777-777777777777",
  beneficiaryContact: "01099999999", beneficiaryAddress: "عنوان خاص للاختبار",
};
const myCases = [
  ownerCase,
  { ...ownerCase, id: "99999999-9999-9999-9999-999999999999",
    title: "طلب بانتظار الهوية للاختبار", caseType: "PhysicalItem",
    targetAmount: 0, remainingToPledge: 0, isAwaitingIdentity: true,
    items: [{ name: "بطانية", targetAmount: 20 }] },
  { ...waselCase, id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    title: "طلب منشور للاختبار", createdBy: ownerCase.createdBy },
  { ...ownerCase, id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
    title: "طلب مرفوض للاختبار", caseType: "DebtType", status: "Rejected",
    rejectionReason: "المستندات غير كافية لإثبات الدين" },
];
// حالة الدفعة 3 في المحاكاة: تعهدات وفائض وتتبع بيتبدلوا زي الباك إند
let myPledges = [
  { id: "a1111111-1111-1111-1111-111111111111", caseId: inKindId, caseItemId: item3,
    caseTitle: inKindCase.title, itemName: "حذاء شتوي", quantity: 2, amount: null,
    status: "Pending", createdAt: "2026-12-18T00:00:00Z",
    confirmDeadline: null, hoursLeftToConfirm: null,
    rejectionReason: null, requiresProof: false,
    proofDeadline: null, proofSubmitted: false, proofPhotoUrl: null },
  { id: "a2222222-2222-2222-2222-222222222222", caseId: inKindId, caseItemId: item1,
    caseTitle: "شنط مدرسية لأيتام القرية للاختبار", itemName: "شنطة مدرسية",
    quantity: 3, amount: null, status: "Verified",
    createdAt: "2026-12-17T00:00:00Z", confirmDeadline: null,
    hoursLeftToConfirm: null, rejectionReason: null, requiresProof: true,
    proofDeadline: new Date(Date.now() + 30 * 3600000).toISOString(),
    proofSubmitted: false, proofPhotoUrl: null },
  { id: "a3333333-3333-3333-3333-333333333333", caseId: inKindId, caseItemId: item2,
    caseTitle: "مواد غذائية لأسرة متعففة للاختبار", itemName: "كرتونة مواد غذائية",
    quantity: 5, amount: null, status: "Delivered",
    createdAt: "2026-12-16T00:00:00Z", confirmDeadline: null,
    hoursLeftToConfirm: null, rejectionReason: null, requiresProof: false,
    proofDeadline: null, proofSubmitted: true,
    proofPhotoUrl: "/uploads/pledge-proofs/mock.jpg" },
  { id: "a4444444-4444-4444-4444-444444444444", caseId: inKindId, caseItemId: item1,
    caseTitle: "أدوات مطبخ لعروسة يتيمة للاختبار", itemName: "طقم حلل",
    quantity: 1, amount: null, status: "Rejected",
    createdAt: "2026-12-15T00:00:00Z", confirmDeadline: null,
    hoursLeftToConfirm: null,
    rejectionReason: "الكمية اتغطت بتعهدات تانية قبل المراجعة.",
    requiresProof: false, proofDeadline: null, proofSubmitted: false,
    proofPhotoUrl: null },
];
let surplusResolution = "PendingDecision";
let trackReceipt = false;
let suspendedCompleted = false;
const trackByCode = (code) => {
  const base = { referenceCode: code, donationId: "44444444-4444-4444-4444-444444444444",
    status: "Pending", type: "Financial", amount: 500, quantity: null,
    itemName: null, purpose: "Sadaqa", caseId, caseTitle: waselCase.title,
    caseItemId: null, createdAt: "2026-12-18T00:00:00Z",
    hasReceipt: trackReceipt, rejectionReason: null,
    confirmDeadline: new Date(Date.now() + 50 * 3600000).toISOString(),
    hoursLeftToConfirm: 50, canUploadReceipt: !trackReceipt,
    isSurplus: false, surplusReason: null, surplusResolution: null,
    surplusOptions: null, surplusIntendedCaseId: null,
    needsDonorChoice: false, reasonCode: null,
    surplusIntendedCaseTitle: null, transferMethodKind: "VodafoneCash",
    outcome: "PendingHakimConfirmation" };
  if (code === "SURPAB" || code === "REFUAB") return { ...base,
    isSurplus: surplusResolution === "PendingDecision" || surplusResolution === "RefundRequested",
    surplusReason: "CaseCompleted", surplusResolution,
    surplusOptions: ["RedirectToSimilarCase", "RequestRefund"],
    surplusIntendedCaseId: coveredId,
    needsDonorChoice: surplusResolution === "PendingDecision" || surplusResolution === "RefundRequested",
    reasonCode: "CaseCompleted", surplusIntendedCaseTitle: coveredCase.title,
    caseId: surplusResolution === "Redirected" ? similarCase.id : coveredId,
    caseTitle: surplusResolution === "Redirected" ? similarCase.title : coveredCase.title,
    hasReceipt: true, canUploadReceipt: false,
    outcome: surplusResolution === "Redirected" ? "PendingHakimConfirmation"
      : surplusResolution === "Refunded" ? "Refunded" : "AwaitingDonorChoice" };
  if (code === "SUSPAB") return { ...base, hasReceipt: true,
    canUploadReceipt: !suspendedCompleted,
    confirmDeadline: null, hoursLeftToConfirm: null,
    isSuspended: !suspendedCompleted,
    suspensionReason: "الإيصال قديم، ارفع إيصال التحويل بتاع المرة دي",
    suspendedAtUtc: "2026-12-19T00:00:00Z",
    completionDeadlineUtc: new Date(Date.now() + 72 * 3600000).toISOString(),
    isSuspensionOverdue: false,
    attachmentsCompletedAtUtc: suspendedCompleted
      ? new Date().toISOString() : null,
    outcome: suspendedCompleted ? "PendingHakimConfirmation"
      : "SuspendedAwaitingAttachments" };
  if (code === "DONEAB") return { ...base, status: "Delivered",
    amount: 1000, purpose: "ZakatMal", hasReceipt: true,
    canUploadReceipt: false, confirmDeadline: null, hoursLeftToConfirm: null,
    outcome: "Delivered" };
  if (code === "REJABX") return { ...base, status: "Rejected", amount: 300,
    hasReceipt: true, canUploadReceipt: false,
    rejectionReason: "صورة الإيصال مش واضحة والمبلغ مش باين فيها.",
    confirmDeadline: null, hoursLeftToConfirm: null, outcome: "Rejected" };
  if (code === "KYNDAB") return { ...base, type: "InKind", amount: 0,
    quantity: 2, itemName: "بطانية شتوية", purpose: "",
    caseId: inKindId, caseTitle: inKindCase.title, caseItemId: item1,
    hasReceipt: false, canUploadReceipt: false, hoursLeftToConfirm: 46,
    outcome: "PendingHakimConfirmation" };
  return base;
};
// حالة الدفعة 4: إشعارات وتفضيلات وبانر بيتبدلوا زي الباك إند
let notifications = [
  { id: "b1111111-1111-1111-1111-111111111111", title: "تم تأكيد تبرعك",
    message: "وصل تبرعك لحالة الاختبار وتم تأكيده.", isRead: false,
    createdAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    caseId, type: "donation_verified", eventKey: "donation_verified:x",
    surfaceKey: "result:44444444-4444-4444-4444-444444444444" },
  { id: "b2222222-2222-2222-2222-222222222222", title: "قُبل تعهدك",
    message: "سلّم خلال 48 ساعة حتى يحتسب تعهدك.", isRead: false,
    createdAt: new Date(Date.now() - 5 * 3600000).toISOString(),
    caseId: inKindId, type: "pledge_accepted", eventKey: null,
    surfaceKey: "proof:a2222222-2222-2222-2222-222222222222" },
  { id: "b3333333-3333-3333-3333-333333333333", title: "تم توثيق هويتك",
    message: "هويتك اتأكدت، وتقدر تقدم طلب مساعدة.", isRead: true,
    createdAt: "2026-12-10T00:00:00Z", caseId: null, type: null,
    eventKey: null, surfaceKey: null },
];
let notifPrefs = { enabled: true, criticalEnabled: true,
  personalEnabled: true, remindersEnabled: true, reviewQueueEnabled: true,
  generalEnabled: false, quietStartHour: 0, quietEndHour: 8,
  deliveryMode: "instant" };
let bannerEntries = [];
// حالة الدفعة 5: مهام بحث وتقرير وتعذّر وتسليم بيتبدلوا زي الباك إند
const researchItemId = "12121212-3434-3434-3434-343434343434";
let researchCases = [
  { ...waselCase, id: "13131313-1313-1313-1313-131313131313",
    title: "عملية جراحية لأم لأربعة أطفال للاختبار", caseType: "HospitalityType",
    status: "NeedsResearch", targetAmount: 45000, collectedAmount: 0,
    pledgedAmount: 0, remainingToPledge: 45000, isPublished: false,
    creatorName: "أم أحمد للاختبار",
    beneficiaryContact: "01011111111", beneficiaryAddress: "شارع الجامع للاختبار",
    extraDetails: { beneficiaryName: "أم أحمد للاختبار", familyMembers: "5",
      relationToCase: "أنا صاحب الحالة", HospitalName: "مستشفى عام للاختبار",
      InvoiceAmount: "45000" },
    attachments: [{ id: "14141414-1414-1414-1414-141414141414",
      url: "/uploads/evidence/mock-secret.jpg", fileName: "فاتورة.jpg",
      contentType: "image/jpeg", kind: "Evidence" }] },
  { ...waselCase, id: "15151515-1515-1515-1515-151515151515",
    title: "تجهيز عروسة يتيمة للاختبار", caseType: "PhysicalItem",
    status: "NeedsResearch", targetAmount: 0, collectedAmount: 0,
    pledgedAmount: 0, remainingToPledge: 0, isPublished: false,
    creatorName: "خالة العروسة للاختبار",
    beneficiaryContact: "01022222222", beneficiaryAddress: "حارة المدرسة للاختبار",
    extraDetails: { familyMembers: "3" },
    items: [{ id: researchItemId, name: "بطانية شتوية", description: "",
      type: "PhysicalItem", targetAmount: 10, pledgedAmount: 6,
      fulfilledAmount: 2, status: "Available" }] },
  { ...waselCase, id: "16161616-1616-1616-1616-161616161616",
    title: "مصاريف علاج شهري للاختبار", status: "NeedsResearch",
    targetAmount: 18000, collectedAmount: 0, pledgedAmount: 0,
    remainingToPledge: 18000, isPublished: false,
    creatorName: "أبو محمد للاختبار",
    beneficiaryContact: "01033333333", beneficiaryAddress: "طريق الترعة للاختبار",
    extraDetails: { familyMembers: "6" } },
];


// حالة الدفعة 7: تبرعات حكيم معلقة وتعهدات وفائض وصناديق
const donPending1 = "d1111111-1111-1111-1111-111111111111";
const donPending2 = "d2222222-2222-2222-2222-222222222222";
const donSurplus1 = "d3333333-3333-3333-3333-333333333333";
const donSurplus2 = "d4444444-4444-4444-4444-444444444444";
const donVerified1 = "d5555555-5555-5555-5555-555555555555";
let hakimDonations = [
  { id: donPending1, donorId: "e1111111-1111-1111-1111-111111111111",
    donorName: "متبرع اختبار", isGuestDonation: false,
    referenceCode: "PENDAB", isAnonymous: false, amount: 500,
    purpose: "Sadaqa", caseId, caseTitle: waselCase.title,
    receiptUrl: "/uploads/receipts/mock-receipt.jpg",
    receiptContentType: "image/jpeg",
    createdAt: "2026-12-17T00:00:00Z",
    confirmDeadline: new Date(Date.now() + 50 * 3600000).toISOString(),
    hoursLeftToConfirm: 50, isExpired: false, extendedAt: null,
    transferMethodKind: "VodafoneCash", transferMethodNumber: "01000000000",
    transferMethodRecipientName: "لجنة زكاة زاوية البقلي",
    isSurplus: false, surplusResolution: null, needsDonorChoice: false,
    status: "Pending" },
  { id: donPending2, donorId: null, donorName: "تبرع ضيف",
    isGuestDonation: true, referenceCode: "GENEAB", isAnonymous: false,
    amount: 1000, purpose: "PlatformOperations", caseId: null,
    caseTitle: null, receiptUrl: null, receiptContentType: null,
    createdAt: "2026-12-17T06:00:00Z",
    confirmDeadline: new Date(Date.now() - 3600000).toISOString(),
    hoursLeftToConfirm: 0, isExpired: true, extendedAt: null,
    transferMethodKind: "InstaPay", transferMethodNumber: "01000000000",
    transferMethodRecipientName: "لجنة زكاة زاوية البقلي",
    isSurplus: false, surplusResolution: null, needsDonorChoice: false,
    needsHakimSettlement: true,
    donorDeletedAtUtc: "2026-12-18T00:00:00Z",
    status: "Pending" },
  { id: donSurplus1, donorId: "e1111111-1111-1111-1111-111111111111",
    donorName: "متبرع اختبار", isGuestDonation: false,
    referenceCode: "SURPAB", isAnonymous: false, amount: 500,
    purpose: "Sadaqa", caseId: null, caseTitle: null,
    receiptUrl: "/uploads/receipts/mock-receipt.pdf",
    receiptContentType: "application/pdf",
    createdAt: "2026-12-17T12:00:00Z", confirmDeadline: null,
    hoursLeftToConfirm: 0, isExpired: false, extendedAt: null,
    transferMethodKind: "VodafoneCash", transferMethodNumber: "01000000000",
    transferMethodRecipientName: "لجنة زكاة زاوية البقلي",
    isSurplus: true, surplusIntendedCaseId: coveredId,
    surplusIntendedCaseTitle: coveredCase.title,
    surplusReason: "CaseCompleted", paymentCode: "SURPAB",
    surplusResolution: "PendingDecision", needsDonorChoice: true,
    status: "Pending" },
  { id: donSurplus2, donorId: null, donorName: "تبرع ضيف",
    isGuestDonation: true, referenceCode: "REFUAB", isAnonymous: false,
    amount: 300, purpose: "Sadaqa", caseId: null, caseTitle: null,
    receiptUrl: null, receiptContentType: null,
    createdAt: "2026-12-17T18:00:00Z", confirmDeadline: null,
    hoursLeftToConfirm: 0, isExpired: false, extendedAt: null,
    transferMethodKind: "VodafoneCash", transferMethodNumber: "01000000000",
    transferMethodRecipientName: "لجنة زكاة زاوية البقلي",
    isSurplus: true, surplusIntendedCaseId: coveredId,
    surplusIntendedCaseTitle: coveredCase.title,
    surplusReason: "CaseCompleted", paymentCode: "REFUAB",
    surplusResolution: "RefundRequested", needsDonorChoice: true,
    status: "Pending" },
  { id: donVerified1, donorId: "e1111111-1111-1111-1111-111111111111",
    donorName: "متبرع اختبار", isGuestDonation: false,
    referenceCode: "DONEAB", isAnonymous: false, amount: 1000,
    purpose: "ZakatMal", caseId, caseTitle: waselCase.title,
    receiptUrl: "/uploads/receipts/mock-receipt.jpg",
    receiptContentType: "image/jpeg",
    createdAt: "2026-12-16T00:00:00Z", confirmDeadline: null,
    hoursLeftToConfirm: 0, isExpired: false, extendedAt: null,
    transferMethodKind: "VodafoneCash", transferMethodNumber: "01000000000",
    transferMethodRecipientName: "لجنة زكاة زاوية البقلي",
    isSurplus: false, surplusResolution: null, needsDonorChoice: false,
    status: "Verified" },
];
let hakimPledges = [
  { id: "d6666666-6666-6666-6666-666666666666", caseId: inKindId,
    caseItemId: item1, caseTitle: inKindCase.title,
    itemName: "بطانية شتوية", quantity: 3, condition: "New",
    evidencePhotoUrl: null, donorId: "e1111111-1111-1111-1111-111111111111",
    donorName: "متبرع اختبار", isAnonymous: false,
    itemTargetAmount: 10, itemPledgedAmount: 6, itemRemainingAmount: 4,
    createdAt: "2026-12-17T00:00:00Z", hoursLeftBeforeAutoCancel: 0,
    referenceCode: "PLDGAB", status: "Pending", rejectionReason: null,
    proofPhotoUrl: null, proofSubmittedAt: null, proofDeadline: null },
  { id: "d7777777-7777-7777-7777-777777777777", caseId: inKindId,
    caseItemId: item1, caseTitle: inKindCase.title,
    itemName: "شنطة مدرسية", quantity: 2, condition: "New",
    evidencePhotoUrl: null, donorId: "e1111111-1111-1111-1111-111111111111",
    donorName: "متبرع اختبار", isAnonymous: false,
    createdAt: "2026-12-16T00:00:00Z", hoursLeftBeforeAutoCancel: 0,
    referenceCode: "PLDVAB", status: "Verified", rejectionReason: null,
    proofPhotoUrl: null, proofSubmittedAt: null,
    proofDeadline: "2026-12-20T00:00:00Z" },
  { id: "d8888888-8888-8888-8888-888888888888", caseId: inKindId,
    caseItemId: item1, caseTitle: inKindCase.title,
    itemName: "كرتونة مواد غذائية", quantity: 5, condition: "New",
    evidencePhotoUrl: null, donorId: "e1111111-1111-1111-1111-111111111111",
    donorName: "متبرع اختبار", isAnonymous: true,
    createdAt: "2026-12-15T00:00:00Z", hoursLeftBeforeAutoCancel: 0,
    referenceCode: "PLDDAB", status: "Delivered", rejectionReason: null,
    proofPhotoUrl: "/uploads/pledge-proofs/mock.jpg",
    proofSubmittedAt: "2026-12-16T12:00:00Z",
    proofDeadline: "2026-12-17T00:00:00Z" },
  { id: "d9999999-9999-9999-9999-999999999999", caseId: inKindId,
    caseItemId: item1, caseTitle: inKindCase.title,
    itemName: "طقم حلل", quantity: 1, condition: "Used",
    evidencePhotoUrl: null, donorId: "e1111111-1111-1111-1111-111111111111",
    donorName: "متبرع اختبار", isAnonymous: false,
    createdAt: "2026-12-14T00:00:00Z", hoursLeftBeforeAutoCancel: 0,
    referenceCode: "PLDRAB", status: "Rejected",
    rejectionReason: "الكمية اتغطت بتعهدات تانية قبل المراجعة.",
    proofPhotoUrl: null, proofSubmittedAt: null, proofDeadline: null },
  { id: "daaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", caseId: inKindId,
    caseItemId: item1, caseTitle: inKindCase.title,
    itemName: "حذاء شتوي", quantity: 2, condition: "New",
    evidencePhotoUrl: null, donorId: "e1111111-1111-1111-1111-111111111111",
    donorName: "متبرع اختبار", isAnonymous: false,
    createdAt: "2026-12-13T00:00:00Z", hoursLeftBeforeAutoCancel: 0,
    referenceCode: "PLDCAB", status: "Cancelled", rejectionReason: null,
    proofPhotoUrl: null, proofSubmittedAt: null, proofDeadline: null },
];

// حالة الدفعة 6: مراجعة حكيم وقرارات وصور وملاحظات وهوية صاحب حالة
const hakimPendingId = "17171717-1717-1717-1717-171717171717";
const hakimPending2Id = "18181818-1818-1818-1818-181818181818";
const hakimPublishedId = "19191919-1919-1919-1919-191919191919";
const hakimCreatorId = "20202020-2020-2020-2020-202020202020";
const attDisplay1 = "21212121-2121-2121-2121-212121212121";
const attDisplay2 = "22222222-2222-2222-2222-222222222222";
const attEvidence1 = "23232323-2323-2323-2323-232323232323";
let hakimCases = [
  { ...waselCase, id: hakimPendingId, title: "مصاريف علاج شهري للمراجعة",
    status: "Pending", targetAmount: 18000, collectedAmount: 0,
    pledgedAmount: 0, remainingToPledge: 18000, donorsCount: 0,
    isPublished: false, isAwaitingIdentity: true,
    creatorName: "أم أحمد للاختبار", createdBy: hakimCreatorId,
    creatorIdentityStatus: "Pending", hideName: false, hideContact: false,
    beneficiaryContact: "01044444444", beneficiaryAddress: "شارع المدرسة للاختبار",
    extraDetails: { beneficiaryName: "أم أحمد وأبناؤها", familyMembers: "5",
      relationToCase: "أنا صاحب الحالة" },
    attachments: [
      { id: attDisplay1, url: "/uploads/cases/mock-display-1.jpg",
        fileName: "صورة البيت.jpg", contentType: "image/jpeg",
        kind: "Display", isDefault: true, hasOriginal: false },
      { id: attDisplay2, url: "/uploads/cases/mock-display-2.jpg",
        fileName: "صورة تانية.jpg", contentType: "image/jpeg",
        kind: "Display", isDefault: false, hasOriginal: false },
      { id: attEvidence1, url: "/uploads/evidence/mock-roshita.jpg",
        fileName: "روشتة العلاج.jpg", contentType: "image/jpeg",
        kind: "Evidence", isDefault: false, hasOriginal: false },
    ],
    attachmentUrls: ["/uploads/cases/mock-display-1.jpg",
      "/uploads/cases/mock-display-2.jpg"],
    verificationReports: [] },
  { ...waselCase, id: hakimPending2Id, title: "بطانيات شتاء للمراجعة",
    caseType: "PhysicalItem", status: "Pending", targetAmount: 0,
    collectedAmount: 0, pledgedAmount: 0, remainingToPledge: 0,
    donorsCount: 0, isPublished: false, isAwaitingIdentity: false,
    creatorName: "أبو محمد للاختبار",
    createdBy: "24242424-2424-2424-2424-242424242424",
    creatorIdentityStatus: "Verified", hideName: false, hideContact: false,
    beneficiaryContact: "01055555555", beneficiaryAddress: "حارة الجامع للاختبار",
    extraDetails: { familyMembers: "6" },
    items: [{ id: "25252525-2525-2525-2525-252525252525", name: "بطانية",
      description: "", type: "PhysicalItem", targetAmount: 6,
      pledgedAmount: 0, fulfilledAmount: 0, status: "Available" }],
    attachments: [], attachmentUrls: [], verificationReports: [] },
  { ...waselCase, id: hakimPublishedId, title: "عملية جراحية منشورة للاختبار",
    caseType: "HospitalityType", status: "Published", targetAmount: 45000,
    collectedAmount: 9000, pledgedAmount: 1000, remainingToPledge: 35000,
    isPublished: true, isUrgent: false, isAwaitingIdentity: false,
    creatorName: "أبو علي للاختبار",
    createdBy: "26262626-2626-2626-2626-262626262626",
    creatorIdentityStatus: "Verified", hideName: false, hideContact: false,
    beneficiaryContact: "01066666666", beneficiaryAddress: "طريق الترعة للاختبار",
    extraDetails: { familyMembers: "7" },
    attachments: [], attachmentUrls: [], verificationReports: [] },
];
let hakimTimeline = [
  { id: "27272727-2727-2727-2727-272727272727",
    occurredAt: new Date(Date.now() - 3600000).toISOString(),
    eventType: "CaseCreated", actorId: hakimCreatorId,
    actorName: "أم أحمد للاختبار", actorRole: "GeneralUser",
    fromStatus: null, toStatus: "Pending", summary: "وصل طلب الحالة",
    data: null },
];
let pendingIdentities = [
  { userId: hakimCreatorId, fullName: "أم أحمد للاختبار",
    phoneNumber: "01044444444",
    identityImageUrl: "/uploads/identity/mock-card.jpg",
    identityImageContentType: "image/jpeg",
    submittedAt: "2026-12-18T00:00:00Z" },
];

// الدفعة 8: إدارة الحكيم — مستخدمون وإعدادات وطرق تحويل واستثناءات وسجل
let adminUsers = [
  { id: hakimCreatorId, fullName: "أم أحمد للاختبار", phoneNumber: "01044444444",
    role: "GeneralUser", identityStatus: "Pending", lastActiveAt: null,
    suspensionReason: null, isActive: true, points: 0,
    verifiedDeliveriesCount: 0, createdAt: "2026-12-17T00:00:00Z",
    registrationStatus: "Approved", village: "زاوية البقلي" },
  { id: "21212121-2121-2121-2121-212121212121", fullName: "باحث القرية للاختبار",
    phoneNumber: "01055555555", role: "Researcher", identityStatus: "Verified",
    lastActiveAt: "2026-12-18T00:00:00Z", suspensionReason: null,
    isActive: true, points: 120, verifiedDeliveriesCount: 9,
    createdAt: "2026-12-01T00:00:00Z" },
  { id: "22222222-2222-2222-2222-222222222222", fullName: "حساب موقوف للاختبار",
    phoneNumber: "01066666666", role: "GeneralUser", identityStatus: "Rejected",
    lastActiveAt: null, suspensionReason: "سبب تعطيل للاختبار",
    isActive: false, points: 5, verifiedDeliveriesCount: 1,
    createdAt: "2026-11-20T00:00:00Z" },
  { id: "28282828-2828-2828-2828-282828282828", fullName: "حكيم للاختبار",
    phoneNumber: "01088888888", role: "Hakim", identityStatus: "Verified",
    lastActiveAt: "2026-12-18T00:00:00Z", suspensionReason: null,
    isActive: true, points: 0, verifiedDeliveriesCount: 0,
    createdAt: "2026-11-01T00:00:00Z" },
  { id: "23232323-2323-2323-2323-232323232323", fullName: "مستخدم بلا هوية للاختبار",
    phoneNumber: "01077777777", role: null, identityStatus: "NotSubmitted",
    lastActiveAt: null, suspensionReason: null, isActive: true, points: 2,
    verifiedDeliveriesCount: 0, createdAt: "2026-12-10T00:00:00Z",
    registrationStatus: "PendingApproval", village: "زاوية البقلي" },
];
let registrationRequests = [
  { userId: "23232323-2323-2323-2323-232323232323",
    fullName: "مستخدم بلا هوية للاختبار", phoneNumber: "01077777777",
    village: "زاوية البقلي", governorate: null,
    registrationStatus: "PendingApproval", registrationRejectedReason: null,
    createdAt: "2026-12-10T00:00:00Z" },
  { userId: "24242424-2424-2424-2424-242424242424",
    fullName: "طلب مرفوض للاختبار", phoneNumber: "01033333333",
    village: "زاوية البقلي", governorate: null,
    registrationStatus: "Rejected",
    registrationRejectedReason: "البيانات مش كاملة للاختبار",
    createdAt: "2026-12-09T00:00:00Z" },
];
let passwordResetRequests = [
  { id: "25252525-2525-2525-2525-252525252525",
    userId: "21212121-2121-2121-2121-212121212121",
    fullName: "باحث القرية للاختبار", phoneNumber: "01055555555",
    createdAt: "2026-12-19T00:00:00Z", status: "Pending" },
];
let resetTokenState = "unused";
let appSettings = [
  { key: "support.whatsappNumber", value: "201000000000", type: "String",
    group: "Contact", description: null,
    updatedAt: "2026-12-17T00:00:00Z", updatedBy: null },
  { key: "support.whatsappDisplay", value: "01000000000", type: "String",
    group: "Contact", description: null,
    updatedAt: "2026-12-17T00:00:00Z", updatedBy: null },
  { key: "village.name", value: "زاوية البقلي", type: "String",
    group: "Identity", description: null,
    updatedAt: "2026-12-17T00:00:00Z", updatedBy: null },
  { key: "committee.name", value: "لجنة زكاة زاوية البقلي", type: "String",
    group: "Identity", description: null,
    updatedAt: "2026-12-17T00:00:00Z", updatedBy: null },
];
let transferMethods = [
  { id: "33333333-3333-3333-3333-333333333333", kind: "VodafoneCash",
    number: "01000000000", recipientName: "واصل", displayOrder: 1,
    isEnabled: true, noteInstruction: null, paymentLink: null },
  // إنستاباي تجريبية بالشكل المعدّل: رقم مش اسم مستخدم، ورابط دفع
  // وهمي للاختبار بس، وكلمة ملاحظة محفوظة عشان نتأكد إنها ما
  // بتظهرش للمتبرع في الشكل الجديد.
  { id: "34343434-3434-3434-3434-343434343434", kind: "InstaPay",
    number: "01000000000", recipientName: "واصل", displayOrder: 2,
    isEnabled: true, noteInstruction: "ZAKAH",
    paymentLink: "https://ipn.eg/mock-test" },
];
let transferChangeLogs = [];
let testExemptions = [
  { id: "24242424-2424-2424-2424-242424242424", type: "device",
    label: "هاتف اختبار", preview: "a1b2c3d4",
    createdAtUtc: "2026-12-18T00:00:00Z" },
];
let rateLimitEnabled = true;
let deliveryLocationEnabled = true;
let errorLogs = [
  { id: 2, timeStamp: new Date().toISOString(), level: "Error",
    traceId: "trace-mock-2", path: "/api/donations", method: "POST",
    statusCode: 500, durationMs: 320, userId: null,
    userRole: "GeneralUser", category: "Exception" },
  { id: 1, timeStamp: new Date(Date.now() - 1800000).toISOString(),
    level: "Warning", traceId: "trace-mock-1",
    path: "/api/cases/mock/report", method: "POST", statusCode: 409,
    durationMs: 95, userId: null, userRole: "Researcher",
    category: "BusinessFailure" },
];
const paged = (items, pageNumber, pageSize) => ({
  isSuccess: true,
  data: items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
  totalCount: items.length, pageNumber, pageSize,
  totalPages: Math.max(1, Math.ceil(items.length / pageSize)),
});

const authData = { token: "test-token", refreshToken: "test-refresh",
  fullName: "مستخدم اختبار", phoneNumber: "01000000000", role: "GeneralUser",
  registrationStatus: "Approved", registrationRejectedReason: null,
  village: "زاوية البقلي", governorate: null };

export function startMockApi(port = 4010) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const chunks = [];
    if (req.headers["content-length"] || req.headers["transfer-encoding"])
      for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    requests.push({ method: req.method, path: url.pathname, headers: req.headers, raw });
    const p = url.pathname;

    if (p === "/api/cases" && req.method === "GET") {
      const sp = url.searchParams;
      const typeNum = { Monetary: 1, PhysicalItem: 2, DebtType: 3, HospitalityType: 4 };
      const wanted = (sp.get("statuses") || "").split(",").filter(Boolean);
      const reviewWanted = wanted.some((w) =>
        ["Pending", "NeedsResearch", "Researched", "UnableToResearch"].includes(w));
      let list = reviewWanted
        ? [...hakimCases, ...researchCases].filter((c) => wanted.includes(c.status))
        : allCases.filter((c) =>
        (!wanted.length || wanted.includes(c.status)) &&
        (!sp.get("searchTerm") || (c.title + c.description).includes(sp.get("searchTerm"))) &&
        (!sp.get("categoryFilter") || typeNum[c.caseType] === Number(sp.get("categoryFilter"))) &&
        (sp.get("isUrgent") !== "true" || c.isUrgent));
      const pageNumber = Number(sp.get("pageNumber") || 1);
      const pageSize = Number(sp.get("pageSize") || 10);
      const totalCount = list.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      list = list.slice((pageNumber - 1) * pageSize, pageNumber * pageSize);
      return send(res, 200, { data: list, totalCount, totalPages, pageNumber, pageSize,
        hasPreviousPage: pageNumber > 1, hasNextPage: pageNumber < totalPages });
    }
    if (p === "/api/cases/mine" && req.method === "GET") {
      const pageNumber = Number(url.searchParams.get("pageNumber") || 1);
      const pageSize = Number(url.searchParams.get("pageSize") || 10);
      const totalPages = Math.max(1, Math.ceil(myCases.length / pageSize));
      return send(res, 200, { data: myCases.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
        totalCount: myCases.length, totalPages, pageNumber, pageSize,
        hasPreviousPage: pageNumber > 1, hasNextPage: pageNumber < totalPages });
    }
    if (p === `/api/cases/${ownerCaseId}` && req.method === "GET")
      return send(res, 200, { data: ownerCase });
    if (p === `/api/cases/${caseId}` && req.method === "GET") return send(res, 200, { data: waselCase });
    if (p === `/api/cases/${inKindId}` && req.method === "GET") {
      const authed = !!req.headers.authorization;
      return send(res, 200, { data: { ...inKindCase, items: inKindItems(authed) } });
    }
    if (p === `/api/cases/${similarCase.id}` && req.method === "GET")
      return send(res, 200, { data: similarCase });
    if (p === `/api/cases/${coveredId}` && req.method === "GET") return send(res, 200, { data: coveredCase });
    if (p === "/api/settings/uploads") return send(res, 200, { data: {
      imageTargetBytes: 300 * 1024, imageMaxBytes: 1200 * 1024,
      documentMaxBytes: 5 * 1024 * 1024, maxFilesPerRequest: 10 } });
    if (p === "/api/settings/public") return send(res, 200, { data: {
      supportWhatsAppNumber: "201000000000", supportWhatsAppDisplay: "0100 000 0000",
      villageName: "زاوية البقلي", committeeName: "لجنة زكاة زاوية البقلي" } });
    if (p === "/api/settings/transfer-methods") return send(res, 200, {
      data: transferMethods.filter((m) => m.isEnabled)
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((m) => ({ id: m.id, kind: m.kind, number: m.number,
          recipientName: m.recipientName,
          noteInstruction: m.noteInstruction, isEnabled: m.isEnabled,
          paymentLink: m.paymentLink ?? null })) });
    if (p === "/api/cases/village-stats") return send(res, 200, { data: {
      totalDeliveredItems: 10, totalClosedCases: 5, totalDonationAmount: 50000 } });
    if (p.endsWith("/donation-queue") || p.includes("/donation-queue/"))
      return send(res, 200, queue);
    if (p === "/api/donations/guest" || p === "/api/donations" || p === "/api/donations/fund")
      return send(res, 200, { data: { donationId: "44444444-4444-4444-4444-444444444444",
        paymentCode: "W-TEST-1", status: "Pending" }, paymentCode: "W-TEST-1" });
    if (p === "/api/donations/pledge" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      const item = inKindItems(true).find((i) => i.id === body.caseItemId);
      if (!item || body.caseId !== inKindId)
        return send(res, 200, { isSuccess: false, message: "Item not found in this case." });
      const pendingQty = myPledges
        .filter((x) => x.status === "Pending" && x.caseItemId === item.id)
        .reduce((sum, x) => sum + x.quantity, 0);
      const available = item.targetAmount - item.pledgedAmount - pendingQty;
      if (!body.quantity || body.quantity > available)
        return send(res, 200, { isSuccess: false,
          message: `الكمية المطلوبة (${body.quantity}) أكبر من الكمية المتاحة للتعهد (${available}).` });
      const pledge = { id: "a5555555-5555-5555-5555-555555555555",
        caseId: inKindId, caseItemId: item.id, caseTitle: inKindCase.title,
        itemName: item.name, quantity: body.quantity, amount: null,
        status: "Pending", createdAt: new Date().toISOString(),
        confirmDeadline: new Date(Date.now() + 48 * 3600000).toISOString(),
        hoursLeftToConfirm: 48, rejectionReason: null, requiresProof: false,
        proofDeadline: null, proofSubmitted: false, proofPhotoUrl: null };
      myPledges = [pledge, ...myPledges];
      return send(res, 200, { isSuccess: true, data: pledge.id,
        message: "تم تسجيل التعهد، وهو مستني قبول الحكيم." });
    }
    if (p === "/api/donations/cancel-pledge" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      const pledge = myPledges.find((x) => x.id === body.pledgeId);
      if (!pledge) return send(res, 400, ["Pledge not found."]);
      if (pledge.status !== "Pending")
        return send(res, 400, ["التعهد ده حالته اتغيرت بالفعل، مش ممكن يتلغي."]);
      pledge.status = "Cancelled";
      return send(res, 200, { isSuccess: true, data: pledge.id,
        message: "تم إلغاء التعهد بنجاح." });
    }
    const proofMatch = p.match(/^\/api\/donations\/pledges\/([^/]+)\/proof$/);
    if (proofMatch && req.method === "POST") {
      const pledge = myPledges.find((x) => x.id === proofMatch[1]);
      if (!pledge) return send(res, 400, ["التعهد مش موجود."]);
      if (pledge.status !== "Verified" || pledge.proofSubmitted)
        return send(res, 400, ["إثبات التعهد بيترفع بعد قبول الحكيم مرة واحدة."]);
      pledge.proofSubmitted = true; pledge.requiresProof = false;
      pledge.proofPhotoUrl = "/uploads/pledge-proofs/mock.jpg";
      return send(res, 200, { isSuccess: true,
        data: pledge.proofPhotoUrl, message: "تم رفع صورة الإثبات." });
    }
    if (p === "/api/donations/surplus/redirect" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      if (body.targetCaseId !== similarCase.id)
        return send(res, 409, { isSuccess: false,
          errors: ["SURPLUS_TARGET_NOT_OPEN"],
          message: "الحالة اللي اخترتها مش مفتوحة للتبرع دلوقتي." });
      surplusResolution = "Redirected";
      return send(res, 200, { isSuccess: true, data: {
        donationId: "44444444-4444-4444-4444-444444444444",
        paymentCode: body.paymentCode, amount: 500, isSurplus: false,
        surplusResolution, caseId: similarCase.id, caseTitle: similarCase.title,
        surplusOptions: [], status: "Pending",
        outcome: "PendingHakimConfirmation", needsDonorChoice: false } });
    }
    if (p === "/api/donations/surplus/refund-request" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      surplusResolution = "RefundRequested";
      return send(res, 200, { isSuccess: true, data: {
        donationId: "44444444-4444-4444-4444-444444444444",
        paymentCode: body.paymentCode, amount: 500, isSurplus: true,
        surplusResolution, surplusOptions: ["RedirectToSimilarCase", "RequestRefund"],
        status: "Pending", outcome: "AwaitingDonorChoice",
        needsDonorChoice: true } });
    }
    if (p === "/api/donations/track" && req.method === "GET") {
      const code = (url.searchParams.get("code") || "").toUpperCase();
      if (!/^[A-HJ-NP-Z2-9]{6,8}$/.test(code))
        return send(res, 400, { isSuccess: false,
          errors: ["REFERENCE_CODE_INVALID"],
          message: "الكود لازم يكون من ٦ لـ ٨ حروف أو أرقام، من غير 0 و1 وO وI." });
      return send(res, 200, { isSuccess: true, data: trackByCode(code) });
    }
    const trackReceiptMatch = p.match(/^\/api\/donations\/track\/([^/]+)\/receipt$/);
    if (trackReceiptMatch && req.method === "POST") {
      // أثناء التعليق الرفع بالكود بيستبدل الإيصال الموجود
      if (trackReceiptMatch[1].toUpperCase() === "SUSPAB") {
        if (suspendedCompleted)
          return send(res, 409, { isSuccess: false,
            errors: ["RECEIPT_ALREADY_UPLOADED"], message: "الإيصال اترفع قبل كده." });
        suspendedCompleted = true;
        return send(res, 200, { isSuccess: true,
          data: "/uploads/receipts/mock.jpg",
          message: "اترفع المرفق الجديد ورجع طلب الدفع للحكيم يراجعه." });
      }
      if (trackReceipt)
        return send(res, 409, { isSuccess: false,
          errors: ["RECEIPT_ALREADY_UPLOADED"], message: "الإيصال اترفع قبل كده." });
      trackReceipt = true;
      return send(res, 200, { isSuccess: true, data: "/uploads/receipts/mock.jpg" });
    }
    const receiptMatch = p.match(/^\/api\/donations\/([0-9a-f-]{36})\/receipt$/);
    if (receiptMatch && req.method === "POST")
      return send(res, 200, { isSuccess: true, data: "/uploads/receipts/mock.jpg" });
    if (p === "/api/cases" && req.method === "POST") {
      if (identityStatus === "Rejected")
        return send(res, 403, { isSuccess: false, errors: ["IDENTITY_REJECTED"],
          message: "صورة هويتك مرفوضة، ارفع صورة جديدة الأول." });
      for (const field of ["title", "description", "caseType", "beneficiaryContact",
                           "beneficiaryAddress", "consentAcknowledged"])
        if (!raw.includes(`name="${field}"`))
          return send(res, 400, { isSuccess: false, message: `ناقص ${field}` });
      return send(res, 200, { isSuccess: true, data: { id: caseId,
        isAwaitingIdentity: identityStatus !== "Verified" } });
    }
    if (p === "/api/auth/register" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      if ("village" in body && !String(body.village ?? "").trim())
        return send(res, 400, { isSuccess: false, code: "VILLAGE_REQUIRED",
          errors: ["VILLAGE_REQUIRED"], message: "القرية مطلوبة." });
      return send(res, 200, { isSuccess: true, data: { ...authData,
        fullName: body.fullName ?? authData.fullName,
        phoneNumber: body.phoneNumber ?? authData.phoneNumber,
        village: body.village ?? null,
        registrationStatus: "PendingApproval",
        registrationRejectedReason: null },
        message: "طلب تسجيلك وصل للحكيم." });
    }
    if (p === "/api/auth/password-reset/request" && req.method === "POST")
      return send(res, 200, { isSuccess: true, data: true,
        message: "لو الرقم مسجل، طلب الاسترداد وصل للحكيم." });
    if (p === "/api/auth/password-reset/validate" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      if (body.token === "expired-token")
        return send(res, 200, { isSuccess: true,
          data: { valid: false, expired: true } });
      const valid = body.token === "mock-reset-token"
        && resetTokenState === "unused";
      return send(res, 200, { isSuccess: true,
        data: { valid, expired: false } });
    }
    if (p === "/api/auth/password-reset/confirm" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      if (body.token === "expired-token")
        return send(res, 400, { isSuccess: false,
          code: "RESET_LINK_EXPIRED", errors: ["RESET_LINK_EXPIRED"],
          message: "مهلة الرابط خلصت، اعمل طلب جديد." });
      if (body.token !== "mock-reset-token" || resetTokenState !== "unused")
        return send(res, 400, { isSuccess: false,
          code: "RESET_LINK_USED", errors: ["RESET_LINK_USED"],
          message: "الرابط اتستخدم قبل كده." });
      if (!body.newPassword || body.newPassword.length < 6)
        return send(res, 400, { isSuccess: false,
          code: "PASSWORD_TOO_SHORT", errors: ["PASSWORD_TOO_SHORT"],
          message: "كلمة السر قصيرة." });
      resetTokenState = "used";
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (p === "/api/auth/login" || p === "/api/auth/refresh")
      return send(res, 200, { isSuccess: true, data: authData });
    if (p === "/api/auth/change-password" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      if (body.currentPassword !== "old-password-1")
        return send(res, 400, { isSuccess: false, message: "كلمة السر الحالية مش صح." });
      return send(res, 200, { isSuccess: true,
        data: { ...authData, token: "test-token-2", refreshToken: "test-refresh-2" } });
    }
    if (p === "/api/users/profile" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: profile() });
    if (p === "/api/users/identity" && req.method === "POST") {
      if (identityStatus === "Pending" || identityStatus === "Verified")
        return send(res, 409, { isSuccess: false,
          message: "صورة هويتك بانتظار المراجعة." });
      if (!raw.includes("identityImage"))
        return send(res, 400, { isSuccess: false, message: "مفيش صورة بطاقة في الطلب." });
      identityStatus = "Pending";
      return send(res, 200, { isSuccess: true,
        data: { userId: profile().id, identityStatus } });
    }
    if (p === "/api/account/deletion-request" && req.method === "GET") {
      if (!deletion) return send(res, 404, { isSuccess: false, message: "لا يوجد طلب حذف." });
      return send(res, 200, { isSuccess: true, data: deletion });
    }
    if (p === "/api/account/deletion-request" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      if (body.password !== "old-password-1")
        return send(res, 401, { isSuccess: false, message: "كلمة السر مش صح." });
      const now = new Date();
      deletion = { status: "scheduled", requestedAt: now.toISOString(),
        scheduledDeletionAt: new Date(now.getTime() + 30 * 86400000).toISOString() };
      return send(res, 200, { isSuccess: true, data: deletion });
    }
    if (p === "/api/account/deletion-request" && req.method === "DELETE") {
      if (!deletion) return send(res, 404, { isSuccess: false, message: "لا يوجد طلب حذف." });
      deletion = null;
      return send(res, 200, { isSuccess: true, data: { status: "cancelled" } });
    }
    if (p === "/api/auth/logout") return send(res, 200, { data: true });
    if (p === "/api/donations/guest-mine")
      return send(res, 200, { data: { donations: [], totalAmount: 0 } });
    if (p === "/api/donations/my-summary-by-purpose")
      return send(res, 200, { data: { purposes: [], grandTotal: 0, donationsCount: 0, pendingCount: 0 } });
    if (p === "/api/donations/my-pledges")
      return send(res, 200, { isSuccess: true, data: myPledges });
    if (p === "/api/donations/my-history")
      return send(res, 200, { isSuccess: true, data: [
        { id: "44444444-4444-4444-4444-444444444444", type: "Financial",
          amount: 1000, status: "Delivered", date: "2026-12-16T00:00:00Z",
          caseTitle: waselCase.title, itemName: null,
          deliveryPhotoUrl: "/uploads/delivery/mock.jpg", caseId,
          receiptUrl: "/uploads/receipts/mock.jpg", purpose: "ZakatMal" },
        { id: "44444444-4444-4444-4444-444444444445", type: "Financial",
          amount: 500, status: "Pending", date: "2026-12-18T00:00:00Z",
          caseTitle: waselCase.title, itemName: null,
          deliveryPhotoUrl: null, caseId, receiptUrl: null, purpose: "Sadaqa" },
      ] });
    if (p.startsWith("/api/donations/my-"))
      return send(res, 200, { data: [] });
    // الدفعة 4: إشعارات وتفضيلات وحالة بانر
    if (p === "/api/notifications" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: notifications });
    if (p === "/api/notifications/read-all" && req.method === "PATCH") {
      const n = notifications.filter((x) => !x.isRead).length;
      notifications = notifications.map((x) => ({ ...x, isRead: true }));
      return send(res, 200, { isSuccess: true, data: n });
    }
    const readMatch = p.match(/^\/api\/notifications\/([0-9a-f-]+)\/read$/);
    if (readMatch && req.method === "PATCH") {
      const found = notifications.some((x) => x.id === readMatch[1]);
      if (!found) return send(res, 400, { isSuccess: false, message: "مش موجود" });
      notifications = notifications.map((x) =>
        x.id === readMatch[1] ? { ...x, isRead: true } : x);
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (p === "/api/notifications/preferences" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: notifPrefs });
    if (p === "/api/notifications/preferences" && req.method === "PATCH") {
      const body = JSON.parse(raw || "{}");
      notifPrefs = { ...notifPrefs, ...body, criticalEnabled: true };
      return send(res, 200, { isSuccess: true, data: notifPrefs });
    }
    if (p === "/api/notifications/home-banner-state" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: { entries: bannerEntries } });
    if (p === "/api/notifications/home-banner-state" && req.method === "PUT") {
      const body = JSON.parse(raw || "{}");
      for (const e of body.entries ?? []) {
        bannerEntries = [...bannerEntries.filter((x) => x.eventKey !== e.eventKey), e];
      }
      return send(res, 200, { isSuccess: true, data: { entries: bannerEntries } });
    }
    // الدفعة 5: باحث — مهمة وتقرير وتعذّر وتأكيد تسليم
    const researchMatch = p.match(/^\/api\/cases\/([0-9a-f-]{36})$/);
    if (researchMatch && req.method === "GET") {
      const found = researchCases.find((c) => c.id === researchMatch[1]);
      if (found) return send(res, 200, { isSuccess: true, data: found });
    }
    const reportMatch = p.match(/^\/api\/cases\/([0-9a-f-]{36})\/report$/);
    if (reportMatch && req.method === "POST") {
      const found = researchCases.find((c) => c.id === reportMatch[1]);
      if (!found || found.status !== "NeedsResearch")
        return send(res, 403, { isSuccess: false, errors: ["FORBIDDEN"] });
      if (!raw.includes('name="fieldNotes"') || !/name="fieldNotes"\r\n\r\n\S/.test(raw))
        return send(res, 200, { isSuccess: false, message: "ملاحظات البحث مطلوبة." });
      const photoCount = (raw.match(/name="photos"/g) || []).length;
      if (photoCount > 3)
        return send(res, 200, { isSuccess: false, message: "لحد 3 صور بس." });
      found.status = "Researched";
      return send(res, 200, { isSuccess: true, data: true });
    }
    const statusMatch = p.match(/^\/api\/cases\/([0-9a-f-]{36})\/status$/);
    if (statusMatch && req.method === "PATCH") {
      const found = researchCases.find((c) => c.id === statusMatch[1]);
      if (!found || url.searchParams.get("status") !== "UnableToResearch"
          || found.status !== "NeedsResearch")
        return send(res, 403, { isSuccess: false, errors: ["FORBIDDEN"] });
      found.status = "UnableToResearch";
      return send(res, 200, { isSuccess: true, data: true });
    }
    const deliveryMatch = p.match(/^\/api\/donations\/([0-9a-f-]{36})\/confirm-delivery$/);
    if (deliveryMatch && req.method === "PATCH") {
      const item = researchCases.flatMap((c) => c.items ?? [])
        .find((i) => i.id === deliveryMatch[1]);
      if (!item) return send(res, 403, { isSuccess: false, errors: ["FORBIDDEN"] });
      if (!raw.includes('name="deliveryPhoto"'))
        return send(res, 400, "Delivery photo is required.");
      const qty = Number((raw.match(/name="deliveredQuantity"\r\n\r\n(\d+)/) || [])[1] || 0);
      const ready = item.pledgedAmount - item.fulfilledAmount;
      if (!qty || qty > ready)
        return send(res, 200, { isSuccess: false,
          message: "الكمية أكبر من الجاهز للتسليم." });
      item.fulfilledAmount += qty;
      return send(res, 200, { isSuccess: true, data: true });
    }

    // الدفعة 6: حكيم — مراجعة وقرارات وصور وملاحظات وهوية
    const hakimCaseMatch = p.match(/^\/api\/cases\/([0-9a-f-]{36})(?:\/(.+))?$/);
    const hakimCase = hakimCaseMatch
      ? [...hakimCases, ...researchCases].find((c) => c.id === hakimCaseMatch[1])
      : null;
    if (hakimCase && !hakimCaseMatch[2] && req.method === "GET"
        && hakimCases.some((c) => c.id === hakimCase.id))
      return send(res, 200, { isSuccess: true, data: hakimCase });
    if (hakimCase && hakimCaseMatch[2] === "approve" && req.method === "PATCH") {
      if (!["Pending", "Researched", "UnableToResearch"].includes(hakimCase.status))
        return send(res, 200, { isSuccess: false,
          message: "الحالة مش في مرحلة تسمح بالاعتماد." });
      hakimCase.status = "Published"; hakimCase.isPublished = true;
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (hakimCase && hakimCaseMatch[2] === "reject" && req.method === "PATCH") {
      const body = JSON.parse(raw || "{}");
      if (!body.reason || body.reason.trim().length < 10)
        return send(res, 200, { isSuccess: false,
          message: "سبب الرفض لازم 10 حروف على الأقل." });
      hakimCase.status = "Rejected"; hakimCase.rejectionReason = body.reason;
      hakimCase.isPublished = false;
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (hakimCase && hakimCaseMatch[2] === "requestFieldResearch"
        && req.method === "PATCH") {
      // سلوك الباك إند الفعلي: من Pending/Researched بس
      if (!["Pending", "Researched"].includes(hakimCase.status))
        return send(res, 200, { isSuccess: false,
          message: "طلب البحث مش متاح من حالة الطلب الحالية." });
      hakimCase.status = "NeedsResearch";
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (hakimCase && hakimCaseMatch[2] === "publish" && req.method === "PATCH") {
      const body = JSON.parse(raw || "{}");
      if (hakimCase.status !== "Published")
        return send(res, 200, { isSuccess: false,
          message: "إيقاف النشر لحالة منشورة بس." });
      hakimCase.isPublished = !!body.isPublished;
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (hakimCase && hakimCaseMatch[2] === "visibility" && req.method === "PATCH") {
      const body = JSON.parse(raw || "{}");
      hakimCase.hideName = !!body.hideName;
      hakimCase.hideContact = !!body.hideContact;
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (hakimCase && hakimCaseMatch[2] === "urgency" && req.method === "PATCH") {
      const body = JSON.parse(raw || "{}");
      hakimCase.isUrgent = !!body.isUrgent;
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (hakimCase && !hakimCaseMatch[2] && req.method === "PATCH") {
      const body = JSON.parse(raw || "{}");
      if (body.title != null
          && (!body.title.trim() || body.title.trim().length > 200))
        return send(res, 200, { isSuccess: false,
          message: "عنوان الحالة لازم من 1 ل200 حرف." });
      if (body.description != null
          && (!body.description.trim() || body.description.trim().length > 4000))
        return send(res, 200, { isSuccess: false,
          message: "قصة الحالة لازم من 1 ل4000 حرف." });
      if (body.title != null) hakimCase.title = body.title;
      if (body.description != null) hakimCase.description = body.description;
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (hakimCase && hakimCaseMatch[2] === "notes" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      if (!body.note?.trim() || body.note.trim().length > 500)
        return send(res, 400, { isSuccess: false,
          message: "الملاحظة لازم من 1 ل500 حرف." });
      hakimTimeline = [{
        id: `28282828-2828-2828-2828-${String(hakimTimeline.length).padStart(12, "0")}`,
        occurredAt: new Date().toISOString(), eventType: "CaseNoteAdded",
        actorId: "29292929-2929-2929-2929-292929292929",
        actorName: "الحكيم", actorRole: "Hakim",
        fromStatus: null, toStatus: null, summary: body.note.trim(),
        data: null }, ...hakimTimeline];
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (hakimCase && hakimCaseMatch[2] === "timeline" && req.method === "GET") {
      const page = Number(url.searchParams.get("page") || 1);
      const pageSize = Number(url.searchParams.get("pageSize") || 50);
      const totalPages = Math.max(1, Math.ceil(hakimTimeline.length / pageSize));
      return send(res, 200, { isSuccess: true,
        data: hakimTimeline.slice((page - 1) * pageSize, page * pageSize),
        totalCount: hakimTimeline.length, totalPages, pageNumber: page,
        pageSize, hasPreviousPage: page > 1, hasNextPage: page < totalPages });
    }
    if (hakimCase && hakimCaseMatch[2] === "attachments" && req.method === "POST") {
      const count = (raw.match(/name="files"/g) || []).length;
      hakimCase.attachments = hakimCase.attachments ?? [];
      if (!count || hakimCase.attachments.length + count > 10)
        return send(res, 200, { isSuccess: false,
          message: "الحد الأقصى 10 ملفات للحالة." });
      for (let i = 0; i < count; i++) {
        const id = `30303030-3030-3030-3030-${String(hakimCase.attachments.length + i).padStart(12, "0")}`;
        hakimCase.attachments.push({ id,
          url: `/uploads/cases/mock-added-${id.slice(-4)}.jpg`,
          fileName: "صورة مضافة.jpg", contentType: "image/jpeg",
          kind: "Display", isDefault: false, hasOriginal: false });
      }
      hakimCase.attachmentUrls = hakimCase.attachments
        .filter((a) => a.kind !== "Evidence").map((a) => a.url);
      return send(res, 200, { isSuccess: true, data: true });
    }
    const attMatch = hakimCaseMatch?.[2]?.match(
      /^attachments\/([0-9a-f-]{36})(?:\/(default|kind|replace|original))?$/);
    if (hakimCase && attMatch) {
      hakimCase.attachments = hakimCase.attachments ?? [];
      const att = hakimCase.attachments.find((a) => a.id === attMatch[1]);
      if (!att) return send(res, 404, { isSuccess: false, message: "الصورة مش موجودة." });
      if (!attMatch[2] && req.method === "DELETE") {
        hakimCase.attachments = hakimCase.attachments.filter((a) => a.id !== att.id);
        hakimCase.attachmentUrls = hakimCase.attachments
          .filter((a) => a.kind !== "Evidence").map((a) => a.url);
        return send(res, 200, { isSuccess: true, data: true });
      }
      if (attMatch[2] === "default" && req.method === "PATCH") {
        if (att.kind === "Evidence")
          return send(res, 400, { isSuccess: false,
            message: "مستند الإثبات ما ينفعش يبقى غلاف." });
        hakimCase.attachments.forEach((a) => { a.isDefault = a.id === att.id; });
        hakimCase.defaultImageUrl = att.url;
        return send(res, 200, { isSuccess: true, data: true });
      }
      if (attMatch[2] === "kind" && req.method === "PATCH") {
        const body = JSON.parse(raw || "{}");
        if (!["Display", "Evidence"].includes(body.kind))
          return send(res, 400, { isSuccess: false,
            message: "تصنيف المرفق لازم يكون Display أو Evidence." });
        att.kind = body.kind;
        if (body.kind === "Evidence") att.isDefault = false;
        hakimCase.attachmentUrls = hakimCase.attachments
          .filter((a) => a.kind !== "Evidence").map((a) => a.url);
        return send(res, 200, { isSuccess: true, data: true });
      }
      if (attMatch[2] === "replace" && req.method === "POST") {
        if (!raw.includes('name="file"'))
          return send(res, 200, { isSuccess: false, message: "مفيش صورة في الطلب." });
        att.hasOriginal = true;
        att.url = att.url.replace(/\.jpg$/, "-blurred.jpg");
        hakimCase.attachmentUrls = hakimCase.attachments
          .filter((a) => a.kind !== "Evidence").map((a) => a.url);
        return send(res, 200, { isSuccess: true, data: att.url });
      }
      if (attMatch[2] === "original" && req.method === "GET") {
        if (!att.hasOriginal) return send(res, 404, { isSuccess: false });
        res.writeHead(200, { "Content-Type": "image/jpeg" });
        return res.end(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
      }
    }
    if (hakimCase && hakimCaseMatch[2] === "attachments/order"
        && req.method === "PUT") {
      const body = JSON.parse(raw || "{}");
      const ids = body.attachmentIds ?? [];
      const current = (hakimCase.attachments ?? []).map((a) => a.id);
      if (ids.length !== current.length
          || !current.every((id) => ids.includes(id)))
        return send(res, 200, { isSuccess: false,
          message: "الترتيب لازم يشمل كل صور الحالة." });
      hakimCase.attachments = ids.map(
        (id) => hakimCase.attachments.find((a) => a.id === id));
      hakimCase.attachmentUrls = hakimCase.attachments
        .filter((a) => a.kind !== "Evidence").map((a) => a.url);
      return send(res, 200, { isSuccess: true, data: true });
    }
    if (p === "/api/users/identity/pending" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: pendingIdentities });
    const identityReview = p.match(/^\/api\/users\/identity\/([0-9a-f-]{36})\/review$/);
    if (identityReview && req.method === "POST") {
      const found = pendingIdentities.find((x) => x.userId === identityReview[1]);
      if (!found)
        return send(res, 409, { isSuccess: false,
          message: "الهوية دي مش بانتظار المراجعة." });
      const body = JSON.parse(raw || "{}");
      if (!body.approve && !String(body.reason ?? "").trim())
        return send(res, 400, { isSuccess: false,
          code: "IDENTITY_REJECTION_REASON_REQUIRED",
          errors: ["IDENTITY_REJECTION_REASON_REQUIRED"],
          message: "سبب رفض الهوية إلزامي." });
      pendingIdentities = pendingIdentities.filter((x) => x.userId !== found.userId);
      const adminTarget = adminUsers.find((u) => u.id === found.userId);
      if (adminTarget)
        adminTarget.identityStatus = body.approve ? "Verified" : "Rejected";
      const owned = hakimCases.find((c) => c.createdBy === found.userId);
      if (owned) {
        owned.creatorIdentityStatus = body.approve ? "Verified" : "Rejected";
        if (body.approve) owned.isAwaitingIdentity = false;
      }
      return send(res, 200, { isSuccess: true, data: {
        userId: found.userId,
        identityStatus: body.approve ? "Verified" : "Rejected",
        rejectedReason: body.approve ? null : (body.reason ?? null) } });
    }

    // الدفعة 7: تبرعات الحكيم
    if (p === "/api/donations/pending" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: hakimDonations
        .filter((d) => d.status === "Pending")
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)) });
    if (p === "/api/donations/pending-pledges" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: hakimPledges
        .filter((x) => x.status === "Pending") });
    // كل التعهدات للإدارة: الأحدث أولًا وفلتر حالة اختياري
    if (p === "/api/donations/admin-pledges" && req.method === "GET") {
      let list = [...hakimPledges]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const st = url.searchParams.get("status");
      if (st) list = list.filter((x) => x.status === st);
      return send(res, 200, { isSuccess: true, data: list });
    }
    if (p === "/api/donations/admin" && req.method === "GET") {
      const sp = url.searchParams;
      let list = [...hakimDonations]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (sp.get("status")) list = list.filter((d) => d.status === sp.get("status"));
      if (sp.get("purpose")) list = list.filter((d) => d.purpose === sp.get("purpose"));
      if (sp.get("generalOnly") === "true")
        list = list.filter((d) => !d.caseId && !d.isSurplus);
      if (sp.get("search")) {
        const q = sp.get("search");
        list = list.filter((d) => (d.referenceCode ?? "").includes(q)
          || d.donorName.includes(q));
      }
      const page = Number(sp.get("page") || 1);
      const pageSize = Number(sp.get("pageSize") || 20);
      const purposes = ["Sadaqa", "ZakatMal", "ZakatFitr", "Feeding",
        "KaffaratYameen", "PlatformOperations"];
      const summary = {
        pendingCount: hakimDonations.filter((d) => d.status === "Pending").length,
        pendingTotal: hakimDonations.filter((d) => d.status === "Pending")
          .reduce((s2, d) => s2 + d.amount, 0),
        verifiedTotal: hakimDonations.filter((d) => d.status === "Verified")
          .reduce((s2, d) => s2 + d.amount, 0),
        byPurpose: purposes.map((purpose) => ({
          purpose,
          pendingCount: hakimDonations.filter(
            (d) => d.purpose === purpose && d.status === "Pending").length,
          pendingTotal: hakimDonations.filter(
            (d) => d.purpose === purpose && d.status === "Pending")
            .reduce((s2, d) => s2 + d.amount, 0),
          verifiedCount: hakimDonations.filter(
            (d) => d.purpose === purpose && d.status === "Verified").length,
          verifiedTotal: hakimDonations.filter(
            (d) => d.purpose === purpose && d.status === "Verified")
            .reduce((s2, d) => s2 + d.amount, 0),
        })),
      };
      return send(res, 200, {
        items: list.slice((page - 1) * pageSize, page * pageSize)
          .map((d) => ({ ...d, isGuest: d.isGuestDonation,
            expiresAt: d.confirmDeadline })),
        page, pageSize, totalCount: list.length, summary });
    }
    if (p === "/api/donations/funds-report" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: {
        wallets: [
          { category: "ZakatFund", balance: 8000, totalIn: 9000, totalOut: 1000 },
          { category: "SadaqaFund", balance: 12000, totalIn: 13000, totalOut: 1000 },
          { category: "CasesFund", balance: 4000, totalIn: 6000, totalOut: 2000 },
          { category: "OperationsFund", balance: 1000, totalIn: 1000, totalOut: 0 },
        ],
        zakatBalance: 8000, sadaqaBalance: 12000, operationsBalance: 1000,
        casesBalance: 4000, totalBalance: 25000,
        donationsByPurpose: [
          { purpose: "ZakatMal", count: 5, total: 8000, pendingCount: 1, pendingTotal: 500 },
          { purpose: "Sadaqa", count: 9, total: 12000, pendingCount: 2, pendingTotal: 800 },
        ] } });
    const donAction = p.match(
      /^\/api\/donations\/([0-9a-f-]{36})\/(verify|reject|extend|suspend)$/);
    if (donAction && req.method === "PATCH") {
      const d = hakimDonations.find((x) => x.id === donAction[1]);
      if (!d || d.status !== "Pending")
        return send(res, 200, { isSuccess: false,
          message: "التبرع ده مش بانتظار التأكيد." });
      if (donAction[2] === "verify") d.status = "Verified";
      if (donAction[2] === "suspend") {
        const reason = url.searchParams.get("reason");
        if (!reason?.trim())
          return send(res, 400, { isSuccess: false,
            code: "SUSPENSION_REASON_REQUIRED",
            errors: ["SUSPENSION_REASON_REQUIRED"],
            message: "سبب التعليق إلزامي." });
        d.isSuspended = true;
        d.suspensionReason = reason;
        d.suspendedAtUtc = new Date().toISOString();
        d.completionDeadlineUtc =
          new Date(Date.now() + 72 * 3600000).toISOString();
        d.isSuspensionOverdue = false;
      }
      if (donAction[2] === "reject") {
        const reason = url.searchParams.get("reason");
        if (!reason?.trim())
          return send(res, 400, { isSuccess: false,
            code: "REJECTION_REASON_REQUIRED",
            errors: ["REJECTION_REASON_REQUIRED"],
            message: "سبب الرفض إلزامي." });
        d.status = "Rejected";
        d.rejectReason = reason;
        d.needsHakimSettlement = false;
      }
      if (donAction[2] === "extend") {
        // تمديد ثابت +٧٢ من لحظة التمديد ويتكرر
        d.extendedAt = new Date().toISOString();
        const base = Date.now();
        if (d.isSuspended)
          d.completionDeadlineUtc =
            new Date(base + 72 * 3600000).toISOString();
        d.confirmDeadline = new Date(base + 72 * 3600000).toISOString();
        d.hoursLeftToConfirm = 72; d.isExpired = false;
        d.isSuspensionOverdue = false;
      }
      return send(res, 200, { isSuccess: true, data: d });
    }
    const pledgeAction = p.match(
      /^\/api\/donations\/pledges\/([0-9a-f-]{36})\/(accept|reject)$/);
    if (pledgeAction && req.method === "PATCH") {
      const pledge = hakimPledges.find((x) => x.id === pledgeAction[1]);
      if (!pledge || pledge.status !== "Pending")
        return send(res, 400, ["التعهد ده مش بانتظار المراجعة."]);
      pledge.status = pledgeAction[2] === "accept" ? "Verified" : "Rejected";
      pledge.rejectionReason = url.searchParams.get("reason");
      return send(res, 200, { isSuccess: true, data: pledge });
    }
    const refunded = p.match(
      /^\/api\/donations\/([0-9a-f-]{36})\/surplus\/refunded$/);
    if (refunded && req.method === "PATCH") {
      const d = hakimDonations.find((x) => x.id === refunded[1]);
      if (!d || d.surplusResolution !== "RefundRequested")
        return send(res, 200, { isSuccess: false,
          message: "الفائض ده مش طالب استرداد." });
      d.surplusResolution = "Refunded"; d.isSurplus = false;
      d.needsDonorChoice = false; d.status = "Cancelled";
      return send(res, 200, { isSuccess: true, data: d });
    }
    if (p.startsWith("/uploads/receipts/") && req.method === "GET") {
      res.writeHead(200, { "Content-Type": p.endsWith(".pdf")
        ? "application/pdf" : "image/jpeg" });
      return res.end("mock-receipt");
    }

    // طلبات التسجيل والاسترداد عند الحكيم (قرارا 2 و12)
    if (p === "/api/admin/registration-requests" && req.method === "GET") {
      const status = url.searchParams.get("status") || "PendingApproval";
      return send(res, 200, { isSuccess: true,
        data: registrationRequests.filter(
          (r) => r.registrationStatus === status) });
    }
    const regReview = p.match(
      /^\/api\/admin\/registration-requests\/([0-9a-f-]{36})\/review$/);
    if (regReview && req.method === "POST") {
      const target = registrationRequests.find((r) => r.userId === regReview[1]);
      if (!target)
        return send(res, 400, { isSuccess: false, message: "الطلب مش موجود." });
      const body = JSON.parse(raw || "{}");
      if (!body.approve && !String(body.reason ?? "").trim())
        return send(res, 400, { isSuccess: false,
          message: "سبب رفض التسجيل إلزامي." });
      target.registrationStatus = body.approve ? "Approved" : "Rejected";
      target.registrationRejectedReason = body.approve ? null : body.reason;
      const adminTarget = adminUsers.find((u) => u.id === target.userId);
      if (adminTarget) adminTarget.registrationStatus = target.registrationStatus;
      return send(res, 200, { isSuccess: true, data: target });
    }
    if (p === "/api/admin/password-reset-requests" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: passwordResetRequests });
    const resetReview = p.match(
      /^\/api\/admin\/password-reset-requests\/([0-9a-f-]{36})\/review$/);
    if (resetReview && req.method === "POST") {
      const idx = passwordResetRequests.findIndex((r) => r.id === resetReview[1]);
      if (idx < 0)
        return send(res, 400, { isSuccess: false, message: "الطلب مش موجود." });
      const body = JSON.parse(raw || "{}");
      passwordResetRequests.splice(idx, 1);
      if (!body.approve)
        return send(res, 200, { isSuccess: true, data: true });
      resetTokenState = "unused";
      return send(res, 200, { isSuccess: true, data: {
        resetToken: "mock-reset-token",
        resetPath: "/reset-password?token=mock-reset-token",
        expiresAtUtc: new Date(Date.now() + 30 * 60000).toISOString() } });
    }
    // الدفعة 8: إدارة الحكيم
    if (p === "/api/admin/users" && req.method === "GET") {
      const sp = url.searchParams;
      let list = [...adminUsers];
      if (sp.get("search")) {
        const q = sp.get("search");
        list = list.filter((u) => u.fullName.includes(q)
          || u.phoneNumber.includes(q));
      }
      if (sp.get("role") === "none") list = list.filter((u) => !u.role);
      else if (sp.get("role"))
        list = list.filter((u) => u.role === sp.get("role"));
      if (sp.get("status") === "active") list = list.filter((u) => u.isActive);
      if (sp.get("status") === "inactive")
        list = list.filter((u) => !u.isActive);
      if (sp.get("status") === "pending-registration")
        list = list.filter((u) => u.registrationStatus === "PendingApproval");
      if (sp.get("status") === "rejected-registration")
        list = list.filter((u) => u.registrationStatus === "Rejected");
      if (sp.get("identityStatus"))
        list = list.filter((u) =>
          u.identityStatus.toLowerCase()
            === sp.get("identityStatus").toLowerCase());
      const sort = sp.get("sort") || "newest";
      if (sort === "oldest")
        list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      else if (sort === "points") list.sort((a, b) => b.points - a.points);
      else if (sort === "deliveries")
        list.sort((a, b) =>
          b.verifiedDeliveriesCount - a.verifiedDeliveriesCount);
      else if (sort === "name")
        list.sort((a, b) => a.fullName.localeCompare(b.fullName, "ar"));
      else list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return send(res, 200, paged(list,
        Number(sp.get("pageNumber") || 1), Number(sp.get("pageSize") || 25)));
    }
    const adminUserMatch = p.match(
      /^\/api\/admin\/users\/([0-9a-f-]{36})(\/(status|role))?$/);
    if (adminUserMatch) {
      const target = adminUsers.find((u) => u.id === adminUserMatch[1]);
      if (!target)
        return send(res, 400, { isSuccess: false, message: "الحساب مش موجود." });
      const body = JSON.parse(raw || "{}");
      if (!adminUserMatch[2] && req.method === "PATCH") {
        if (body.role && body.role !== target.role
            && target.role === "Hakim"
            && adminUsers.filter((u) => u.role === "Hakim" && u.isActive).length <= 1)
          return send(res, 400, { isSuccess: false,
            message: "آخر حكيم شغال ما يتغيّرش دوره." });
        target.fullName = body.fullName ?? target.fullName;
        target.phoneNumber = body.phoneNumber ?? target.phoneNumber;
        if (body.role) target.role = body.role;
        return send(res, 200, { isSuccess: true, data: target });
      }
      if (adminUserMatch[3] === "role" && req.method === "PUT") {
        target.role = body.role;
        return send(res, 200, { isSuccess: true, data: target });
      }
      if (adminUserMatch[3] === "status" && req.method === "PATCH") {
        if (!body.isActive && target.role === "Hakim"
            && adminUsers.filter((u) => u.role === "Hakim" && u.isActive).length <= 1)
          return send(res, 400, { isSuccess: false,
            message: "آخر حكيم شغال ما يتعطّلش." });
        target.isActive = !!body.isActive;
        target.suspensionReason = body.isActive ? null : (body.reason ?? null);
        return send(res, 200, { isSuccess: true, data: target });
      }
    }
    if (p === "/api/admin/settings/app" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: appSettings });
    const appSettingMatch = p.match(/^\/api\/admin\/settings\/app\/(.+)$/);
    if (appSettingMatch && req.method === "PUT") {
      const key = decodeURIComponent(appSettingMatch[1]);
      const body = JSON.parse(raw || "{}");
      const setting = appSettings.find((x) => x.key === key);
      if (!setting)
        return send(res, 400, { isSuccess: false,
          message: "المفتاح مش متاح للتعديل من هنا." });
      if (key === "support.whatsappNumber") {
        if (!/^[1-9]\d{7,14}$/.test(body.value ?? "")
            || !body.displayValue)
          return send(res, 400, { isSuccess: false,
            message: "اكتب رقم واتساب بالصيغة الدولية من غير +، ورقم عرض مطابق له." });
        const display = appSettings.find(
          (x) => x.key === "support.whatsappDisplay");
        if (display) display.value = body.displayValue;
      }
      setting.value = body.value;
      setting.updatedAt = new Date().toISOString();
      return send(res, 200, { isSuccess: true, data: setting });
    }
    if (p === "/api/admin/settings/delivery-location-verification") {
      if (req.method === "GET")
        return send(res, 200, { isSuccess: true, data: deliveryLocationEnabled });
      if (req.method === "PUT") {
        deliveryLocationEnabled = !!JSON.parse(raw || "{}").enabled;
        return send(res, 200, { isSuccess: true, data: deliveryLocationEnabled });
      }
    }
    if (p === "/api/admin/settings/transfer-methods" && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: transferMethods });
    if (p === "/api/admin/settings/transfer-methods/change-logs"
        && req.method === "GET")
      return send(res, 200, { isSuccess: true, data: transferChangeLogs });
    if (p === "/api/admin/settings/transfer-methods" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      if (!body.kind || !body.number)
        return send(res, 400, { isSuccess: false,
          message: "اكتب نوع الطريقة ورقمها." });
      const method = {
        id: `25252525-2525-2525-2525-${String(transferMethods.length + 1).padStart(12, "0")}`,
        kind: body.kind, number: body.number,
        recipientName: body.recipientName ?? null,
        displayOrder: body.displayOrder ?? transferMethods.length + 1,
        isEnabled: true, noteInstruction: body.noteInstruction ?? null,
        paymentLink: body.paymentLink ?? null,
      };
      transferMethods.push(method);
      transferChangeLogs = [{
        id: `26262626-2626-2626-2626-${String(transferChangeLogs.length + 1).padStart(12, "0")}`,
        transferMethodId: method.id, action: "Created", actorId: null,
        changedAt: new Date().toISOString(), old: null,
        new: { kind: method.kind, number: method.number,
          recipientName: method.recipientName,
          noteInstruction: method.noteInstruction,
          paymentLink: method.paymentLink,
          isEnabled: true, displayOrder: method.displayOrder },
      }, ...transferChangeLogs];
      return send(res, 200, { isSuccess: true, data: method });
    }
    const transferMatch = p.match(
      /^\/api\/admin\/settings\/transfer-methods\/([0-9a-f-]{36})(\/enabled)?$/);
    if (transferMatch) {
      const method = transferMethods.find((m) => m.id === transferMatch[1]);
      if (!method)
        return send(res, 400, { isSuccess: false, message: "الطريقة مش موجودة." });
      const body = JSON.parse(raw || "{}");
      const before = { kind: method.kind, number: method.number,
        recipientName: method.recipientName,
        noteInstruction: method.noteInstruction,
        paymentLink: method.paymentLink ?? null,
        isEnabled: method.isEnabled, displayOrder: method.displayOrder };
      if (transferMatch[2] && req.method === "PATCH")
        method.isEnabled = !!body.isEnabled;
      else if (!transferMatch[2] && req.method === "PUT") {
        method.kind = body.kind ?? method.kind;
        method.number = body.number ?? method.number;
        method.recipientName = body.recipientName ?? null;
        method.displayOrder = body.displayOrder ?? method.displayOrder;
        method.noteInstruction = body.noteInstruction ?? null;
        method.paymentLink = body.paymentLink ?? null;
      } else return send(res, 404, { error: "not mocked", path: p });
      transferChangeLogs = [{
        id: `26262626-2626-2626-2626-${String(transferChangeLogs.length + 1).padStart(12, "0")}`,
        transferMethodId: method.id, action: "Updated", actorId: null,
        changedAt: new Date().toISOString(), old: before,
        new: { kind: method.kind, number: method.number,
          recipientName: method.recipientName,
          noteInstruction: method.noteInstruction,
          paymentLink: method.paymentLink ?? null,
          isEnabled: method.isEnabled, displayOrder: method.displayOrder },
      }, ...transferChangeLogs];
      return send(res, 200, { isSuccess: true, data: method });
    }
    if (p === "/api/admin/test-exemptions" && req.method === "GET")
      return send(res, 200, testExemptions);
    if (p === "/api/admin/test-exemptions" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      if ((body.type === "device" && !body.fingerprint)
          || (body.type === "account" && !body.accountIdentifier))
        return send(res, 400, { isSuccess: false,
          message: "اكتب معرّف الجهاز أو الحساب." });
      const item = {
        id: `27272727-2727-2727-2727-${String(testExemptions.length + 1).padStart(12, "0")}`,
        type: body.type, label: body.label ?? "",
        preview: body.type === "device"
          ? String(body.fingerprint).slice(0, 8)
          : String(body.accountIdentifier).replace(/^(\d{3})\d+(\d{2})$/, "$1••••••$2"),
        createdAtUtc: new Date().toISOString(),
      };
      testExemptions.push(item);
      return send(res, 200, item);
    }
    const exemptionMatch = p.match(
      /^\/api\/admin\/test-exemptions\/([0-9a-f-]{36})$/);
    if (exemptionMatch && req.method === "DELETE") {
      const idx = testExemptions.findIndex((x) => x.id === exemptionMatch[1]);
      if (idx < 0)
        return send(res, 404, { isSuccess: false, message: "الاستثناء مش موجود." });
      testExemptions.splice(idx, 1);
      res.writeHead(204); return res.end();
    }
    if (p === "/api/admin/rate-limit-settings") {
      if (req.method === "GET")
        return send(res, 200, { enabled: rateLimitEnabled });
      if (req.method === "PUT") {
        rateLimitEnabled = !!JSON.parse(raw || "{}").enabled;
        return send(res, 200, { enabled: rateLimitEnabled });
      }
    }
    if (p === "/api/admin/logs" && req.method === "GET") {
      const sp = url.searchParams;
      let list = [...errorLogs];
      if (sp.get("category"))
        list = list.filter((l) => l.category === sp.get("category"));
      if (sp.get("search"))
        list = list.filter((l) => (l.path ?? "").includes(sp.get("search")));
      return send(res, 200, paged(list,
        Number(sp.get("pageNumber") || 1), Number(sp.get("pageSize") || 25)));
    }
    // محاكاة تفاوض SignalR: العميل الحقيقي في المتصفح بس،
    // والسموك بيحاكي الأحداث على منطق الدفعة مباشرة
    if (p === "/hubs/cases/negotiate" && req.method === "POST")
      return send(res, 200, { connectionId: "mock-conn", connectionToken: "mock-token",
        negotiateVersion: 1, availableTransports: [] });
    return send(res, 404, { error: "not mocked", path: p });
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.MOCK_API_PORT || 4010);
  startMockApi(port).then(() => console.log(`mock api on http://127.0.0.1:${port}`));
}
