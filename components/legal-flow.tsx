"use client";
import { useMemo, useState } from "react";
import { LEGAL_TABS, TEXTS, legalSection } from "@/lib/site-texts";
import { useSupportWhatsApp } from "./account-shared";

// القانوني الكامل: 20 قسمًا بثلاثة تبويبات وبحث، بنصوص التطبيق
// بعد تنقيح ما لا ينطبق على الويب. البحث يفلتر أقسام التبويب الحالي.
export default function LegalFlow({ initialTab = "terms" }: {
  initialTab?: string;
}) {
  const [tab, setTab] = useState(
    LEGAL_TABS.some((t) => t.id === initialTab) ? initialTab : "terms");
  const [q, setQ] = useState("");
  const wa = useSupportWhatsApp();
  const sections = useMemo(() => {
    const current = LEGAL_TABS.find((t) => t.id === tab) ?? LEGAL_TABS[0];
    const needle = q.trim();
    // البحث في العشرين قسمًا كلهم، مش تبويب واحد بس
    const all = (needle
      ? LEGAL_TABS.flatMap((t) => [...t.sections])
      : [...current.sections]).map(legalSection);
    if (!needle) return all;
    return all.filter((s) => s.title.includes(needle) || s.body.includes(needle));
  }, [tab, q]);
  return (
    <div className="legal-wrap">
      <h2>{TEXTS.settingsPrivacy}</h2>
      <p>{TEXTS.legalIntro}</p>
      <p className="field-hint">{TEXTS.legalUpdated}</p>
      <div className="field">
        <input type="search" value={q} placeholder={TEXTS.legalSearchHint}
          aria-label={TEXTS.legalSearchHint}
          onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="chips" role="tablist" aria-label="أقسام القانوني">
        {LEGAL_TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id}
            className={`chip ${tab === t.id ? "sel" : ""}`}
            onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {sections.length ? sections.map((s) => (
        <details key={s.title} className="legal-section" open={!!q.trim()}>
          <summary>{s.title}</summary>
          {s.body.split("\n").filter((p) => p.trim()).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </details>
      )) : (
        <div className="notice info">{TEXTS.legalNoResults}</div>
      )}
      <p className="field-hint" style={{ marginTop: 16 }}>{TEXTS.legalWebNote}</p>
      {wa && (
        <a className="btn btn-ghost" target="_blank" rel="noreferrer"
          href={`https://wa.me/${wa}?text=${encodeURIComponent(TEXTS.howSupportMessage)}`}>
          {TEXTS.howContactUs} عبر واتساب
        </a>
      )}
    </div>
  );
}
