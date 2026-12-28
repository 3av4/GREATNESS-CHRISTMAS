"use client";
import { MAX_AUDIO_CHARS, type ClipSeconds } from "./members";

/* ------------------------------------------------------------------ *
 * Favourite clip: the browser side
 *  - search a free catalogue with no API key (iTunes Search),
 *  - probe how long a track is so the start point can be picked,
 *  - and cut an uploaded file down to exactly the chosen window and
 *    encode it small enough to live in the database.
 * ------------------------------------------------------------------ */

export type Track = {
  id: string;
  title: string;
  artist: string;
  /** the stream to play: a 30 s preview from iTunes, or a whole song from Audius */
  url: string;
  art?: string;
  /** the real length, when the catalogue already knows it (saves a probe) */
  duration?: number;
  /** `preview` = 30 s sample, `full` = the whole song */
  kind: "preview" | "full";
};

/**
 * Audius: free, no key, CORS-enabled, and it streams **whole tracks** — which is the only way to
 * let a member pick a minute out of the middle of a real song without uploading the file.
 */
let audiusHosts: string[] | null = null;
/** api.audius.co hands out the live discovery nodes; any of them can answer the search */
async function audius(): Promise<string[]> {
  if (audiusHosts?.length) return audiusHosts;
  const res = await fetch("https://api.audius.co", { cache: "no-store" });
  if (!res.ok) throw new Error(`audius ${res.status}`);
  const json = (await res.json()) as { data?: unknown };
  const hosts = Array.isArray(json.data) ? json.data.filter((h): h is string => typeof h === "string" && h.startsWith("https://")) : [];
  if (!hosts.length) throw new Error("audius-no-host");
  audiusHosts = hosts;
  return hosts;
}

export async function searchFullTracks(term: string, limit = 8): Promise<Track[]> {
  const q = term.trim();
  if (!q) return [];
  const hosts = (await audius()).slice(0, 3);
  let host = hosts[0];
  let json: { data?: Array<Record<string, unknown>> } | null = null;
  for (const h of hosts) {
    try {
      const res = await fetch(`${h}/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=GREATNESS&limit=${limit}`);
      if (!res.ok) continue;
      const parsed = (await res.json()) as { data?: Array<Record<string, unknown>> };
      if (Array.isArray(parsed.data)) { json = parsed; host = h; break; }
    } catch { /* try the next node */ }
  }
  if (!json) throw new Error("audius-unreachable");
  return (json.data ?? [])
    .map((t) => {
      const user = (t.user ?? {}) as Record<string, unknown>;
      const artwork = (t.artwork ?? {}) as Record<string, unknown>;
      const id = String(t.id ?? "");
      return {
        id,
        title: String(t.title ?? "").slice(0, 80),
        artist: String(user.name ?? user.handle ?? "").slice(0, 80),
        url: `${host}/v1/tracks/${id}/stream?app_name=GREATNESS`,
        art: typeof artwork["150x150"] === "string" ? (artwork["150x150"] as string) : undefined,
        duration: typeof t.duration === "number" && t.duration > 0 ? t.duration : undefined,
        kind: "full" as const,
      };
    })
    .filter((t) => t.id && t.title);
}

/**
 * iTunes Search API: free, no key, CORS-enabled, and every result carries a 30 s `previewUrl`
 * that can be played straight from the profile. Nothing is downloaded to our server.
 */
export async function searchTracks(term: string, limit = 8): Promise<Track[]> {
  const q = term.trim();
  if (!q) return [];
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`search ${res.status}`);
  const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
  return (json.results ?? [])
    .map((r) => ({
      id: String(r.trackId ?? r.collectionId ?? r.previewUrl ?? ""),
      title: String(r.trackName ?? "").slice(0, 80),
      artist: String(r.artistName ?? "").slice(0, 80),
      url: String(r.previewUrl ?? ""),
      art: typeof r.artworkUrl60 === "string" ? (r.artworkUrl60 as string) : undefined,
    }))
    .filter((t) => t.title && /^https:\/\//.test(t.url))
    .map((t) => ({ ...t, kind: "preview" as const }));
}

/** How long the source actually is (used to bound the start-point slider). */
export function probeDuration(src: string, timeout = 9000): Promise<number> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("audio");
    el.preload = "metadata";
    const done = (fn: () => void) => { el.removeAttribute("src"); el.load(); fn(); };
    const timer = setTimeout(() => done(() => reject(new Error("timeout"))), timeout);
    el.onloadedmetadata = () => {
      clearTimeout(timer);
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
      done(() => (d ? resolve(d) : reject(new Error("no-duration"))));
    };
    el.onerror = () => { clearTimeout(timer); done(() => reject(new Error("load"))); };
    el.src = src;
  });
}

/**
 * The bars drawn under a clip. They are derived from the track name, so every song gets its own
 * little shape without downloading or analysing any audio.
 */
export function waveBars(seed: string, n = 46): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    const v = Math.abs(h % 1000) / 1000;
    const arch = 0.55 + 0.45 * Math.sin((Math.PI * i) / Math.max(1, n - 1));
    out.push(Math.min(1, 0.2 + v * 0.6 * arch + 0.18 * arch));
  }
  return out;
}

export const fmtTime = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** bitrate picked so even a 120 s upload still fits inside the rule's ceiling (420 000 chars) */
export const bitrateFor = (duration: ClipSeconds) =>
  duration >= 120 ? 16000 : duration >= 90 ? 20000 : duration >= 60 ? 28000 : duration >= 30 ? 40000 : 48000;

/** roughly how big the stored value will be — shown in the picker before the wait begins */
export const estimateChars = (duration: ClipSeconds) => Math.round(((duration * bitrateFor(duration)) / 8) * (4 / 3) + 40);

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error("read"));
    fr.readAsDataURL(blob);
  });

/**
 * Cut [startSec, startSec + duration) out of a file and hand back a small data URL.
 *
 * The chosen window is decoded, mixed to mono and re-recorded through `MediaRecorder` at a low
 * bitrate — that is the compression the request asks for, and it is why a 60 s clip stays far
 * below the size the rules allow while the rest of the song is never stored at all.
 */
export async function clipFile(
  file: File,
  startSec: number,
  duration: ClipSeconds,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error("no-audio-context");
  if (typeof MediaRecorder === "undefined") throw new Error("no-recorder");
  const ctx = new Ctx();
  try {
    // created from a press, but some browsers still hand it back suspended
    if (ctx.state === "suspended") await ctx.resume().catch(() => {});
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    const start = Math.max(0, Math.min(startSec, Math.max(0, buffer.duration - 0.4)));
    const length = Math.min(duration, Math.max(0.4, buffer.duration - start));
    const rate = buffer.sampleRate;
    const frames = Math.floor(length * rate);
    const mono = ctx.createBuffer(1, frames, rate);
    const out = mono.getChannelData(0);
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    const from = Math.floor(start * rate);
    for (let i = 0; i < frames; i++) {
      let sum = 0;
      for (const ch of channels) sum += ch[from + i] ?? 0;
      out[i] = sum / channels.length;
    }

    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(
      (m) => MediaRecorder.isTypeSupported(m),
    );
    if (!mime) throw new Error("no-codec");
    const dest = ctx.createMediaStreamDestination();
    const node = ctx.createBufferSource();
    node.buffer = mono;
    node.connect(dest);
    const rec = new MediaRecorder(dest.stream, { mimeType: mime, audioBitsPerSecond: bitrateFor(duration) });
    const chunks: BlobPart[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise<void>((resolve) => { rec.onstop = () => resolve(); });
    const played = new Promise<void>((resolve) => { node.onended = () => resolve(); });
    rec.start(250);
    // the recording runs in real time, so tell the member how far along it is
    const t0 = ctx.currentTime;
    const ticker = setInterval(() => onProgress?.(Math.min(1, (ctx.currentTime - t0) / Math.max(0.4, length))), 150);
    node.start();
    await played;
    clearInterval(ticker);
    onProgress?.(1);
    await new Promise((r) => setTimeout(r, 180));
    rec.stop();
    await stopped;
    const data = await blobToDataUrl(new Blob(chunks, { type: mime }));
    if (data.length < 2000) throw new Error("no-recorder");
    if (data.length > MAX_AUDIO_CHARS) throw new Error("too-big");
    return data;
  } finally {
    ctx.close().catch(() => {});
  }
}

/** data: URLs are safe to hand to an <audio> element as-is. */
export const isPlayableSrc = (v?: string | null): v is string =>
  typeof v === "string" && (v.startsWith("data:audio/") || /^https?:\/\//i.test(v));
