export const egp = (n: number) =>
  new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(n) + " جنيه";
// المؤكد والتعهدات قيد التأكيد منفصلين دايمًا: التعهد مش فلوس وصلت.
export const confirmedShare = (c: { collectedAmount: number; targetAmount: number }) =>
  c.targetAmount > 0 ? Math.min(100, (c.collectedAmount / c.targetAmount) * 100) : 0;
export const pledgedShare = (c: { collectedAmount: number; pledgedAmount: number; targetAmount: number }) =>
  c.targetAmount > 0
    ? Math.max(0, Math.min(100 - confirmedShare(c), (c.pledgedAmount / c.targetAmount) * 100))
    : 0;
