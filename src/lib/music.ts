"use client";
import type { AudioSource } from "./members";

/* ------------------------------------------------------------------ *
 * One search, many catalogues.
 *
 * Audius, Jamendo and Openverse need no account of ours and stream the **whole** track, so a member
 * can take any minute out of a real song. iTunes adds the official releases, but only hands out a
 * 30 s preview — it is labelled as such in the list. Every provider is optional: if one is down the
 * others still answer, which is why the merge uses `allSettled`.
 * ------------------------------------------------------------------ */

export type MusicTrack = {
  id: string;
  title: string;
  artist: string;
  /** the https stream to play */
  url: string;
  art?: string;
  /** the real length of what that url holds (seconds) */
  duration?: number;
  source: AudioSource & ("audius" | "jamendo" | "openverse" | "itunes");
};

export const SOURCE_LABEL: Record<string, { ar: string; en: string }> = {
  audius: { ar: "Audius", en: "Audius" },
  jamendo: { ar: "Jamendo", en: "Jamendo" },
  openverse: { ar: "Openverse", en: "Openverse" },
  itunes: { ar: "Apple", en: "Apple" },
};

/** Jamendo's own public test id from its docs — it can be replaced with a private one in the env */
const JAMENDO_ID = process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID || "709fa152";

const clean = (v: unknown, max = 90) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const https = (v: unknown) => typeof v === "string" && v.startsWith("https://");

/** a JSON get that survives a catalogue which forgets its CORS header (Jamendo is inconsistent) */
async function getJson(url: string): Promise<Record<string, unknown>> {
  try {
    const res = await fetch(url);
    if (res.ok) return (await res.json()) as Record<string, unknown>;
  } catch { /* fall through to the proxy */ }
  const res = await fetch(`https://proxy.cors.dev/${url}`);
  if (!res.ok) throw new Error(`proxy ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

async function audius(q: string, limit: number): Promise<MusicTrack[]> {
  const res = await fetch(`https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=GREATNESS&limit=${limit}`);
  if (!res.ok) throw new Error(`audius ${res.status}`);
  const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
  return (json.data ?? [])
    .map((t) => {
      const user = (t.user ?? {}) as Record<string, unknown>;
      const art = (t.artwork ?? {}) as Record<string, unknown>;
      const id = String(t.id ?? "");
      return {
        id: `audius-${id}`,
        title: clean(t.title),
        artist: clean(user.name ?? user.handle, 60),
        url: `https://api.audius.co/v1/tracks/${id}/stream?app_name=GREATNESS`,
        art: https(art["150x150"]) ? String(art["150x150"]) : undefined,
        duration: typeof t.duration === "number" && t.duration > 0 ? t.duration : undefined,
        source: "audius" as const,
      };
    })
    .filter((t) => t.id !== "audius-" && t.title && /^[0-9a-zA-Z-]{4,}$/.test(t.id.slice(7)));
}

async function jamendo(q: string, limit: number): Promise<MusicTrack[]> {
  const url =
    `https://api.jamendo.com/v3.0/tracks/?client_id=${JAMENDO_ID}&format=json&limit=${limit}` +
    `&search=${encodeURIComponent(q)}&audioformat=mp32&include=musicinfo&imagesize=300`;
  const json = await getJson(url);
  const head = (json.headers ?? {}) as Record<string, unknown>;
  // jamendo answers 200 even when it refuses: only headers.status tells the truth
  if (head.status !== "success") throw new Error("jamendo-status");
  const rows = Array.isArray(json.results) ? (json.results as Array<Record<string, unknown>>) : [];
  return rows
    .map((t) => ({
      id: `jam-${String(t.id ?? "")}`,
      title: clean(t.name),
      artist: clean(t.artist_name, 60),
      url: String(t.audio ?? ""),
      art: https(t.album_image) ? String(t.album_image) : https(t.image) ? String(t.image) : undefined,
      duration: typeof t.duration === "number" && t.duration > 0 ? t.duration : undefined,
      source: "jamendo" as const,
    }))
    .filter((t) => https(t.url) && t.title);
}

async function openverse(q: string, limit: number): Promise<MusicTrack[]> {
  const res = await fetch(`https://api.openverse.org/v1/audio/?q=${encodeURIComponent(q)}&page_size=${limit}`);
  if (!res.ok) throw new Error(`openverse ${res.status}`);
  const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
  const playable = ["mp3", "ogg", "wav", "m4a"];
  return (json.results ?? [])
    .map((r) => ({
      id: `ov-${String(r.id ?? "")}`,
      title: clean(r.title),
      artist: clean(r.creator, 60),
      url: String(r.url ?? ""),
      art: https(r.thumbnail) ? String(r.thumbnail) : undefined,
      // openverse reports milliseconds
      duration: typeof r.duration === "number" && r.duration > 0 ? Math.round(r.duration / 1000) : undefined,
      source: "openverse" as const,
      ok: typeof r.filetype === "string" ? playable.includes(r.filetype) : true,
    }))
    .filter((t) => t.ok && https(t.url) && t.title);
}

async function itunes(q: string, limit: number): Promise<MusicTrack[]> {
  const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=${limit}`);
  if (!res.ok) throw new Error(`itunes ${res.status}`);
  const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
  return (json.results ?? [])
    .map((r) => ({
      id: `it-${String(r.trackId ?? r.previewUrl ?? "")}`,
      title: clean(r.trackName),
      artist: clean(r.artistName, 60),
      url: String(r.previewUrl ?? ""),
      art: https(r.artworkUrl100) ? String(r.artworkUrl100) : https(r.artworkUrl60) ? String(r.artworkUrl60) : undefined,
      duration: 30,
      source: "itunes" as const,
    }))
    .filter((t) => https(t.url) && t.title);
}

const norm = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 40);

/**
 * Every catalogue at once, then one merged list: duplicates collapse and the sources are woven
 * together (a song from each, in turn) instead of one catalogue filling the whole screen.
 */
export async function searchMusic(term: string, per = 5): Promise<{ tracks: MusicTrack[]; failed: string[] }> {
  const q = term.trim();
  if (!q) return { tracks: [], failed: [] };
  const jobs: [string, Promise<MusicTrack[]>][] = [
    ["audius", audius(q, per)],
    ["jamendo", jamendo(q, per)],
    ["openverse", openverse(q, per)],
    ["itunes", itunes(q, per)],
  ];
  const settled = await Promise.allSettled(jobs.map(([, p]) => p));
  const lists: MusicTrack[][] = [];
  const failed: string[] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") lists.push(r.value);
    else failed.push(jobs[i][0]);
  });

  const out: MusicTrack[] = [];
  const seen = new Set<string>();
  const deepest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < deepest; i++) {
    for (const list of lists) {
      const t = list[i];
      if (!t) continue;
      const key = `${norm(t.title)}|${norm(t.artist)}`;
      if (key.length < 3 || seen.has(key)) continue;
      seen.add(key);
      out.push(t);
    }
  }
  return { tracks: out, failed };
}
