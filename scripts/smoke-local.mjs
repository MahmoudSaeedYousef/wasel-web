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
                      "/login", "/register", "/my", "/create-case", "/privacy", "/terms"]) {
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

  const cc = new FormData();
  cc.set("title", "طلب اختبار");
  cc.append("displayImages", new Blob(["x"], { type: "image/png" }), "a.png");
  cc.append("evidenceDocuments", new Blob(["y"], { type: "image/png" }), "b.png");
  res = await fetch(`${API}/api/cases`, { method: "POST", body: cc });
  assert.equal(res.status, 200);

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
  for (const s of ["displayImages", "evidenceDocuments"])
    assert.ok(create.includes(s), `create-case-flow missing ${s}`);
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

