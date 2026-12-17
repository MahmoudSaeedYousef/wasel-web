// اختبار دخان محلي كامل: محاكاة باك إند + بناء Next.js عليها + فحص الصفحات
// وعقود التدفقات (تبرع/طابور/إنشاء حالة). ما بيبعتش أي حاجة للإنتاج.
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert";


const API = "http://127.0.0.1:4010";
const WEB = "http://127.0.0.1:3100";
const env = { ...process.env, NEXT_PUBLIC_API_BASE: API, NEXT_PUBLIC_SITE_URL: WEB };

const mock = spawn("node", ["scripts/mock-api.mjs"], { stdio: "pipe" });
await new Promise((r) => setTimeout(r, 800));
let web;
try {
  console.log("== build against mock api ==");
  execFileSync("npm", ["run", "build"], { stdio: "inherit", env });

  web = spawn("node_modules/.bin/next", ["start", "-p", "3100"], { env, stdio: "pipe" });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(WEB)).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 1000));
    if (i === 59) throw new Error("web did not start");
  }

  console.log("== pages ==");
  const caseId = "11111111-1111-1111-1111-111111111111";
  for (const path of ["/", "/cases", `/cases/${caseId}`, "/donate", "/track",
                      "/login", "/register", "/my", "/create-case", "/privacy", "/terms",
                      "/account", "/account/profile", "/account/identity",
                      "/account/delete", "/account/change-password"]) {
    const res = await fetch(WEB + path);
    assert.equal(res.status, 200, `${path} -> ${res.status}`);
    const html = await res.text();
    assert.ok(html.includes("واصل"), `${path} missing brand`);
    console.log("ok", path);
  }
  const casePage = await (await fetch(`${WEB}/cases/${caseId}`)).text();
  assert.ok(casePage.includes("/download/wasel.apk"),
    "case page missing app download link");
  assert.ok(casePage.includes("نزّل تطبيق واصل"),
    "case page missing app download button");
  const home = await (await fetch(WEB)).text();
  assert.ok(home.includes("حالة اختبار محلية"), "home renders mock case");
  assert.ok(home.includes("مفيش نسبة"), "home shows no-percentage promise");
  // الدفعة 0: شريط سفلي بـ«حسابي»، بطاقة صادقة من غير «اتجمع»،
  // ومسار «أتممت الدفع بالفعل» ظاهر في الحالة مكتملة التعهدات
  assert.ok(home.includes("bottomnav") && home.includes("حسابي"),
    "home missing bottom nav with account tab");
  assert.ok(home.includes("مؤكد وصل") && home.includes("تعهدات قيد التأكيد"),
    "case card must split confirmed from pledged");
  assert.ok(!home.includes("اتجمع"), "case card must not say اتجمع");
  const coveredId = "55555555-5555-5555-5555-555555555555";
  const coveredPage = await (await fetch(`${WEB}/cases/${coveredId}`)).text();
  assert.ok(coveredPage.includes("حوّلت فعلًا؟ سجّل دفعتك"),
    "covered case must show already-paid path");
  assert.ok(coveredPage.includes("أتممت الدفع بالفعل"),
    "covered case must show already-paid submit");
  const casesPage = await (await fetch(`${WEB}/cases`)).text();
  assert.ok(casesPage.includes("مفتوحة للتبرع") && casesPage.includes("رتّب حسب"),
    "cases page missing server filters/sort");

  console.log("== flow contracts against mock ==");
  const form = new FormData();
  form.set("amount", "100"); form.set("purpose", "Sadaqa");
  form.set("transferMethodId", "33333333-3333-3333-3333-333333333333");
  form.set("caseId", caseId); form.set("alreadyPaid", "false");
  form.set("receipt", new Blob(["fake"], { type: "image/png" }), "receipt.png");
  let res = await fetch(`${API}/api/donations/guest`, {
    method: "POST", body: form,
    headers: { "X-Device-Id": "smoke-device", "Idempotency-Key": "smoke-1" } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).data.paymentCode, "W-TEST-1");

  res = await fetch(`${API}/api/cases/${caseId}/donation-queue`, { method: "POST" });
  const q = await res.json();
  assert.equal(q.state, "active"); assert.ok(q.queueEntryId);

  // الدفعة 2: إنشاء حالة بالحقول الكاملة، والهوية غير الموثقة تحفظها
  // مخفية بانتظار التأكيد، وطلباتي بحالاتها وسبب الرفض
  const cc = new FormData();
  cc.set("title", "طلب اختبار");
  cc.set("description", "وصف طلب الاختبار");
  cc.set("caseType", "PhysicalItem");
  cc.set("targetAmount", "0");
  cc.set("beneficiaryContact", "01000000000");
  cc.set("beneficiaryAddress", "زاوية البقلي، بجوار المسجد");
  cc.set("consentAcknowledged", "true");
  cc.set("extraDetailsJson", JSON.stringify({
    relationToCase: "أنا صاحب الحالة", familyMembers: "4" }));
  cc.set("caseItemsJson", JSON.stringify([
    { name: "بطانية", targetAmount: 20, estimatedCost: 300 },
    { name: "كرتونة مواد غذائية", targetAmount: 15, estimatedCost: 0 }]));
  cc.append("displayImages", new Blob(["x"], { type: "image/png" }), "a.png");
  cc.append("evidenceDocuments", new Blob(["y"], { type: "image/png" }), "b.png");
  res = await fetch(`${API}/api/cases`, { method: "POST", body: cc,
    headers: { "Idempotency-Key": "smoke-case-1" } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).data.isAwaitingIdentity, true,
    "unverified identity must hold case awaiting identity");

  res = await fetch(`${API}/api/cases/mine?pageNumber=1&pageSize=20`);
  assert.equal(res.status, 200);
  const mine = (await res.json()).data;
  assert.equal(mine.length, 4, "my cases list");
  assert.ok(mine.some((c) => c.isAwaitingIdentity), "mine shows awaiting identity");
  assert.ok(mine.some((c) => c.status === "Rejected" && c.rejectionReason),
    "mine shows rejection reason to owner");
  const ownerId = "88888888-8888-8888-8888-888888888888";
  const ownerPage = await (await fetch(`${WEB}/cases/${ownerId}`)).text();
  assert.ok(!ownerPage.includes("01099999999") && !ownerPage.includes("عنوان خاص للاختبار"),
    "owner private data must never render in public SSR page");

  // الدفعة 1: عقود حسابي والهوية والحذف وتغيير كلمة السر على المحاكاة
  res = await fetch(`${API}/api/auth/register`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fullName: "مستخدم اختبار", phoneNumber: "01000000000",
      password: "old-password-1", village: "زاوية البقلي" }) });
  assert.equal(res.status, 200);
  assert.ok((await res.json()).data.token, "register returns token without OTP");

  res = await fetch(`${API}/api/users/profile`);
  const prof = (await res.json()).data;
  assert.equal(prof.identityStatus, "NotSubmitted");
  assert.equal(prof.village, "زاوية البقلي");
  assert.ok(!("identityImageUrl" in prof), "profile must never expose identity image");

  const idForm = new FormData();
  idForm.set("identityImage", new Blob(["fake"], { type: "image/png" }), "card.png");
  res = await fetch(`${API}/api/users/identity`, { method: "POST", body: idForm });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).data.identityStatus, "Pending");
  const idForm2 = new FormData();
  idForm2.set("identityImage", new Blob(["fake"], { type: "image/png" }), "card.png");
  res = await fetch(`${API}/api/users/identity`, { method: "POST", body: idForm2 });
  assert.equal(res.status, 409, "second identity upload while pending is 409");

  res = await fetch(`${API}/api/account/deletion-request`);
  assert.equal(res.status, 404, "no deletion request yet");
  res = await fetch(`${API}/api/account/deletion-request`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "wrong" }) });
  assert.equal(res.status, 401, "deletion with wrong password is 401");
  res = await fetch(`${API}/api/account/deletion-request`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "old-password-1" }) });
  assert.equal(res.status, 200);
  const del = (await res.json()).data;
  assert.equal(del.status, "scheduled");
  assert.ok(new Date(del.scheduledDeletionAt) > new Date(), "deletion scheduled ahead");
  res = await fetch(`${API}/api/account/deletion-request`, { method: "DELETE" });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).data.status, "cancelled");

  res = await fetch(`${API}/api/auth/change-password`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "wrong", newPassword: "new-password-1",
      refreshToken: "test-refresh" }) });
  assert.equal(res.status, 400, "change password with wrong current is 400");
  res = await fetch(`${API}/api/auth/change-password`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "old-password-1",
      newPassword: "new-password-1", refreshToken: "test-refresh" }) });
  assert.equal(res.status, 200);
  const rotated = (await res.json()).data;
  assert.equal(rotated.token, "test-token-2", "change password rotates session");

  console.log("== source contract assertions ==");
  const donate = readFileSync("components/donate-flow.tsx", "utf8");
  for (const s of ["/api/donations/guest", "/api/donations/fund", "donation-queue",
                   "alreadyPaid", "queueEntryId", "Idempotency-Key",
                   "pagehide", "activeExpiresAtUtc", "queueError",
                   "idempotencyKey.current = null"])
    assert.ok(donate.includes(s), `donate-flow missing ${s}`);
  const surplus = readFileSync("components/surplus-choice.tsx", "utf8");
  assert.ok(surplus.includes("Idempotency-Key"), "surplus choice missing idempotency key");
  assert.ok(!surplus.includes("pageSize=60"), "surplus choice must not cap at 60 cases");
  const browser = readFileSync("components/cases-browser.tsx", "utf8");
  assert.ok(browser.includes("scanOpenCases"), "cases browser must scan server pages");
  const myFlow = readFileSync("components/my-flow.tsx", "utf8");
  assert.ok(myFlow.includes("جزء من بياناتك ما اتحمّلش"), "my-flow must warn on partial failure");
  const create = readFileSync("components/create-case-flow.tsx", "utf8");
  for (const s of ["displayImages", "evidenceDocuments", "caseItemsJson",
                   "relationToCase", "familyMembers", "يلزم إنشاء حساب لإرسال هذا الطلب",
                   "رفضت صورة هويتك", "تم إرسال الحالة بنجاح للمراجعة",
                   "CASE_DRAFT_KEY", "DRAFT_TTL_MS", "savedAt",
                   "idempotencyKey.current = null", "isEgyptianMobile",
                   "الحد الأقصى لعدد بنود الحالة ٥٠ بندا",
                   "لا تظهر للعامة أبدًا", "returnTo=%2Fcreate-case"])
    assert.ok(create.includes(s), `create-case-flow missing ${s}`);
  const myCasesSrc = readFileSync("components/my-cases.tsx", "utf8");
  for (const s of ["/api/cases/mine", "بانتظار تأكيد الهوية", "سبب الرفض",
                   "تقديم طلب جديد", "٣ حالات مفتوحة"])
    assert.ok(myCasesSrc.includes(s), `my-cases missing ${s}`);
  assert.ok(myFlow.includes("طلباتي") && myFlow.includes("تبرعاتي"),
    "my-flow must have donations/requests tabs");
  const ownerGate = readFileSync("components/owner-case-gate.tsx", "utf8");
  for (const s of ["طلبك", "بياناتك الخاصة — لا تظهر للعامة", "createdBy",
                   "/api/users/profile", "OwnerCaseFallback", "مشاركة الحالة"])
    assert.ok(ownerGate.includes(s), `owner-case-gate missing ${s}`);
  const casePageSrc = readFileSync("app/cases/[id]/page.tsx", "utf8");
  assert.ok(casePageSrc.includes("OwnerCaseGate") && casePageSrc.includes("OwnerCaseFallback"),
    "case page must use owner gate and fallback");
  const clientSrc = readFileSync("lib/client.ts", "utf8");
  assert.ok(clientSrc.includes("CASE_DRAFT_KEY")
    && clientSrc.includes("removeItem(CASE_DRAFT_KEY)"),
    "logout must clear case draft");
  const client = readFileSync("lib/client.ts", "utf8");
  for (const s of ["X-Device-Id", "/api/auth/refresh", "wasel-device-id",
                   "wasel-auth-changed", "wasel-auth-user"])
    assert.ok(client.includes(s), `client missing ${s}`);
  const auth = readFileSync("lib/auth.tsx", "utf8");
  for (const s of ["AuthProvider", "useAuth", "pageshow", "storage", "focus"])
    assert.ok(auth.includes(s), `auth missing ${s}`);
  const layout = readFileSync("app/layout.tsx", "utf8");
  assert.ok(layout.includes("AuthProvider") && layout.includes("HeaderAuth"),
    "layout missing unified auth");
  for (const path of ["components/donate-flow.tsx", "components/create-case-flow.tsx",
                      "components/my-flow.tsx", "components/auth-flow.tsx"]) {
    assert.ok(readFileSync(path, "utf8").includes("useAuth"), `${path} missing useAuth`);
  }

  // الدفعة 1: عقود المصدر — حسابي والهوية والحذف وreturnTo
  const account = readFileSync("components/account-flow.tsx", "utf8");
  for (const str of ["/account/profile", "/account/change-password", "/account/delete",
                     "الملف الشخصي", "طلب حذف الحساب"])
    assert.ok(account.includes(str), `account-flow missing ${str}`);
  const profileFlow = readFileSync("components/profile-flow.tsx", "utf8");
  assert.ok(profileFlow.includes("readonly-field"), "profile must be read-only");
  assert.ok(!profileFlow.includes("حفظ التعديلات"), "profile must not offer editing");
  const identity = readFileSync("components/identity-flow.tsx", "utf8");
  for (const str of ["/api/users/identity", "identityImage", "بتتمسح فور اعتمادها",
                     "بانتظار مراجعة الحكيم", "سبب الرفض", "409"])
    assert.ok(identity.includes(str), `identity-flow missing ${str}`);
  assert.ok(!identity.includes("createObjectURL"),
    "identity image must never be previewed");
  const deletion = readFileSync("components/delete-account-flow.tsx", "utf8");
  for (const str of ["/api/account/deletion-request", "إيقاف فوري",
                     "حذف نهائي بعد 30 يومًا", "مجهول الهوية", "إلغاء طلب الحذف",
                     "لا، الاحتفاظ بحسابي"])
    assert.ok(deletion.includes(str), `delete-account-flow missing ${str}`);
  const guard = readFileSync("components/deletion-guard.tsx", "utf8");
  assert.ok(guard.includes("/account/delete"), "deletion guard must lock shell");
  const changePw = readFileSync("components/change-password-flow.tsx", "utf8");
  for (const str of ["/api/auth/change-password", "أي جهاز تاني", "setTokens"])
    assert.ok(changePw.includes(str), `change-password-flow missing ${str}`);
  const authFlow = readFileSync("components/auth-flow.tsx", "utf8");
  for (const str of ["safeReturnTo", "village", "أوافق على",
                     "هل نسيت كلمة المرور؟", "إعادة تعيين كلمة المرور",
                     "isEgyptianMobile"])
    assert.ok(authFlow.includes(str), `auth-flow missing ${str}`);
  assert.ok(!authFlow.includes("firebaseIdToken"), "register must not send OTP token");
  const accountLib = readFileSync("lib/account.ts", "utf8");
  assert.ok(accountLib.includes('startsWith("//")'),
    "safeReturnTo must reject protocol-relative URLs");
  const bottomNav = readFileSync("components/bottom-nav.tsx", "utf8");
  assert.ok(bottomNav.includes('href: "/account"'),
    "bottom nav account tab must go to real account page");

  // عقد nginx: Flutter Web على app.orderly365.top، و/app/ على wasel
  // مجرد تحويل دائم 301 ليه مع الحفاظ على باقي المسار والـquery string
  // (فـ/app/c/{id} يروح https://app.orderly365.top/c/{id}). ممنوع رجوع
  // خدمة ملفات Flutter من wasel: لا alias لملفات الإصدار، ولا try_files
  // لشل /app/، ولا ملف FCM service worker على جذر wasel.
  const nginx = readFileSync("deploy/nginx-wasel-locations.conf", "utf8");
  assert.ok(nginx.includes("location = /app {"),
    "nginx missing exact /app redirect location");
  assert.ok(nginx.includes(
    "return 301 https://app.orderly365.top/$is_args$args;"),
    "nginx /app must 301 to app root preserving query string");
  assert.ok(nginx.includes("location /app/ {"),
    "nginx missing /app/ redirect location");
  assert.ok(nginx.includes(
    "rewrite ^/app/(.*)$ https://app.orderly365.top/$1 permanent;"),
    "nginx /app/ must 301 to app preserving the rest of the path");
  assert.ok(!nginx.includes("alias"),
    "nginx must not serve Flutter files via alias on wasel");
  assert.ok(!nginx.includes("try_files"),
    "nginx must not SPA-fallback /app/ on wasel");
  assert.ok(!nginx.includes("/var/www/app-orderly365"),
    "nginx must not reference the Flutter release dir on wasel");
  assert.ok(!/location\s*=\s*\/firebase-messaging-sw\.js/.test(nginx),
    "nginx must not serve FCM service worker from wasel root");
  // مسارات الباك إند وNext تفضل موجودة زي ما هي.
  for (const s of ["location /api/ {", "location /c/ {", "location /hubs/ {",
                   "location /download/ {", "location = /health {",
                   "location = /ping {", "location /.well-known/ {",
                   "location / {"])
    assert.ok(nginx.includes(s), `nginx missing ${s}`);

  console.log("SMOKE OK");
} finally {
  web?.kill("SIGTERM");
  mock.kill("SIGTERM");
}

