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

export function startMockApi(port = 4010) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const chunks = [];
    if (req.headers["content-length"] || req.headers["transfer-encoding"])
      for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    requests.push({ method: req.method, path: url.pathname, headers: req.headers, raw });
    const p = url.pathname;

    if (p === "/api/cases" && req.method === "GET") return send(res, 200, { data: [waselCase] });
    if (p === `/api/cases/${caseId}` && req.method === "GET") return send(res, 200, { data: waselCase });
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
    if (p === "/api/cases" && req.method === "POST")
      return send(res, 200, { data: { id: caseId } });
    if (p === "/api/auth/login" || p === "/api/auth/register" || p === "/api/auth/refresh")
      return send(res, 200, { data: { token: "test-token", refreshToken: "test-refresh" } });
    if (p === "/api/auth/logout") return send(res, 200, { data: true });
    if (p.startsWith("/api/donations/my-") || p === "/api/donations/guest-mine")
      return send(res, 200, { data: [] });
    return send(res, 404, { error: "not mocked", path: p });
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.MOCK_API_PORT || 4010);
  startMockApi(port).then(() => console.log(`mock api on http://127.0.0.1:${port}`));
}
