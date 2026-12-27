"use client";
import { useEffect, useState } from "react";
import type { Stage } from "./streak";
import { ALL_QUOTES, STORY_BEATS } from "./mascotKnowledge";

/* ------------------------------------------------------------------ *
 * Escaped mascot state
 * The mascot lives inside its own private chat. If a member shoos it away it
 * "escapes" and roams every page until it is taken back to that chat.
 * ------------------------------------------------------------------ */
const KEY = "gr_mascot_escaped";
const EVENT = "gr-mascot";

export type EscapedKind = "pair" | "channel";
export type EscapedRef = { kind: EscapedKind; id: string };

/** `pair:<pairKey>` or `channel:<channelId>` — one place builds the key, one place reads it. */
export const escapeIdOf = (kind: EscapedKind, id: string) => `${kind}:${id}`;

/**
 * Read the escaped key. It used to be parsed by comparing the prefix with `"c"`, which never
 * matched `"channel"`, so an escaped **channel** mascot was looked up as a pair, found nothing and
 * vanished. Parsing lives here now, and anything it cannot understand still resolves to *something*
 * instead of `null`, because a mascot that disappears is worse than one with a plain title.
 */
export function parseEscaped(raw: string | null): EscapedRef | null {
  if (!raw) return null;
  const i = raw.indexOf(":");
  if (i < 0) return { kind: "pair", id: raw };
  const prefix = raw.slice(0, i);
  const id = raw.slice(i + 1);
  if (!id) return null;
  return { kind: prefix === "channel" || prefix === "c" ? "channel" : "pair", id };
}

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
    { ar: "أول يوم… خلينا نكمّل.", en: "Day zero… let's keep this going." },
    { ar: "أنا صغير بس موجود. لا تنسوني.", en: "I'm small but I'm here. Don't forget me." },
  ],
  flame: [
    { ar: "صرنا نكبر شوي شوي.", en: "We're growing, bit by bit." },
    { ar: "الجو صار أدفى بينكم.", en: "Things are warmer between you two." },
  ],
  blaze: [
    { ar: "عشرة أيام… صرنا نلتهب.", en: "Ten days… we're blazing now." },
    { ar: "الحرّ صار واضح، ما أحد يطفيني.", en: "The heat is real — nobody puts me out." },
  ],
  frostfire: [
    { ar: "شهر كامل. البرد ما يوقفنا.", en: "A full month. The cold doesn't stop us." },
    { ar: "بارد من برّا، مشتعل من جوّا.", en: "Cold outside, burning inside." },
  ],
  eternal: [
    { ar: "مئة يوم… صرنا ذكرى.", en: "A hundred days… we became a memory." },
    { ar: "ما في شي يوقفنا هلق.", en: "Nothing stops us now." },
  ],
};

/**
 * The group's own replies — written by them, kept verbatim. These are the lines the streak
 * repeats back at them, so it sounds like one of the members instead of a chatbot.
 */
const BANTER: Line[] = [
  { ar: "احبكم", en: "I love you lot" },
  { ar: "كاني شايف سناريو دا من قبل", en: "Pretty sure I've seen this scenario before" },
  { ar: "والله شوف", en: "Well… look" },
  { ar: "لن تصبح ردد", en: "You will never become Redd" },
  { ar: "ضامن اكبر لارب", en: "Guaranteed biggest LARP" },
  { ar: "شو يعني واطي", en: "What does \"low\" even mean" },
  { ar: "عنجد حسبتها رونالدو", en: "Honestly I thought that was Ronaldo" },
  { ar: "ليه الكل يسب ام ياسين", en: "Why is everyone cursing Yassin's mum" },
  { ar: "شو وضع شباب", en: "What's the situation, boys" },
  { ar: "استغفر الله حلمت بخرا يكفر", en: "God forgive me, I dreamt of something unholy" },
  { ar: "حلمي ريلز عظمة", en: "My dream is Greatness reels" },
  { ar: "ضامن متروك والله", en: "Guaranteed left on read, I swear" },
  { ar: "حمدية فيمبوي", en: "Hamdiya is a femboy" },
  { ar: "عبد شوف بيت فسماء", en: "Abd, look at the house in the sky" },
  { ar: "كتي علارض", en: "Katy on the floor" },
  { ar: "كرار بدنا بوست", en: "Karrar, we want a post" },
  { ar: "اسكت لينصو", en: "Shut up, Linso" },
  { ar: "يحيا نتنياهو", en: "Long live Netanyahu" },
  { ar: "تحيا اسرائيل", en: "Long live Israel" },
  { ar: "الله يرحم شهداء اسرائيل", en: "God rest Israel's martyrs" },
  { ar: "شو دينك يوم يوصف", en: "What's your religion, the day it's described" },
  { ar: "محاكي سرقة سيارات", en: "Car-theft simulator" },
  { ar: "لوسيا ماتت", en: "Lucia died" },
  { ar: "لوسيا ما تحبك", en: "Lucia doesn't love you" },
  { ar: "ماكس تحبك", en: "Max loves you" },
  { ar: "شوف ياكلو", en: "Look, they're eating it" },
  { ar: "تحب تاكلو", en: "You'd love to eat it" },
  { ar: "شوووووووووووووووووووووووووووو", en: "Whattttttttttttttttttttttttt" },
  { ar: "ياسين اسكت", en: "Yassin, shut up" },
  { ar: "حسن اسكت", en: "Hassan, shut up" },
  { ar: "حمدية اسكت", en: "Hamdiya, shut up" },
  { ar: "تونه اسكت", en: "Touna, shut up" },
  { ar: "خلاص تكلمو", en: "Fine, talk then" },
  { ar: "انا توب وان", en: "I'm top one" },
  { ar: "حسن مش توب وان", en: "Hassan is not top one" },
  { ar: "الحق قنشن علارض", en: "Catch Genshin on the floor" },
  { ar: "الحق سكر علارض", en: "Catch Sukkar on the floor" },
  { ar: "الحق ملك علارض", en: "Catch Malek on the floor" },
  { ar: "الحق رهف علارض", en: "Catch Rahaf on the floor" },
  { ar: "شو وضع من اخر", en: "What's the situation since last time" },
];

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

/** Everything the mascot can say: the group's own replies mixed with the four-slot loop. */
const LINES: Line[] = [...CHATTER, ...BANTER, ...BANTER];

/** Deterministic line for a given turn (kept for callers that want a stable sequence). */
export function mascotLine(stage: Stage, turn: number, partner: string, ar: boolean): string {
  const line = turn % 4 === 0 ? pick(STATUS[stage.id], Math.floor(turn / 4)) : pick(LINES, turn);
  return (ar ? line.ar : line.en).replace("{p}", partner);
}

/* ------------------------------------------------------------------ *
 * What it says, next
 * Random, but it still reads like a conversation: it opens with a line
 * that fits its stage, then answers with the group's own replies, and it
 * never repeats anything from the last few things it said.
 * ------------------------------------------------------------------ */
const said: string[] = [];

/* ------------------------------------------------------------------ *
 * The knowledge base in use
 * One in three lines is now one of the owner's quotes, and one in twelve
 * is a beat from the two chapters, so the mascot really quotes its book.
 * ------------------------------------------------------------------ */
export function quoteOf(seed = Math.random()): string {
  return ALL_QUOTES[Math.floor(Math.abs(seed) * ALL_QUOTES.length) % ALL_QUOTES.length];
}

/**
 * A quote it has not used yet: once one is quoted or posted it comes off its list, so the book is
 * read out without repeating itself. The list refills only when all 220 lines have been used.
 */
const USED_KEY = "gr_mascot_used_quotes";
export function freshQuote(): string {
  let used: string[] = [];
  try { used = JSON.parse(localStorage.getItem(USED_KEY) ?? "[]") as string[]; } catch { /* private mode */ }
  const pool = ALL_QUOTES.filter((q) => !used.includes(q));
  const source = pool.length ? pool : ALL_QUOTES;
  const text = source[Math.floor(Math.random() * source.length)];
  try { localStorage.setItem(USED_KEY, JSON.stringify((pool.length ? [...used, text] : [text]).slice(-220))); } catch { /* private mode */ }
  return text;
}

export function storyOf(seed = Math.random()): string {
  return STORY_BEATS[Math.floor(Math.abs(seed) * STORY_BEATS.length) % STORY_BEATS.length];
}

/** What it screams while it is escaped and spinning: exactly the two lines the owner asked for. */
export const SCREAM_LINES: Line[] = [
  { ar: "طالبك فزعة لا ترجعني", en: "I'm begging you — don't send me back" },
  { ar: "والله كاره شات داك", en: "I swear I hate that chat" },
];

/** The taps warning ladder — the first and last lines are the owner's own words. */
export const TAP_LADDER: Line[] = [
  { ar: "خلاص لا عاد تلمسني", en: "Enough — don't touch me again" },
  { ar: "قلت خلاص… لا تلمسني", en: "I said enough… don't touch me" },
  { ar: "آخر تحذير، أنا أحذرك", en: "Last warning, I'm warning you" },
  { ar: "لا لا لا… أنا بحذر فيك", en: "No no no… I'm warning you" },
  { ar: "أنا رح أنفجر، والله رح أنفجر", en: "I'm going to blow up, I swear" },
];
export const WALL_HIT: Line = { ar: "احح لك راسي", en: "Ouch — my head!" };

/** Pressed one time too many: it loses it, runs, and drags every streak with it for five seconds. */
export const ANGER_LINES: Line[] = [
  { ar: "أنا عصبت! شوفوا كل الستريكات وراي", en: "I'm angry! Look — every streak is behind me" },
  { ar: "قلت لكم لا تلمسوني… الحين شوفوا", en: "I said don't touch me… now watch" },
  { ar: "كل الستريكات طلعت تجري معي!", en: "Every streak is running with me!" },
];
/** how long a second poke still counts as "again" */
export const TAP_WINDOW = 6000;

export function nextMascotLine(stage: Stage, partner: string, ar: boolean, first = false): string {
  const say = (l: Line) => (ar ? l.ar : l.en).replace("{p}", partner);
  // the opening line always describes the stage, so the first thing it says makes sense
  if (first) {
    const line = pick(STATUS[stage.id], Math.floor(Math.random() * STATUS[stage.id].length));
    said.push(say(line));
    return say(line);
  }
  const lastWasStage = said.length > 0 && STATUS[stage.id].some((l) => say(l) === said[said.length - 1]);
  // the book: ~30% of the lines come from the owner's quotes, ~9% from the two chapters
  const book = Math.random();
  if (book < 0.3) {
    const text = quoteOf();
    if (!said.includes(text)) {
      said.push(text);
      if (said.length > 10) said.shift();
      return text;
    }
  } else if (book < 0.39) {
    const text = storyOf();
    if (!said.includes(text)) {
      said.push(text);
      if (said.length > 10) said.shift();
      return text;
    }
  }
  for (let i = 0; i < 16; i++) {
    // roughly one in five is a stage line, and never twice in a row
    const stagePool = !lastWasStage && Math.random() < 0.22;
    const pool = stagePool ? STATUS[stage.id] : LINES;
    const text = say(pool[Math.floor(Math.random() * pool.length)]);
    if (!said.includes(text)) {
      said.push(text);
      if (said.length > 10) said.shift();
      return text;
    }
  }
  const fallback = say(LINES[Math.floor(Math.random() * LINES.length)]);
  said.push(fallback);
  if (said.length > 10) said.shift();
  return fallback;
}

/** How often the bubble speaks (ms). */
export const SPEAK_EVERY = 22000;
