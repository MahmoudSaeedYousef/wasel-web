"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { arabicDate, IDENTITY_LABEL, isEgyptianMobile, normalizePhone } from "@/lib/account";
import {
  fetchPendingIdentities, hakimAction, isHakimRole, jsonInit,
  type PendingIdentity,
} from "@/lib/hakim";
import {
  fetchAdminUsers, IDENTITY_FILTERS, ROLE_LABEL, USER_SORTS,
  type AdminUser,
} from "@/lib/hakim-admin";
import { GuestGate } from "./account-shared";
import { ProtectedImage } from "./hakim-images";
import { useDebouncedRefresh } from "@/lib/realtime";
import { ACCOUNT_EVENTS } from "@/lib/realtime-logic";

// إدارة الحكيم (الدفعة 8): مستخدمون وهوية وأدوار. قرارات محمود:
// مدخل الإدارة من حسابي فقط، بلا زر حذف نهائي (مقفول في السيرفر)،
// تأكيد قبل قبول الهوية وترقية الدور، وعرض قدرات الباك إند الغائبة
// من التطبيق (فلتر مرفوض/لم يقدّم، سبب التعطيل).

export function useAdminGate() {
  const { status, user } = useAuth();
  return {
    status,
    allowed: status === "authenticated" && isHakimRole(user?.role),
  };
}

export function AdminGateNotice({ returnTo }: { returnTo: string }) {
  const { status } = useAuth();
  if (status === "loading") return <div className="panel">بنحمّل…</div>;
  if (status === "guest") return <GuestGate returnTo={returnTo} />;
  return (
    <div className="panel" style={{ textAlign: "center" }}>
      <p>الصفحة دي للحكيم بس، وحسابك مش حكيم.</p>
      <p style={{ marginTop: 12 }}>
        <Link className="btn btn-ghost" href="/account">ارجع لحسابي</Link>
      </p>
    </div>
  );
}

const PAGE_SIZE = 25;

function registrationChip(status?: string | null) {
  if (status === "PendingApproval")
    return <span className="badge wait">بانتظار موافقة التسجيل</span>;
  if (status === "Rejected")
    return <span className="badge urgent">التسجيل مرفوض</span>;
  return null;
}

function identityChip(status: string) {
  if (status === "Pending") return <span className="badge">مستني المراجعة</span>;
  if (status === "Verified") return <span className="badge done">موثّق</span>;
  if (status === "Rejected") return <span className="badge urgent">الهوية مرفوضة</span>;
  return <span className="badge">لم يقدّم هوية</span>;
}

function UserCard({ user }: { user: AdminUser }) {
  return (
    <Link className={`admin-user-card ${user.isActive ? "" : "suspended"}`}
      href={`/hakim/admin/users/${user.id}?phone=${encodeURIComponent(user.phoneNumber)}`}>
      <span className="admin-avatar" aria-hidden="true">
        {user.fullName.trim().charAt(0) || "؟"}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>{user.fullName}</b>
        <small dir="ltr" style={{ display: "block", textAlign: "right" }}>
          {normalizePhone(user.phoneNumber)}
        </small>
        <small>
          {user.village ? `${user.village} · ` : ""}
          {user.points} نقطة · {user.verifiedDeliveriesCount} توصيلات مؤكدة
          {user.lastActiveAt ? ` · آخر نشاط ${arabicDate(user.lastActiveAt)}` : ""}
        </small>
        {!user.isActive && user.suspensionReason && (
          <small className="reject-reason">سبب التعطيل: {user.suspensionReason}</small>
        )}
      </span>
      <span className="admin-user-badges">
        {user.role && user.role !== "GeneralUser" && (
          <span className="badge">{ROLE_LABEL[user.role] ?? user.role}</span>
        )}
        {!user.isActive && <span className="badge urgent">موقوف</span>}
        {registrationChip(user.registrationStatus)}
        {identityChip(user.identityStatus)}
      </span>
    </Link>
  );
}

export function HakimUsersFlow() {
  const { allowed } = useAdminGate();
  const [search, setSearch] = useState("");
  const [identity, setIdentity] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [role, setRole] = useState("");
  const [sort, setSort] = useState("newest");
  const [items, setItems] = useState<AdminUser[]>([]);
  const [pendingItems, setPendingItems] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [paging, setPaging] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (p: number, silent = false) => {
    if (!silent) setState("loading");
    try {
      const [main, pending] = await Promise.all([
        fetchAdminUsers({
          pageNumber: p, pageSize: PAGE_SIZE, search, role,
          status: statusFilter, identityStatus: identity, sort,
        }),
        // المنتظرون مجموعة أولى فوق الباقي زي التطبيق، لما مفيش فلتر
        // هوية تاني مختار.
        identity === "" || identity === "Pending"
          ? fetchAdminUsers({
              pageNumber: 1, pageSize: PAGE_SIZE, search, role,
              status: statusFilter, identityStatus: "Pending", sort,
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
      setItems(main.items); setTotal(main.totalCount);
      setTotalPages(main.totalPages); setPage(main.pageNumber);
      setPendingItems(pending?.items ?? []);
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, [search, role, statusFilter, identity, sort]);

  useEffect(() => {
    if (!allowed) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(1), search ? 400 : 0);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [allowed, load, search]);

  // تحديث حي عملي: الرجوع للتبويب يعيد الجلب بصمت، فمنتظر جديد
  // أو قرار هوية من جهاز تاني يبان من غير إعادة تحميل.
  useEffect(() => {
    if (!allowed) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(page, true);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [allowed, load, page]);

  // هوية اترفعت أو اتحسمت أو حساب اتعدل: القائمة تتحدث بصمت
  useDebouncedRefresh(() => {
    if (allowed) void load(page, true);
  }, (e) => ACCOUNT_EVENTS.has(e.eventType));

  if (!allowed) return <AdminGateNotice returnTo="/hakim/admin/users" />;

  const pendingIds = new Set(pendingItems.map((u) => u.id));
  const rest = identity === "Pending"
    ? items
    : items.filter((u) => !pendingIds.has(u.id));

  return (
    <div className="account-wrap">
      <h2 style={{ fontSize: 28 }}>المستخدمون والباحثون</h2>
      <p className="section-sub">{total} حساب</p>

      <div className="field">
        <label htmlFor="admin-user-search">ابحث بالاسم أو رقم الموبايل</label>
        <input id="admin-user-search" value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث بالاسم أو رقم الموبايل" />
      </div>
      <div className="chips" style={{ margin: "10px 0" }} role="group"
        aria-label="فلتر الهوية">
        {IDENTITY_FILTERS.map((f) => (
          <button key={f.value} type="button"
            className={`chip ${identity === f.value ? "sel" : ""}`}
            onClick={() => setIdentity(f.value)}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="admin-filters">
        <div className="field">
          <label htmlFor="admin-user-status">الحالة</label>
          <select id="admin-user-status" value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">الكل</option>
            <option value="active">شغال</option>
            <option value="inactive">موقوف</option>
            <option value="pending-registration">بانتظار موافقة التسجيل</option>
            <option value="rejected-registration">التسجيل مرفوض</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="admin-user-role">الدور</label>
          <select id="admin-user-role" value={role}
            onChange={(e) => setRole(e.target.value)}>
            <option value="">الكل</option>
            <option value="GeneralUser">مستخدم</option>
            <option value="Researcher">باحث</option>
            <option value="Hakim">حكيم</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="admin-user-sort">ترتيب</label>
          <select id="admin-user-sort" value={sort}
            onChange={(e) => setSort(e.target.value)}>
            {USER_SORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>

      {state === "loading" && <div className="panel">بنحمّل المستخدمين…</div>}
      {state === "error" && (
        <div className="panel">
          <div className="notice err">ما قدرناش نحمّل المستخدمين دلوقتي.</div>
          <button className="btn btn-primary" style={{ width: "100%" }}
            onClick={() => void load(1)}>حاول تاني</button>
        </div>
      )}
      {state === "ok" && items.length === 0 && pendingItems.length === 0 && (
        <div className="panel" style={{ textAlign: "center" }}>
          <p>مفيش حسابات مطابقة للبحث أو الفلاتر دي.</p>
        </div>
      )}
      {state === "ok" && identity !== "Pending" && pendingItems.length > 0 && (
        <>
          <h3 className="account-group">
            مستني مراجعة الهوية · {pendingItems.length}
          </h3>
          <div className="admin-user-list">
            {pendingItems.map((u) => <UserCard key={u.id} user={u} />)}
          </div>
          <h3 className="account-group">باقي المستخدمين</h3>
        </>
      )}
      {state === "ok" && (
        <div className="admin-user-list">
          {rest.map((u) => <UserCard key={u.id} user={u} />)}
        </div>
      )}
      {state === "ok" && totalPages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={paging || page <= 1}
            onClick={async () => {
              setPaging(true);
              try { await load(page - 1); } finally { setPaging(false); }
            }}>السابق</button>
          <span>صفحة {page} من {totalPages}</span>
          <button className="btn btn-ghost" disabled={paging || page >= totalPages}
            onClick={async () => {
              setPaging(true);
              try { await load(page + 1); } finally { setPaging(false); }
            }}>التالي</button>
        </div>
      )}
    </div>
  );
}

type Sheet =
  | { kind: "accept-identity" }
  | { kind: "reject-identity" }
  | { kind: "role"; role: string }
  | { kind: "suspend" }
  | { kind: "activate" }
  | null;

export function HakimUserDetailFlow({ userId, phone }: {
  userId: string; phone?: string;
}) {
  const { allowed } = useAdminGate();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [pending, setPending] = useState<PendingIdentity | null>(null);
  const [identityQueueError, setIdentityQueueError] = useState(false);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [name, setName] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [role, setRole] = useState("GeneralUser");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submitting = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const [page, queue] = await Promise.all([
        fetchAdminUsers({
          pageNumber: 1, pageSize: 100, search: phone ?? "",
        }),
        // فشل جلب قائمة الهويات ما يتبلعش: زرا القبول والرفض
        // بيتعطلوا مع تنبيه واضح لحد ما القائمة تتحمل (قرار 15).
        fetchPendingIdentities()
          .then((list) => { setIdentityQueueError(false); return list; })
          .catch(() => {
            setIdentityQueueError(true);
            return [] as PendingIdentity[];
          }),
      ]);
      const found = page.items.find((u) => u.id === userId) ?? null;
      if (!found) { if (!silent) setState("error"); return; }
      setUser(found);
      // الصامت ما يكتبش فوق اللي الحكيم بيكتبه في الحقول
      if (!silent) {
        setName(found.fullName);
        setPhoneInput(found.phoneNumber);
        setRole(found.role ?? "GeneralUser");
      }
      setPending(queue.find((x) => x.userId === userId) ?? null);
      setState("ok");
    } catch { if (!silent) setState("error"); }
  }, [userId, phone]);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  useDebouncedRefresh(() => {
    if (allowed) void load(true);
  }, (e) => ACCOUNT_EVENTS.has(e.eventType));

  async function run(action: () => Promise<{ ok: boolean; message: string }>,
    success: string) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(null);
    try {
      const r = await action();
      if (r.ok) {
        setSheet(null); setReason("");
        setDone(success);
        await load();
      } else setError(r.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  if (!allowed)
    return <AdminGateNotice returnTo={`/hakim/admin/users/${userId}`} />;
  if (state === "loading") return <div className="panel">بنحمّل الحساب…</div>;
  if (state === "error" || !user) return (
    <div className="panel">
      <div className="notice err">الحساب ده مش متاح دلوقتي.</div>
      <Link className="btn btn-ghost" href="/hakim/admin/users">
        ارجع للمستخدمين
      </Link>
    </div>
  );

  const roleChanged = role !== (user.role ?? "GeneralUser");
  const saveValid = name.trim().length >= 2 && isEgyptianMobile(phoneInput);

  const currentUser = user;
  async function save() {
    if (!saveValid) {
      setError("اكتب الاسم ورقم موبايل مصري صحيح.");
      return;
    }
    await run(
      () => hakimAction(`/api/admin/users/${currentUser.id}`,
        jsonInit("PATCH", {
          fullName: name.trim(),
          phoneNumber: normalizePhone(phoneInput),
          role,
        }), "ما قدرناش نحفظ التعديل. جرّب تاني."),
      roleChanged
        ? "اتحفظ التعديل واتغيّر الدور، والحساب هيخرج من جلساته."
        : "اتحفظ تعديل بيانات الحساب.");
  }

  return (
    <div className="account-wrap">
      <p><Link href="/hakim/admin/users">‹ المستخدمون والباحثون</Link></p>
      <h2 style={{ fontSize: 26 }}>تفاصيل الحساب</h2>
      {done && <div className="notice ok" role="status">✓ {done}</div>}
      {error && !sheet && <div className="notice err" role="alert">{error}</div>}

      <div className="panel wide" style={{ margin: "16px 0" }}>
        <div className="admin-user-head">
          <span className="admin-avatar" aria-hidden="true">
            {user.fullName.trim().charAt(0) || "؟"}
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>{user.fullName}</b>
            <small dir="ltr" style={{ display: "block", textAlign: "right" }}>
              {normalizePhone(user.phoneNumber)}
            </small>
          </span>
          {registrationChip(user.registrationStatus)}
          {identityChip(user.identityStatus)}
          {!user.isActive && <span className="badge urgent">موقوف</span>}
        </div>
        <div className="admin-meta-grid">
          <span>الدور<b>{ROLE_LABEL[user.role ?? ""] ?? "مستخدم"}</b></span>
          <span>النقاط<b>{user.points}</b></span>
          <span>توصيلات مؤكدة<b>{user.verifiedDeliveriesCount}</b></span>
          <span>تاريخ الانضمام<b>{arabicDate(user.createdAt)}</b></span>
          {user.village && <span>القرية<b>{user.village}</b></span>}
        </div>
        {!user.isActive && user.suspensionReason && (
          <p className="reject-reason">سبب التعطيل: {user.suspensionReason}</p>
        )}
      </div>

      {user.identityStatus === "Pending" && (
        <div className="panel wide" style={{ margin: "16px 0" }}>
          <h3 style={{ fontSize: 19 }}>بيانات الهوية المرفوعة</h3>
          {pending?.identityImageUrl ? (
            <ProtectedImage url={pending.identityImageUrl} alt=""
              className="proof-img" />
          ) : (
            <p className="field-hint">صورة البطاقة مش متاحة دلوقتي.</p>
          )}
          <p className="field-hint">
            🪪 صورة البطاقة — للحكيم بس. قبول الهوية بيمسح صورة البطاقة
            فورًا، وبيفك حالات صاحبها المعلّقة بانتظار الهوية.
          </p>
          {pending?.submittedAt && (
            <p className="field-hint">
              اتقدّمت في {arabicDate(pending.submittedAt)}
            </p>
          )}
          {identityQueueError && (
            <div className="notice err" role="alert">
              ما قدرناش نحمّل قائمة الهويات، فمش شايفين صورة البطاقة.
              زرا قبول ورفض الهوية متعطلين لحد ما القائمة تتحمل، عشان
              ما تحكمش من غير ما تشوف البطاقة.{" "}
              <button type="button" className="btn btn-ghost"
                style={{ padding: "4px 14px" }} disabled={busy}
                onClick={() => void load()}>
                حاول تاني
              </button>
            </div>
          )}
          {!identityQueueError && !pending && (
            <div className="notice warn" role="alert">
              صاحب الحساب مش في قائمة الهويات المعلّقة دلوقتي، فزرا
              قبول ورفض الهوية متعطلين لحد ما صورته تظهر في القائمة.
            </div>
          )}
          <div className="step-nav">
            <button className="btn btn-danger"
              disabled={busy || identityQueueError || !pending}
              onClick={() => { setError(null); setSheet({ kind: "reject-identity" }); }}>
              رفض الهوية
            </button>
            <button className="btn btn-primary"
              disabled={busy || identityQueueError || !pending}
              onClick={() => { setError(null); setSheet({ kind: "accept-identity" }); }}>
              قبول الهوية
            </button>
          </div>
        </div>
      )}
      {user.identityStatus !== "Pending" && (
        <p className="field-hint" style={{ margin: "12px 0" }}>
          {IDENTITY_LABEL[user.identityStatus] ?? user.identityStatus}
        </p>
      )}

      <div className="panel wide" style={{ margin: "16px 0" }}>
        <h3 style={{ fontSize: 19 }}>تعديل بيانات الحساب</h3>
        <div className="field">
          <label htmlFor="admin-edit-name">الاسم</label>
          <input id="admin-edit-name" value={name} disabled={busy}
            onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="admin-edit-phone">رقم الموبايل</label>
          <input id="admin-edit-phone" value={phoneInput} disabled={busy}
            inputMode="tel" dir="ltr" style={{ textAlign: "right" }}
            onChange={(e) => setPhoneInput(e.target.value)} />
          <p className="field-hint">
            الرقم ده هو اسم الدخول، فتغييره بيغيّر طريقة دخوله.
          </p>
        </div>
        <div className="field">
          <span id="admin-edit-role-label">الدور</span>
          <div className="chips" role="group" aria-labelledby="admin-edit-role-label">
            {Object.entries(ROLE_LABEL).map(([value, label]) => (
              <button key={value} type="button" disabled={busy}
                className={`chip ${role === value ? "sel" : ""}`}
                onClick={() => setRole(value)}>{label}</button>
            ))}
          </div>
          <p className="field-hint">
            تغيير الدور بيخرّج الحساب من جلساته، وما ينفعش تغيّر دورك بنفسك.
          </p>
        </div>
        <button className="btn btn-primary" style={{ width: "100%" }}
          disabled={busy || !saveValid}
          onClick={() => {
            setError(null);
            if (roleChanged) setSheet({ kind: "role", role });
            else void save();
          }}>
          {busy ? "استنى…" : "حفظ التعديل"}
        </button>
      </div>

      <div className="panel wide" style={{ margin: "16px 0" }}>
        {user.isActive ? (
          <>
            <p className="field-hint">
              التعطيل بيقفل الدخول بس، وكل تاريخ الحساب بيفضل محفوظ.
              آخر حكيم شغال ما يتعطّلش.
            </p>
            <button className="btn btn-danger" style={{ width: "100%" }}
              disabled={busy}
              onClick={() => { setError(null); setSheet({ kind: "suspend" }); }}>
              تعطيل الحساب
            </button>
          </>
        ) : (
          <button className="btn btn-primary" style={{ width: "100%" }}
            disabled={busy}
            onClick={() => { setError(null); setSheet({ kind: "activate" }); }}>
            إعادة تفعيل الحساب
          </button>
        )}
      </div>

      {sheet?.kind === "accept-identity" && (
        <ConfirmSheet title="قبول الهوية؟" busy={busy} error={error}
          confirmLabel="أيوه، اقبل الهوية"
          onCancel={() => setSheet(null)}
          onConfirm={() => void run(
            () => hakimAction(`/api/users/identity/${user.id}/review`,
              jsonInit("POST", { approve: true, reason: null }),
              "ما قدرناش نسجل قبول الهوية، ممكن تكون اتراجعت قبل كده. حدّث الصفحة."),
            "اتأكدت الهوية واتمسحت صورة البطاقة.")}>
          <p>
            قبول هوية {user.fullName} بيمسح صورة البطاقة فورًا، وبيفك
            حالاته المعلّقة بانتظار الهوية.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "reject-identity" && (
        <ReasonSheet title="رفض الهوية" busy={busy} error={error}
          reason={reason} setReason={setReason}
          placeholder="سبب الرفض (إلزامي) — هيوصل لصاحبها"
          confirmLabel="رفض" danger required
          onCancel={() => setSheet(null)}
          onConfirm={() => void run(
            () => hakimAction(`/api/users/identity/${user.id}/review`,
              jsonInit("POST", {
                approve: false, reason: reason.trim(),
              }),
              "ما قدرناش نسجل رفض الهوية، ممكن تكون اتراجعت قبل كده. حدّث الصفحة."),
            "اترفضت صورة الهوية، وصاحبها يقدر يرفع صورة جديدة.")} />
      )}
      {sheet?.kind === "role" && (
        <ConfirmSheet title="تغيير الدور؟" busy={busy} error={error}
          confirmLabel="أيوه، غيّر الدور"
          onCancel={() => setSheet(null)}
          onConfirm={() => void save()}>
          <p>
            دور {user.fullName} هيبقى «{ROLE_LABEL[sheet.role] ?? sheet.role}»،
            والحساب هيخرج من جلساته الحالية وهيحتاج يدخل من جديد.
          </p>
        </ConfirmSheet>
      )}
      {sheet?.kind === "suspend" && (
        <ReasonSheet title="تعطيل حساب مستخدم؟" busy={busy} error={error}
          reason={reason} setReason={setReason}
          placeholder="سبب التعطيل (اختياري) — هيظهر في قائمة المستخدمين"
          confirmLabel="عطّل" danger
          intro="هيقفل الدخول على طول. بياناته كلها (الحالات والتبرعات والنقاط) بتفضل زي ما هي، وتقدر ترجّعه في أي وقت."
          onCancel={() => setSheet(null)}
          onConfirm={() => void run(
            () => hakimAction(`/api/admin/users/${currentUser.id}/status`,
              jsonInit("PATCH", {
                isActive: false, reason: reason.trim() || null,
              }), "ما قدرناش نعطّل الحساب. جرّب تاني."),
            "اتعطّل الحساب واتقفل دخوله.")} />
      )}
      {sheet?.kind === "activate" && (
        <ConfirmSheet title="إعادة تفعيل الحساب؟" busy={busy} error={error}
          confirmLabel="أيوه، فعّل الحساب"
          onCancel={() => setSheet(null)}
          onConfirm={() => void run(
            () => hakimAction(`/api/admin/users/${currentUser.id}/status`,
              jsonInit("PATCH", { isActive: true, reason: null }),
              "ما قدرناش نفعّل الحساب. جرّب تاني."),
            "رجع الحساب شغال ويقدر يدخل.")}>
          <p>{user.fullName} هيقدر يدخل حسابه من جديد.</p>
        </ConfirmSheet>
      )}
    </div>
  );
}

export function ConfirmSheet({ title, busy, error, confirmLabel, danger,
  onCancel, onConfirm, children }: {
  title: string; busy: boolean; error: string | null;
  confirmLabel: string; danger?: boolean;
  onCancel: () => void; onConfirm: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true"
      aria-label={title}>
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 8 }}>{title}</h3>
        {error && <div className="notice err" role="alert">{error}</div>}
        {children}
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
            disabled={busy} onClick={onConfirm}>
            {busy ? "استنى…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function ReasonSheet({ title, busy, error, reason, setReason, placeholder,
  confirmLabel, danger, intro, required, onCancel, onConfirm }: {
  title: string; busy: boolean; error: string | null;
  reason: string; setReason: (v: string) => void; placeholder: string;
  confirmLabel: string; danger?: boolean; intro?: string;
  required?: boolean;
  onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true"
      aria-label={title}>
      <div className="sheet">
        <h3 style={{ fontSize: 20, marginBottom: 8 }}>{title}</h3>
        {error && <div className="notice err" role="alert">{error}</div>}
        {intro && <p>{intro}</p>}
        <div className="field">
          <label htmlFor="admin-reason">{placeholder}</label>
          <input id="admin-reason" value={reason} disabled={busy}
            onChange={(e) => setReason(e.target.value)} />
        </div>
        <div className="step-nav">
          <button className="btn btn-ghost" disabled={busy} onClick={onCancel}>
            إلغاء
          </button>
          <button className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
            disabled={busy || (!!required && !reason.trim())}
            onClick={onConfirm}>
            {busy ? "استنى…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
