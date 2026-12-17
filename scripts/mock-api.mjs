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
const allCases = [coveredCase, waselCase, urgentCase];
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
      let list = allCases.filter((c) =>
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
    if (p === "/api/donations/surplus/redirect" || p === "/api/donations/surplus/refund-request")
      return send(res, 200, { data: { paymentCode: "W-TEST-1" } });
    if (p === "/api/donations/track")
      return send(res, 200, { data: { paymentCode: url.searchParams.get("code"),
        status: "Pending", amount: 100 } });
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
    if (p.startsWith("/api/donations/my-"))
      return send(res, 200, { data: [] });
    return send(res, 404, { error: "not mocked", path: p });
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.MOCK_API_PORT || 4010);
  startMockApi(port).then(() => console.log(`mock api on http://127.0.0.1:${port}`));
}
