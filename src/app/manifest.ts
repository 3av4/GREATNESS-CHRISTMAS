import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "العظمة | GREATNESS — The Frozen Legacy",
    short_name: "العظمة",
    description: "أشخاص اختاروا أن يكونوا عظماء",
    start_url: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#030817",
    theme_color: "#030817",
    lang: "ar",
    dir: "rtl",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
