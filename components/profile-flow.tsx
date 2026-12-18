"use client";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { IDENTITY_LABEL, memberSince } from "@/lib/account";
import { GuestGate, ProfileCard, useProfile } from "./account-shared";

// الملف الشخصي عرض فقط زي التطبيق (قرار محمود): لا تعديل اسم/قرية.
export default function ProfileFlow() {
  const { status } = useAuth();
  const { profile, state, reload } = useProfile();

  if (status === "loading") return <div className="panel">بنحمّل حسابك…</div>;
  if (status === "guest") return <GuestGate returnTo="/account/profile" />;
  if (state === "loading") return <div className="panel">بنحمّل حسابك…</div>;
  if (state === "error" || !profile) return (
    <div className="panel">
      <div className="notice err">ما قدرناش نحمّل بياناتك دلوقتي. جرّب تاني.</div>
      <button className="btn btn-primary" style={{ width: "100%" }} onClick={() => void reload()}>
        حاول تاني
      </button>
    </div>
  );

  return (
    <div className="account-wrap">
      <ProfileCard profile={profile} />
      <div className="panel" style={{ marginTop: 16 }}>
        <div className="field">
          <label>الاسم الكامل</label>
          <div className="readonly-field">{profile.fullName}</div>
        </div>
        <div className="field">
          <label>رقم الموبايل</label>
          <div className="readonly-field" dir="ltr" style={{ textAlign: "right" }}>{profile.phoneNumber}</div>
          <p className="field-hint">
            رقم الموبايل هو وسيلة دخولك، فمش بيتغير من هنا. لو غيّرت رقمك تواصل معنا واتساب.
          </p>
        </div>
        <div className="field">
          <label>القرية</label>
          <div className="readonly-field">{profile.village || "—"}</div>
        </div>
        <p className="field-hint">{memberSince(profile.createdAt)}</p>
      </div>
      <div className="panel" style={{ marginTop: 16 }}>
        <h3 style={{ marginBottom: 6 }}>نقاطك ولقبك</h3>
        <p style={{ color: "#3E5A60" }}>
          عندك <b>{profile.points} نقطة</b>
          {profile.title ? <> ولقبك <b>{profile.title}</b></> : null}
          {profile.badges?.length ? <> وشارتك <b>{profile.badges.join("، ")}</b></> : null}.
        </p>
        <p style={{ color: "#3E5A60" }}>
          نقطة عن كل 10 جنيه تبرع مالي يعتمده الحكيم، و10 نقاط عن كل وحدة
          عينية تتسلم. الألقاب: جار الخير، سند القرية، كريم القرية.
          وشارة حارس القرية للباحث اللي سلّم أكثر من 10 مرات.
        </p>
      </div>
      <div className="panel" style={{ marginTop: 16 }}>
        <h3 style={{ marginBottom: 6 }}>تأكيد الهوية</h3>
        <p style={{ color: "#3E5A60", marginBottom: 14 }}>
          {profile.identityStatus === "Verified"
            ? "الهوية مؤكدة، ويمكنك إرسال طلباتك."
            : profile.identityStatus === "Pending"
              ? "وصلت صورة الهوية وهي بانتظار مراجعة الحكيم. وبعد اعتمادها يمكنك إرسال الطلب."
              : profile.identityStatus === "Rejected"
                ? "يرجى رفع صورة أوضح للبطاقة والمحاولة مرة أخرى."
                : "وثّق هويتك عشان تقدر تبعت طلب مساعدة."}
        </p>
        <span className={`badge ${profile.identityStatus === "Verified" ? "done" : profile.identityStatus === "Rejected" || profile.identityStatus === "NotSubmitted" ? "urgent" : ""}`}>
          {IDENTITY_LABEL[profile.identityStatus] ?? profile.identityStatus}
        </span>
        <Link className="btn btn-primary" style={{ width: "100%", marginTop: 16 }} href="/account/identity">
          {profile.identityStatus === "Verified" ? "حالة تأكيد الهوية" : "تأكيد الهوية"}
        </Link>
      </div>
    </div>
  );
}
