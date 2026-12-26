"use client";
import { ref, runTransaction } from "firebase/database";
import { fbDb } from "./firebase";
import { entries, useValue } from "./hooks";

/** The five legendary stages of a streak (artwork comes from the official upload, unchanged). */
export type Stage = { id: "spark" | "flame" | "blaze" | "frostfire" | "eternal"; days: number; img: string; ar: string; en: string; glow: string };

export const STAGES: Stage[] = [
  { id: "spark", days: 1, img: "/streak/01_spark.webp", ar: "شرارة", en: "Spark", glow: "#5abaff" },
  { id: "flame", days: 3, img: "/streak/02_flame.webp", ar: "لهب", en: "Flame", glow: "#63c8ff" },
  { id: "blaze", days: 10, img: "/streak/03_blaze.webp", ar: "استعار", en: "Blaze", glow: "#7fd4ff" },
  { id: "frostfire", days: 30, img: "/streak/04_frostfire.webp", ar: "لهب الصقيع", en: "Frostfire", glow: "#9fe6ff" },
  { id: "eternal", days: 100, img: "/streak/05_eternal.webp", ar: "الأسطورة الخالدة", en: "Eternal Legend", glow: "#c8f2ff" },
];

export const stageFor = (days: number): Stage => STAGES.filter((s) => days >= s.days).pop() ?? STAGES[0];
export const nextStageFor = (days: number): Stage | null => STAGES.find((s) => s.days > days) ?? null;

export type Streak = {
  id: string; a: string; b: string; days: number;
  lastDay?: string; sentA?: string; sentB?: string;
  name?: string; namedBy?: string; startedAt?: number; updatedAt?: number;
};

/** Stable, order-independent key for a pair of members. */
export const pairKeyOf = (x: string, y: string) => [x, y].sort().join("_");
export const dayKey = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
export const partnerOf = (s: Pick<Streak, "a" | "b">, me: string) => (s.a === me ? s.b : s.a);

type StreakMap = Record<string, Omit<Streak, "id">>;

export function useStreaks() {
  const { data, error } = useValue<StreakMap>("streaks");
  const streaks = (entries<Omit<Streak, "id">>(data) as Streak[]).filter((s) => s.a && s.b).sort((x, y) => (y.days ?? 0) - (x.days ?? 0));
  return { streaks, loading: data === undefined, error };
}

export function useGroupStreak() {
  const { data } = useValue<{ days?: number; best?: number; lastDay?: string }>("groupStreak");
  return { days: data?.days ?? 0, best: data?.best ?? 0, loading: data === undefined };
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
 * A pair streak grows by one day when *both* members wrote to each other on the same day.
 * The first day is day 1, as soon as the two have exchanged a message.
 */
export function touchPairStreak(me: string, other: string) {
  if (!me || !other || me === other) return;
  const key = pairKeyOf(me, other);
  const [a, b] = key.split("_");
  const today = dayKey();
  runTransaction(ref(fbDb(), `streaks/${key}`), (cur: Omit<Streak, "id"> | null) => {
    const s = cur ?? { a, b, days: 0, lastDay: "", sentA: "", sentB: "", startedAt: Date.now() };
    const field = me === a ? "sentA" : "sentB";
    if ((s as Record<string, unknown>)[field] === today) return s; // already counted for me today
    const next = { ...s, a, b, [field]: today, updatedAt: Date.now() } as typeof s;
    const bothToday = next.sentA === today && next.sentB === today;
    if (bothToday && s.lastDay !== today) {
      next.days = s.lastDay === dayKey(-1) ? (s.days ?? 0) + 1 : 1;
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

export function renameMascot(pairKey: string, name: string, by: string) {
  return runTransaction(ref(fbDb(), `streaks/${pairKey}`), (cur: Omit<Streak, "id"> | null) => {
    if (!cur) return cur;
    return { ...cur, name: name.slice(0, 24), namedBy: by };
  });
}
