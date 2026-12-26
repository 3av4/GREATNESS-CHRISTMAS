"use client";
import { MEMBERS } from "./members";
import { useMessageCounts, useStreaks } from "./streak";

/**
 * Who is first, second and third.
 * Two races exist right now: messages sent (per member) and the longest streak (per pair).
 * A place of 0 means "not on the podium".
 */
export function useRankings() {
  const { counts } = useMessageCounts();
  const { streaks } = useStreaks();

  const messages = MEMBERS.map((m) => ({ id: m.id, n: counts[m.id] ?? 0 }))
    .sort((a, b) => b.n - a.n || a.id.localeCompare(b.id));

  const pairs = [...streaks].sort((a, b) => (b.days ?? 0) - (a.days ?? 0));

  const messagePlace = (id: string) => {
    const i = messages.findIndex((x) => x.id === id);
    return i >= 0 && messages[i].n > 0 ? i + 1 : 0;
  };

  const streakPlace = (id: string) => {
    const i = pairs.findIndex((s) => s.a === id || s.b === id);
    return i >= 0 ? i + 1 : 0;
  };

  const streakOf = (id: string) => pairs.find((s) => s.a === id || s.b === id);

  return { messages, pairs, messagePlace, streakPlace, streakOf };
}

export const podium = (place: number) => (place === 1 ? 1 : place === 2 ? 2 : place === 3 ? 3 : 0);
