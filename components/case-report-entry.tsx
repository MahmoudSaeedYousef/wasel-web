"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { isStaffRole } from "@/lib/researcher";
import { fetchCaseReportsEnabled } from "@/lib/case-reports";
import { useDebouncedRefresh } from "@/lib/realtime";
import { isAppSettingChanged } from "@/lib/realtime-logic";

// مدخل هادي سطر واحد في صفحة الحالات (قرار محمود 2026-12-28):
// للزائر والمستخدم العادي والمنتظر موافقة التسجيل، مش للباحث ولا
// الحكيم، ومش زرار الزائد. ما بيظهرش غير بعد ما نتأكد إن استقبال
// البلاغات مفتوح وإن الدور مش طاقم، فمفيش وميض ظهور واختفاء.
export default function CaseReportEntry() {
  const { status, user } = useAuth();
  const [enabled, setEnabled] = useState<boolean | null>(null);

  const load = useCallback(() => {
    void fetchCaseReportsEnabled().then(setEnabled);
  }, []);
  useEffect(() => { load(); }, [load]);
  // الحكيم قفل/فتح الاستقبال: المفتاح بييجي للعامة في
  // AppSettingChanged، والرجوع للتبويب شبكة أمان
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);
  useDebouncedRefresh(load,
    (e) => isAppSettingChanged(e, "caseReports.enabled"));

  if (enabled !== true || status === "loading") return null;
  if (status === "authenticated" && isStaffRole(user?.role)) return null;

  return (
    <p style={{ color: "#5B6B70", fontSize: 15, margin: "-12px 0 18px" }}>
      تعرف أسرة محتاجة مساعدة؟{" "}
      <Link href="/report-case" style={{ fontWeight: 700 }}>بلّغ عنها</Link>
    </p>
  );
}
