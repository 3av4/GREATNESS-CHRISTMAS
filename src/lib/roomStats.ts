"use client";
import { ref, runTransaction } from "firebase/database";
import { fbDb } from "./firebase";
import { useValue } from "./hooks";

/**
 * One counter per room, so the mascot can answer «كم رسالة وصلت» in its card.
 *
 * It is a separate node on purpose: reading the whole `messages` node to count it would download
 * every shared photo (they are stored as data URLs). The increment is a transaction, so several
 * members writing at once cannot fight over it, and a refused write (rules not published yet) only
 * leaves the counter reading «—».
 */
export const roomKeyOf = (kind: "pair" | "channel", id: string) => (kind === "channel" ? `c_${id}` : id);

export function bumpRoom(roomKey: string) {
  runTransaction(ref(fbDb(), `roomCounts/${roomKey}`), (c) => (typeof c === "number" ? c : 0) + 1).catch(() => {});
}

export function useRoomCount(roomKey: string | null) {
  const { data } = useValue<number>(roomKey ? `roomCounts/${roomKey}` : null);
  return typeof data === "number" ? data : null;
}
