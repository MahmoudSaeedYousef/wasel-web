export const egp = (n: number) =>
  new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(n) + " جنيه";
export const pct = (c: { collectedAmount: number; pledgedAmount: number; targetAmount: number }) =>
  c.targetAmount > 0 ? Math.min(100, Math.round(((c.collectedAmount + c.pledgedAmount) / c.targetAmount) * 100)) : 0;
