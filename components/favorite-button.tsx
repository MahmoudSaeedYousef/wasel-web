"use client";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  FAVORITES_EVENT, readFavorites, toggleFavoriteId, writeFavorites,
} from "@/lib/favorites";

// قلب المفضلة على البطاقة وصفحة الحالة، محلي على الجهاز بنطاق ضيف/عضو.
export default function FavoriteButton({ caseId, withLabel = false }: {
  caseId: string; withLabel?: boolean;
}) {
  const { status, user } = useAuth();
  const phone = status === "authenticated" ? user?.phoneNumber ?? null : null;
  const [fav, setFav] = useState(false);
  const sync = useCallback(() => {
    setFav(readFavorites(phone).includes(caseId));
  }, [phone, caseId]);
  useEffect(() => {
    sync();
    window.addEventListener(FAVORITES_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [sync]);
  return (
    <button type="button" className={`fav-btn ${fav ? "on" : ""}`}
      aria-pressed={fav}
      aria-label={fav ? "شيل الحالة من المفضلة" : "احفظ الحالة في المفضلة"}
      title={fav ? "محفوظة في مفضلتك على هذا الجهاز" : "احفظها في المفضلة"}
      onClick={(e) => {
        e.preventDefault(); e.stopPropagation();
        writeFavorites(phone, toggleFavoriteId(readFavorites(phone), caseId));
      }}>
      <span aria-hidden="true">{fav ? "♥" : "♡"}</span>
      {withLabel && <span>{fav ? "محفوظة في المفضلة" : "احفظ في المفضلة"}</span>}
    </button>
  );
}
