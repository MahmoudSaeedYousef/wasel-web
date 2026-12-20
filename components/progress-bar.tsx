// شريط التقدم بلونين: نفس مكوّن شريط المالي بالظبط، معمّم بقيم كمية
// للعيني من غير شكل جديد (قرار محمود). الجزء الأساسي (confirmed) هو
// اللي وصل فعلًا، والجزء الفاتح المخطط (pledged) هو المحجوز اللي لسه
// ما وصلش. الألوان والنسب وطريقة العرض من CSS المالي نفسه
// (.progress ونسخة الحكيم .hakim-progress)، فمفيش أي ستايل جديد هنا.
export function TwoToneProgress({ confirmedPct, pledgedPct, hakim = false }: {
  confirmedPct: number;
  pledgedPct: number;
  hakim?: boolean;
}) {
  return (
    <div className={hakim ? "hakim-progress" : "progress"} aria-hidden="true">
      <i className="confirmed" style={{ width: `${confirmedPct}%` }} />
      <i className={hakim ? "pledge" : "pledged"}
        style={{ width: `${pledgedPct}%` }} />
    </div>
  );
}
