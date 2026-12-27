"use client";
import { useApp } from "@/components/AppProvider";
import { useChannels } from "@/lib/channels";
import { memberById } from "@/lib/members";
import { parseEscaped, useEscapedPair } from "@/lib/mascot";
import { idsOfKey, partnerOf, renameChannel, renamePair, useChannelStreaks, useStreaks } from "@/lib/streak";
import StreakMascot from "./StreakMascot";

/**
 * An escaped mascot follows the member across every page and leaves a visible trail behind it. It
 * only goes back home through its own chat, which is exactly what tapping it does.
 *
 * Nothing here is allowed to return "nothing" for a data reason: an escaped mascot that disappears
 * is the bug this component exists to prevent, so every field falls back to what the stored key
 * itself contains (channel id, pair key, 0 days) and the database rows only ever *improve* the card.
 */
export default function LooseMascot() {
  const { member } = useApp();
  const escaped = useEscapedPair();
  const { streaks } = useStreaks();
  const { streaks: channelStreaks } = useChannelStreaks();
  const channels = useChannels();
  const parsed = parseEscaped(escaped);

  if (!parsed || !member) return null;

  if (parsed.kind === "channel") {
    const row = channelStreaks.find((s) => s.id === parsed.id);
    const ch = channels.find((c) => c.id === parsed.id);
    return (
      <StreakMascot
        key={escaped}
        id={parsed.id}
        kind="channel"
        title={ch?.name ? `# ${ch.name}` : parsed.id}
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
  const title = partnerId ? memberById(partnerId)?.nick ?? partnerId : parsed.id;
  return (
    <StreakMascot
      key={escaped}
      id={parsed.id}
      kind="pair"
      title={title}
      days={row?.days ?? 0}
      name={row?.name}
      href={partnerId ? `/chat?dm=${encodeURIComponent(partnerId)}` : "/chat"}
      onRename={(n) => renamePair(parsed.id, n, member.id)}
      loose
    />
  );
}
