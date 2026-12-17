import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  images: { remotePatterns: [{ protocol: "https", hostname: "wasel.orderly365.top" }] },
};
export default nextConfig;
