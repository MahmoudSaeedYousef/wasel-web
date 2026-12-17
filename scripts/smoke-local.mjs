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
  const home = await (await fetch(WEB)).text();
  assert.ok(home.includes("حالة اختبار محلية"), "home renders mock case");
  assert.ok(home.includes("مفيش نسبة"), "home shows no-percentage promise");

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
                   "alreadyPaid", "queueEntryId", "Idempotency-Key"])
    assert.ok(donate.includes(s), `donate-flow missing ${s}`);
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

  // عقد nginx: alias بمجموعة التقاط + try_files في location regex
  // بيرجع 404 لكل ملف ثابت (خطوط أيقونات وصور مدمجة) حتى لو موجود.
  const nginx = readFileSync("deploy/nginx-wasel-locations.conf", "utf8");
  assert.ok(!/alias [^;]*\$1;[\s\S]{0,200}?try_files/.test(nginx),
    "nginx /app regex alias must not use try_files");
  for (const s of ["/app/assets/FontManifest.json", "/app/assets/AssetManifest.bin"])
    assert.ok(nginx.includes(s), `nginx missing ${s}`);

  console.log("SMOKE OK");
} finally {
  web?.kill("SIGTERM");
  mock.kill("SIGTERM");
}
