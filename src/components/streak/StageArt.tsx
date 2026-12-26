/* eslint-disable @next/next/no-img-element */
"use client";
import type { Stage } from "@/lib/streak";

/**
 * The official stage artwork, set in motion.
 *
 * The picture itself is untouched — the motion comes from layers built *around* it:
 *  - `sa-flicker` is a masked copy of the same file that only shows the flame body, and it
 *    stretches/brightens on a fast irregular loop, so the fire actually burns.
 *  - `sa-turn` is a conic highlight living inside an elliptical mask that follows the ring, so the
 *    disc reads as spinning around the flame instead of being a frozen drawing.
 *  - `sa-orbit` sparks travel around the flame on elliptical paths (two directions, three speeds).
 */
export default function StageArt({
  stage,
  className,
  sparks = false,
  glint = true,
  alt = "",
}: {
  stage: Stage;
  className?: string;
  sparks?: boolean;
  glint?: boolean;
  alt?: string;
}) {
  return (
    <span className={`stage-art ${className ?? ""}`} style={{ ["--glow" as string]: stage.glow }}>
      <span className="sa-halo" aria-hidden />
      <img className="sa-flame" src={stage.img} alt={alt} draggable={false} />
      <img className="sa-flicker" src={stage.img} alt="" aria-hidden draggable={false} />
      {glint && <span className="sa-turn" aria-hidden><i /></span>}
      {sparks && (
        <>
          <span className="sa-orbit o1" aria-hidden><i /></span>
          <span className="sa-orbit o2" aria-hidden><i /></span>
          <span className="sa-orbit o3" aria-hidden><i /></span>
        </>
      )}
    </span>
  );
}
