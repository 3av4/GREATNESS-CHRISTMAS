"use client";
import { ref, runTransaction } from "firebase/database";
import { fbDb } from "./firebase";
import { MEMBERS } from "./members";
import { entries, useValue } from "./hooks";

/**
 * The five legendary stages of a streak (artwork comes from the official upload, unchanged).
 * The stages have no poetic names — they are simply المرحلة 1…5.
 */
export type Stage = { id: "spark" | "flame" | "blaze" | "frostfire" | "eternal"; days: number; img: string; ar: string; en: string; glow: string };

export const STAGES: Stage[] = [
  { id: "spark", days: 0, img: "/streak/01_spark.webp", ar: "المرحلة 1", en: "Stage 1", glow: "#5abaff" },
  { id: "flame", days: 3, img: "/streak/02_flame.webp", ar: "المرحلة 2", en: "Stage 2", glow: "#63c8ff" },
  { id: "blaze", days: 10, img: "/streak/03_blaze.webp", ar: "المرحلة 3", en: "Stage 3", glow: "#7fd4ff" },
  { id: "frostfire", days: 30, img: "/streak/04_frostfire.webp", ar: "المرحلة 4", en: "Stage 4", glow: "#9fe6ff" },
  { id: "eternal", days: 100, img: "/streak/05_eternal.webp", ar: "المرحلة 5", en: "Stage 5", glow: "#c8f2ff" },
];

export const stageFor = (days: number): Stage => STAGES.filter((s) => days >= s.days).pop() ?? STAGES[0];
export const nextStageFor = (days: number): Stage | null => STAGES.find((s) => s.days > days) ?? null;

export type Streak = {
  id: string; a: string; b: string; days: number;
  lastDay?: string; sentA?: string; sentB?: string;
  name?: string; namedBy?: string; startedAt?: number; updatedAt?: number;
};

/** A streak that belongs to a public channel (the whole channel shares it). */
export type ChannelStreak = { id: string; days: number; lastDay?: string; sent?: Record<string, string>; name?: string };

/** Stable, order-independent key for a pair of members. */
export const pairKeyOf = (x: string, y: string) => [x, y].sort().join("_");
/** The two member ids behind a pair key. Member ids themselves contain `_`, so never split the key. */
export const idsOfKey = (key: string) => MEMBERS.filter((m) => key.startsWith(`${m.id}_`) || key.endsWith(`_${m.id}`)).map((m) => m.id);
/**
 * The group lives in Algeria / Lebanon / Iraq, so a "day" ends at midnight in the group's own
 * timezone (+01:00) and not at UTC midnight, which used to break streaks at 01:00 local time.
 */
export const DAY_OFFSET_MS = 60 * 60 * 1000;
export const dayKey = (offsetDays = 0) =>
  new Date(Date.now() + DAY_OFFSET_MS + offsetDays * 86400000).toISOString().slice(0, 10);
export const partnerOf = (s: Pick<Streak, "a" | "b">, me: string) => (s.a === me ? s.b : s.a);

/**
 * The streak as it stands **right now**, not the number that was stored the last time someone
 * wrote. A row only changes when a message is sent, so a streak that broke three days ago kept
 * showing its old length until the next message; now it reads 0 as soon as a whole day is missed.
 */
export const liveDays = (row?: { days?: number; lastDay?: string } | null): number => {
  const days = row?.days ?? 0;
  if (days <= 0) return 0;
  const last = row?.lastDay;
  if (!last) return days; // very old rows have no day stamp — trust what is stored
  return last === dayKey() || last === dayKey(-1) ? days : 0;
};

type StreakMap = Record<string, Omit<Streak, "id">>;

/**
 * Older rows could store truncated ids (`a`/`b` split on `_`), which broke names and photos.
 * The key is always right, so the pair is recovered from it.
 */
function repaired(s: Streak): Streak {
  if (s.a && s.b && MEMBERS.some((m) => m.id === s.a) && MEMBERS.some((m) => m.id === s.b)) return s;
  const ids = idsOfKey(s.id);
  if (ids.length < 2) return s;
  const [a, b] = [...ids].sort();
  return { ...s, a, b };
}

export function useStreaks() {
  const { data, error } = useValue<StreakMap>("streaks");
  const streaks = (entries<Omit<Streak, "id">>(data) as Streak[])
    .filter((s) => s.a && s.b)
    .map(repaired)
    .sort((x, y) => (y.days ?? 0) - (x.days ?? 0));
  return { streaks, loading: data === undefined, error };
}

export function useChannelStreaks() {
  const { data } = useValue<Record<string, Omit<ChannelStreak, "id">>>("channelStreaks");
  const streaks = entries<Omit<ChannelStreak, "id">>(data) as ChannelStreak[];
  return { streaks, loading: data === undefined };
}

export function useGroupStreak() {
  const { data } = useValue<{ days?: number; best?: number; lastDay?: string }>("groupStreak");
  return { days: data?.days ?? 0, best: data?.best ?? 0, lastDay: data?.lastDay, loading: data === undefined };
}

export function useMessageCounts() {
  const { data } = useValue<Record<string, number>>("messageCounts");
  return { counts: data ?? {}, loading: data === undefined };
}

/** Every sent message counts once for the sender (Top Messages tier). */
export function bumpMessages(memberId: string) {
  runTransaction(ref(fbDb(), `messageCounts/${memberId}`), (c) => (typeof c === "number" ? c : 0) + 1).catch(() => {});
}

/**
 * A pair streak starts at **day 0** the first day both members write to each other, then grows one
 * day per calendar day (UTC) in which both wrote again. A missed day resets it back to 0.
 */
export function touchPairStreak(me: string, other: string) {
  if (!me || !other || me === other) return;
  const [a, b] = [me, other].sort();
  const key = `${a}_${b}`;
  const today = dayKey();
  runTransaction(ref(fbDb(), `streaks/${key}`), (cur: Omit<Streak, "id"> | null) => {
    const s = cur ?? { a, b, days: 0, lastDay: "", sentA: "", sentB: "", startedAt: Date.now() };
    const field = me === a ? "sentA" : "sentB";
    if ((s as Record<string, unknown>)[field] === today) return s; // already counted for me today
    const next = { ...s, a, b, [field]: today, updatedAt: Date.now() } as typeof s;
    const bothToday = next.sentA === today && next.sentB === today;
    if (bothToday && s.lastDay !== today) {
      next.days = !s.lastDay ? 0 : s.lastDay === dayKey(-1) ? (s.days ?? 0) + 1 : 0;
      next.lastDay = today;
    }
    return next;
  }).catch(() => {});
}

/** A channel streak starts at day 0 once two different members write in that channel on one day. */
export function touchChannelStreak(channelId: string, me: string) {
  if (!channelId || !me) return;
  const today = dayKey();
  const yesterday = dayKey(-1);
  runTransaction(ref(fbDb(), `channelStreaks/${channelId}`), (cur: Omit<ChannelStreak, "id"> | null) => {
    const s = cur ?? { days: 0, lastDay: "", sent: {} };
    const sent: Record<string, string> = { ...(s.sent ?? {}) };
    if (sent[me] === today) return s;
    sent[me] = today;
    // keep today's and yesterday's senders only, so the node stays tiny
    const kept = Object.fromEntries(Object.entries(sent).filter(([, d]) => d === today || d === yesterday));
    const next = { ...s, sent: kept, updatedAt: Date.now() } as typeof s & { updatedAt: number };
    if (Object.values(kept).filter((d) => d === today).length >= 2 && s.lastDay !== today) {
      next.days = !s.lastDay ? 0 : s.lastDay === yesterday ? (s.days ?? 0) + 1 : 0;
      next.lastDay = today;
    }
    return next;
  }).catch(() => {});
}

/** The group tier: consecutive days of activity in the channels, plus the all-time best. */
export function touchGroupStreak() {
  const today = dayKey();
  runTransaction(ref(fbDb(), "groupStreak"), (cur: { days?: number; best?: number; lastDay?: string } | null) => {
    const s = cur ?? { days: 0, best: 0, lastDay: "" };
    if (s.lastDay === today) return s;
    const days = s.lastDay === dayKey(-1) ? (s.days ?? 0) + 1 : 1;
    return { days, best: Math.max(s.best ?? 0, days), lastDay: today, updatedAt: Date.now() };
  }).catch(() => {});
}

export const renamePair = (key: string, name: string, by: string) =>
  runTransaction(ref(fbDb(), `streaks/${key}`), (cur: Omit<Streak, "id"> | null) => (cur ? { ...cur, name: name.slice(0, 24), namedBy: by } : cur));

export const renameChannel = (id: string, name: string, by?: string) =>
  runTransaction(ref(fbDb(), `channelStreaks/${id}`), (cur: Omit<ChannelStreak, "id"> | null) => (cur ? { ...cur, name: name.slice(0, 24), ...(by ? { namedBy: by } : {}) } : cur));
