import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import AppProvider from "@/components/AppProvider";
import { SITE_URL } from "@/lib/site";
import Shell from "@/components/Shell";
import "./globals.css";

const TITLE = "العظمة | GREATNESS — The Frozen Legacy";
const DESC = "أشخاص اختاروا أن يكونوا عظماء — GREATNESS WINTER EDITION. A legend is never frozen.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESC,
  applicationName: "العظمة",
  icons: { icon: "/icons/icon-32.png", apple: "/icons/icon-180.png" },
  appleWebApp: { capable: true, title: "العظمة", statusBarStyle: "black-translucent" },
  // absolute URLs for chats and search results instead of a bare title
  openGraph: {
    type: "website",
    siteName: "العظمة | GREATNESS",
    title: TITLE,
    description: DESC,
    url: SITE_URL,
    images: [{ url: "/brand/logo.webp", alt: "العظمة — GREATNESS" }],
    locale: "ar_AR",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC, images: ["/brand/logo.webp"] },
};

export const viewport: Viewport = { themeColor: "#030817", width: "device-width", initialScale: 1, viewportFit: "cover" };

// Cover the page before first paint when the intro is about to play (auto-expires if JS fails).
const boot = `try{if(sessionStorage.getItem('gr_intro')!=='1')document.documentElement.classList.add('intro-pending');var l=localStorage.getItem('gr_lang');if(l==='en'){document.documentElement.lang='en';document.documentElement.dir='ltr'}var p=JSON.parse(localStorage.getItem('gr_prefs')||'null');if(p){if(p.theme)document.documentElement.dataset.theme=p.theme;if(p.motion===false)document.documentElement.dataset.motion='off'}}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" />
      </head>
      <body>
        <AppProvider>
          <Shell>{children}</Shell>
        </AppProvider>
      </body>
    </html>
  );
}
