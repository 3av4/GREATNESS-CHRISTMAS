"use client";
import { useEffect, useRef } from "react";
import { ref, set } from "firebase/database";
import { fbDb } from "./firebase";
import { useValue } from "./hooks";
import { wallFor } from "./mascotKnowledge";

export type WallItem = { id: string; text: string };

/**
 * The mascot's permanent messages in a public chat.
 *
 * They live in their own database node (`wall/<channelId>`) and not in `messages`, which is the
 * whole point: the chat only ever pages the last 20 messages, so a message posted inside it would
 * scroll away. These are rendered as a fixed strip above the messages and they never move.
 *
 * The list is also reproducible offline: `wallFor()` builds the same tablets from the room id, so
 * the strip is never empty — not before the first write, not with the rules unpublished, not in
 * read-only mode. The database copy only makes it shared between devices.
 */
const build = (items: string[]) => Object.fromEntries(items.map((text, i) => [`l${i}`, { text, at: i }]));

export function useWall(roomId: string | null, canWrite: boolean): { items: WallItem[]; shared: boolean } {
  const { data } = useValue<Record<string, { text?: string; at?: number }>>(roomId ? `wall/${roomId}` : null);
  const written = useRef<string | null>(null);

  // first member to open the channel publishes the tablets once; the keys are fixed, so two phones
  // writing at the same time write exactly the same thing
  useEffect(() => {
    if (!roomId || !canWrite || data !== null) return;
    if (written.current === roomId) return;
    written.current = roomId;
    const tables = build(wallFor(roomId));
    set(ref(fbDb(), `wall/${roomId}`), tables).catch(() => { /* rules not published yet — the local copy shows */ });
  }, [roomId, canWrite, data]);

  const shared = !!data;
  const items = shared
    ? Object.values(data)
        .filter((x) => typeof x?.text === "string" && x.text)
        .sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
        .map((x, i) => ({ id: `w${i}`, text: x.text as string }))
    : roomId
      ? wallFor(roomId).map((text, i) => ({ id: `l${i}`, text }))
      : [];
  return { items, shared };
}
