import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  output: "standalone",
  images: { remotePatterns: [{ protocol: "https", hostname: "wasel.orderly365.top" }] },
  // التنقل بين الرئيسية وصفحة الحالات ما يعيدش استخدام لقطة
  // الراوتر المخزنة: اللي اتحدث وانت على صفحة لازم يبان جديد
  // أول ما تروح للصفحة التانية، مش بعد ما الكاش يخلص.
  experimental: { staleTimes: { dynamic: 0 } },
};
export default nextConfig;
