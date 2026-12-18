"use client";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { getAuthUser } from "@/lib/client";

// شريط الحكيم في صفحة الحالة العامة (قرار محمود): الحكيم اللي يفتح
// حالة من الحالات أو الإشعارات أو التتبع أو المفضلة يوصل لأدواته
// في صفحة الحكيم الحالية، من غير ما أي أداة أو بيانات خاصة تدخل
// الصفحة العامة. لا يظهر لغير الحكيم.
function isHakim(role?: string | null) {
  return (role ?? "").toLowerCase() === "hakim";
}

export default function HakimCaseBar({ caseId }: { caseId: string }) {
  const { status, user } = useAuth();
  const [storedHakim] = useState(
    () => typeof window !== "undefined" && isHakim(getAuthUser()?.role));
  if (!storedHakim && !(status === "authenticated" && isHakim(user?.role)))
    return null;
  return (
    <div className="hakim-bar" role="note">
      <div>
        <b>إنت داخل كحكيم</b>
        <p>أدوات المراجعة والصور والقرارات في صفحة الحكيم.</p>
      </div>
      <Link className="btn" href={`/hakim/cases/${caseId}`}>افتح أدوات الحكيم</Link>
    </div>
  );
}
