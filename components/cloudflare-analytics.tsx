"use client";

import { useEffect } from "react";
import { shouldLoadAnalytics } from "@/lib/analytics-optout";

// بيكون Cloudflare Web Analytics محروس بعلامة استثناء المالك:
// يُقرأ باراميتر ?analytics=off|on وتُحدَّث العلامة قبل أي تحميل،
// وإن وُجدت العلامة لا يُحقن البيكون إطلاقًا. من غيرها يعمل كالمعتاد.
// التوكن عام وليس سرًا، ويأتي من NEXT_PUBLIC_CF_ANALYTICS_TOKEN في الـlayout.
export default function CloudflareAnalytics({ token }: { token: string }) {
  useEffect(() => {
    const analyticsParam = new URLSearchParams(window.location.search).get(
      "analytics",
    );
    if (!shouldLoadAnalytics(analyticsParam, window.localStorage)) return;
    if (
      document.querySelector(
        'script[src="https://static.cloudflareinsights.com/beacon.min.js"]',
      )
    ) {
      return;
    }
    const script = document.createElement("script");
    script.src = "https://static.cloudflareinsights.com/beacon.min.js";
    script.defer = true;
    script.setAttribute("data-cf-beacon", JSON.stringify({ token }));
    document.body.appendChild(script);
  }, [token]);

  return null;
}
