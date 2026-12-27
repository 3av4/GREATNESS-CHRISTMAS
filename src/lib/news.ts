"use client";
import { useEffect, useMemo, useState } from "react";
import { entries, useValue } from "./hooks";

export type News = { id: string; title: string; body: string; category: string; image?: string; link?: string; pinned?: boolean; authorName: string; createdAt: number };


/** Real news from Firebase; the last successful copy is kept for read-only offline browsing. */
export function useNews() {
  const { data, error } = useValue<Record<string, Omit<News, "id">>>("news", 60);
  const [cache, setCache] = useState<News[]>([]);
  useEffect(() => {
    try { setCache(JSON.parse(localStorage.getItem("gr_news") ?? "[]")); } catch { /* ignore */ }
  }, []);
  const live = useMemo(
    () => entries<Omit<News, "id">>(data).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.createdAt - a.createdAt) as News[],
    [data],
  );
  useEffect(() => {
    if (data !== undefined && !error && data !== null) {
      // images are data URLs: twenty of them overflow the ~5 MB localStorage quota, so the cache
      // keeps the newest eight posts and only the images of the first two.
      const slim = live.slice(0, 8).map((n, i) => (i < 2 || !n.image ? n : { ...n, image: undefined }));
      try { localStorage.setItem("gr_news", JSON.stringify(slim)); } catch { /* quota */ }
    }
  }, [data, error, live]);
  const offlineCopy = (data === undefined || error || (data === null && typeof navigator !== "undefined" && !navigator.onLine)) && cache.length > 0;
  return { items: offlineCopy ? cache : live, loading: data === undefined && !cache.length, error };
}
