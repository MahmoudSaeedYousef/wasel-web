"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { apiFetch } from "@/lib/client";
import { TEXTS } from "@/lib/site-texts";
import { Logo } from "./brand";

// أونبوردنج التطبيق بثلاث صفحاته ونصوصه حرفيًا، مرة واحدة على الجهاز
// بنطاق ضيف/عضو، وعلى الرئيسية بس: اللي جاي برابط حالة مباشر ما يشوفهاش.
const KEY = "wasel-onboarding-seen-";

function seenKey(phone: string | null | undefined): string {
  return KEY + (phone ? `member-${phone}` : "guest");
}

export default function Onboarding() {
  const pathname = usePathname();
  const { status, user } = useAuth();
  const phone = status === "authenticated" ? user?.phoneNumber ?? null : null;
  const [show, setShow] = useState(false);
  const [page, setPage] = useState(0);
  const [wa, setWa] = useState<string | null>(null);
  const [committee, setCommittee] = useState("لجنة زكاة زاوية البقلي");
  const [village, setVillage] = useState("زاوية البقلي");

  useEffect(() => {
    if (pathname !== "/" || status === "loading") return;
    try {
      if (!localStorage.getItem(seenKey(phone))
          && !localStorage.getItem(seenKey(null))) setShow(true);
    } catch {}
  }, [pathname, status, phone]);

  useEffect(() => {
    if (!show) return;
    apiFetch("/api/settings/public").then((r) => r.json()).then((b) => {
      if (b?.data?.supportWhatsAppNumber) setWa(String(b.data.supportWhatsAppNumber));
      if (b?.data?.committeeName) setCommittee(String(b.data.committeeName));
      if (b?.data?.villageName) setVillage(String(b.data.villageName));
    }).catch(() => {});
  }, [show]);

  if (!show) return null;
  const finish = () => {
    try {
      localStorage.setItem(seenKey(phone), "1");
      localStorage.setItem(seenKey(null), "1");
    } catch {}
    setShow(false);
  };
  const T = TEXTS;
  return (
    <div className="sheet-backdrop onb-backdrop" role="dialog" aria-modal="true"
      aria-label="التعريف بواصل">
      <div className="sheet onb-sheet">
        <div className="onb-head">
          <span className="brand"><Logo />
            <span><span className="name">واصل</span><br />
              <span className="sub">{village}</span></span>
          </span>
          <button type="button" className="link-button" onClick={finish}>
            {T.onbSkip}
          </button>
        </div>
        {page === 0 && (
          <>
            <p>{T.publicOnbIntro1.replace("{name}", committee)}</p>
            <p>{T.onbIntro2}</p>
            <h3>{T.onbP1Title}</h3>
            <p>{T.onbP1Line1}</p>
            <p>{T.onbP1Line2}</p>
            <p>{T.onbP1Line3}</p>
            <div className="onb-sample">
              <div className="badges">
                <span className="badge urgent">{T.urgent}</span>
                <span className="badge">{T.monetaryAid}</span>
              </div>
              <b>{T.onbSampleTitle}</b>
              <p>{T.onbSampleSubtitle}</p>
              <p>{T.onbSampleCollected
                .replace("{collected}", "900").replace("{target}", "1000")
                .replace("{currency}", T.currency)} · {T.onbSampleMeta
                .replace("{donors}", "3").replace("{days}", "6")}</p>
              <small>{T.onbSampleCaption}</small>
            </div>
            <p className="field-hint">{T.onbP1Note}</p>
          </>
        )}
        {page === 1 && (
          <>
            <h3>{T.onbP2Title}</h3>
            <p>🛡️ {T.publicOnbP2Approval.replace("{name}", committee)}</p>
            <p>🔍 {T.onbP2Research}</p>
            <p>💬 {T.onbP2Contact}</p>
            {wa && (
              <a className="btn btn-ghost" target="_blank" rel="noreferrer"
                href={`https://wa.me/${wa}?text=${encodeURIComponent(T.howSupportMessage)}`}>
                {T.hiwWhatsAppButton.replace("{phone}", wa)}
              </a>
            )}
          </>
        )}
        {page === 2 && (
          <>
            <h3>{T.onbP3MoneyTitle}</h3>
            <p><b>{T.onbP3MoneyBox}</b></p>
            <ol className="onb-steps">
              <li>{T.onbMoney1}</li>
              <li>{T.onbMoney2}</li>
              <li>{T.onbMoney3}</li>
              <li>{T.onbMoney4}</li>
            </ol>
            <div className="notice info">
              <b>{T.onbFollowTitle}</b>
              <p>{T.onbFollowBody}</p>
              <Link className="btn btn-ghost" href="/track" onClick={finish}>
                {T.onbFollowButton}
              </Link>
            </div>
            <div className="trust"><span className="check">✓</span> {T.hiwMoney6}</div>
            <p className="field-hint">
              {T.publicOnbP3Note.replace("{name}", village)}
            </p>
          </>
        )}
        <div className="onb-dots" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <i key={i} className={i === page ? "on" : ""} />
          ))}
        </div>
        {page < 2 ? (
          <button type="button" className="btn btn-primary" style={{ width: "100%" }}
            onClick={() => setPage(page + 1)}>
            {T.onbNext}
          </button>
        ) : (
          <Link className="btn btn-primary" style={{ width: "100%" }}
            href="/cases" onClick={finish}>
            {T.onbStart}
          </Link>
        )}
        {page === 0 && (
          <p style={{ textAlign: "center", marginTop: 12 }}>
            <Link href="/how-it-works" onClick={finish}>{T.onbP1Secondary}</Link>
          </p>
        )}
      </div>
    </div>
  );
}
