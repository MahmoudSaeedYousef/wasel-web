"use client";
import { rateLimitText, whatsAppLink } from "@/lib/donation-ui";
import { useSupportWhatsApp } from "./account-shared";

// تنبيه حد المحاولات الهادي الموحّد لكل التدفقات، ببديل واتساب.
export default function RateLimitNotice({ retrySeconds, savedText }: {
  retrySeconds: number | null;
  savedText: string;
}) {
  const whatsApp = useSupportWhatsApp();
  return (
    <div className="notice warn" role="alert">
      <b>استنى شوية قبل ما تحاول تاني.</b><br />
      {rateLimitText(retrySeconds, savedText).replace(
        "استنى شوية قبل ما تحاول تاني. ", "")}
      {whatsApp && (
        <>
          <br />
          <a className="btn btn-ghost" style={{ marginTop: 8 }}
            href={whatsAppLink(whatsApp, "السلام عليكم، محتاج مساعدة في واصل.")}
            target="_blank" rel="noreferrer">
            كلمنا واتساب
          </a>
        </>
      )}
    </div>
  );
}
