// استثناء زيارات المالك من عدّاد Cloudflare Web Analytics.
// آلية موحدة على كل مواقعنا: علامة localStorage باسم muse-analytics-optout
// قيمتها 1. زيارة الرابط بـ ?analytics=off تحفظ العلامة فلا يُشغَّل البيكون
// في هذه الزيارة ولا في أي زيارة بعدها على نفس المتصفح، و ?analytics=on
// تمسح العلامة فيرجع العدّ كالمعتاد. الزائر العادي من غير علامة يُعدّ كالمعتاد.
// لا أسرار هنا: العلامة مجرد مفتاح محلي في متصفح المالك.
export const ANALYTICS_OPTOUT_KEY = "muse-analytics-optout";

type StorageLike = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

// يطبّق باراميتر الرابط على العلامة أولًا، ثم يقرر: هل يُشغَّل البيكون؟
// لو localStorage غير متاح (وضع خاص مثلًا) نرجع لسلوك الزائر العادي،
// إلا لو الباراميتر off فلا نعدّ هذه الزيارة حتى لو تعذّر حفظ العلامة.
export function shouldLoadAnalytics(
  analyticsParam: string | null,
  storage: StorageLike,
): boolean {
  try {
    if (analyticsParam === "off") storage.setItem(ANALYTICS_OPTOUT_KEY, "1");
    else if (analyticsParam === "on") storage.removeItem(ANALYTICS_OPTOUT_KEY);
  } catch {
    // تجاهل: القرار تحت يتعامل مع غياب التخزين.
  }
  if (analyticsParam === "off") return false;
  try {
    return storage.getItem(ANALYTICS_OPTOUT_KEY) !== "1";
  } catch {
    return true;
  }
}
