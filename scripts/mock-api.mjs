// محاكاة محلية لباك إند واصل — للاختبار بس، عمرها ما تلمس الإنتاج.
// بتحاكي أشكال الردود الموثقة من فرع pre-test وبتسجل الطلبات اللي وصلتها.
import { createServer } from "node:http";

export const requests = [];
const caseId = "11111111-1111-1111-1111-111111111111";
const waselCase = {
  id: caseId, title: "حالة اختبار محلية", description: "وصف تجريبي",
  targetAmount: 10000, collectedAmount: 6000, pledgedAmount: 500,
  remainingToPledge: 3500, status: "Published", caseType: "Monetary",
  createdAt: "2026-12-17T00:00:00Z", attachmentUrls: [], defaultImageUrl: null,
  donorsCount: 12, isUrgent: false, isAwaitingConfirmation: false,
  village: "زاوية البقلي", governorate: null, items: [],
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
    confirmDeadline: new Date(Date.now() + 46 * 3600000).toISOString(),
    hoursLeftToConfirm: 46, rejectionReason: null, requiresProof: false,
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
const authData = { token: "test-token", refreshToken: "test-refresh",
  fullName: "مستخدم اختبار", phoneNumber: "01000000000", role: "GeneralUser" };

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
      let list = (sp.get("statuses") || "").includes("NeedsResearch")
        ? researchCases.filter((c) => c.status === "NeedsResearch")
        : allCases.filter((c) =>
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
    if (p === "/api/settings/public") return send(res, 200, { data: {
      supportWhatsAppNumber: "201000000000", supportWhatsAppDisplay: "0100 000 0000",
      villageName: "زاوية البقلي", committeeName: "لجنة زكاة زاوية البقلي" } });
    if (p === "/api/settings/transfer-methods") return send(res, 200, { data: [{
      id: "33333333-3333-3333-3333-333333333333", kind: "VodafoneCash",
      number: "01000000000", recipientName: "واصل", noteInstruction: null, isEnabled: true }] });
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
    if (p === "/api/auth/login" || p === "/api/auth/register" || p === "/api/auth/refresh")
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
