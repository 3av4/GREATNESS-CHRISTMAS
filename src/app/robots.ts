import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Crawlers may read the public pages; the private surfaces stay out of every index. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/account", "/gate", "/api/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
