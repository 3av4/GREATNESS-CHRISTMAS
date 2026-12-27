/**
 * The site lives on Vercel; `NEXT_PUBLIC_SITE_URL` overrides this when a custom domain is used.
 * Keeping it in one place is what makes the link previews (OG/Twitter) and the sitemap absolute.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://greatness-christmas.vercel.app").replace(/\/$/, "");
