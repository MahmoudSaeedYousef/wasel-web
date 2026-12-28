export const egp = (n: number) =>
  new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(n) + " جنيه";
// شريط التقدم بلونين واحد للمالي والعيني (قرار محمود: نفس شكل المالي
// بالظبط): الجزء الأساسي هو اللي وصل فعلًا (مؤكد في المالي، اتسلّم في
// العيني)، والجزء الفاتح هو المحجوز اللي لسه ما وصلش (تعهدات قيد
// التأكيد في المالي، تعهدات مقبولة مستنية التسليم في العيني). الحساب
// بقيم عامة: مبلغ أو كمية، والنسب والألوان والشكل ما بيتغيروش.
export const progressShares = (confirmed: number, reserved: number, target: number) => {
  if (!(target > 0)) return { confirmedPct: 0, reservedPct: 0 };
  const confirmedPct = Math.max(0, Math.min(100, (confirmed / target) * 100));
  const reservedPct = Math.max(0,
    Math.min(100 - confirmedPct, (reserved / target) * 100));
  return { confirmedPct, reservedPct };
};
// المؤكد والتعهدات قيد التأكيد منفصلين دايمًا: التعهد مش فلوس وصلت.
export const confirmedShare = (c: { collectedAmount: number; targetAmount: number }) =>
  progressShares(c.collectedAmount, 0, c.targetAmount).confirmedPct;
export const pledgedShare = (c: { collectedAmount: number; pledgedAmount: number; targetAmount: number }) =>
  progressShares(c.collectedAmount, c.pledgedAmount, c.targetAmount).reservedPct;

// كميات بند عيني من عقد الباك إند الحالي: pledgedAmount هي الكمية
// المحجوزة بتعهدات قبلها الحكيم بس (الحجز بيحصل لحظة القبول، وبيشمل
// الجزء اللي اتسلّم بعد كده)، والتعهد المعلّق ما بيحجزش حاجة فمش داخل
// في الرقم أصلًا. fulfilledAmount هي اللي اتسلّمت واتوثق وصولها.
// إلغاء تعهد مقبول بينقّص pledgedAmount، فالمحجوز والمتبقي بيتحرروا
// لوحدهم أول ما توصل بيانات جديدة، من غير أي حساب إضافي هنا.
export interface ItemQuantities {
  targetAmount?: number; pledgedAmount?: number; fulfilledAmount?: number;
}
const clampQty = (n: number, max: number) =>
  Math.max(0, Math.min(max, Number.isFinite(n) ? n : 0));
export const itemTarget = (item: ItemQuantities) =>
  Math.max(0, item.targetAmount ?? 0);
// اللي اتسلّم فعلًا: الجزء الأساسي في الشريط.
export const deliveredQuantity = (item: ItemQuantities) =>
  clampQty(item.fulfilledAmount ?? 0, itemTarget(item));
// المحجوز المقبول ولسه ما اتسلّمش: الجزء الفاتح في الشريط، وهو وحده
// اللي بيفتح تأكيد التسليم. المعلّق عمره ما بيظهر هنا.
export const reservedQuantity = (item: ItemQuantities) =>
  clampQty((item.pledgedAmount ?? 0) - (item.fulfilledAmount ?? 0),
    itemTarget(item) - deliveredQuantity(item));
// المتبقي المطلوب للتعهد: المطلوب ناقص المحجوز المقبول (شامل المسلّم).
export const remainingQuantity = (item: ItemQuantities) =>
  itemTarget(item) - clampQty(item.pledgedAmount ?? 0, itemTarget(item));
// إجماليات بنود حالة عينية: كل بند بيتحسب في حد مستهدفه، عشان بند
// واحد بأرقام مش متسقة ما يعدّيش بالإجمالي ١٠٠٪.
export const itemTotals = (items: ItemQuantities[]) => items.reduce(
  (t, item) => ({
    target: t.target + itemTarget(item),
    delivered: t.delivered + deliveredQuantity(item),
    reserved: t.reserved + reservedQuantity(item),
    remaining: t.remaining + remainingQuantity(item),
  }),
  { target: 0, delivered: 0, reserved: 0, remaining: 0 });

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

// رابط دفع إنستاباي اللي الحكيم دخّله بنفسه (اختياري) — عمره ما يتبني
// من الرقم. نفس تحقق الباك إند: https ونطاق ipn.eg بالظبط، وغيابه
// أو أي شكل تاني معناه مفيش زرار فتح، والسطر البديل والنسخ بس.
export function safePaymentLink(
  link: string | null | undefined,
): string | null {
  const value = link?.trim();
  if (!value || value.length > 512 || /\s/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "ipn.eg"
      ? value : null;
  } catch { return null; }
}

// تحقق محلي خفيف قبل الحفظ في إعدادات الحكيم؛ الفاضي مقبول (اختياري)،
// وخطأ الباك إند العربي هو اللي بيظهر لو عدّى من هنا واترفض هناك.
export function paymentLinkError(
  link: string | null | undefined,
): string | null {
  if (!link?.trim()) return null;
  return safePaymentLink(link)
    ? null
    : "رابط الدفع لازم يكون رابط إنستاباي رسمي بيبدأ بـ https://ipn.eg/ أو يفضل فاضي.";
}

// رقم إنستاباي عند الحكيم بقى الرقم نفسه، مش اسم المستخدم (الشكل
// المعدّل المعتمد): أرقام بس مع مسافات أو شرطات أو + في الأول،
// وعشرة أرقام على الأقل. أي حروف أو @ معناها اسم مستخدم، ويترفض
// قبل الحفظ برسالة عربية واضحة.
export function instaPayNumberError(
  number: string | null | undefined,
): string | null {
  const value = number?.trim() ?? "";
  const digits = value.replace(/\D/g, "");
  return /^\+?[0-9][0-9\s-]*$/.test(value) && digits.length >= 10
    ? null
    : "رقم إنستاباي لازم يكون رقم تليفون بالأرقام، مش اسم مستخدم.";
}
