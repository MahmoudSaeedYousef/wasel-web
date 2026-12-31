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
                      "/account/delete", "/account/change-password",
                      "/notifications", "/notifications/preferences", "/updates",
                      "/researcher",
                      "/researcher/13131313-1313-1313-1313-131313131313",
                      "/hakim/cases",
                      "/hakim/cases/17171717-1717-1717-1717-171717171717",
                      "/hakim/donations",
                      "/hakim/admin/users",
                      "/hakim/admin/users/20202020-2020-2020-2020-202020202020?phone=01044444444",
                      "/hakim/admin/settings",
                      "/hakim/admin/settings/transfer-methods",
                      "/hakim/admin/settings/test-exemptions",
                      "/hakim/admin/logs", "/how-it-works", "/legal", "/favorites", "/settings",
                      "/reset-password?token=mock-reset-token",
                      "/hakim/admin/registration-requests",
                      "/hakim/admin/password-reset-requests",
                      "/manifest.webmanifest"]) {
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
  // تناسق تفاصيل الحالة على الشاشة الكبيرة: عمود جانبي ثابت للأرقام،
  // عنوان ومشاركة في صف، تحميل شريط أفقي، والموبايل عمود واحد كما هو
  for (const cls of ["case-page", "case-head", "case-media", "case-story",
                     "case-side", "case-amounts", "case-goal", "case-download"])
    assert.ok(casePage.includes(cls), `case page missing layout class ${cls}`);
  const caseCss = readFileSync("app/globals.css", "utf8");
  for (const str of ["grid-template-columns:1.55fr 1fr",
                     '"head head" "actions actions" "owner owner"',
                     '"media side" "story side" "contrib side"',
                     ".case-page .case-actions{grid-area:actions;margin:14px 0 0;justify-content:flex-start;flex-wrap:nowrap}",
                     ".case-owner{grid-area:owner;min-width:0}",
                     ".case-side{grid-area:side;position:sticky;top:20px",
                     ".case-amounts .amt b{font-size:23px}",
                     ".case-page .case-download{grid-area:download;justify-self:stretch;width:100%;max-width:none"])
    assert.ok(caseCss.includes(str), `case desktop layout missing ${str}`);
  const home = await (await fetch(WEB)).text();
  assert.ok(home.includes("حالة اختبار محلية"), "home renders mock case");
  // قرار محمود 2026-12-19: النصوص دي اتشالت من الرئيسية والفوتر في كل الأحوال
  for (const gone of ["تبرع من المتصفح على طول", "نفس خطوات التطبيق بالظبط",
                      "مصاريف التشغيل منفصلة", 'class="trust"',
                      "🌙", "🌾", "💧", "🍞", "🤲", "⚙️", "🎁"])
    assert.ok(!home.includes(gone), `home must not show removed text: ${gone}`);
  // معاينة مبادئ التصميم المعتمدة: سطر اللجنة وأيقونات خطية وكلاسات معزولة
  for (const str of ["hero-eyebrow", "لجنة زكاة زاوية البقلي", "home-types",
                     "home-tile", "home-steps", "home-step"])
    assert.ok(home.includes(str), `home missing design-preview element: ${str}`);
  // الدفعة 0: شريط سفلي بـ«حسابي»، بطاقة صادقة من غير «اتجمع»،
  // ومسار «أتممت الدفع بالفعل» ظاهر في الحالة مكتملة التعهدات
  assert.ok(home.includes("bottomnav") && home.includes("حسابي"),
    "home missing bottom nav with account tab");
  assert.ok(home.includes("مؤكد وصل") && home.includes("تعهدات قيد التأكيد"),
    "case card must split confirmed from pledged");
  assert.ok(!home.includes("اتجمع"), "case card must not say اتجمع");
  // الأربعة من رئيسية الموبايل: حملة الأسبوع بأهم عاجلة مفتوحة،
  // تتبع في الهيدر، أرقام شغالة/عاجلة، وسطر أثرك للمسجل بس
  for (const str of ["حملة الأسبوع", "home-featured", "حالة عاجلة للاختبار",
                     "اكتمل 60٪ من الهدف", "track-link", 'aria-label="تابع تبرعك"'])
    assert.ok(home.includes(str), `home missing mobile-parity element: ${str}`);
  const homePageSrc = readFileSync("app/page.tsx", "utf8");
  // قسم إحصائيات القرية مخفي مؤقتًا بقرار محمود 2026-12-30 ورا فلاج:
  // الفحص يتبع الفلاج، ظاهر يبقى لازم يظهر، مخفي يبقى لازم ما يظهرش
  const showVillageStats =
    /SHOW_HOME_VILLAGE_STATS\s*=\s*true/.test(homePageSrc);
  for (const str of ["5 حالات شغالة دلوقتي", "stats-chip", "stats-4",
                     "stat-urgent", "حالات عاجلة"])
    assert.equal(home.includes(str), showVillageStats,
      `home village-stats element visibility must follow flag: ${str}`);
  assert.ok(readFileSync("components/featured-urgent.tsx", "utf8")
      .includes("كن أول من يتبرع")
    && homePageSrc.includes("c.id !== featured?.id")
    && homePageSrc.includes("urgent: true"),
    "featured urgent: first-donor text, grid dedupe, urgent filter");
  // نصوص «بلّغ عن حالة» المعتمدة حرفيًا (قرار محمود 2026-12-28)
  const reportSrc = readFileSync("components/case-report-flow.tsx", "utf8");
  for (const str of ["بلّغ عن حالة",
                     "تعرف أسرة أو شخص محتاج مساعدة؟ ساعدنا نوصل له",
                     "اسم الأسرة أو الشخص *", 'placeholder="اكتب الاسم"',
                     "رقم للتواصل *", 'placeholder="01xxxxxxxxx"',
                     "رقم هاتف يمكن للإدارة التواصل من خلاله مع الأسرة، ولن يظهر",
                     "العنوان أو المنطقة *", 'placeholder="اكتب العنوان أو المنطقة"',
                     "تفاصيل الاحتياج *",
                     "وضّح طبيعة الاحتياج وأي تفاصيل تساعد اللجنة على فهم الحالة.",
                     "الأسرة موافقة على تواصل إدارة اللجنة معها بخصوص الحالة.",
                     "ماذا يحدث بعد الإرسال؟",
                     "تصل البيانات إلى إدارة اللجنة لمراجعتها والتحقق منها. إرسال",
                     "الحالة لا يعني اعتمادها أو نشرها.",
                     "إرسال البلاغ"])
    assert.ok(reportSrc.includes(str), `report-case text missing: ${str}`);
  for (const gone of ["إيه اللي محتاجينه؟", "ابعت البلاغ", "البلاغ بيوصل للإدارة", "إرسال الحالة للمراجعة"])
    assert.ok(!reportSrc.includes(gone), `report-case old text remains: ${gone}`);
  // نصوص المرحلة الأولى (2026-12-30): الإضافة للفريق، والزائر
  // والمستخدم العادي عندهم «بلّغ عن حالة» — لا وعد بإرسال طلب
  const phaseOneTexts = readFileSync("lib/site-texts.ts", "utf8");
  for (const str of ["أعرف أسرة محتاجة مساعدة، أعمل إيه؟",
                     "تصل الحالات إلى اللجنة من أهل القرية، ويضيفها فريق اللجنة",
                     "يبلّغ عن أسرة محتاجة عبر «بلّغ عن حالة»، ويتابع تبرعاته",
                     "الباحث والحكيم وحدهما من يضيفان الحالات رسميًا",
                     "البلاغ عن حالة ودراسة الحالة",
                     "البلاغ عبر «بلّغ عن حالة» لا يعني فتح حالة، ولا يعد بتواصل",
                     "تفاصيل يجمعها الباحث أو تصل عبر بلاغ",
                     "قد تتردد في طلب المساعدة من اللجنة"])
    assert.ok(phaseOneTexts.includes(str), `phase-one site text missing: ${str}`);
  for (const gone of ["كيف أقدّم حالة؟", "يمكن لأي مستخدم تقديم حالة",
                      "يقدم أهل القرية الحالات", "يطلب مساعدة، ويتابع تبرعاته وحالاته",
                      "طلب المساعدة ودراسة الحالة", "قد يقدمها صاحب الطلب"])
    assert.ok(!phaseOneTexts.includes(gone), `phase-one old site text remains: ${gone}`);
  const phaseOnePendingSrc = readFileSync("lib/account.ts", "utf8")
    + readFileSync("components/auth-flow.tsx", "utf8");
  assert.ok(!phaseOnePendingSrc.includes("إنشاء الحالات والتعهد العيني")
    && phaseOnePendingSrc.includes("تبلّغ عن أسرة محتاجة من غير حساب"),
    "pending/login copy must not promise case creation, must mention report");
  const phaseOneIdentitySrc = readFileSync("components/identity-flow.tsx", "utf8")
    + readFileSync("components/profile-flow.tsx", "utf8");
  for (const gone of ["إرسال طلباتك", "يمكنك إرسال الطلب", "تبعت طلب مساعدة", "صاحب الطلب شخص حقيقي"])
    assert.ok(!phaseOneIdentitySrc.includes(gone), `identity old text remains: ${gone}`);
  assert.ok(phaseOneIdentitySrc.includes("صاحب الحساب شخص حقيقي"),
    "identity copy must say account owner");
  const phaseOneMyCasesSrc = readFileSync("components/my-cases.tsx", "utf8");
  assert.ok(phaseOneMyCasesSrc.includes("لا توجد حالات مسجلة باسمك حتى الآن")
    && !phaseOneMyCasesSrc.includes("لسه ما قدمتش أي طلب مساعدة"),
    "my-cases empty text");
  const phaseOneGateSrc = readFileSync("components/add-case-gate.tsx", "utf8");
  assert.ok(phaseOneGateSrc.includes('href="/report-case">بلّغ عن حالة</Link>')
    && !phaseOneGateSrc.includes("اطلب مساعدة"), "gate must offer report-case");
  assert.ok(readFileSync("app/create-case/page.tsx", "utf8")
    .includes('title: "إضافة حالة"'), "create-case tab title");
  const impactSrc = readFileSync("components/home-impact.tsx", "utf8");
  for (const str of ["لم تساهم بعد. ابدأ بحالة واحدة", "شوف أثرك",
                     '"Verified"', '"Delivered"', 'status !== "authenticated"'])
    assert.ok(impactSrc.includes(str), `home-impact missing ${str}`);
  const homeCss = readFileSync("app/globals.css", "utf8");
  assert.ok(homeCss.includes(".track-link{display:none}")
    && homeCss.includes(".home-featured{grid-template-columns:1fr}"),
    "track icon mobile-only, featured stacks on mobile");
  // حملة الأسبوع شيب جوه البانر مش عنوان فوقه، والكارت كله قابل
  // للدوس وزر التبرع فوق الرابط الممتد بيشتغل لوحده
  assert.ok(!homePageSrc.includes("<h2>حملة الأسبوع</h2>")
    && readFileSync("components/featured-urgent.tsx", "utf8")
      .includes("home-featured-chip")
    && home.includes("⚡ حملة الأسبوع"),
    "campaign of week is a chip inside the banner, not a heading");
  assert.ok(homeCss.includes(".home-featured h3 a::after")
    && homeCss.includes(".home-featured .btn{position:relative;z-index:2}"),
    "whole featured card clickable, donate button stays separate");
  // قرار محمود 2026-12-28: الصغير يركز على حملة الأسبوع بس وقسم
  // الحالات يختفي، والكبير بالشبكة، وبلا حملة لا إخفاء. وزر
  // «كل الحالات» اتشال من الرئيسية بقرار محمود 2026-12-30
  assert.ok(homePageSrc.includes('featured ? " home-cases-sec-focus" : ""')
    && home.includes("home-cases-sec-focus")
    && !home.includes("home-cases-all")
    && !homePageSrc.includes("home-cases-all"),
    "home focus class only with featured, all-cases button removed");
  assert.ok(homeCss.includes("@media (max-width:860px){\n  .home-cases-sec-focus{display:none}")
    && !homeCss.includes(".home-cases-all"),
    "small screens hide whole cases section, large unaffected");
  const coveredId = "55555555-5555-5555-5555-555555555555";
  const coveredPage = await (await fetch(`${WEB}/cases/${coveredId}`)).text();
  assert.ok(coveredPage.includes("حوّلت فعلًا؟ سجّل دفعتك"),
    "covered case must show already-paid path");
  assert.ok(coveredPage.includes("أتممت الدفع بالفعل"),
    "covered case must show already-paid submit");
  // قرار محمود 2026-12-30: زر «أتممت الدفع بالفعل» في سياقه بس زي
  // الموبايل، مش دايمًا. التدفق العادي (حالة مفتوحة بلا طابور مقفول
  // وبلا مبلغ أكبر من المتبقي) ما يظهرش فيه الزر، وسياقاته في المصدر:
  // قفل طابور/مهلة/اكتمال/canRegisterAlreadyPaid/مبلغ أكبر من المتبقي.
  const normalCasePage = await (await fetch(`${WEB}/cases/${caseId}`)).text();
  assert.ok(normalCasePage.includes("تبرع للحالة دي")
    && !normalCasePage.includes(">أتممت الدفع بالفعل<"),
    "normal flow must not show already-paid toggle");
  const donateFlowSrc = readFileSync("components/donate-flow.tsx", "utf8");
  assert.ok(donateFlowSrc.includes("const showPaidToggle = paidMode || locked")
    && donateFlowSrc.includes("queue?.canRegisterAlreadyPaid === true")
    && donateFlowSrc.includes('queueState === "expired"')
    && donateFlowSrc.includes('queueState === "case_completed"')
    && donateFlowSrc.includes('queueState === "awaiting_confirmation"')
    && donateFlowSrc.includes("amt > remaining")
    && donateFlowSrc.includes("waselCase && !covered && showPaidToggle"),
    "already-paid toggle contexts missing");
  const casesPage = await (await fetch(`${WEB}/cases`)).text();
  assert.ok(casesPage.includes("مفتوحة للتبرع") && casesPage.includes("رتّب حسب"),
    "cases page missing server filters/sort");
  assert.ok(casesPage.includes("cases-chip-grid") && casesPage.includes("view-toggle")
    && casesPage.includes("cases-search") && casesPage.includes("زاوية البقلي"),
    "cases page missing compact filters/view toggle/brand subtitle");
  for (const label of ["عاجلة", "الكل", "كل الأنواع", "مساعدة مالية", "تبرع عيني", "حالة طبية", "غارمات", "قائمة", "شبكة", "الأحدث", "الأقرب لميعادها"])
    assert.ok(casesPage.includes(label), `cases page missing filter label ${label}`);
  // تناسق هيدر الموبايل: علامة وجرس 44، اسم 27، «حسابي» مخفي من
  // الهيدر (الشريط السفلي بس)، وزر دخول الزائر كبسولة 44 جنب الجرس
  const globalsCss = readFileSync("app/globals.css", "utf8");
  const headerAuthSrc = readFileSync("components/header-auth.tsx", "utf8");
  assert.ok(globalsCss.includes(".brand img{width:44px;height:44px}")
    && globalsCss.includes(".brand .name{font-size:27px}")
    && globalsCss.includes(".bell{width:44px;height:44px}")
    && globalsCss.includes(".header-actions{display:flex;align-items:center;gap:10px;margin-inline-start:auto}")
    && globalsCss.includes(".header-auth{display:none}")
    && globalsCss.includes(".header-login{height:44px"),
    "mobile header harmony rules missing");
  assert.ok(headerAuthSrc.includes("header-login") && headerAuthSrc.includes("header-account"),
    "header auth classes missing");

  // الدفعة 3: صفحة الحالة العينية ببنودها من غير نموذج مال
  const inKindId = "cccccccc-cccc-cccc-cccc-cccccccccccc";
  const inKindPage = await (await fetch(`${WEB}/cases/${inKindId}`)).text();
  assert.ok(inKindPage.includes("البنود المطلوبة") && inKindPage.includes("بطانية شتوية"),
    "in-kind case page must show items");
  assert.ok(inKindPage.includes("اتسلّم")
    && inKindPage.includes("محجوز ومستني التسليم")
    && inKindPage.includes("نسبة التغطية"),
    "in-kind case page must show delivered/reserved/remaining summary");
  assert.ok(!inKindPage.includes("تبرع للحالة دي"),
    "in-kind case page must not show money donate form");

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
  const registerBody = await res.json();
  assert.ok(registerBody.data.token, "register returns token without OTP");
  assert.equal(registerBody.data.registrationStatus, "PendingApproval",
    "new registration waits for hakim approval");
  assert.equal(registerBody.data.village, "زاوية البقلي",
    "registration village is saved and returned");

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

  // الدفعة 3: عقود العيني والتتبع والفائض على المحاكاة
  const item1 = "dddddddd-dddd-dddd-dddd-dddddddddddd";
  const item3 = "ffffffff-ffff-ffff-ffff-ffffffffffff";
  res = await fetch(`${API}/api/cases/${inKindId}`);
  const publicItems = (await res.json()).data.items;
  assert.ok(publicItems.length === 3 && !("id" in publicItems[0]),
    "guest case items must have no ids");
  res = await fetch(`${API}/api/cases/${inKindId}`,
    { headers: { Authorization: "Bearer test-token" } });
  const authItems = (await res.json()).data.items;
  assert.equal(authItems[0].id, item1, "authenticated case items carry ids");

  res = await fetch(`${API}/api/donations/my-pledges`);
  const pledges = (await res.json()).data;
  assert.ok(pledges.some((x) => x.status === "Pending"
    && x.confirmDeadline === null),
    "pending in-kind pledge has no auto-cancel deadline");
  assert.ok(pledges.some((x) => x.status === "Verified" && x.requiresProof),
    "my pledges accepted needs proof");
  assert.ok(pledges.some((x) => x.status === "Rejected" && x.rejectionReason),
    "my pledges rejected with reason");

  // تعهد أكبر من المتاح (المتبقي ناقص المعلّق) بيترفض، والمتاح بيعدي
  res = await fetch(`${API}/api/donations/pledge`, {
    method: "POST", headers: { "Content-Type": "application/json",
      "Idempotency-Key": "smoke-pledge-big" },
    body: JSON.stringify({ caseId: inKindId, caseItemId: item3,
      condition: "New", evidencePhotoUrl: null, quantity: 1, isAnonymous: false }) });
  assert.equal((await res.json()).isSuccess, false,
    "pledge beyond remaining minus pending must fail");
  res = await fetch(`${API}/api/donations/pledge`, {
    method: "POST", headers: { "Content-Type": "application/json",
      "Idempotency-Key": "smoke-pledge-1" },
    body: JSON.stringify({ caseId: inKindId, caseItemId: item1,
      condition: "New", evidencePhotoUrl: null, quantity: 2, isAnonymous: true }) });
  assert.equal((await res.json()).isSuccess, true, "pledge within available succeeds");

  // إلغاء المعلّق بس، ورفع إثبات المقبول مرة واحدة
  const pendingPledge = pledges.find((x) => x.status === "Pending");
  res = await fetch(`${API}/api/donations/cancel-pledge`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pledgeId: pendingPledge.id, caseId: inKindId,
      caseItemId: pendingPledge.caseItemId, quantity: pendingPledge.quantity }) });
  assert.equal((await res.json()).isSuccess, true, "cancel pending pledge");
  const acceptedPledge = pledges.find((x) => x.status === "Verified");
  const proofForm = new FormData();
  proofForm.set("proofImage", new Blob(["x"], { type: "image/png" }), "proof.png");
  res = await fetch(`${API}/api/donations/pledges/${acceptedPledge.id}/proof`,
    { method: "POST", body: proofForm });
  assert.equal((await res.json()).isSuccess, true, "upload pledge proof after accept");
  const proofForm2 = new FormData();
  proofForm2.set("proofImage", new Blob(["x"], { type: "image/png" }), "proof.png");
  res = await fetch(`${API}/api/donations/pledges/${acceptedPledge.id}/proof`,
    { method: "POST", body: proofForm2 });
  assert.equal(res.status, 400, "second proof upload must fail");

  // تتبع: معلّق بمهلة ورفع إيصال مرة واحدة، فائض، عيني، مرفوض، مسلّم
  res = await fetch(`${API}/api/donations/track?code=PENDAB`);
  let track = (await res.json()).data;
  assert.equal(track.hoursLeftToConfirm, 50, "track pending 72h window");
  assert.equal(track.canUploadReceipt, true, "track pending can upload receipt");
  const rcForm = new FormData();
  rcForm.set("receipt", new Blob(["x"], { type: "image/png" }), "r.png");
  res = await fetch(`${API}/api/donations/track/PENDAB/receipt`,
    { method: "POST", body: rcForm });
  assert.equal(res.status, 200, "upload receipt by code");
  const rcForm2 = new FormData();
  rcForm2.set("receipt", new Blob(["x"], { type: "image/png" }), "r.png");
  res = await fetch(`${API}/api/donations/track/PENDAB/receipt`,
    { method: "POST", body: rcForm2 });
  assert.equal(res.status, 409, "second receipt by code is 409");
  res = await fetch(`${API}/api/donations/track?code=KYNDAB`);
  track = (await res.json()).data;
  assert.equal(track.type, "InKind", "track in-kind by code");
  assert.equal(track.amount, 0, "in-kind track has no money amount");
  res = await fetch(`${API}/api/donations/track?code=REJABX`);
  track = (await res.json()).data;
  assert.ok(track.rejectionReason && track.canUploadReceipt === false,
    "rejected track shows reason and no re-upload");
  res = await fetch(`${API}/api/donations/track?code=SUSPAB`);
  track = (await res.json()).data;
  assert.equal(track.outcome, "SuspendedAwaitingAttachments",
    "track shows suspended outcome");
  assert.ok(track.isSuspended && track.suspensionReason
    && track.canUploadReceipt === true,
    "suspended track shows missing item and allows upload");
  const suspForm = new FormData();
  suspForm.set("receipt", new Blob(["x"], { type: "image/png" }), "r.png");
  res = await fetch(`${API}/api/donations/track/SUSPAB/receipt`,
    { method: "POST", body: suspForm });
  assert.equal(res.status, 200, "complete attachments by code while suspended");
  res = await fetch(`${API}/api/donations/track?code=SUSPAB`);
  track = (await res.json()).data;
  assert.ok(track.attachmentsCompletedAtUtc && !track.isSuspended,
    "completed suspension returns to hakim");

  // فائض: طلب استرداد ثم تغيير رأي وتحويل لحالة مشابهة
  res = await fetch(`${API}/api/donations/track?code=SURPAB`);
  track = (await res.json()).data;
  assert.equal(track.needsDonorChoice, true, "surplus awaits donor choice");
  res = await fetch(`${API}/api/donations/surplus/refund-request`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paymentCode: "SURPAB" }) });
  assert.equal((await res.json()).data.surplusResolution, "RefundRequested");
  res = await fetch(`${API}/api/donations/track?code=SURPAB`);
  track = (await res.json()).data;
  assert.equal(track.surplusResolution, "RefundRequested",
    "track shows refund requested after choice");
  res = await fetch(`${API}/api/donations/surplus/redirect`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paymentCode: "SURPAB",
      targetCaseId: "12121212-1212-1212-1212-121212121212" }) });
  const redirected = (await res.json()).data;
  assert.equal(redirected.surplusResolution, "Redirected",
    "change of mind redirect after refund request");
  res = await fetch(`${API}/api/donations/track?code=SURPAB`);
  track = (await res.json()).data;
  assert.equal(track.surplusResolution, "Redirected",
    "track refreshes after surplus resolution");


  // الدفعة 5: عقود الباحث على المحاكاة — مهامي وتقرير وتعذّر وتسليم
  console.log("== batch5 researcher contracts ==");
  res = await fetch(`${API}/api/cases?statuses=NeedsResearch&pageNumber=1&pageSize=10`);
  let tasks = await res.json();
  assert.equal(tasks.totalCount, 3, "researcher tasks NeedsResearch count");
  assert.ok(tasks.data.every((c) => c.status === "NeedsResearch"),
    "tasks are NeedsResearch only");
  res = await fetch(`${API}/api/cases?statuses=NeedsResearch&pageNumber=1&pageSize=1`);
  tasks = await res.json();
  assert.equal(tasks.data.length, 1, "tasks paginate");
  assert.equal(tasks.totalCount, 3, "tasks total survives pagination");
  const taskId = "13131313-1313-1313-1313-131313131313";
  res = await fetch(`${API}/api/cases/${taskId}`);
  const task = (await res.json()).data;
  assert.equal(task.beneficiaryContact, "01011111111",
    "visit contact reaches researcher");
  assert.ok(task.beneficiaryAddress, "visit address reaches researcher");
  // تقرير فاضي يترفض، وبنص و3 صور يعدي وينقل الحالة من مهامي
  const emptyReport = new FormData();
  emptyReport.set("fieldNotes", ""); emptyReport.set("isUrgent", "false");
  res = await fetch(`${API}/api/cases/${taskId}/report`,
    { method: "POST", body: emptyReport });
  assert.equal((await res.json()).isSuccess, false, "empty report rejected");
  const report = new FormData();
  report.set("fieldNotes", "زرت الأسرة والسكن غرفتين والدخل مساعدات أهل.");
  report.set("isUrgent", "false");
  for (let i = 0; i < 3; i++)
    report.append("photos", new Blob(["x"], { type: "image/png" }), `v${i}.png`);
  res = await fetch(`${API}/api/cases/${taskId}/report`,
    { method: "POST", body: report });
  assert.equal((await res.json()).isSuccess, true, "report with 3 photos succeeds");
  res = await fetch(`${API}/api/cases?statuses=NeedsResearch&pageNumber=1&pageSize=10`);
  assert.equal((await res.json()).totalCount, 2, "reported case leaves tasks");
  // تعذّر البحث بتأكيد الواجهة، والانتقال التاني ممنوع
  const unableId = "16161616-1616-1616-1616-161616161616";
  res = await fetch(
    `${API}/api/cases/${unableId}/status?status=UnableToResearch&researcherReport=`,
    { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, true, "unable to research succeeds");
  res = await fetch(
    `${API}/api/cases/${unableId}/status?status=UnableToResearch&researcherReport=`,
    { method: "PATCH" });
  assert.equal(res.status, 403, "second unable transition forbidden");
  // تأكيد تسليم: بلا صورة يترفض، أكبر من الجاهز يترفض، والجاهز يعدي
  const deliveryItem = "12121212-3434-3434-3434-343434343434";
  const noPhoto = new FormData();
  noPhoto.set("deliveredQuantity", "1");
  noPhoto.set("latitude", "0"); noPhoto.set("longitude", "0");
  res = await fetch(`${API}/api/donations/${deliveryItem}/confirm-delivery`,
    { method: "PATCH", body: noPhoto });
  assert.equal(res.status, 400, "delivery without photo rejected");
  const tooMany = new FormData();
  tooMany.set("deliveredQuantity", "99");
  tooMany.set("latitude", "0"); tooMany.set("longitude", "0");
  tooMany.set("deliveryPhoto", new Blob(["x"], { type: "image/png" }), "d.png");
  res = await fetch(`${API}/api/donations/${deliveryItem}/confirm-delivery`,
    { method: "PATCH", body: tooMany });
  assert.equal((await res.json()).isSuccess, false,
    "delivery beyond ready quantity rejected");
  const delivery = new FormData();
  delivery.set("deliveredQuantity", "2");
  delivery.set("latitude", "0"); delivery.set("longitude", "0");
  delivery.set("deliveryPhoto", new Blob(["x"], { type: "image/png" }), "d.png");
  res = await fetch(`${API}/api/donations/${deliveryItem}/confirm-delivery`,
    { method: "PATCH", body: delivery });
  assert.equal((await res.json()).isSuccess, true,
    "delivery without location still confirms");


  // الدفعة 6: عقود الحكيم على المحاكاة — مراحل وقرارات وصور وهوية
  console.log("== batch6 hakim contracts ==");
  const hakimPending = "17171717-1717-1717-1717-171717171717";
  const hakimPending2 = "18181818-1818-1818-1818-181818181818";
  const hakimPublished = "19191919-1919-1919-1919-191919191919";
  const attDisplay1 = "21212121-2121-2121-2121-212121212121";
  const attDisplay2 = "22222222-2222-2222-2222-222222222222";
  const attEvidence1 = "23232323-2323-2323-2323-232323232323";
  const stageCount = async (status) => {
    const r = await fetch(
      `${API}/api/cases?statuses=${status}&pageNumber=1&pageSize=1`);
    return (await r.json()).totalCount;
  };
  assert.equal(await stageCount("Pending"), 2, "review new stage count");
  assert.equal(await stageCount("NeedsResearch"), 1, "review research stage count");
  assert.equal(await stageCount("Researched"), 1, "review researched stage count");
  res = await fetch(`${API}/api/cases/${hakimPending}`);
  let hakimCase = (await res.json()).data;
  assert.equal(hakimCase.creatorIdentityStatus, "Pending",
    "creator identity status reaches hakim");
  assert.ok(hakimCase.beneficiaryContact, "private contact reaches hakim");
  assert.equal(hakimCase.attachments.length, 3, "attachments with kinds");
  assert.ok(!hakimCase.attachmentUrls.some((u) => u.includes("evidence")),
    "evidence never in public attachment urls");
  // طلب بحث من جديدة يعدي، ومن قيد البحث يترفض (سلوك الباك إند)
  res = await fetch(`${API}/api/cases/${hakimPending2}/requestFieldResearch`,
    { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, true, "research from new succeeds");
  res = await fetch(`${API}/api/cases/${hakimPending2}/requestFieldResearch`,
    { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, false,
    "research from in-research rejected by backend behavior");
  // إعادة بحث بعد تم البحث تعدي
  res = await fetch(
    `${API}/api/cases/13131313-1313-1313-1313-131313131313/requestFieldResearch`,
    { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, true, "re-research after researched");
  // رفض بسبب قصير يترفض، وبسبب كامل يعدي على حالة تعذّر البحث
  res = await fetch(
    `${API}/api/cases/16161616-1616-1616-1616-161616161616/reject`,
    { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "قصير" }) });
  assert.equal((await res.json()).isSuccess, false, "short reject reason rejected");
  res = await fetch(
    `${API}/api/cases/16161616-1616-1616-1616-161616161616/reject`,
    { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "تعذّر الوصول للأسرة والمستندات غير كافية." }) });
  assert.equal((await res.json()).isSuccess, true, "reject with full reason");
  // صور: إضافة عرض، غلاف إثبات يترفض، تصنيف، ترتيب ناقص يترفض وكامل يعدي
  const addForm = new FormData();
  addForm.append("files", new Blob(["x"], { type: "image/png" }), "new.png");
  res = await fetch(`${API}/api/cases/${hakimPending}/attachments`,
    { method: "POST", body: addForm });
  assert.equal((await res.json()).isSuccess, true, "hakim adds display image");
  res = await fetch(`${API}/api/cases/${hakimPending}`);
  hakimCase = (await res.json()).data;
  assert.equal(hakimCase.attachments.length, 4, "added image refetched");
  assert.ok(hakimCase.attachments.every((a) => a.kind !== "Evidence"
    || a.id === attEvidence1), "hakim additions enter as display");
  res = await fetch(
    `${API}/api/cases/${hakimPending}/attachments/${attEvidence1}/default`,
    { method: "PATCH" });
  assert.equal(res.status, 400, "evidence cannot become cover");
  res = await fetch(
    `${API}/api/cases/${hakimPending}/attachments/${attDisplay2}/kind`,
    { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "Evidence" }) });
  assert.equal((await res.json()).isSuccess, true, "reclassify display to evidence");
  res = await fetch(`${API}/api/cases/${hakimPending}`);
  hakimCase = (await res.json()).data;
  assert.ok(!hakimCase.attachmentUrls.some((u) => u.includes("mock-display-2")),
    "reclassified evidence leaves public urls");
  const allIds = hakimCase.attachments.map((a) => a.id);
  res = await fetch(`${API}/api/cases/${hakimPending}/attachments/order`,
    { method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attachmentIds: allIds.slice(1) }) });
  assert.equal((await res.json()).isSuccess, false,
    "order missing evidence rejected");
  res = await fetch(`${API}/api/cases/${hakimPending}/attachments/order`,
    { method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attachmentIds: [...allIds].reverse() }) });
  assert.equal((await res.json()).isSuccess, true, "full order including evidence");
  // تمويه: استبدال يحفظ الأصل، والأصل للحكيم بس
  const blurForm = new FormData();
  blurForm.set("file", new Blob(["x"], { type: "image/jpeg" }), "blurred.jpg");
  res = await fetch(
    `${API}/api/cases/${hakimPending}/attachments/${attDisplay1}/replace`,
    { method: "POST", body: blurForm });
  assert.equal((await res.json()).isSuccess, true, "blurred replace succeeds");
  res = await fetch(
    `${API}/api/cases/${hakimPending}/attachments/${attDisplay1}/original`);
  assert.equal(res.status, 200, "original served to hakim");
  res = await fetch(
    `${API}/api/cases/${hakimPending}/attachments/${attDisplay2}/original`);
  assert.equal(res.status, 404, "no original before blur");
  // ملاحظة وسجل أحداث
  res = await fetch(`${API}/api/cases/${hakimPending}/notes`,
    { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: "اتصلت بصاحب الحالة، والفاتورة هتوصل بكرة." }) });
  assert.equal((await res.json()).isSuccess, true, "case note saved");
  res = await fetch(`${API}/api/cases/${hakimPending}/timeline?page=1&pageSize=50`);
  const timeline = await res.json();
  assert.equal(timeline.data[0].eventType, "CaseNoteAdded", "note tops timeline");
  assert.ok(timeline.totalCount >= 2, "timeline has seed event");
  // هوية صاحب الحالة: طابور وموافقة تفك التعليق
  res = await fetch(`${API}/api/users/identity/pending`);
  const pendingIds = (await res.json()).data;
  assert.equal(pendingIds.length, 1, "pending identity queue");
  res = await fetch(
    `${API}/api/users/identity/${pendingIds[0].userId}/review`,
    { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approve: false, reason: "" }) });
  assert.equal(res.status, 400, "identity reject needs a reason");
  res = await fetch(
    `${API}/api/users/identity/${pendingIds[0].userId}/review`,
    { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approve: true, reason: null }) });
  assert.equal((await res.json()).data.identityStatus, "Verified",
    "identity approved");
  res = await fetch(`${API}/api/cases/${hakimPending}`);
  hakimCase = (await res.json()).data;
  assert.equal(hakimCase.isAwaitingIdentity, false, "identity approval unholds case");
  // اعتماد بعد تأكيد الواجهة، وإيقاف/إعادة نشر وحجب وعاجل وتعديل
  res = await fetch(`${API}/api/cases/${hakimPending}/approve`, { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, true, "approve publishes");
  res = await fetch(`${API}/api/cases/${hakimPublished}/publish`,
    { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished: false }) });
  assert.equal((await res.json()).isSuccess, true, "unpublish succeeds");
  res = await fetch(`${API}/api/cases/${hakimPublished}/visibility`,
    { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hideName: true, hideContact: true }) });
  assert.equal((await res.json()).isSuccess, true, "visibility saved");
  res = await fetch(`${API}/api/cases/${hakimPublished}/urgency`,
    { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isUrgent: true }) });
  assert.equal((await res.json()).isSuccess, true, "urgency saved");
  res = await fetch(`${API}/api/cases/${hakimPublished}`,
    { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "عنوان معدل للاختبار",
        description: "قصة معدلة للاختبار" }) });
  assert.equal((await res.json()).isSuccess, true, "title and story edited");
  res = await fetch(`${API}/api/cases/${hakimPublished}`);
  hakimCase = (await res.json()).data;
  assert.equal(hakimCase.isPublished, false, "unpublished state persists");
  assert.equal(hakimCase.hideName, true, "hide name persists");
  assert.equal(hakimCase.isUrgent, true, "urgent persists");


  // الدفعة 7: عقود تبرعات الحكيم على المحاكاة
  console.log("== batch7 hakim donations contracts ==");
  const don1 = "d1111111-1111-1111-1111-111111111111";
  const don2 = "d2222222-2222-2222-2222-222222222222";
  const surp1 = "d3333333-3333-3333-3333-333333333333";
  const surp2 = "d4444444-4444-4444-4444-444444444444";
  res = await fetch(`${API}/api/donations/pending`);
  let pendingDons = (await res.json()).data;
  assert.equal(pendingDons.length, 4, "pending donations incl surplus");
  assert.equal(pendingDons[0].id, don1, "pending oldest first");
  assert.equal(pendingDons.filter((d) => d.isSurplus).length, 2,
    "surplus separable in pending");
  assert.ok(pendingDons[0].receiptUrl && pendingDons[0].transferMethodNumber,
    "receipt and channel snapshot reach hakim");
  res = await fetch(`${API}/api/donations/pending-pledges`);
  let pendingPledges = (await res.json()).data;
  assert.equal(pendingPledges.length, 1, "pending pledges list");
  assert.equal(pendingPledges[0].hoursLeftBeforeAutoCancel, 0,
    "pledge auto-cancel is gone");
  // إدارة التعهدات: الكل الأحدث أولًا بحالة كل تعهد وفلتر حالة
  res = await fetch(`${API}/api/donations/admin-pledges`);
  let adminPledges = (await res.json()).data;
  assert.equal(adminPledges.length, 5, "admin pledges shows all");
  assert.equal(adminPledges[0].status, "Pending",
    "admin pledges newest first");
  assert.deepEqual(adminPledges.map((x) => x.status),
    ["Pending", "Verified", "Delivered", "Rejected", "Cancelled"],
    "admin pledges every status present");
  assert.ok(adminPledges.find((x) => x.status === "Rejected")
    .rejectionReason, "rejected pledge carries reason");
  res = await fetch(`${API}/api/donations/admin-pledges?status=Delivered`);
  adminPledges = (await res.json()).data;
  assert.equal(adminPledges.length, 1, "admin pledges status filter");
  assert.ok(adminPledges[0].proofPhotoUrl
    && adminPledges[0].proofSubmittedAt, "delivered proof fields");
  res = await fetch(`${API}/api/donations/admin?page=1&pageSize=20`);
  let adminDons = await res.json();
  assert.equal(adminDons.totalCount, 5, "admin donations total");
  assert.equal(adminDons.summary.byPurpose.length, 6, "summary six purposes");
  assert.ok(adminDons.summary.pendingTotal > 0, "summary pending total");
  res = await fetch(`${API}/api/donations/admin?search=PENDAB`);
  adminDons = await res.json();
  assert.equal(adminDons.totalCount, 1, "admin search by code");
  res = await fetch(`${API}/api/donations/admin?generalOnly=true`);
  adminDons = await res.json();
  assert.ok(adminDons.items.every((d) => !d.caseId && !d.isSurplus),
    "general only excludes cases and surplus");
  res = await fetch(`${API}/api/donations/funds-report`);
  const funds = (await res.json()).data;
  assert.equal(funds.totalBalance, 25000, "funds total balance");
  assert.equal(funds.wallets.length, 4, "funds wallets");
  // تعليق عملية الدفع بسبب إلزامي، والمبلغ يفضل معلّق محجوز
  res = await fetch(`${API}/api/donations/${don1}/suspend`, { method: "PATCH" });
  assert.equal(res.status, 400, "suspend needs a reason");
  res = await fetch(
    `${API}/api/donations/${don1}/suspend?reason=${encodeURIComponent("الإيصال قديم")}`,
    { method: "PATCH" });
  const suspendedDon = (await res.json()).data;
  assert.equal(suspendedDon.isSuspended, true, "donation suspended");
  assert.equal(suspendedDon.status, "Pending",
    "suspended donation stays pending with amount reserved");
  assert.ok(suspendedDon.completionDeadlineUtc,
    "suspension carries 72h completion deadline");
  // تمديد ثابت +٧٢ من لحظة التمديد ويتكرر
  res = await fetch(`${API}/api/donations/${don2}/extend`, { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, true, "extend ok");
  res = await fetch(`${API}/api/donations/${don2}/extend`, { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, true, "extend repeats");
  // رفض بسبب إلزامي، وبعده تأكيد المعلّقة
  res = await fetch(`${API}/api/donations/${don2}/reject`, { method: "PATCH" });
  assert.equal(res.status, 400, "donation reject needs a reason");
  res = await fetch(`${API}/api/donations/${don1}/verify`, { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, true, "verify pending");
  res = await fetch(`${API}/api/donations/${don1}/verify`, { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, false, "re-verify fails isSuccess");
  res = await fetch(
    `${API}/api/donations/${don2}/reject?reason=${encodeURIComponent("الإيصال مش واضح")}`,
    { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, true, "reject with reason");
  // تعهد: قبول يخرجه من المعلّق
  res = await fetch(
    `${API}/api/donations/pledges/d6666666-6666-6666-6666-666666666666/accept`,
    { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, true, "accept pledge");
  res = await fetch(`${API}/api/donations/pending-pledges`);
  assert.equal((await res.json()).data.length, 0, "pledge left pending");
  res = await fetch(`${API}/api/donations/admin-pledges?status=Verified`);
  assert.ok((await res.json()).data.some(
    (x) => x.id === "d6666666-6666-6666-6666-666666666666"),
    "accepted pledge stays in admin list as verified");
  // فائض: إغلاق مسترد لطلب الاسترداد بس، مش للمستني اختيار صاحبه
  res = await fetch(`${API}/api/donations/${surp1}/surplus/refunded`,
    { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, false,
    "cannot close surplus awaiting donor choice");
  res = await fetch(`${API}/api/donations/${surp2}/surplus/refunded`,
    { method: "PATCH" });
  assert.equal((await res.json()).isSuccess, true, "close refunded surplus");
  res = await fetch(`${API}/api/donations/pending`);
  pendingDons = (await res.json()).data;
  assert.ok(!pendingDons.some((d) => d.id === surp2),
    "refunded surplus left pending");


  // الدفعة 8: عقود إدارة الحكيم على المحاكاة
  console.log("== batch8 hakim admin contracts ==");
  res = await fetch(`${API}/api/admin/users?pageNumber=1&pageSize=25`);
  let adminUsersPage = await res.json();
  assert.equal(adminUsersPage.totalCount, 5, "admin users total");
  assert.equal(adminUsersPage.data[0].fullName, "أم أحمد للاختبار",
    "admin users newest first");
  res = await fetch(`${API}/api/admin/users?identityStatus=Pending&pageSize=1`);
  adminUsersPage = await res.json();
  // عقود الدفعة 6 وافقت على هوية أم أحمد قبلنا، فالطابور فاضي
  assert.equal(adminUsersPage.totalCount, 0, "pending identity count");
  res = await fetch(`${API}/api/admin/users?identityStatus=Rejected`);
  assert.equal((await res.json()).data[0].suspensionReason,
    "سبب تعطيل للاختبار", "rejected filter and suspension reason");
  res = await fetch(`${API}/api/admin/users?identityStatus=NotSubmitted`);
  assert.equal((await res.json()).totalCount, 1, "not-submitted filter");
  res = await fetch(`${API}/api/admin/users?role=Researcher&sort=points`);
  assert.equal((await res.json()).data[0].role, "Researcher",
    "role filter");
  res = await fetch(`${API}/api/admin/users?search=01055555555`);
  assert.equal((await res.json()).totalCount, 1, "search by phone");
  const researcherId = "21212121-2121-2121-2121-212121212121";
  res = await fetch(`${API}/api/admin/users/${researcherId}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fullName: "باحث القرية للاختبار",
      phoneNumber: "01055555555", role: "Hakim" }) });
  assert.equal((await res.json()).data.role, "Hakim", "role promotion");
  res = await fetch(`${API}/api/admin/users/${researcherId}/status`, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ isActive: false, reason: "إيقاف اختبار" }) });
  let statusBody = await res.json();
  assert.equal(statusBody.data.isActive, false, "suspend user");
  assert.equal(statusBody.data.suspensionReason, "إيقاف اختبار",
    "suspension reason saved");
  res = await fetch(`${API}/api/admin/users/${researcherId}/status`, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ isActive: true, reason: null }) });
  statusBody = await res.json();
  assert.equal(statusBody.data.isActive, true, "reactivate user");
  assert.equal(statusBody.data.suspensionReason, null, "reason cleared");
  // هوية: قرار الدفعة 6 موثّق في قائمة المستخدمين والطابور فاضي
  res = await fetch(`${API}/api/admin/users?identityStatus=Verified`);
  assert.ok((await res.json()).data
    .some((u) => u.fullName === "أم أحمد للاختبار"),
    "identity approval reflected in users list");
  // إعدادات واصل: 3 مفاتيح وحفظ واتساب بصيغتين
  res = await fetch(`${API}/api/admin/settings/app`);
  assert.equal((await res.json()).data.length, 4, "app settings keys");
  res = await fetch(
    `${API}/api/admin/settings/app/support.whatsappNumber`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: "201111111111",
        displayValue: "01111111111" }) });
  assert.equal((await res.json()).isSuccess, true, "whatsapp setting save");
  res = await fetch(`${API}/api/admin/settings/app/village.name`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value: "زاوية البقلي", displayValue: null }) });
  assert.equal((await res.json()).isSuccess, true, "village setting save");
  // مفتاح موقع التسليم
  res = await fetch(`${API}/api/admin/settings/delivery-location-verification`);
  assert.equal((await res.json()).data, true, "location switch default on");
  res = await fetch(`${API}/api/admin/settings/delivery-location-verification`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled: false }) });
  assert.equal((await res.json()).data, false, "location switch off");
  res = await fetch(`${API}/api/admin/settings/delivery-location-verification`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled: true }) });
  assert.equal((await res.json()).data, true, "location switch back on");
  // طرق تحويل: إضافة إنستاباي بالرقم ورابط الدفع، مسح الرابط،
  // إيقاف وسجل تغيير، بلا حذف
  res = await fetch(`${API}/api/admin/settings/transfer-methods`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "InstaPay", number: "01000000000",
      recipientName: "واصل", displayOrder: 3, noteInstruction: null,
      paymentLink: "https://ipn.eg/mock-test" }) });
  const insta = (await res.json()).data;
  assert.equal(insta.kind, "InstaPay", "instapay added");
  assert.equal(insta.number, "01000000000", "instapay number saved");
  assert.equal(insta.paymentLink, "https://ipn.eg/mock-test",
    "instapay payment link saved");
  res = await fetch(
    `${API}/api/admin/settings/transfer-methods/${insta.id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "InstaPay", number: "01000000000",
        recipientName: "واصل", displayOrder: 3, noteInstruction: null,
        paymentLink: null }) });
  assert.equal((await res.json()).data.paymentLink, null,
    "instapay payment link cleared");
  res = await fetch(
    `${API}/api/admin/settings/transfer-methods/${insta.id}/enabled`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isEnabled: false }) });
  assert.equal((await res.json()).data.isEnabled, false, "method disabled");
  res = await fetch(`${API}/api/admin/settings/transfer-methods/change-logs`);
  const changeLogs = (await res.json()).data;
  assert.ok(changeLogs.length >= 2 && changeLogs[0].old
    && changeLogs[0].new.isEnabled === false,
    "change log with before and after");
  // القائمة العامة: إنستاباي المزروعة برابطها ظاهرة، والموقوفة مخفية
  res = await fetch(`${API}/api/settings/transfer-methods`);
  const publicMethods = (await res.json()).data;
  const publicInsta = publicMethods.find((m) => m.kind === "InstaPay");
  assert.ok(publicInsta && publicInsta.number === "01000000000"
    && publicInsta.recipientName === "واصل"
    && publicInsta.paymentLink === "https://ipn.eg/mock-test",
    "public instapay carries number, recipient and payment link");
  assert.ok(!publicMethods.some((m) => m.id === insta.id),
    "disabled method hidden from public list");
  // استثناءات ومفتاح حدود: ردود مفكوكة بلا غلاف
  res = await fetch(`${API}/api/admin/test-exemptions`);
  assert.ok(Array.isArray(await res.json()), "exemptions bare array");
  res = await fetch(`${API}/api/admin/test-exemptions`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "account",
      accountIdentifier: "01055555555", label: "حساب اختبار" }) });
  const exemption = await res.json();
  assert.ok(exemption.preview.includes("•"), "account preview masked");
  res = await fetch(`${API}/api/admin/test-exemptions/${exemption.id}`,
    { method: "DELETE" });
  assert.equal(res.status, 204, "exemption removed");
  res = await fetch(`${API}/api/admin/rate-limit-settings`);
  assert.equal((await res.json()).enabled, true, "rate limit default on");
  res = await fetch(`${API}/api/admin/rate-limit-settings`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled: false }) });
  assert.equal((await res.json()).enabled, false, "rate limit off bare");
  res = await fetch(`${API}/api/admin/rate-limit-settings`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled: true }) });
  assert.equal((await res.json()).enabled, true, "rate limit back on");
  // سجل أخطاء: تصنيف وبحث مسار وتصفح
  res = await fetch(`${API}/api/admin/logs?pageNumber=1&pageSize=25`);
  let logsPage = await res.json();
  assert.equal(logsPage.totalCount, 2, "error logs total");
  assert.ok(logsPage.data[0].traceId, "log trace id");
  res = await fetch(`${API}/api/admin/logs?category=BusinessFailure`);
  assert.equal((await res.json()).totalCount, 1, "log category filter");
  res = await fetch(`${API}/api/admin/logs?search=donations`);
  assert.equal((await res.json()).totalCount, 1, "log path search");

  // قرارات 2026-12-19: طلبات التسجيل والاسترداد على المحاكاة
  console.log("== logic decisions registration/reset contracts ==");
  res = await fetch(`${API}/api/admin/registration-requests?status=PendingApproval`);
  let regRequests = (await res.json()).data;
  assert.equal(regRequests.length, 1, "pending registration requests");
  assert.equal(regRequests[0].village, "زاوية البقلي",
    "registration request carries village");
  res = await fetch(
    `${API}/api/admin/registration-requests/${regRequests[0].userId}/review`,
    { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approve: false, reason: "" }) });
  assert.equal(res.status, 400, "registration reject needs a reason");
  res = await fetch(
    `${API}/api/admin/registration-requests/${regRequests[0].userId}/review`,
    { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approve: true, reason: null }) });
  assert.equal((await res.json()).data.registrationStatus, "Approved",
    "hakim approves registration");
  res = await fetch(`${API}/api/admin/users?status=pending-registration`);
  assert.equal((await res.json()).totalCount, 0,
    "approved registration leaves pending filter");
  res = await fetch(`${API}/api/auth/password-reset/request`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber: "01099999999" }) });
  assert.equal(res.status, 200, "reset request answer is generic");
  res = await fetch(`${API}/api/admin/password-reset-requests`);
  const resetRequests = (await res.json()).data;
  assert.equal(resetRequests.length, 1, "pending password reset requests");
  res = await fetch(
    `${API}/api/admin/password-reset-requests/${resetRequests[0].id}/review`,
    { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approve: true, reason: null }) });
  const resetApproval = (await res.json()).data;
  assert.ok(resetApproval.resetPath.startsWith("/reset-password?token="),
    "reset approval returns the one-time link path");
  res = await fetch(`${API}/api/auth/password-reset/validate`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "mock-reset-token" }) });
  assert.equal((await res.json()).data.valid, true, "reset link validates");
  res = await fetch(`${API}/api/auth/password-reset/validate`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "expired-token" }) });
  assert.equal((await res.json()).data.expired, true, "expired reset link");
  res = await fetch(`${API}/api/auth/password-reset/confirm`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "mock-reset-token",
      newPassword: "new-password-2" }) });
  assert.equal((await res.json()).isSuccess, true, "reset confirm works once");
  res = await fetch(`${API}/api/auth/password-reset/confirm`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "mock-reset-token",
      newPassword: "new-password-3" }) });
  assert.equal(res.status, 400, "reset link cannot be reused");

  console.log("== source contract assertions ==");

  // الدفعة 7: عقود المصدر — تبرعات الحكيم
  const hakimDon = readFileSync("components/hakim-donations.tsx", "utf8");
  for (const str of ["تأكيدات قيد الانتظار", "التعهدات",
                     "كل التعهدات العينية الأحدث أولًا",
                     "بانتظار المراجعة", "مقبول بانتظار التسليم",
                     "تم التسليم", "ملغي", "سبب الرفض:",
                     "fetchAdminPledges", "pendingPledgeCount",
                     "تقرير الصناديق", "مفيش مهلة على المتبرع",
                     "تعليق لاستكمال المرفقات", "المبلغ محجوز",
                     "٧٢ ساعة ثابتة من لحظة التمديد", "سبب الرفض إلزامي",
                     "صاحبه حذف حسابه — محتاج حسمك", "/suspend?reason=",
                     "لن يتم توجيه مبلغه دون اختياره",
                     "إغلاق الفائض كمسترد؟", "مفيش نسبة بتتاخد من تبرعك",
                     "عرض إيصال التحويل", "لم يرفع إيصال تحويل بعد",
                     "لا توجد تبرعات بانتظار المراجعة",
                     "تعذّر تحميل التبرعات حاليا",
                     "تأكيد استلام وتوصيل بند", "confirm-delivery",
                     "surplus/refunded", "pledges/", "/verify", "/reject",
                     "/extend"])
    assert.ok(hakimDon.includes(str), `hakim-donations missing ${str}`);
  assert.ok(!hakimDon.includes("surplus/redirect"),
    "hakim must not redirect surplus instead of donor");
  assert.ok(!hakimDon.includes("إلغاء تلقائي ٤٨")
    && !hakimDon.includes("تم تحرير المبلغ"),
    "no auto-expiry displays for hakim");
  const hakimDonLib = readFileSync("lib/hakim-donations.ts", "utf8");
  for (const str of ["/api/donations/pending", "/api/donations/pending-pledges",
                     "/api/donations/admin-pledges",
                     "/api/donations/admin", "/api/donations/funds-report",
                     "fetchHakimBadgeCount"])
    assert.ok(hakimDonLib.includes(str), `hakim-donations lib missing ${str}`);
  const bottomNav7 = readFileSync("components/bottom-nav.tsx", "utf8");
  assert.ok(bottomNav7.includes("fetchHakimBadgeCount"),
    "bottom nav badge must combine cases donations pledges");
  const realtimeLogic7 = readFileSync("lib/realtime-logic.ts", "utf8");
  assert.ok(realtimeLogic7.includes("/hakim/donations?tab=pending"),
    "hakim toast must open pending donations");
  const hakimFlow7 = readFileSync("components/hakim-flow.tsx", "utf8");
  assert.ok(hakimFlow7.includes("HakimCaseDonations")
    && hakimFlow7.includes("HakimPendingReview"),
    "review axes inline and case donations wired");

  // الدفعة 8: عقود المصدر — إدارة الحكيم
  const hakimAdmin = readFileSync("components/hakim-admin.tsx", "utf8");
  for (const str of ["المستخدمون والباحثون", "مستني مراجعة الهوية",
                     "باقي المستخدمين", "قبول الهوية؟", "تغيير الدور؟",
                     "تعطيل حساب مستخدم؟", "سبب التعطيل",
                     "صورة البطاقة — للحكيم بس",
                     "/api/users/identity/", "/status"])
    assert.ok(hakimAdmin.includes(str), `hakim-admin missing ${str}`);
  assert.ok(!hakimAdmin.includes("deletion-preview")
    && !hakimAdmin.includes("حذف الحساب نهائي"),
    "final delete must stay hidden (decision)");
  const hakimAdminSettings = readFileSync(
    "components/hakim-admin-settings.tsx", "utf8");
  for (const str of ["إعدادات واصل", "رقم واتساب الدعم", "طرق التحويل",
                     "إنستاباي غير مضافة بعد", "ما سيظهر للمتبرع",
                     "سجل التغييرات", "استثناءات التجربة",
                     "قواعد الحظر والحدود متوقفة مؤقتا",
                     "إيقاف قواعد الحظر والحدود؟",
                     "إيقاف التحقق من موقع التسليم؟",
                     "سجل الأخطاء", "canViewLogs",
                     "الحساب ده مش مسموح له يفتح سجل الأخطاء",
                     "الربط بملف اللوج"])
    assert.ok(hakimAdminSettings.includes(str),
      `hakim-admin-settings missing ${str}`);
  const hakimAdminLib = readFileSync("lib/hakim-admin.ts", "utf8");
  for (const str of ["/api/admin/users", "/api/admin/settings/app",
                     "/api/admin/settings/transfer-methods",
                     "change-logs", "/api/admin/test-exemptions",
                     "/api/admin/rate-limit-settings",
                     "delivery-location-verification", "/api/admin/logs",
                     "fetchPendingIdentityCount"])
    assert.ok(hakimAdminLib.includes(str),
      `hakim-admin lib missing ${str}`);
  const accountFlow8 = readFileSync("components/account-flow.tsx", "utf8");
  for (const str of ["الإدارة", "/hakim/admin/users", "/hakim/admin/logs",
                     "/hakim/admin/settings", "canViewLogs",
                     "/hakim/donations", "/hakim/donations?tab=pledges",
                     "التعهدات"])
    assert.ok(accountFlow8.includes(str),
      `account admin section missing ${str}`);
  const donate = readFileSync("components/donate-flow.tsx", "utf8");
  for (const s of ["/api/donations/guest", "/api/donations/fund", "donation-queue",
                   "alreadyPaid", "queueEntryId", "Idempotency-Key",
                   "pagehide", "activeExpiresAtUtc", "queueError",
                   "idempotencyKey.current = null"])
    assert.ok(donate.includes(s), `donate-flow missing ${s}`);
  const surplus = readFileSync("components/surplus-choice.tsx", "utf8");
  assert.ok(surplus.includes("Idempotency-Key"), "surplus choice missing idempotency key");
  assert.ok(!surplus.includes("pageSize=60"), "surplus choice must not cap at 60 cases");
  // الدفعة 3: عقود المصدر — عيني وتتبع وفائض
  for (const str of ["اختر حالة مشابهة مفتوحة", "أوافق على تحويل",
                     "لن يتم توجيه مبلغك دون اختيارك", "تم تسجيل طلب الاسترداد",
                     "تغيّر رأيك", "slice(0, 8)", "PhysicalItem",
                     "isAwaitingConfirmation", "surplus/redirect",
                     "surplus/refund-request"])
    assert.ok(surplus.includes(str), `surplus-choice missing ${str}`);
  const caseItems = readFileSync("components/case-items.tsx", "utf8");
  for (const str of ["/api/donations/pledge", "/api/donations/my-pledges",
                     "البنود المطلوبة", "محجوز ومستني التسليم", "TwoToneProgress", "تأكيد التعهد",
                     "إخفاء اسمي", "بانتظار موافقة الحكيم", "٤٨ ساعة",
                     "لديك تعهد على هذا البند بانتظار مراجعة الحكيم",
                     "Idempotency-Key", "isAnonymous"])
    assert.ok(caseItems.includes(str), `case-items missing ${str}`);
  const myPledges = readFileSync("components/my-pledges.tsx", "utf8");
  for (const str of ["تعهداتي العينية", "PLEDGE_STATUS_LABEL", "ارفع صورة الإثبات الخاصة بتعهدك",
                     "سبب الرفض", "صاحب التعهد بس"])
    assert.ok(myPledges.includes(str), `my-pledges missing ${str}`);
  const pledgeActions = readFileSync("components/pledge-actions.tsx", "utf8");
  for (const str of ["/api/donations/cancel-pledge", "/proof",
                     "إلغاء تعهدك؟", "تأكيد الإلغاء", "تراجع"])
    assert.ok(pledgeActions.includes(str), `pledge-actions missing ${str}`);
  const trackFlow = readFileSync("components/track-flow.tsx", "utf8");
  for (const str of ["/api/donations/track?code=", "نسخ", "التبرع وصل فين",
                     "معلّقة لاستكمال المرفقات", "الإيصال لسه ما اترفعش",
                     "SuspendedAwaitingAttachments", "الرفض نهائي",
                     "التبرع ما اتقبلش", "تواصل مع الإدارة واتساب",
                     "مبلغ فائض", "طلب استرداد مسجل", "تم الاسترداد وإغلاق الطلب",
                     "تم التحويل بنجاح", "صاحب التبرع المسجل بس",
                     "افتح صفحة الحالة تشوف صور التسليم", "onResolved"])
    assert.ok(trackFlow.includes(str), `track-flow missing ${str}`);
  assert.ok(!surplus.includes("ساعة لحسم") && !surplus.includes("مهلة الحسم"),
    "surplus must not invent a decision deadline");
  const receiptUpload = readFileSync("components/receipt-upload.tsx", "utf8");
  assert.ok(receiptUpload.includes("/receipt"), "receipt-upload missing endpoint");
  const myFlowSrc3 = readFileSync("components/my-flow.tsx", "utf8");
  assert.ok(myFlowSrc3.includes("MyPledges") && myFlowSrc3.includes("ReceiptUpload"),
    "my-flow must show pledges and receipt upload");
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
  // شريط الحكيم في الصفحة العامة: يظهر للحكيم بس ويودي لصفحة الحكيم
  const hakimBar = readFileSync("components/hakim-case-bar.tsx", "utf8");
  for (const s of ["إنت داخل كحكيم", "افتح أدوات الحكيم", "/hakim/cases/${caseId}",
                   'toLowerCase() === "hakim"', "return null"])
    assert.ok(hakimBar.includes(s), `hakim-case-bar missing ${s}`);
  assert.ok((casePageSrc.match(/<HakimCaseBar/g) || []).length === 2,
    "case page must render hakim bar in published and fallback views");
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
  // شيت التبرع ما عادش يحتاج حالة الدخول بعد حذف سطر الضيف من الخطوة ١
  for (const path of ["components/create-case-flow.tsx",
                      "components/my-flow.tsx", "components/auth-flow.tsx"]) {
    assert.ok(readFileSync(path, "utf8").includes("useAuth"), `${path} missing useAuth`);
  }

  // الدفعة 1: عقود المصدر — حسابي والهوية والحذف وreturnTo
  const account = readFileSync("components/account-flow.tsx", "utf8");
  for (const str of ["/account/profile", "الملف الشخصي", "/settings"])
    assert.ok(account.includes(str), `account-flow missing ${str}`);
  // المكرر جوه الإعدادات اتشال من بلوك حسابي (قرار محمود 2026-12-19)
  for (const str of ['href="/notifications"', "/notifications/preferences",
                     "/account/change-password", "/account/delete",
                     "التحقق من موقع التسليم"])
    assert.ok(!account.includes(str),
      `account-flow must not duplicate settings row ${str}`);
  // صورة شمس القرية قصاد عنوان الرئيسية مخفية على الشاشات الصغيرة بس
  // (قرار محمود 2026-12-19، وأكّده 2026-12-28)، والكبيرة زي ما هي.
  const globalsCssHome = readFileSync("app/globals.css", "utf8");
  assert.ok(globalsCssHome.includes(".hero-art{display:none}"),
    "hero art hidden on small screens");
  assert.ok(!globalsCssHome.includes(".hero-art{margin-top:24px}"),
    "old small-screen hero art spacing removed");
  const settingsFlow = readFileSync("components/settings-flow.tsx", "utf8");
  for (const str of ['"/notifications"', "/notifications/preferences",
                     "/account/change-password", "/account/delete"])
    assert.ok(settingsFlow.includes(str),
      `settings-flow missing ${str}`);
  const profileFlow = readFileSync("components/profile-flow.tsx", "utf8");
  assert.ok(profileFlow.includes("readonly-field"), "profile must be read-only");
  assert.ok(!profileFlow.includes("حفظ التعديلات"), "profile must not offer editing");
  const identity = readFileSync("components/identity-flow.tsx", "utf8");
  for (const str of ["/api/users/identity", "identityImage", "بتتمسح فور اعتمادها",
                     "بانتظار مراجعة الحكيم", "سبب الرفض", "409"])
    assert.ok(identity.includes(str), `identity-flow missing ${str}`);
  assert.ok(identity.includes("createObjectURL")
    && identity.includes("معاينة صورة البطاقة قبل الإرسال")
    && identity.includes("revokeObjectURL"),
    "identity preview is local-only before upload (decision 17)");
  const hakimAdminIdentity = readFileSync("components/hakim-admin.tsx", "utf8");
  assert.ok(hakimAdminIdentity.includes("identityQueueError")
    && hakimAdminIdentity.includes("زرا قبول ورفض الهوية متعطلين")
    && hakimAdminIdentity.includes("سبب الرفض (إلزامي)"),
    "identity buttons disabled when queue fetch fails (decision 15)");
  const hakimFlowIdentity = readFileSync("components/hakim-flow.tsx", "utf8");
  assert.ok(hakimFlowIdentity.includes("زرا الموافقة والرفض متعطلين")
    && hakimFlowIdentity.includes("سبب رفض الهوية إلزامي"),
    "case identity sheet disables buttons and requires reject reason");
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
  // قرار محمود: كلمة السر 6 كفاية، في التسجيل والتغيير، وممنوع رجوع 8
  assert.ok(changePw.includes("next.length < 6") && changePw.includes("6 حروف على الأقل"),
    "change-password minimum must be 6");
  assert.ok(!changePw.includes("8 حروف"), "change-password must not require 8");
  const authFlow = readFileSync("components/auth-flow.tsx", "utf8");
  for (const str of ["safeReturnTo", "village", "أوافق على",
                     "هل نسيت كلمة المرور؟", "إعادة تعيين كلمة المرور",
                     "isEgyptianMobile"])
    assert.ok(authFlow.includes(str), `auth-flow missing ${str}`);
  assert.ok(!authFlow.includes("firebaseIdToken"), "register must not send OTP token");
  assert.ok(authFlow.includes("password.length < 6") && authFlow.includes("6 حروف على الأقل"),
    "register minimum must be 6");
  assert.ok(!authFlow.includes("8 حروف"), "register must not require 8");
  for (const str of ["طلب تسجيلك وصل للحكيم", "بانتظار موافقة الحكيم",
                     "/api/auth/password-reset/request",
                     "ابعت طلب الاسترداد للحكيم", "٣٠ دقيقة"])
    assert.ok(authFlow.includes(str), `auth-flow missing ${str}`);
  const resetFlow = readFileSync("components/reset-password-flow.tsx", "utf8");
  for (const str of ["/api/auth/password-reset/validate",
                     "/api/auth/password-reset/confirm",
                     "مهلة الرابط خلصت", "اعمل طلب جديد"])
    assert.ok(resetFlow.includes(str), `reset-password-flow missing ${str}`);
  const hakimRequests = readFileSync("components/hakim-requests.tsx", "utf8");
  for (const str of ["طلبات التسجيل", "طلبات استرداد كلمة السر",
                     "سبب الرفض", "ابعته واتساب لصاحبه",
                     "بيظهر مرة واحدة بس"])
    assert.ok(hakimRequests.includes(str), `hakim-requests missing ${str}`);
  const hakimRequestsLib = readFileSync("lib/hakim-requests.ts", "utf8");
  for (const str of ["/api/admin/registration-requests",
                     "/api/admin/password-reset-requests"])
    assert.ok(hakimRequestsLib.includes(str), `hakim-requests lib missing ${str}`);
  const clientLogic = readFileSync("lib/client.ts", "utf8");
  assert.ok(clientLogic.includes("ACCOUNT_SUSPENDED")
    && clientLogic.includes("wasel-suspended-notice"),
    "suspended account must exit safely with a clear notice");
  const donateLogic = readFileSync("components/donate-flow.tsx", "utf8");
  assert.ok(donateLogic.includes("registrationPending")
    && donateLogic.includes("هيتسجل كضيف"),
    "pending registration donates as guest");
  const accountLib = readFileSync("lib/account.ts", "utf8");
  for (const str of ['startsWith("+20")', 'startsWith("0020")',
                     "REGISTRATION_PENDING_MESSAGE"])
    assert.ok(accountLib.includes(str), `account lib missing ${str}`);
  assert.ok(accountLib.includes('startsWith("//")'),
    "safeReturnTo must reject protocol-relative URLs");
  const bottomNavSrc = readFileSync("components/bottom-nav.tsx", "utf8");
  assert.ok(bottomNavSrc.includes('href: "/account"'),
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


  // الدفعة 4: عقود إشعارات على المحاكاة + محاكاة أحداث SignalR
  // على منطق الدفعة نفسه (dedupe وتنبيه وبانر وتحديثاتك)
  console.log("== batch4 notifications + realtime events ==");
  res = await fetch(`${API}/api/notifications`);
  let notifBody = await res.json();
  assert.equal(notifBody.data.length, 3, "mock notifications list");
  assert.equal(notifBody.data.filter((n) => !n.isRead).length, 2,
    "mock unread count");
  assert.ok(notifBody.data[0].surfaceKey, "notification carries surfaceKey");
  res = await fetch(
    `${API}/api/notifications/b1111111-1111-1111-1111-111111111111/read`,
    { method: "PATCH" });
  assert.ok(res.ok, "mark one read");
  res = await fetch(`${API}/api/notifications/read-all`, { method: "PATCH" });
  assert.equal((await res.json()).data, 1, "mark all reads the rest");
  res = await fetch(`${API}/api/notifications/preferences`);
  let prefs = (await res.json()).data;
  assert.equal(prefs.quietEndHour, 8, "quiet hours default 12-8");
  res = await fetch(`${API}/api/notifications/preferences`, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...prefs, enabled: false, criticalEnabled: false }),
  });
  prefs = (await res.json()).data;
  assert.equal(prefs.enabled, false, "master switch saved");
  assert.equal(prefs.criticalEnabled, true, "critical cannot be muted alone");
  res = await fetch(`${API}/api/notifications/home-banner-state`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entries: [{ eventKey: "intro", kind: "dismissed",
      snoozedUntilUtc: null, updatedAtUtc: new Date().toISOString() }],
      migration: false }),
  });
  assert.ok(res.ok, "banner state sync put");
  res = await fetch(`${API}/api/notifications/home-banner-state`);
  assert.equal((await res.json()).data.entries[0].eventKey, "intro",
    "banner state sync get");
  res = await fetch(`${API}/hubs/cases/negotiate?negotiateVersion=1`,
    { method: "POST" });
  assert.ok(res.ok, "hub negotiate stub");

  const logic = await import("../lib/realtime-logic.ts");
  const egpFmt = (n) => `${n} جنيه`;
  // حدث تبرع بنسختين: الخاصة الأول ثم المنقّاة، نفس مفتاح dedupe
  const priv = logic.parseCaseEvent({ eventType: "DonationVerified",
    caseId, occurredAt: "", version: 1,
    data: { donationId: "d1", amount: 500, donorId: "u1", title: "حالة" } });
  const pub = logic.parseCaseEvent({ eventType: "DonationVerified",
    caseId, occurredAt: "", version: 1,
    data: { donationId: "d1", amount: 500, title: "حالة" } });
  assert.equal(logic.eventDedupeKey(priv), logic.eventDedupeKey(pub),
    "private and sanitized copies share dedupe key");
  const mineToast = logic.toastForEvent(priv, { isHakim: false }, egpFmt);
  assert.equal(mineToast.title, "تبرعك وصل، شكرا", "donor verified toast");
  assert.equal(mineToast.surfaceKey, "result:d1", "toast surface key");
  assert.equal(logic.toastForEvent(pub, { isHakim: false }, egpFmt), null,
    "public copy makes no toast");
  // تنبيه الحكيم بنص محمود والمبلغ
  const pending = logic.parseCaseEvent({ eventType: "DonationPendingCreated",
    caseId, occurredAt: "", version: 1,
    data: { donationId: "d2", amount: 750, status: "Pending" } });
  const hakimToast = logic.toastForEvent(pending, { isHakim: true }, egpFmt);
  assert.equal(hakimToast.title, "تبرع جديد بانتظار مراجعتك",
    "hakim toast title");
  assert.ok(hakimToast.body.includes("750"), "hakim toast shows amount");
  assert.equal(logic.toastForEvent(pending, { isHakim: false }, egpFmt), null,
    "pending donation toast is hakim only");
  // اسم متبرع مجهول ما يظهرش: التعهد العام بلا تنبيه لغير الحكيم
  const pledgePub = logic.parseCaseEvent({ eventType: "PledgeCreated",
    caseId, occurredAt: "", version: 1,
    data: { itemId: "i1", donorName: "فاعل خير", itemName: "بطانية", quantity: 2 } });
  assert.equal(logic.toastForEvent(pledgePub, { isHakim: false }, egpFmt), null,
    "public pledge makes no toast");
  // تعليق وإعادة رفع (باك إند #84): الأحداث الخمسة في المتابعة
  // وقائمة التبرعات/التعهدات، والتنبيه للخاصة والحكيم بس
  for (const ev of ["DonationSuspended", "DonationReceiptUploaded",
                    "DonationDeadlineExtended",
                    "DonationSuspensionReturned", "PledgeProofSubmitted"]) {
    assert.ok(logic.TRACKING_EVENTS.has(ev), `tracking has ${ev}`);
    assert.ok(logic.DONATION_PLEDGE_EVENTS.has(ev), `donation list has ${ev}`);
  }
  const suspended = logic.parseCaseEvent({ eventType: "DonationSuspended",
    caseId, occurredAt: "", version: 1,
    data: { donationId: "d3", donorId: "u1", reason: "الإيصال مش واضح" } });
  const suspendedToast = logic.toastForEvent(suspended, { isHakim: false }, egpFmt);
  assert.equal(suspendedToast.href, "/my?donation=d3",
    "suspended toast opens my impact on the operation itself");
  assert.equal(suspendedToast.surfaceKey, "suspended:d3",
    "suspended toast surface key matches banner candidate");
  assert.ok(suspendedToast.body.includes("الإيصال مش واضح"),
    "suspended toast shows reason");
  assert.equal(logic.toastForEvent(suspended, { isHakim: true }, egpFmt), null,
    "hakim not toasted for own suspension");
  const suspendedPub = logic.parseCaseEvent({ eventType: "DonationSuspended",
    caseId, occurredAt: "", version: 1, data: { donationId: "d3" } });
  assert.equal(logic.toastForEvent(suspendedPub, { isHakim: false }, egpFmt),
    null, "public suspension copy makes no toast");
  const reuploaded = logic.parseCaseEvent({
    eventType: "DonationReceiptUploaded", caseId, occurredAt: "", version: 1,
    data: { donationId: "d3", amount: 300, title: "حالة" } });
  const reuploadToast = logic.toastForEvent(reuploaded, { isHakim: true }, egpFmt);
  assert.equal(reuploadToast.href, "/hakim/donations?tab=pending",
    "reupload toast goes to hakim pending");
  assert.equal(logic.toastForEvent(reuploaded, { isHakim: false }, egpFmt),
    null, "reupload toast is hakim only");
  // صندوق الإدارة: تنبيه فوري للحكيم بس، بيفتح قائمة الشغل نفسه،
  // وتبرع الصندوق ما يعملش تنبيهين مع حدث طلب الدفع العام
  for (const [ev, href] of [
    ["CaseNeedReportCreated", "/hakim/admin/case-reports"],
    ["FeedbackMessageCreated", "/hakim/admin/feedback"],
    ["RegistrationRequestCreated", "/hakim/admin/registration-requests"],
    ["PasswordResetRequestCreated", "/hakim/admin/password-reset-requests"],
    ["FundDonationCreated", "/hakim/donations?tab=pending"],
  ]) {
    const evToast = logic.toastForEvent(logic.parseCaseEvent({
      eventType: ev, caseId: null, occurredAt: "", version: 1,
      data: { amount: 100 } }), { isHakim: true }, egpFmt);
    assert.equal(evToast.href, href, `${ev} toast opens its list`);
    assert.equal(logic.toastForEvent(logic.parseCaseEvent({
      eventType: ev, caseId: null, occurredAt: "", version: 1,
      data: { amount: 100 } }), { isHakim: false }, egpFmt), null,
      `${ev} toast is hakim only`);
  }
  assert.equal(logic.toastForEvent(logic.parseCaseEvent({
    eventType: "DonationPendingCreated", caseId: null, occurredAt: "",
    version: 1, data: { donationId: "d9", amount: 100 } }),
    { isHakim: true }, egpFmt), null,
    "fund pending copy does not double-toast");
  // بانر: الأولوية والإغلاق بيكشف اللي بعده والتأجيل بيخفي مؤقتًا
  const now = Date.now();
  const cands = [
    { kind: "intro", eventKey: "intro", seenKey: "intro", sortValue: 0,
      text: "تعريف", actionLabel: null, actionHref: null },
    { kind: "urgentConfirm", eventKey: "confirm:p1", seenKey: null,
      sortValue: now, text: "تأكيد", actionLabel: "شوف التعهد", actionHref: "/my" },
    { kind: "noHistory", eventKey: "near:c1", seenKey: null, sortValue: -0.9,
      text: "قريبة", actionLabel: "ساهم", actionHref: "/cases/c1" },
  ];
  const emptyState = { seen: new Set(), dismissed: new Set(),
    snoozedUntil: new Map() };
  assert.equal(logic.resolveBanner(cands, emptyState, new Set(), new Set(), now)
    .eventKey, "confirm:p1", "waiting pledge still beats intro");
  const dismissedState = { seen: new Set(),
    dismissed: new Set(["confirm:p1"]), snoozedUntil: new Map() };
  assert.equal(logic.resolveBanner(cands, dismissedState, new Set(), new Set(), now)
    .eventKey, "intro", "dismissing winner reveals next");
  const snoozedState = { seen: new Set(), dismissed: new Set(["confirm:p1"]),
    snoozedUntil: new Map([["intro", now + 3600000]]) };
  assert.equal(logic.resolveBanner(cands, snoozedState, new Set(), new Set(), now)
    .eventKey, "near:c1", "snoozed intro yields to near-complete");
  assert.equal(logic.bannerSnoozeMs("suspendedDonation"), 2 * 3600000,
    "suspended receipt snooze 2h like proof");
  assert.equal(logic.bannerSnoozeMs("urgentProof"), 2 * 3600000,
    "proof snooze 2h");
  assert.equal(logic.bannerSnoozeMs("urgentConfirm"), 2 * 3600000,
    "urgent snooze 2h");
  assert.equal(logic.bannerSnoozeMs("intro"), 24 * 3600000, "intro snooze 24h");
  // تحديثاتك من بيانات المستخدم ومرشحي البانر منها
  const updates = logic.buildPersonalUpdates(
    [{ id: "p1", caseId, caseTitle: "بطاطين", itemName: "بطانية", quantity: 3,
       status: "Pending", createdAt: "", confirmDeadline: new Date(now + 5 * 3600000).toISOString(),
       hoursLeftToConfirm: 5 }],
    [{ id: "d1", status: "Delivered", date: "2026-12-16T00:00:00Z",
       caseTitle: "عملية", amount: 500 }],
    [{ id: "c9", title: "طلبي", status: "NeedsResearch",
       createdAt: "2026-12-17T00:00:00Z" }],
    new Set(), egpFmt);
  assert.equal(updates.length, 3, "updates built from personal data");
  assert.ok(updates.every((u) => u.unread), "updates unread before seen");
  const bannerCands = logic.bannerCandidatesFromUpdates(updates);
  assert.equal(bannerCands[0].eventKey, "confirm:p1",
    "confirm candidate key matches mobile");
  assert.ok(bannerCands.some((c) => c.eventKey === "request:c9:needsresearch"),
    "in-review key carries stage");
  assert.equal(bannerCands.find((c) => c.eventKey === "confirm:p1")
    .actionLabel, "شوف التعهد",
    "waiting pledge button is view, not complete now");
  // ترتيب البانر النهائي: إجراء المستخدم قبل اللي مستني غيره
  const orderedKinds = ["suspendedDonation", "urgentProof",
    "urgentReturned", "urgentConfirm", "newResult", "inReview",
    "intro", "noHistory"];
  assert.deepEqual(orderedKinds.map((k) => logic.BANNER_PRIORITY[k]),
    [0, 1, 2, 3, 4, 5, 6, 7], "banner priority order");
  const allCands = [...orderedKinds].reverse().map((kind) => ({
    kind, eventKey: `k:${kind}`, seenKey: null, sortValue: 0,
    text: kind, actionLabel: null, actionHref: null }));
  const dismissedSoFar = new Set();
  for (const kind of orderedKinds) {
    const winner = logic.resolveBanner(allCands,
      { seen: new Set(), dismissed: dismissedSoFar, snoozedUntil: new Map() },
      new Set(), new Set(), now);
    assert.equal(winner.kind, kind, `banner winner ${kind}`);
    dismissedSoFar.add(winner.eventKey); // الإغلاق بيكشف اللي بعده
  }
  // المعلّق لاستكمال الإيصال مرشح أول، والأقرب لنهاية ٧٢ ساعة الأول
  const suspendedUpdates = logic.buildPersonalUpdates([], [
    { id: "d-late", status: "Pending", type: "Financial", amount: 200,
      caseTitle: "حالة بعيدة", date: "2026-12-29T00:00:00Z",
      isSuspended: true, suspensionReason: "الصورة مهزوزة",
      completionDeadlineUtc: new Date(now + 70 * 3600000).toISOString() },
    { id: "d-soon", status: "Pending", type: "Financial", amount: 300,
      caseTitle: "حالة قريبة", date: "2026-12-27T00:00:00Z",
      isSuspended: true, suspensionReason: "الإيصال مش واضح",
      completionDeadlineUtc: new Date(now + 5 * 3600000).toISOString() },
    { id: "d-plain", status: "Pending", type: "Financial", amount: 100,
      caseTitle: "مستني الحكيم", date: "2026-12-29T00:00:00Z" },
    { id: "d-done", status: "Verified", type: "Financial", amount: 100,
      caseTitle: "اتأكد", date: "2026-12-29T00:00:00Z", isSuspended: true,
      completionDeadlineUtc: new Date(now + 3600000).toISOString() },
  ], [], new Set(), egpFmt);
  const suspendedCands = logic.bannerCandidatesFromUpdates(suspendedUpdates)
    .filter((c) => c.kind === "suspendedDonation");
  assert.equal(suspendedCands.length, 2,
    "only pending suspended donations are banner candidates");
  const suspendedWinner = logic.resolveBanner(suspendedCands, emptyState,
    new Set(), new Set(), now);
  assert.equal(suspendedWinner.eventKey, "suspended:d-soon",
    "nearest 72h deadline first");
  assert.equal(suspendedWinner.actionLabel, "كمّل إرفاق الإيصال",
    "suspended banner button");
  assert.equal(suspendedWinner.actionHref, "/my?donation=d-soon",
    "suspended banner opens my impact on the operation itself");
  assert.ok(suspendedWinner.text.includes("الإيصال مش واضح")
    && suspendedWinner.text.includes("٧٢ ساعة"),
    "suspended banner shows missing item and deadline");
  const snoozedSuspended = logic.resolveBanner(suspendedCands,
    { seen: new Set(), dismissed: new Set(),
      snoozedUntil: new Map([["suspended:d-soon", now + 2 * 3600000]]) },
    new Set(), new Set(), now);
  assert.equal(snoozedSuspended.eventKey, "suspended:d-late",
    "snoozing nearest suspended reveals the next one");
  // فحوص مصدر: عميل SignalR والانضمامات وقمع التكرار
  const realtime = readFileSync("lib/realtime.tsx", "utf8");
  for (const str of ["/hubs/cases", "accessTokenFactory", "ReceiveCaseEvent",
                     "JoinCase", "LeaveCase", "JoinDonationByCode",
                     "LeaveDonation", "eventDedupeKey", "30000",
                     "/api/notifications/read-all", "RECONNECTED_EVENT",
                     "hasConnected", "clearHakimQueueCount"])
    assert.ok(realtime.includes(str), `realtime missing ${str}`);
  // فحص شامل للتحديث اللحظي: مجموعات الأحداث المشتركة وإعادة الاتصال
  assert.equal(logic.RECONNECTED_EVENT, "RealtimeReconnected",
    "reconnect synthetic event name");
  // إعادة الاتصال تعيد قراءة الجلسة زي باقي البيانات: البروفايل
  // يتجاب من جديد (حساب اتغير أو اتوقف أثناء الانقطاع ما يفضلش
  // قديم)، ونفس الدالة بتخدم أحداث تعديل الحساب.
  assert.ok(realtime.includes("refreshSessionProfile")
      && realtime.includes("/api/users/profile"),
    "session profile refresh helper exists");
  const reconnectBlock = realtime.slice(
    realtime.indexOf("hasConnected.current && !stopped"));
  assert.ok(reconnectBlock.includes("refreshSessionProfile()")
      && reconnectBlock.includes("refreshNotifications()")
      && reconnectBlock.includes("RECONNECTED_EVENT"),
    "reconnect refreshes session, notifications and subscribers");
  assert.ok((realtime.match(/refreshSessionProfile\(\)/g) ?? []).length >= 2,
    "session refresh used by account events and reconnect");
  for (const ev of ["CaseCreated", "CaseResearchRequested",
                    "CaseReportSubmitted", "CaseFulfilled"])
    assert.ok(logic.CASE_STAGE_EVENTS.has(ev), `stage events has ${ev}`);
  for (const ev of ["IdentitySubmitted", "IdentityReviewed", "UserUpdated"])
    assert.ok(logic.ACCOUNT_EVENTS.has(ev), `account events has ${ev}`);
  for (const ev of ["SurplusRedirected", "SurplusRefundRequested",
                    "SurplusRefunded"]) {
    assert.ok(logic.TRACKING_EVENTS.has(ev), `tracking surplus ${ev}`);
    assert.ok(logic.DONATION_PLEDGE_EVENTS.has(ev),
      `donation list surplus ${ev}`);
  }
  assert.ok(logic.DONATION_PLEDGE_EVENTS.has("FundDonationCreated"),
    "fund donation refreshes my impact and hakim counts");
  // أسماء الباك إند النهائية (PR #87): إدارة الحكيم وحساب صاحبها
  for (const ev of ["CaseNeedReportCreated", "CaseNeedReportStatusChanged",
                    "FeedbackMessageCreated", "FeedbackMessageStatusChanged",
                    "RegistrationRequestCreated", "RegistrationRequestReviewed",
                    "PasswordResetRequestCreated",
                    "PasswordResetRequestReviewed",
                    "AppSettingChanged", "TransferMethodsChanged"])
    assert.ok(logic.ADMIN_INBOX_EVENTS.has(ev), `admin inbox has ${ev}`);
  for (const ev of ["PointsUpdated", "AccountSecurityChanged",
                    "RegistrationRequestReviewed",
                    "PasswordResetRequestReviewed"])
    assert.ok(logic.ACCOUNT_EVENTS.has(ev), `account events has ${ev}`);
  assert.ok(logic.CASE_REFRESH_EVENTS.has("CaseChanged"),
    "case changed refreshes public lists and case page");
  // أرقام الكروت وحملة الأسبوع: كل حدث بيحرّك مبلغ أو كمية لازم
  // يكون في مجموعة تحديث الحالة، بما فيه حسم الفائض
  for (const ev of ["DonationPendingCreated", "DonationVerified",
                    "DonationRejected", "PledgeCreated", "PledgeAccepted",
                    "PledgeRejected", "PledgeCancelled",
                    "DeliveryConfirmed", "CaseAwaitingConfirmation",
                    "SurplusRedirected", "SurplusRefundRequested",
                    "SurplusRefunded"])
    assert.ok(logic.CASE_REFRESH_EVENTS.has(ev),
      `case amounts refresh on ${ev}`);
  // حملة الأسبوع حية من المتصفح زي الكارت، مش لقطة خادم مخزنة
  const featuredSrc = readFileSync("components/featured-urgent.tsx", "utf8");
  assert.ok(featuredSrc.includes("useDebouncedRefresh")
    && featuredSrc.includes("CASE_REFRESH_EVENTS")
    && featuredSrc.includes("/api/cases/"),
    "featured urgent amounts refresh live from the browser");
  // صورة الحالة بعد إعادة الجلب الموثّقة ترجع للمسار العام
  // /c/{id}/images/... بدل /uploads المحمي اللي بيرد 404،
  // وبيانات الحالات ما تتخزنش خادم ولا راوتر فالصفحة التانية
  // ما تفضلش بالأرقام القديمة بعد التنقل لها.
  const apiSrc = readFileSync("lib/api.ts", "utf8");
  assert.ok(apiSrc.includes('path.startsWith("/api/cases")')
    && apiSrc.includes('cache: "no-store"')
    && apiSrc.includes("isProtectedUpload")
    && apiSrc.includes('/c/${c.id}/images/'),
    "case data uncached, authenticated cover back to public image path");
  assert.ok(readFileSync("next.config.ts", "utf8")
    .includes("staleTimes: { dynamic: 0 }"),
    "router does not reuse stale page snapshot on navigation");
  assert.ok(logic.CASE_STAGE_EVENTS.has("CaseChanged"),
    "case changed refreshes hakim and researcher lists");
  for (const ev of ["AppSettingChanged", "TransferMethodsChanged",
                    "AppReleaseChanged"])
    assert.ok(logic.PUBLIC_SETTINGS_EVENTS.has(ev), `public live has ${ev}`);
  // AppSettingChanged بالمفتاح، ومرفقات CaseChanged ما تجددش القوائم
  const settingEv = logic.parseCaseEvent({ eventType: "AppSettingChanged",
    caseId: null, occurredAt: "", version: 1,
    data: { key: "caseReports.enabled" } });
  assert.ok(logic.isAppSettingChanged(settingEv, "caseReports.enabled"),
    "setting key match");
  assert.ok(!logic.isAppSettingChanged(settingEv, "feedback.enabled"),
    "setting key mismatch");
  // رقم واتساب الدعم حي في خطوة التبرع والفائض والتتبع: الهوك
  // بيسمع مفتاح الباك إند support.whatsappNumber، ومفيش جلب
  // مخزّن مرة واحدة يفضل على رقم قديم طول الجلسة.
  const waEv = logic.parseCaseEvent({ eventType: "AppSettingChanged",
    caseId: null, occurredAt: "", version: 1,
    data: { key: "support.whatsappNumber" } });
  assert.ok(logic.isAppSettingChanged(waEv,
    "support.whatsappNumber", "support.whatsappDisplay"),
    "support whatsapp setting key match");
  const accountShared = readFileSync("components/account-shared.tsx", "utf8");
  assert.ok(accountShared.includes('"support.whatsappNumber"'),
    "useSupportWhatsApp listens to backend key");
  for (const path of ["components/donate-flow.tsx",
                      "components/surplus-choice.tsx",
                      "components/track-flow.tsx",
                      "components/rate-limit-notice.tsx"]) {
    const src = readFileSync(path, "utf8");
    assert.ok(src.includes("useSupportWhatsApp()"),
      `${path} uses live support whatsapp`);
    assert.ok(!src.includes("supportWhatsApp()"),
      `${path} must not fetch support whatsapp once`);
  }
  assert.ok(!readFileSync("lib/donation-ui.ts", "utf8")
    .includes("whatsAppCache"), "no stale whatsapp cache");
  // الهيدر والفوتر حيين في كل الصفحات: PublicLive في الـlayout
  // نفسه، وبالمفاتيح العامة بس فإعداد داخلي ما يحدّثش صفحة الحكيم.
  assert.ok(readFileSync("app/layout.tsx", "utf8").includes("<PublicLive />"),
    "layout mounts PublicLive for header/footer on every page");
  const publicLive = readFileSync("components/public-live.tsx", "utf8");
  for (const key of ["support.whatsappNumber", "village.name",
                     "committee.name"])
    assert.ok(publicLive.includes(`"${key}"`),
      `public live listens to ${key}`);
  const attachEv = logic.parseCaseEvent({ eventType: "CaseChanged",
    caseId: "c1", occurredAt: "", version: 1,
    data: { caseId: "c1", change: "Attachments" } });
  assert.ok(logic.isAttachmentOnlyCaseChange(attachEv),
    "attachment-only case change excluded from membership refresh");
  const urgencyEv = logic.parseCaseEvent({ eventType: "CaseChanged",
    caseId: "c1", occurredAt: "", version: 1,
    data: { caseId: "c1", change: "Urgency" } });
  assert.ok(!logic.isAttachmentOnlyCaseChange(urgencyEv),
    "urgency case change refreshes membership");
  assert.notEqual(logic.eventDedupeKey(attachEv),
    logic.eventDedupeKey(urgencyEv), "case changed dedupe per change");
  // هويتان مختلفتان ما يلغيوش بعض في dedupe
  const idA = logic.parseCaseEvent({ eventType: "IdentitySubmitted",
    caseId: null, occurredAt: "", version: 1, data: { userId: "u1" } });
  const idB = logic.parseCaseEvent({ eventType: "IdentitySubmitted",
    caseId: null, occurredAt: "", version: 1, data: { userId: "u2" } });
  assert.notEqual(logic.eventDedupeKey(idA), logic.eventDedupeKey(idB),
    "identity events dedupe per user");
  // حدث بلا رقم ما يتقمعش: سطرا خطأ ورا بعض الاتنين يعدّوا
  for (const statusCode of [500, 502]) {
    const errEv = logic.parseCaseEvent({ eventType: "ErrorLogCreated",
      caseId: null, occurredAt: "", version: 1,
      data: { category: "Exception", statusCode } });
    assert.equal(logic.eventDedupeKey(errEv), null,
      "event without id is never deduped");
  }
  // مرفقان مختلفان على نفس الحالة ما يلغيوش بعض، ونفس المرفق يتقمع
  const attA = logic.parseCaseEvent({ eventType: "CaseAttachmentAdded",
    caseId: "c1", occurredAt: "", version: 1,
    data: { caseId: "c1", attachmentId: "a1" } });
  const attB = logic.parseCaseEvent({ eventType: "CaseAttachmentAdded",
    caseId: "c1", occurredAt: "", version: 1,
    data: { caseId: "c1", attachmentId: "a2" } });
  assert.notEqual(logic.eventDedupeKey(attA), logic.eventDedupeKey(attB),
    "attachment events dedupe per attachment");
  assert.equal(logic.eventDedupeKey(attA), logic.eventDedupeKey(attA),
    "same attachment copy dedupes");
  // صفحات بلا سماع بقت تسمع حدثها وتعيد قراءة بياناتها
  for (const [file, ev] of [
    ["components/delete-account-flow.tsx", "UserUpdated"],
    ["components/create-case-flow.tsx", "IdentityReviewed"],
    ["components/auth-flow.tsx", "RegistrationRequestReviewed"],
    ["components/reset-password-flow.tsx", "PasswordResetRequestReviewed"],
    ["components/receipt-picker.tsx", "AppSettingChanged"],
  ]) {
    const src = readFileSync(file, "utf8");
    assert.ok(src.includes("useDebouncedRefresh") && src.includes(ev),
      `${file} listens for ${ev}`);
  }
  assert.ok(readFileSync("lib/donation-ui.ts", "utf8")
    .includes("force = false"), "upload limits cache can be bypassed");
  const bell = readFileSync("components/notification-bell.tsx", "utf8");
  assert.ok(bell.includes("99+") && bell.includes("/notifications"),
    "bell badge cap and target");
  const notifFlow = readFileSync("components/notifications-flow.tsx", "utf8");
  for (const str of ["تعليم الكل كمقروء", "تحديثاتك", "لا توجد تنبيهات",
                     "markNotificationRead", "router.push"])
    assert.ok(notifFlow.includes(str), `notifications-flow missing ${str}`);
  const prefsFlow = readFileSync("components/notification-preferences.tsx", "utf8");
  for (const str of ["حرجة بموعد", "ساعات الهدوء", "إيقاف الهدوء",
                     "العودة إلى الافتراضي 12–8", "الحد الأقصى 10"])
    assert.ok(prefsFlow.includes(str), `preferences missing ${str}`);
  const myFlowDeepLink = readFileSync("components/my-flow.tsx", "utf8");
  for (const str of ['params.get("donation")', "my-op-${targetDonationId}",
                     "scrollIntoView", "setOpenReceiptId(d.id)"])
    assert.ok(myFlowDeepLink.includes(str), `my-flow deep link missing ${str}`);
  const banner = readFileSync("components/home-banner.tsx", "utf8");
  for (const str of ["ذكّرني لاحقا", "مرحبا بك في واصل", "pullBannerState",
                     "recordBannerAction"])
    assert.ok(banner.includes(str), `home-banner missing ${str}`);
  const globals = readFileSync("app/globals.css", "utf8");
  assert.ok(globals.includes(".header-user{display:none}"),
    "mobile header greeting hidden for bell");


  // الدفعة 5: عقود المصدر — باحث وشريط خاص ومنع طاقم
  const researcherFlow = readFileSync("components/researcher-flow.tsx", "utf8");
  for (const str of ["مهامي", "لا توجد مهام بحثية حاليا",
                     "ستظهر هنا الحالات المطلوب بحثها ميدانيا",
                     "بيانات الزيارة — ليك إنت كباحث بس",
                     "ممنوع مشاركتها بره شغل البحث",
                     "تقرير البحث الميداني", "مسودتك محفوظة على الجهاز",
                     "إضافة صور للزيارة (اختياري)", "تم بحثها — تقريرك وصل للحكيم",
                     "تعذّر إجراء البحث؟", "أيوه، تعذّر البحث",
                     "تأكيد التسليم", "من غير وشوش، وبلا كشف هوية الأسرة",
                     "غيابه لا يمنع التأكيد", "التأكيد نهائي ويسجّل باسمك",
                     "/report", "UnableToResearch", "confirm-delivery",
                     "deliveryPhoto", "geolocation"])
    assert.ok(researcherFlow.includes(str), `researcher-flow missing ${str}`);
  assert.ok(!researcherFlow.includes("Evidence")
      && !researcherFlow.includes("مستندات الإثبات"),
    "evidence documents must stay hidden from researcher");
  const researcherLib = readFileSync("lib/researcher.ts", "utf8");
  assert.ok(researcherLib.includes("statuses=NeedsResearch"),
    "tasks use app definition NeedsResearch");
  assert.ok(!researcherLib.includes("/tasks"),
    "tasks must not use conflicting /tasks endpoint");
  const bottomNav5 = readFileSync("components/bottom-nav.tsx", "utf8");
  for (const str of ["مهامي", "/researcher", "tab-badge", "CASE_STAGE_EVENTS",
                     "DONATION_PLEDGE_EVENTS", "RECONNECTED_EVENT"])
    assert.ok(bottomNav5.includes(str), `bottom-nav missing ${str}`);
  const staffGate5 = readFileSync("components/staff-gate.tsx", "utf8");
  assert.ok(staffGate5.includes("التبرع والتعهد مش متاحين لحسابات الطاقم"),
    "staff donate notice text");
  const donatePage5 = readFileSync("app/donate/page.tsx", "utf8");
  assert.ok(donatePage5.includes("StaffGate general"),
    "general donation blocked for staff");
  const client5 = readFileSync("lib/client.ts", "utf8");
  assert.ok(client5.includes("prev?.role"),
    "token refresh must not wipe role");
  assert.ok(client5.includes("RESEARCH_DRAFT_PREFIX"),
    "research drafts cleared on logout");
  const accountFlow5 = readFileSync("components/account-flow.tsx", "utf8");
  assert.ok(accountFlow5.includes("شغلي") && accountFlow5.includes("/researcher"),
    "researcher account work group");
  // «شغلي» مهام حقيقية بس، ويختفي لو مفيش مستني (قرار محمود 2026-12-19)
  assert.ok(accountFlow5.includes("(reviewCount ?? 0) > 0")
    && accountFlow5.includes("(tasksCount ?? 0) > 0"),
    "work block hides when nothing waits");
  assert.ok(!accountFlow5.includes('title="أثري" sub="تبرعاتك وطلباتك إنت"'),
    "work block must not duplicate my impact");


  // الدفعة 6: عقود المصدر — حكيم ومراجعة وصور وبلا حذف حالة
  const hakimFlow = readFileSync("components/hakim-flow.tsx", "utf8");
  for (const str of ["المراجعة", "لا توجد حالات في هذه المرحلة",
                     "عند وصول حالة جديدة إلى هذه المرحلة، ستظهر هنا.",
                     "حصلت مشكلة في تحميل حالات المراجعة.",
                     "بيانات خاصة — للحكيم بس، لا تظهر للعامة",
                     "اعتماد الحالة ونشرها؟", "تم اعتماد الحالة ونشرها بنجاح.",
                     "سيسجّل السبب ويصل إلى صاحب الحالة.",
                     "يرجى كتابة سبب الرفض (10 أحرف على الأقل)",
                     "تم رفض الطلب وحفظ السبب.",
                     "أحيلت الحالة إلى البحث الميداني.",
                     "إيقاف نشر الحالة؟", "موقوفة عن النشر",
                     "ما يظهر للمستخدمين", "تم حجب بيانات الحالة",
                     "تعيين الحالة كمستعجلة؟",
                     "ستظهر الحالة في مقدمة القوائم وستحصل على أولوية.",
                     "تعديل الحالة", "إضافة ملاحظة",
                     "بتتسجل في سجل الأحداث باسمك ووقتها.",
                     "سجل الأحداث", "شوف أقدم", "مفيش أحداث أقدم",
                     "مراجعة هوية صاحب الحالة",
                     "صورة البطاقة — للحكيم بس",
                     "بانتظار تأكيد الهوية",
                     "/approve", "/reject", "/requestFieldResearch",
                     "/publish", "/visibility", "/urgency", "/notes",
                     "/review"])
    assert.ok(hakimFlow.includes(str), `hakim-flow missing ${str}`);
  assert.ok(!hakimFlow.includes("حذف الحالة"),
    "case delete button stays hidden until server setting opens");
  // محاور المراجعة الثلاثة جوه الصفحة (تحسين فلاتر، قرار محمود 2026-12-19)
  for (const str of ["محاور المراجعة", "الحالات", "التبرعات", "التعهدات",
                     "HakimPendingReview"])
    assert.ok(hakimFlow.includes(str), `review axes missing ${str}`);
  assert.ok(!hakimFlow.includes('href="/hakim/donations?tab='),
    "review axes must open inline, not link out");
  const hakimDonationsSrc = readFileSync(
    "components/hakim-donations.tsx", "utf8");
  assert.ok(hakimDonationsSrc.includes("export function HakimPendingReview"),
    "pending review component exported");
  // ترتيب المحاور: حالات ثم تبرعات ثم تعهدات، والعدّادات من نفس
  // مصدر القوائم المعروضة (fetchHakimQueueCounts على المعلّق بس)
  const axesAt = hakimFlow.indexOf('aria-label="محاور المراجعة"');
  const axisOrder = ['setAxis("cases")', 'setAxis("donations")',
                     'setAxis("pledges")'].map((x) => hakimFlow.indexOf(x));
  assert.ok(axesAt > -1 && axisOrder[0] > axesAt
    && axisOrder[0] < axisOrder[1] && axisOrder[1] < axisOrder[2],
    "review axes order cases, donations, pledges");
  assert.ok(hakimFlow.includes("fetchHakimQueueCounts()")
    && hakimFlow.includes("donationCounts.pending")
    && hakimFlow.includes("donationCounts.pledges"),
    "axis counts come from the pending queues source");
  const pendingReviewSrc = hakimDonationsSrc.slice(
    hakimDonationsSrc.indexOf("export function HakimPendingReview"));
  assert.ok(pendingReviewSrc.includes("fetchPendingDonations()")
    && pendingReviewSrc.includes("fetchPendingPledges()")
    && !pendingReviewSrc.includes("fetchHakimDonations("),
    "inline axes show pending only, not the full lists");
  const hakimImages = readFileSync("components/hakim-images.tsx", "utf8");
  for (const str of ["صور العرض", "مستندات الإثبات — للمراجعة بس",
                     "لا تظهر للزوار أبدًا، ولا تستخدم صورة غلاف للحالة.",
                     "الحد الأقصى", "إضافة صور", "ترتيب الصور",
                     "اسحب الصورة من المقبض ورتّبها زي ما تحب، وبعدين اضغط حفظ.",
                     "تصنيف الصورة", "تحويلها لمستند إثبات هيخفيها من الزوار فورًا",
                     "تعيينها كصورة افتراضية", "عرض الصورة الأصلية",
                     "الأصل قبل الطمس — للحكيم بس",
                     "تمويه الوجوه", "اسحب فوق الوجه لتمويهه. اضغط على المستطيل لإزالته.",
                     "حفظت الصورة المموّهة، والأصل محفوظ عندك إنت بس",
                     "/attachments", "/default", "/kind", "/order",
                     "/replace", "/original", "createObjectURL"])
    assert.ok(hakimImages.includes(str), `hakim-images missing ${str}`);
  const hakimLib = readFileSync("lib/hakim.ts", "utf8");
  for (const str of ["statuses=", "Pending", "NeedsResearch", "Researched",
                     "researchActionLabel", "isSuccess", "/timeline",
                     "/identity/pending"])
    assert.ok(hakimLib.includes(str), `lib/hakim missing ${str}`);
  const bottomNav6 = readFileSync("components/bottom-nav.tsx", "utf8");
  for (const str of ["المراجعة", "/hakim/cases", "fetchHakimBadgeCount"])
    assert.ok(bottomNav6.includes(str), `bottom-nav missing ${str}`);
  const accountFlow6 = readFileSync("components/account-flow.tsx", "utf8");
  assert.ok(accountFlow6.includes("/hakim/cases"),
    "hakim account review row");
  const notifFlow6 = readFileSync("components/notifications-flow.tsx", "utf8");
  assert.ok(notifFlow6.includes('href="/hakim/donations?tab=pending"'),
    "review queue row links to pending donations");


  // الدفعة 9: تجربة وتكافؤ أخير
  console.log("== batch9 experience parity ==");
  const home9 = await (await fetch(WEB)).text();
  assert.ok(home9.includes("زكاة مال") && home9.includes("صدقة جارية")
    && home9.includes("/donate?purpose=ZakatMal"), "home purpose grid");
  assert.ok(!home9.includes("التعليم والشباب"), "no education tile without purpose");
  assert.ok(home9.includes("/how-it-works"), "home links how-it-works page");
  const how9 = await (await fetch(`${WEB}/how-it-works`)).text();
  for (const str of ["كيف يعمل واصل؟", "مراحل الحالة", "كيف يصل تبرعك؟",
                     "طرق التحويل", "انسخ الرقم", "أسئلة وأجوبة",
                     "هل تخصم نسبة من تبرعي؟", "حماية كرامة صاحب الحالة"])
    assert.ok(how9.includes(str), `how-it-works missing ${str}`);
  const legal9 = await (await fetch(`${WEB}/legal`)).text();
  for (const str of ["شروط الاستخدام", "سياسة الخصوصية", "التبرعات والتعهدات",
                     "من يستطيع الاستخدام", "توفّر الخدمة وتعديل الشروط",
                     "ابحث في الشروط والخصوصية"])
    assert.ok(legal9.includes(str), `legal missing ${str}`);
  for (const bad of ["واصل الخيري", "Google Firebase", "توكن إشعارات",
                     "النص الكامل المعتمد موجود في التطبيق"])
    assert.ok(!legal9.includes(bad), `legal must be redacted: ${bad}`);
  const fav9 = await (await fetch(`${WEB}/favorites`)).text();
  assert.ok(fav9.includes("حالاتي المحفوظة"), "favorites page");
  const settings9 = await (await fetch(`${WEB}/settings`)).text();
  for (const str of ["الإعدادات", "الإشعارات داخل الموقع", "نسخة الويب"])
    assert.ok(settings9.includes(str), `settings missing ${str}`);
  const manifest9 = await (await fetch(`${WEB}/manifest.webmanifest`)).json();
  assert.equal(manifest9.name, "واصل", "manifest name");
  assert.ok(manifest9.icons.some((i) => i.sizes === "512x512"), "manifest icon");
  const sw9 = await (await fetch(`${WEB}/sw.js`)).text();
  assert.ok(sw9.includes("wasel-icons"), "service worker served");
  assert.ok(!sw9.includes("addEventListener(\"push\""), "service worker has no push");
  const caseMeta9 = await (await fetch(`${WEB}/cases/${caseId}`)).text();
  assert.ok(!caseMeta9.includes('property="og:image" content="http://'),
    "og:image must be https");
  assert.ok(!caseMeta9.includes("نسخ الرابط") && !caseMeta9.includes("شارك عبر واتساب"),
    "top share buttons removed by Mahmoud decision");
  const favLogic = await import("../lib/favorites.ts");
  assert.deepEqual(favLogic.parseFavorites('["a","a","b",3]'), ["a", "b"],
    "favorites parse dedupes");
  assert.deepEqual(favLogic.toggleFavoriteId(["a"], "b"), ["b", "a"],
    "favorites newest first");
  assert.deepEqual(favLogic.toggleFavoriteId(["b", "a"], "b"), ["a"],
    "favorites toggle off");
  assert.notEqual(favLogic.favoritesKey(null), favLogic.favoritesKey("0100"),
    "favorites guest/member scopes differ");
  const src9 = (f) => readFileSync(f, "utf8");
  const onboarding9 = src9("components/onboarding.tsx");
  for (const str of ["wasel-onboarding-seen-", 'pathname !== "/"',
                     "لماذا يوجد واصل؟", "من يدير واصل؟", "ابدأ التصفح"])
    assert.ok(onboarding9.includes(str) || src9("lib/site-texts.ts").includes(str),
      `onboarding missing ${str}`);
  const share9 = src9("components/share-actions.tsx");
  for (const str of ["navigator.share", "/c/${caseId}", "wa.me/?text=",
                     "مشاركة واصل"])
    assert.ok(share9.includes(str), `share-actions missing ${str}`);
  const browser9 = src9("components/cases-browser.tsx");
  for (const str of ["wasel-cases-view", "قائمة", "شبكة", "skeleton-card"])
    assert.ok(browser9.includes(str), `cases-browser missing ${str}`);
  const viewer9 = src9("components/image-viewer.tsx");
  for (const str of ["عارض صور الحالة", "تكبير", "onTouchEnd"])
    assert.ok(viewer9.includes(str), `image-viewer missing ${str}`);
  const profile9 = src9("components/profile-flow.tsx");
  for (const str of ["نقطة عن كل 10 جنيه", "حارس القرية", "جار الخير"])
    assert.ok(profile9.includes(str), `profile points missing ${str}`);
  for (const f of ["app/page.tsx", "components/account-flow.tsx",
                   "components/profile-flow.tsx", "components/settings-flow.tsx"])
    assert.ok(!src9(f).includes("جيران الخير"),
      `leaderboard entry must stay hidden in ${f}`);
  const texts9 = src9("lib/site-texts.ts");
  for (const str of ["الإيصال وإثبات التسليم والنقاط", "حماية هوية المستفيد",
                     "طريقة التبرع", "legalS20Title"])
    assert.ok(texts9.includes(str), `site-texts missing ${str}`);
  for (const bad of ["واصل الخيري", "Google Firebase", "توكن إشعارات الجهاز"])
    assert.ok(!texts9.includes(bad), `site-texts must be redacted: ${bad}`);
  const donate9 = src9("components/donate-flow.tsx");
  assert.ok(donate9.includes("انسخ الرقم") && donate9.includes("انسخ كود التتبع"),
    "donate copy number and code");

  const protectedClient = src9("lib/client.ts");
  assert.ok(protectedClient.includes("protectedFilePath")
    && protectedClient.includes("/api/files/"),
    "protected files must use /api/files/");
  for (const f of ["components/hakim-images.tsx",
                   "components/researcher-flow.tsx",
                   "components/hakim-donations.tsx"])
    assert.ok(src9(f).includes("protectedFilePath("),
      `${f} must fetch protected files through protectedFilePath`);

  // لمسات الويب الصغيرة 3 و4: أثري بتواريخ وفلاتر وتصفح، وصفحة حالة
  // بتواريخ للزائر ومساهمات للمسجل بس
  assert.ok(casePage.includes("اتفتحت الحالة") && casePage.includes("موعدها"),
    "case page must show honest public dates");
  assert.ok(!casePage.includes("جار الخير") && !casePage.includes("مساهمات على الحالة"),
    "guest payload must not carry contributions");
  const contribT = src9("components/case-contributions.tsx");
  for (const str of ["getToken()", "مساهمات على الحالة", "اتنشرت",
                     "مستني تأكيد الحكيم", "الإيصالات للحكيم بس"])
    assert.ok(contribT.includes(str), `case contributions missing ${str}`);
  assert.ok(src9("lib/api.ts").includes("donations: undefined"),
    "public case sanitisation must strip contributions");
  const myT = src9("components/my-flow.tsx");
  for (const str of ["مستنية تأكيد", "MY_PAGE_SIZE", "arabicDate",
                     "صفحة {safePage} من {totalPages}", "my-filters"])
    assert.ok(myT.includes(str), `my-flow missing ${str}`);
  // لمسات الويب الصغيرة 1 و2 و5 و6 و7: خطوات مرقمة بلا عنوان فرعي،
  // إيصال بمعاينة وPDF وحجم، حد محاولات معمّم، أسماء وسائل مفهومة،
  // كارت قابل للدوس كله، وعرض قائمة/شبكة متميز على الموبايل
  const donateT = src9("components/donate-flow.tsx");
  for (const str of ["donate-steps", "المبلغ والتصنيف", "حوّل من تطبيقك",
                     "ارفع الإيصال", "أكد وخد كود المتابعة", "ReceiptPicker",
                     "مفيش وسيلة تحويل ظاهرة دلوقتي", "كلمنا واتساب"])
    assert.ok(donateT.includes(str), `donate steps missing ${str}`);
  assert.ok(!donateT.includes("section-sub"),
    "donate sheet must have no subtitle");
  const pickerT = src9("components/receipt-picker.tsx");
  for (const str of ["application/pdf", "receiptFileError", "معاينة الإيصال",
                     "غيّر الصورة", "احذف", "fetchUploadLimits"])
    assert.ok(pickerT.includes(str), `receipt picker missing ${str}`);
  const uiT = src9("lib/donation-ui.ts");
  for (const str of ["/api/settings/uploads", "rateLimitRetrySeconds",
                     "استنى شوية قبل ما تحاول تاني"])
    assert.ok(uiT.includes(str), `donation-ui missing ${str}`);
  for (const f of ["components/create-case-flow.tsx", "components/track-flow.tsx",
                   "components/case-items.tsx", "components/receipt-upload.tsx"])
    assert.ok(src9(f).includes("rateLimitRetrySeconds"),
      `${f} must distinguish 429 calmly`);
  const fmtT = src9("lib/format.ts");
  assert.ok(fmtT.includes("محفظة إلكترونية") && fmtT.includes("وسيلة تحويل"),
    "transfer method labels must be understandable, never raw");
  for (const f of ["components/donate-flow.tsx", "components/track-flow.tsx",
                   "app/how-it-works/page.tsx"])
    assert.ok(src9(f).includes("transferMethodLabel"),
      `${f} must use understandable transfer labels`);
  // إنستاباي بالشكل المعدّل المعتمد (محمود 28-29 ديسمبر): زرار فتح
  // بس مع رابط ipn.eg، سطر بديل صريح، رقم قابل للنسخ قبل «باسم:»،
  // ومن غير اسم مستخدم ولا كود ملاحظة ولا سطر رسوم/إيصال
  for (const str of ["افتح InstaPay وحوّل",
                     "لو الرابط ما فتحش معاك، انسخ الرقم والصقه في",
                     "تطبيق InstaPay وحوّل بنفسك:",
                     "رقم إنستاباي:", "باسم: {method.recipientName}",
                     "safePaymentLink(method.paymentLink)"])
    assert.ok(donateT.includes(str), `instapay donate step missing ${str}`);
  assert.ok(donateT.indexOf("لو الرابط ما فتحش معاك")
      < donateT.indexOf("رقم إنستاباي:")
      && donateT.indexOf("رقم إنستاباي:")
      < donateT.indexOf("باسم: {method.recipientName}"),
    "instapay fallback, then number, then recipient name");
  for (const gone of ["اسم المستخدم:", "انسخ اسم المستخدم",
                      "كود ملاحظة التحويل", "انسخ كود الملاحظة"])
    assert.ok(!donateT.includes(gone),
      `instapay donate step must not show ${gone}`);
  assert.ok(donateT.includes(
      'method.kind !== "InstaPay" && <p style={{ marginTop: 10 }}>رسوم التحويل'),
    "fees/receipt line stays for other methods, gone for instapay");
  const hiwPage = await (await fetch(`${WEB}/how-it-works`)).text();
  for (const str of ["رقم إنستاباي", "باسم: واصل", "انسخ الرقم"])
    assert.ok(hiwPage.includes(str), `how-it-works instapay missing ${str}`);
  assert.ok(hiwPage.indexOf("رقم إنستاباي")
      < hiwPage.indexOf("باسم: واصل"),
    "how-it-works instapay number before recipient name");
  for (const gone of ["اسم المستخدم", "كود ملاحظة", "ZAKAH",
                      "افتح InstaPay وحوّل", "ipn.eg"])
    assert.ok(!hiwPage.includes(gone),
      `how-it-works must not show ${gone}`);
  for (const str of ["رقم إنستاباي", "instaPayNumberError",
                     "مش اسم المستخدم"])
    assert.ok(hakimAdminSettings.includes(str),
      `hakim transfer settings missing ${str}`);
  for (const gone of ["username@instapay", "اسم مستخدم إنستاباي"])
    assert.ok(!hakimAdminSettings.includes(gone),
      `hakim transfer settings must not show ${gone}`);
  assert.ok(fmtT.includes("instaPayNumberError"),
    "instapay number validation helper missing");
  const cssT = src9("app/globals.css");
  for (const str of [".card h3 a::after", ".cards.grid-view",
                     "grid-template-columns:1fr 1fr", ".cards.list .card{flex-direction:row}"])
    assert.ok(cssT.includes(str), `globals missing ${str}`);
  assert.ok(src9("components/favorite-button.tsx").includes("stopPropagation"),
    "favorite heart must not open the case");
  // شيت أهدى (معاينة خامسة): غرض رابط وسهم على الموبايل وكبسولات على
  // الكبيرة، بلا جملة عدم خصم في الخطوة، وخطوة تانية بلا سطر مكرر
  for (const str of ["الغرض من التبرع", "purpose-link", "purpose-chips",
                     "اختر طريقة الدفع", 'aria-haspopup="listbox"'])
    assert.ok(donateT.includes(str), `calm donate sheet missing ${str}`);
  assert.ok(!donateT.includes("مفيش نسبة بتتاخد من تبرعك"),
    "no-percentage sentence removed from donate step 1");
  assert.ok(!donateT.includes('<label htmlFor="method">'),
    "step 2 duplicated line removed");
  for (const str of [".purpose-link", ".purpose-menu", ".purpose-row{display:none}",
                     "justify-content:space-between"])
    assert.ok(cssT.includes(str), `globals missing ${str}`);
  const uploadsRes = await fetch(`${API}/api/settings/uploads`);
  assert.equal(uploadsRes.status, 200, "upload limits endpoint");
  const uploads = (await uploadsRes.json()).data;
  assert.equal(uploads.imageMaxBytes, 1200 * 1024);
  assert.equal(uploads.documentMaxBytes, 5 * 1024 * 1024);

  // لمسة 9: صف العرض والترتيب ما يتقصش على الموبايل ومفتاح العرض أصغر
  const css9b = src9("app/globals.css");
  for (const str of [".cases-sortrow{width:100%;min-width:0",
                     ".cases-sortrow select{flex:1 1 auto;min-width:0",
                     ".view-toggle button{padding:5px 9px"])
    assert.ok(css9b.includes(str), `sortrow fit missing ${str}`);

  // تناسق صفحة الحكيم بالحجمين: عمود جانبي ثابت وأرقام وإجراءات
  // مجمعة على الكبير، وأرقام في كارت وأزرار عمودين على الموبايل
  const hakimLayout = src9("components/hakim-flow.tsx");
  for (const str of ["hakim-case", "hakim-case-grid", "hakim-case-main",
                     "hakim-case-side", "hakim-order-numbers",
                     "hakim-order-actions", "أرقام الحالة", "إجراءات الحكيم",
                     "مؤكد وصل فعلًا", "تعهدات مستنية تأكيد الحكيم"])
    assert.ok(hakimLayout.includes(str), `hakim layout missing ${str}`);
  // عيب تصادم كلاس: شريط تقدم الحكيم كان بيكتب فوق شريط
  // «إنت داخل كحكيم» فيقص ارتفاعه؛ الشريط بقى hakim-progress
  // الشريط بقى مكوّن TwoToneProgress المشترك مع المالي، ونسخة الحكيم
  // منه بتطلع كلاس hakim-progress نفسه من غير شكل جديد.
  assert.ok(hakimLayout.includes("TwoToneProgress hakim")
    && src9("components/progress-bar.tsx").includes('"hakim-progress"'),
    "hakim progress bar must use hakim-progress class");
  assert.ok(!hakimLayout.includes('className="hakim-bar"'),
    "hakim progress bar must not reuse hakim-bar strip class");
  const ownerGateSrc = src9("components/owner-case-gate.tsx");
  assert.ok(ownerGateSrc.includes("OwnerStripSlot"),
    "owner strip slot missing");
  assert.ok(ownerGateSrc.includes("if (owner) return null;"),
    "owner gate must hide donate form without strip in side column");
  assert.ok(!src9("app/cases/[id]/page.tsx").includes("ShareCase"),
    "top share buttons must be removed, bottom share stays");
  assert.ok(ownerGateSrc.includes("مشاركة الحالة") && ownerGateSrc.includes("حالاتي"),
    "bottom share beside my-cases must stay");
  assert.ok(src9("app/globals.css").includes(".case-page .case-download{grid-area:download;justify-self:stretch;width:100%;max-width:none;margin:20px 0 0;display:flex;justify-content:center"),
    "download banner must span both columns with centered content on desktop");
  const cssHakim = src9("app/globals.css");
  for (const str of [".hakim-case-grid{display:grid;grid-template-columns:1.55fr 1fr",
                     ".hakim-case-side{position:sticky;top:18px",
                     ".hakim-actions{display:grid;grid-template-columns:1fr 1fr",
                     ".hakim-order-numbers{order:2}",
                     ".hakim-order-actions{order:7}",
                     ".hakim-progress{height:10px",
                     ".hakim-bar{display:flex;gap:12px"])
    assert.ok(cssHakim.includes(str), `hakim layout css missing ${str}`);

  console.log("SMOKE OK");
} finally {
  web?.kill("SIGTERM");
  mock.kill("SIGTERM");
}


