"use client";
import { useEffect, useState } from "react";

// تثبيت PWA بدعوة هادية وبلا push (قرار محمود): manifest وأيقونات
// وservice worker خفيف للتثبيت والفتح الأسرع بس.
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

export function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

export default function PwaInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches
        || (navigator as { standalone?: boolean }).standalone) {
      setInstalled(true);
      return;
    }
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt); };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  if (installed) return <p className="field-hint">واصل مثبّت على جهازك ✓</p>;
  return (
    <div>
      <b>ثبّت واصل على شاشتك</b>
      <p className="field-hint">
        أيقونة على الشاشة الرئيسية وفتح أسرع، من غير إشعارات push.
      </p>
      {prompt ? (
        <button type="button" className="btn btn-primary"
          onClick={async () => { await prompt.prompt(); setPrompt(null); }}>
          إضافة إلى الشاشة الرئيسية
        </button>
      ) : (
        <p className="field-hint">
          من قائمة المتصفح اختار «إضافة إلى الشاشة الرئيسية».
        </p>
      )}
    </div>
  );
}
