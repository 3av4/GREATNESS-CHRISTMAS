"use client";
import { useMemo } from "react";
import { entries, useValue } from "./hooks";

export type Sticker = { id: string; image: string; memberId?: string; createdAt?: number };

/**
 * Shared sticker library: any member can add one, every visitor can send it.
 * Images are small WebP data URLs (≈320 px) and capped, because `stickers` is world-readable.
 * The cap must stay in sync with the `stickers` rule in database.rules.json.
 */
export const MAX_STICKER_CHARS = 120000;
export const STICKER_MAX_PX = 320;
const STICKER_RE = /^data:image\/(png|jpeg|webp);base64,/;
export const isStickerImage = (v?: string | null): v is string =>
  typeof v === "string" && v.length > 64 && v.length <= MAX_STICKER_CHARS && STICKER_RE.test(v);

export function useStickers() {
  const { data, error } = useValue<Record<string, Omit<Sticker, "id">>>("stickers");
  const stickers = useMemo(
    () =>
      (entries<Omit<Sticker, "id">>(data) as Sticker[])
        .filter((s) => isStickerImage(s.image))
        .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)),
    [data],
  );
  return { stickers, loading: data === undefined, error };
}
