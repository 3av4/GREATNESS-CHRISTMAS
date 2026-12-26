/* eslint-disable @next/next/no-img-element */
"use client";
import type { Stage } from "@/lib/streak";

/**
 * The official legendary artwork, in its own animated form.
 *
 * The GIFs uploaded by the owner (32 frames, 25 fps, 1.28 s loop) are shipped as animated WebP —
 * same pixels, same loop, ~1/3 of the bytes — and the browser plays them natively. This component
 * only adds the surrounding light: a breathing halo and the float, so the streak looks alive on
 * every surface (chat mascot, cards, modal) without any CSS trickery over the drawing itself.
 */
export default function StageArt({
  stage,
  className,
  sparks,
  glint,
  alt = "",
  eager = false,
}: {
  stage: Stage;
  className?: string;
  /** kept for API compatibility — the artwork animates itself now */
  sparks?: boolean;
  glint?: boolean;
  alt?: string;
  eager?: boolean;
}) {
  void sparks;
  void glint;
  return (
    <span
      className={`stage-art ${className ?? ""}`}
      style={{ ["--glow" as string]: stage.glow }}
      role="img"
      aria-label={alt || stage.ar}
    >
      <span className="sa-halo" aria-hidden />
      <img
        className="sa-art"
        src={stage.img}
        alt=""
        aria-hidden
        draggable={false}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
      />
    </span>
  );
}
