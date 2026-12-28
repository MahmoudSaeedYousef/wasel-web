import type { Metadata } from "next";
import Link from "next/link";
import { fetchSettings, fetchTransferMethods } from "@/lib/api";
import { TEXTS } from "@/lib/site-texts";
import { CopyButton } from "@/components/share-actions";
import { transferMethodLabel } from "@/lib/format";

export const metadata: Metadata = { title: "كيف يعمل واصل؟" };

// «كيف يعمل» كاملة بنصوص التطبيق: خمس مراحل، كيف يصل تبرعك بطرق
// التحويل الرسمية ونسخ الرقم، كرامة وبيانات، وأسئلة ثمانية.
export default async function HowItWorksPage() {
  const [settings, transfer] = await Promise.all([
    fetchSettings(), fetchTransferMethods(),
  ]);
  const T = TEXTS;
  const village = settings?.villageName ?? "زاوية البقلي";
  const committee = settings?.committeeName ?? "لجنة زكاة زاوية البقلي";
  const wa = settings?.supportWhatsAppNumber;
  const stages = [1, 2, 3, 4, 5].map((i) => ({
    title: (T as Record<string, string>)[`hiwStep${i}Title`],
    body: (T as Record<string, string>)[`hiwStep${i}Body`],
  }));
  const faqs = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({
    q: (T as Record<string, string>)[`hiwFaq${i}Q`],
    a: (T as Record<string, string>)[`hiwFaq${i}A`],
  }));
  return (
    <div className="wrap">
      <section className="prose" style={{ maxWidth: 760, margin: "0 auto" }}>
        <h2>{T.howItWorksTitle}</h2>
        <p><b>{T.hiwHeroTitle}</b></p>
        <p>{T.publicHiwHeroBody.replace("{name}", village)}</p>

        <h3>{T.hiwWhoTitle}</h3>
        <p>{T.publicHiwWho1.replace("{name}", committee)}</p>
        <p>{T.hiwWho2}</p>
        <p>{T.hiwWho3}</p>
        {wa && (
          <a className="btn btn-ghost" target="_blank" rel="noreferrer"
            href={`https://wa.me/${wa}?text=${encodeURIComponent(T.howSupportMessage)}`}>
            {T.hiwWhatsAppButton.replace("{phone}", wa)}
          </a>
        )}

        <h3>{T.hiwStagesTitle}</h3>
        <div className="steps">
          {stages.map((s, i) => (
            <div key={s.title} className="step">
              <div className="num">{i + 1}</div>
              <h3>{s.title}</h3><p>{s.body}</p>
            </div>
          ))}
        </div>

        <h3>{T.hiwMoneyTitle}</h3>
        <p>{T.hiwMoney1}</p>
        <p>{T.hiwMoney2}</p>
        {transfer.methods.length ? (
          <div className="account-list">
            {transfer.methods.map((m) => (
              // إنستاباي هنا بنفس تصحيح خطوة التبرع: اسم المستخدم
              // زي ما هو من غير سطر «باسم…» ونسخ بتسمية صح وكود
              // ملاحظة بنسخه — لكن من غير زرار «افتح InstaPay
              // وحوّل»، لأن دي صفحة شرح والتحويل نفسه بيتم من
              // خطوة التبرع بالمبلغ والدور والإيصال.
              <div key={m.id} className="account-row"
                style={m.kind === "InstaPay" ? { flexWrap: "wrap" } : undefined}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b dir="ltr">{m.number}</b>
                  <small>
                    {transferMethodLabel(m.kind)}
                    {m.kind !== "InstaPay" && m.recipientName
                      ? ` · باسم ${m.recipientName}` : ""}
                    {m.kind === "InstaPay" && m.noteInstruction
                      ? <> · كود ملاحظة التحويل: <span dir="auto">{m.noteInstruction}</span></>
                      : m.noteInstruction ? ` · ${m.noteInstruction}` : ""}
                  </small>
                </span>
                <CopyButton text={m.number}
                  label={m.kind === "InstaPay" ? "انسخ اسم المستخدم" : "انسخ الرقم"} />
                {m.kind === "InstaPay" && m.noteInstruction && (
                  <CopyButton text={m.noteInstruction} label="انسخ كود الملاحظة" />
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="notice info">
            طرق التحويل الرسمية بتظهر هنا وفي صفحة التبرع. لو مش ظاهرة دلوقتي،
            حدّث الصفحة بعد شوية وما تحوّلش لرقم مش معلن هنا.
          </div>
        )}
        <p>{T.hiwMoney3}</p>
        <p>{T.hiwMoney4}</p>
        <p>{T.hiwMoney5}</p>
        <div className="trust"><span className="check">✓</span> {T.hiwMoney6}</div>

        <h3>{T.hiwContributeTitle}</h3>
        {[1, 2, 3, 4].map((i) => (
          <p key={i}>
            <b>{(T as Record<string, string>)[`hiwContribute${i}Title`]}:</b>{" "}
            {(T as Record<string, string>)[`hiwContribute${i}Body`]}
          </p>
        ))}

        <h3>{T.hiwDignityTitle}</h3>
        {[1, 2, 3, 4, 5].map((i) => (
          <p key={i}>{(T as Record<string, string>)[`hiwDignity${i}`]}</p>
        ))}

        <h3>{T.hiwDataTitle}</h3>
        <p>{T.hiwData1}</p>
        <p>{T.hiwData2}</p>

        <h3>{T.hiwFaqTitle}</h3>
        {faqs.map((f) => (
          <details key={f.q} className="legal-section">
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
        <p style={{ marginTop: 22 }}>
          <Link className="btn btn-primary" href="/cases">{T.guestImpactBrowse}</Link>
        </p>
      </section>
    </div>
  );
}
