"use client";
import { useEffect, useState } from "react";
import { rateLimitText, supportWhatsApp, whatsAppLink } from "@/lib/donation-ui";

// تنبيه حد المحاولات الهادي الموحّد لكل التدفقات، ببديل واتساب.
export default function RateLimitNotice({ retrySeconds, savedText }: {
  retrySeconds: number | null;
  savedText: string;
}) {
  const [whatsApp, setWhatsApp] = useState<string | null>(null);
  useEffect(() => { void supportWhatsApp().then(setWhatsApp); }, []);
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
