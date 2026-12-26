"use client";
import { useEffect, useState } from "react";
import type { Stage } from "./streak";

/* ------------------------------------------------------------------ *
 * Escaped mascot state
 * The mascot lives inside its own private chat. If a member shoos it away it
 * "escapes" and roams every page until it is taken back to that chat.
 * ------------------------------------------------------------------ */
const KEY = "gr_mascot_escaped";
const EVENT = "gr-mascot";

export function readEscaped(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

export function writeEscaped(pairKey: string | null) {
  try {
    if (pairKey) localStorage.setItem(KEY, pairKey);
    else localStorage.removeItem(KEY);
  } catch { /* private mode */ }
  dispatchEvent(new Event(EVENT));
}

export function useEscapedPair(): string | null {
  const [pair, setPair] = useState<string | null>(null);
  useEffect(() => {
    const sync = () => setPair(readEscaped());
    sync();
    addEventListener(EVENT, sync);
    addEventListener("storage", sync);
    return () => { removeEventListener(EVENT, sync); removeEventListener("storage", sync); };
  }, []);
  return pair;
}

/* ------------------------------------------------------------------ *
 * What it says
 * The lines follow a small, logical loop (state → feeling → comment →
 * boredom → encouragement) so the sequence reads like a character and not
 * like random noise. `{p}` is replaced with the partner's nickname.
 * ------------------------------------------------------------------ */
type Line = { ar: string; en: string };

const STATUS: Record<Stage["id"], Line[]> = {
  spark: [
    { ar: "أنا شرارة صغيرة… كل رسالة بينكم تكبّرني.", en: "I'm a small spark — every message between you two makes me bigger." },
    { ar: "أول يوم معكم. لا تتركوني أبرد.", en: "First day with you. Don't let me go cold." },
  ],
  flame: [
    { ar: "ثلاثة أيام… صرت أدفى شوي.", en: "Three days in — I'm getting warmer." },
    { ar: "لهب صغير بس ثابت. عاجبني.", en: "A small, steady flame. I like it." },
  ],
  blaze: [
    { ar: "عشرة أيام… صرت أستعير.", en: "Ten days… I blaze now." },
    { ar: "صرت أقوى من أول يوم بمرات.", en: "I'm many times stronger than day one." },
  ],
  frostfire: [
    { ar: "شهر كامل. لهب الصقيع ما ينطفي بسهولة.", en: "A whole month. Frostfire doesn't go out easily." },
    { ar: "بارد من برّا، مشتعل من جوّا. مثلكم.", en: "Cold outside, burning inside. Like you two." },
  ],
  eternal: [
    { ar: "مئة يوم… صرت أسطورة. وبعدني جوعان.", en: "A hundred days… I'm a legend now. Still hungry though." },
    { ar: "الأسطورة الخالدة ما تُنسى، مثل ستريككم.", en: "An eternal legend isn't forgotten — just like your streak." },
  ],
};

const CHATTER: Line[] = [
  { ar: "جوعان… لو رسالة جديدة كان ارتحت.", en: "Hungry… a new message would fix that." },
  { ar: "الوضع صار ممل شوي. احكوا شي.", en: "It's getting a bit boring here. Say something." },
  { ar: "اسمع {p}، أنا عم بحميكم من البرد.", en: "Listen {p}, I'm keeping you two from freezing." },
  { ar: "رسالة وحدة كل يوم… بس هيك ببقى حي.", en: "One message a day — that's all I need to stay alive." },
  { ar: "شفت رسالتكم الأخيرة؟ أنا كنت هنيك.", en: "Saw your last message? I was right there." },
  { ar: "ما تحكوا عني وأنا موجود… أوكي، احكوا.", en: "Don't talk about me while I'm here… fine, go ahead." },
  { ar: "{p} تأخر اليوم. أنا صرت أعدّ الساعات.", en: "{p} is late today. I've started counting hours." },
  { ar: "برد… بس دفاتكم بتدفّيني.", en: "It's cold… but your messages keep me warm." },
  { ar: "أنا ما بحكي كثير، بس لاحظت إنكم متفقين.", en: "I don't talk much, but I noticed you two get along." },
  { ar: "خلينا نكمل، أنا ما بحب أنطفئ بنص الحكي.", en: "Let's keep going — I hate going out mid-conversation." },
  { ar: "إذا نمتوا، أنا بسهر. عادي.", en: "If you sleep, I keep watch. It's fine." },
  { ar: "في شي جديد اليوم؟ أنا سمعت كل شي قبله.", en: "Anything new today? I've heard everything before it." },
];

const pick = <T,>(list: T[], n: number): T => list[Math.abs(n) % list.length];

/** Deterministic line for a given turn, so the sequence stays coherent and never repeats twice in a row. */
export function mascotLine(stage: Stage, turn: number, partner: string, ar: boolean): string {
  const line = turn % 4 === 0 ? pick(STATUS[stage.id], Math.floor(turn / 4)) : pick(CHATTER, turn);
  return (ar ? line.ar : line.en).replace("{p}", partner);
}

/** How often the bubble speaks (ms). */
export const SPEAK_EVERY = 22000;
