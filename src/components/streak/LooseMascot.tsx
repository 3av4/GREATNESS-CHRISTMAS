"use client";
import { useApp } from "@/components/AppProvider";
import { memberById } from "@/lib/members";
import { useEscapedPair } from "@/lib/mascot";
import { partnerOf, useStreaks } from "@/lib/streak";
import StreakMascot from "./StreakMascot";

/**
 * An escaped mascot follows the member across every page. It only goes back home through its own
 * private chat, which is exactly what tapping it does.
 */
export default function LooseMascot() {
  const { member, mode } = useApp();
  const escaped = useEscapedPair();
  const { streaks } = useStreaks();
  if (!escaped || !member || mode !== "member") return null;
  const streak = streaks.find((s) => s.id === escaped);
  if (!streak) return null;
  const partnerId = partnerOf(streak, member.id);
  return (
    <StreakMascot
      key={escaped}
      pairKey={escaped}
      partner={memberById(partnerId)?.nick ?? partnerId}
      partnerId={partnerId}
      days={streak.days ?? 1}
      name={streak.name}
      loose
    />
  );
}
