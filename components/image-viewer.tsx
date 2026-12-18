"use client";
import { useCallback, useEffect, useState } from "react";

// عارض صور الحالة: سحب/أزرار تنقل وتكبير وعدّاد، لصور العرض العامة بس.
export default function ImageGallery({ images, heroClassName }: {
  images: string[]; heroClassName?: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const close = useCallback(() => { setOpen(null); setZoom(false); }, []);
  const move = useCallback((d: number) => {
    setZoom(false);
    setOpen((i) => i === null ? i : (i + d + images.length) % images.length);
  }, [images.length]);
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") move(1);
      if (e.key === "ArrowRight") move(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close, move]);
  if (!images.length) return null;
  return (
    <>
      <button type="button" className="hero-img-btn" onClick={() => setOpen(0)}
        aria-label="افتح صور الحالة">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={heroClassName ?? "case-hero"} src={images[0]} alt="" />
      </button>
      {images.length > 1 && (
        <div className="gallery">
          {images.map((g, i) => (
            <button key={g} type="button" className="gallery-btn"
              onClick={() => setOpen(i)} aria-label={`افتح الصورة ${i + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {open !== null && (
        <div className="sheet-backdrop viewer-backdrop" role="dialog" aria-modal="true"
          aria-label="عارض صور الحالة"
          onClick={close}
          onTouchStart={(e) => { (e.currentTarget as HTMLElement).dataset.x = String(e.touches[0].clientX); }}
          onTouchEnd={(e) => {
            const x0 = Number((e.currentTarget as HTMLElement).dataset.x ?? 0);
            const dx = e.changedTouches[0].clientX - x0;
            if (Math.abs(dx) > 48) move(dx > 0 ? -1 : 1);
          }}>
          <div className="viewer" onClick={(e) => e.stopPropagation()}>
            <div className="viewer-head">
              <span>{open + 1} / {images.length}</span>
              <button type="button" className="btn btn-ghost" onClick={close}>✕ إغلاق</button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={images[open]} alt="" className={zoom ? "viewer-img zoom" : "viewer-img"}
              onClick={() => setZoom(!zoom)} />
            {images.length > 1 && (
              <div className="viewer-nav">
                <button type="button" className="btn btn-ghost" onClick={() => move(-1)}>اللي قبلها</button>
                <button type="button" className="btn btn-ghost" onClick={() => setZoom(!zoom)}>
                  {zoom ? "تصغير" : "تكبير"}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => move(1)}>اللي بعدها</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
