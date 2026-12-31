/**
 * Temporary 2027 New Year campaign.
 *
 * The group uses UTC+01:00 for its calendar day (see `streak.ts`). Keeping the ISO offsets here
 * makes the campaign identical for every visitor instead of depending on the server timezone.
 * After NEW_YEAR_END both the countdown and the celebration return null; the feature can then be
 * removed as a single campaign without affecting the rest of the site.
 */
export const NEW_YEAR_START_ISO = "2027-01-01T00:00:00+01:00";
export const NEW_YEAR_END_ISO = "2027-01-02T00:00:00+01:00";
export const NEW_YEAR_START = Date.parse(NEW_YEAR_START_ISO);
export const NEW_YEAR_END = Date.parse(NEW_YEAR_END_ISO);
export const NEW_YEAR_CELEBRATION_MS = 10_000;

export type NewYearPhase = "before" | "during" | "after";

export function newYearPhase(now: number): NewYearPhase {
  if (now < NEW_YEAR_START) return "before";
  if (now < NEW_YEAR_END) return "during";
  return "after";
}

export type NewYearCountdown = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
};

/** A local-time-independent countdown to the fixed group-timezone midnight. */
export function newYearCountdown(now: number): NewYearCountdown {
  const remaining = Math.max(0, NEW_YEAR_START - now);
  const totalSeconds = Math.ceil(remaining / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}
