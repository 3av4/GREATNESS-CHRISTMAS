import type { MetadataRoute } from "next";
import { MEMBERS } from "@/lib/members";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/members", "/news", "/streak", "/about"].map((p) => ({
    url: `${SITE_URL}${p}`,
    lastModified: new Date(),
    priority: p === "" ? 1 : 0.7,
  }));
  const profiles = MEMBERS.map((m) => ({ url: `${SITE_URL}/members/${m.id}`, lastModified: new Date(), priority: 0.5 }));
  return [...pages, ...profiles];
}
