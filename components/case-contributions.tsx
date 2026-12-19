"use client";
import { useEffect, useState } from "react";
import { apiFetch, getToken } from "@/lib/client";
import { arabicDate } from "@/lib/account";
import { egp } from "@/lib/format";
import type { CaseContribution } from "@/lib/types";

// مساهمات الحالة وتاريخ نشرها للمسجل بس (قرار محمود): الرد الموثّق
// فيه قائمة المساهمات وتاريخ الاعتماد، ورد الزائر العام مفيهوش.
// الاسم جاهز للعرض من السيرفر، والمجهول بيظهر «تبرع جديد بـ»،
// والإيصالات للحكيم بس ومش بتظهر هنا.
export default function CaseContributions({ caseId }: { caseId: string }) {
  const [approvedAt, setApprovedAt] = useState<string | null>(null);
  const [contributions, setContributions] = useState<CaseContribution[] | null>(null);

  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch(`/api/cases/${caseId}`);
        const body = await res.json().catch(() => ({}));
        if (cancelled || !res.ok || !body?.data) return;
        setApprovedAt(body.data.approvedAt ?? null);
        const list = Array.isArray(body.data.donations)
          ? (body.data.donations as CaseContribution[])
              .filter((d) => d.status !== "Rejected" && d.status !== "Cancelled")
          : [];
        setContributions(list);
      } catch { /* غياب القسم أفضل من خطأ في صفحة الحالة */ }
    })();
    return () => { cancelled = true; };
  }, [caseId]);

  if (!approvedAt && !contributions?.length) return null;
  const shown = (contributions ?? []).slice(0, 20);
  return (
    <div className="panel wide" style={{ margin: "20px 0" }}>
      {approvedAt && (
        <p style={{ color: "#3E5A60", marginBottom: shown.length ? 12 : 0 }}>
          اتنشرت <b>{arabicDate(approvedAt)}</b> بعد اعتماد الحكيم.
        </p>
      )}
      {shown.length > 0 && (
        <>
          <h3 style={{ fontSize: 19, marginBottom: 6 }}>مساهمات على الحالة</h3>
          {shown.map((d) => (
            <div key={d.id} className="contribution-row">
              <span>
                {d.donorName || "تبرع جديد بـ"}
                {d.status === "Pending" && (
                  <small> · مستني تأكيد الحكيم</small>
                )}
              </span>
              <span className="contribution-date">{arabicDate(d.createdAt)}</span>
              <b>
                {typeof d.amount === "number"
                  ? d.type === "InKind" ? `${d.amount} وحدات` : egp(d.amount)
                  : ""}
              </b>
            </div>
          ))}
          {(contributions?.length ?? 0) > shown.length && (
            <p style={{ color: "#5B6B70", fontSize: 14, marginTop: 8 }}>
              ومساهمات تانية قبلها.
            </p>
          )}
          <p style={{ color: "#5B6B70", fontSize: 14, marginTop: 10 }}>
            اللي اختار يخفي اسمه بيظهر «تبرع جديد» من غير اسم، والإيصالات للحكيم بس.
          </p>
        </>
      )}
    </div>
  );
}
