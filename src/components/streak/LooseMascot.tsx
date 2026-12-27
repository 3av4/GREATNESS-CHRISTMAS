"use client";
import { useApp } from "@/components/AppProvider";
import { useChannels } from "@/lib/channels";
import { memberById } from "@/lib/members";
import { useEscapedPair } from "@/lib/mascot";
import { idsOfKey, partnerOf, renameChannel, renamePair, useChannelStreaks, useStreaks } from "@/lib/streak";
import StreakMascot from "./StreakMascot";

/**
 * An escaped mascot follows the member across every page. It only goes back home through its own
 * chat, which is exactly what tapping it does.
 */
export default function LooseMascot() {
  const { member, mode } = useApp();
  const escaped = useEscapedPair();
  const { streaks } = useStreaks();
  const { streaks: channelStreaks } = useChannelStreaks();
  const channels = useChannels();

  // cheap enough to compute on every render, and the compiler keeps the memo either way
  const parsed = (() => {
    if (!escaped) return null;
    const i = escaped.indexOf(":");
    if (i < 0) return { kind: "pair" as const, id: escaped };
    return { kind: escaped.slice(0, i) === "c" ? ("channel" as const) : ("pair" as const), id: escaped.slice(i + 1) };
  })();

  if (!parsed || !member || mode !== "member") return null;

  if (parsed.kind === "channel") {
    const row = channelStreaks.find((s) => s.id === parsed.id);
    const ch = channels.find((c) => c.id === parsed.id);
    if (!ch) return null;
    return (
      <StreakMascot
        key={escaped}
        id={parsed.id}
        kind="channel"
        title={`# ${ch.name}`}
        days={row?.days ?? 0}
        name={row?.name}
        href={`/chat?c=${encodeURIComponent(parsed.id)}`}
        onRename={(n) => renameChannel(parsed.id, n, member.id)}
        loose
      />
    );
  }

  const row = streaks.find((s) => s.id === parsed.id);
  const ids = row ? [row.a, row.b] : idsOfKey(parsed.id);
  const partnerId = row ? partnerOf(row, member.id) : ids.find((x) => x !== member.id) ?? "";
  if (!partnerId || partnerId === member.id) return null;
  return (
    <StreakMascot
      key={escaped}
      id={parsed.id}
      kind="pair"
      title={memberById(partnerId)?.nick ?? partnerId}
      days={row?.days ?? 0}
      name={row?.name}
      href={`/chat?dm=${encodeURIComponent(partnerId)}`}
      onRename={(n) => renamePair(parsed.id, n, member.id)}
      loose
    />
  );
}
