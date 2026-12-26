"use client";
import { Crown, Medal } from "lucide-react";

/**
 * A podium emblem: gold for first, silver for second, bronze for third.
 * First place carries the crown; the others carry the medal.
 */
export default function RankBadge({
  place,
  label,
  compact = false,
}: {
  place: number;
  label: string;
  compact?: boolean;
}) {
  if (place < 1 || place > 3) return null;
  return (
    <span className={`medal-badge ${compact ? "sm" : ""}`} data-place={place} title={label}>
      <span className="mb-ico">{place === 1 ? <Crown strokeWidth={2.6} /> : <Medal strokeWidth={2.4} />}</span>
      <span className="mb-txt">{label}</span>
      <span className="mb-num">{place}</span>
    </span>
  );
}
