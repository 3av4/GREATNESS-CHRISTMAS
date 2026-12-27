"use client";
import { push, ref, serverTimestamp, set } from "firebase/database";
import { ensureAuth, fbDb } from "./firebase";
import { FREE_WILL } from "./mascotKnowledge";
import { freshQuote, storyOf } from "./mascot";
import { bumpRoom } from "./roomStats";

/** The name the streak writes under in a public chat — it posts like any member, as itself. */
export const MASCOT_NAME = "الستريك";

/**
 * What it writes next. The free-will line is still the one it repeats most (40%), the rest alternates
 * between its quotes and the two chapters.
 */
export function mascotPostText(): string {
  const r = Math.random();
  if (r < 0.4) return FREE_WILL;
  return r < 0.75 ? freshQuote() : storyOf();
}

/**
 * Post one message as the streak itself (never as the member who happened to be there).
 * `messagesPath` is the room's own messages node — `messages/<channel>` or `dms/<pair>/messages`.
 */
export async function postAsMascot(messagesPath: string, text: string, counterKey?: string) {
  const u = await ensureAuth();
  const node = push(ref(fbDb(), messagesPath));
  await set(node, {
    uid: u.uid,
    name: MASCOT_NAME,
    text: text.slice(0, 2000),
    mascot: true,
    createdAt: serverTimestamp(),
  });
  // it counts in the room's total too, exactly like a member's message
  if (counterKey) bumpRoom(counterKey);
  return node.key;
}

/**
 * It writes rarely on purpose. Every device remembers the last time per channel, so a member who
 * sits in the same chat all evening gets one message every half hour at most — a member's message,
 * not a machine gun of quotes.
 */
const key = (roomId: string) => `gr_mascot_post_${roomId}`;
export const MASCOT_GAP = 30 * 60 * 1000;

export function mascotPostDue(roomId: string) {
  try { return Date.now() - Number(localStorage.getItem(key(roomId)) ?? 0) > MASCOT_GAP; } catch { return false; }
}

export function markMascotPosted(roomId: string) {
  try { localStorage.setItem(key(roomId), String(Date.now())); } catch { /* private mode */ }
}
