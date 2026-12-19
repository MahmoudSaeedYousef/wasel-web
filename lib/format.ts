export const egp = (n: number) =>
  new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(n) + " جنيه";
// المؤكد والتعهدات قيد التأكيد منفصلين دايمًا: التعهد مش فلوس وصلت.
export const confirmedShare = (c: { collectedAmount: number; targetAmount: number }) =>
  c.targetAmount > 0 ? Math.min(100, (c.collectedAmount / c.targetAmount) * 100) : 0;
export const pledgedShare = (c: { collectedAmount: number; pledgedAmount: number; targetAmount: number }) =>
  c.targetAmount > 0
    ? Math.max(0, Math.min(100 - confirmedShare(c), (c.pledgedAmount / c.targetAmount) * 100))
    : 0;

// أسماء وسائل التحويل بصياغة يفهمها المتبرع. أي نوع جديد يضيفه الحكيم
// مستقبلًا يظهر «وسيلة تحويل» برقمه واسم المستلم، مش باسمه التقني الخام.
const TRANSFER_KIND_LABEL: Record<string, string> = {
  InstaPay: "إنستاباي",
  VodafoneCash: "فودافون كاش",
  OrangeCash: "أورانج كاش",
  EtisalatCash: "اتصالات كاش",
  BankTransfer: "تحويل بنكي",
  Wallet: "محفظة إلكترونية",
};
export const transferMethodLabel = (kind: string | null | undefined) =>
  (kind && TRANSFER_KIND_LABEL[kind]) || "وسيلة تحويل";
