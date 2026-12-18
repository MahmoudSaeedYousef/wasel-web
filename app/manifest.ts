import type { MetadataRoute } from "next";

// تثبيت PWA بلا push (قرار محمود): أيقونة وفتح أسرع بس.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "واصل",
    short_name: "واصل",
    description: "واصل يربط أسر القرية المحتاجة بالمتبرعين، بحالات موثقة من لجنة زكاة زاوية البقلي. مفيش نسبة بتتاخد من تبرعك.",
    start_url: "/",
    display: "standalone",
    dir: "rtl",
    lang: "ar",
    background_color: "#ffffff",
    theme_color: "#0E6F7E",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
