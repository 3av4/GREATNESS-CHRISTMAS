/* eslint-disable @next/next/no-img-element */
"use client";
import { useId } from "react";
import type { Stage } from "@/lib/streak";

/**
 * Designed from scratch (no bitmap): a vector flame that actually burns, with real orbit rings.
 *
 * - Every tongue of the flame is its own shape with its own rhythm, so the fire moves like fire
 *   instead of a picture being shaken.
 * - The rings are genuine rings: a thin annulus carrying a comet head, laid flat in 3D
 *   perspective, so the comet travels around the flame on a tilted ellipse — three rings, three
 *   tilts, three speeds, two directions.
 * - Stages differ by scale, ring count, spark count and ice shards. No poetic names.
 */

const SHAPES = {
  main: "M104.0 18.0C123.2 63.6 151.8 106.2 142.2 139.6C153.8 194.3 46.2 194.3 57.8 139.6C48.2 106.2 84.8 63.6 104.0 18.0Z",
  left: "M62.0 66.0C74.0 96.0 106.4 124.0 100.4 146.0C107.6 182.0 40.4 182.0 47.6 146.0C41.6 124.0 50.0 96.0 62.0 66.0Z",
  right: "M140.0 74.0C151.2 101.6 156.2 127.4 150.6 147.6C157.4 180.7 94.6 180.7 101.4 147.6C95.8 127.4 128.8 101.6 140.0 74.0Z",
  extraL: "M36.0 100.0C42.8 118.6 76.4 136.0 73.0 149.6C77.0 171.9 39.0 171.9 43.0 149.6C39.6 136.0 29.2 118.6 36.0 100.0Z",
  extraR: "M164.0 104.0C170.4 121.4 159.3 137.6 156.1 150.4C159.9 171.3 124.1 171.3 127.9 150.4C124.7 137.6 157.6 121.4 164.0 104.0Z",
  core: "M100.0 60.0C111.6 91.2 131.3 120.3 125.5 143.2C132.5 180.6 67.5 180.6 74.5 143.2C68.7 120.3 88.4 91.2 100.0 60.0Z",
  heart: "M100.0 102.0C106.0 119.4 116.2 135.6 113.2 148.4C116.8 169.3 83.2 169.3 86.8 148.4C83.8 135.6 94.0 119.4 100.0 102.0Z",
  glow: "M102.0 12.0C122.8 59.4 156.2 103.6 145.8 138.4C158.2 195.3 41.8 195.3 54.2 138.4C43.8 103.6 81.2 59.4 102.0 12.0Z",
};

const CONF: Record<Stage["id"], { scale: number; rings: number; sparks: number; shards: boolean; crown: boolean }> = {
  spark:     { scale: 0.82, rings: 1, sparks: 3, shards: false, crown: false },
  flame:     { scale: 0.90, rings: 1, sparks: 4, shards: false, crown: false },
  blaze:     { scale: 1.00, rings: 2, sparks: 5, shards: false, crown: false },
  frostfire: { scale: 1.06, rings: 2, sparks: 6, shards: true, crown: false },
  eternal:   { scale: 1.12, rings: 3, sparks: 8, shards: true, crown: true },
};

export default function StageArt({
  stage,
  className,
  sparks = false,
  alt = "",
}: {
  stage: Stage;
  className?: string;
  /** travelling sparks — used on the mascot itself, too heavy for every small card */
  sparks?: boolean;
  glint?: boolean;
  alt?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const c = CONF[stage.id];
  const g = {
    outer: `fo${uid}`,
    body: `fb${uid}`,
    core: `fc${uid}`,
    halo: `fh${uid}`,
    blur: `fs${uid}`,
  };

  return (
    <span
      className={`stage-flame ${className ?? ""}`}
      data-stage={stage.id}
      style={{ ["--glow" as string]: stage.glow, ["--k" as string]: c.scale }}
      role="img"
      aria-label={alt || stage.ar}
    >
      <span className="sf-halo" aria-hidden />

      <span className="sf-stage" aria-hidden>
        <svg className="sf-svg" viewBox="0 0 200 220" preserveAspectRatio="xMidYMax meet">
          <defs>
            <linearGradient id={g.outer} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#9ce9ff" />
              <stop offset=".38" stopColor="#49b1ff" />
              <stop offset=".74" stopColor="#1866d6" />
              <stop offset="1" stopColor="#0a2c86" />
            </linearGradient>
            <linearGradient id={g.body} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e6fbff" />
              <stop offset=".36" stopColor="#9ae2ff" />
              <stop offset=".72" stopColor="#3f9fff" />
              <stop offset="1" stopColor="#1a5ecb" />
            </linearGradient>
            <radialGradient id={g.core} cx=".5" cy=".72" r=".62">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset=".5" stopColor="#f0fcff" stopOpacity=".85" />
              <stop offset="1" stopColor="#b7ecff" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={g.halo} cx=".5" cy=".66" r=".5">
              <stop offset="0" stopColor={stage.glow} stopOpacity=".5" />
              <stop offset="1" stopColor={stage.glow} stopOpacity="0" />
            </radialGradient>
            <filter id={g.blur} x="-45%" y="-45%" width="190%" height="190%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
          </defs>

          <ellipse className="sf-air" cx="100" cy="150" rx="66" ry="52" fill={`url(#${g.halo})`} />

          {/* the fire's own aura */}
          <path className="sf-aura" filter={`url(#${g.blur})`} fill={`url(#${g.outer})`} d={SHAPES.glow} />

          {/* outer tongues, then the body, then the hot core */}
          <g className="sf-tongues">
            {c.shards && <path className="sf-tongue t3" fill={`url(#${g.outer})`} d={SHAPES.extraL} />}
            {c.shards && <path className="sf-tongue t4" fill={`url(#${g.outer})`} d={SHAPES.extraR} />}
            <path className="sf-tongue t1" fill={`url(#${g.outer})`} d={SHAPES.left} />
            <path className="sf-tongue t2" fill={`url(#${g.outer})`} d={SHAPES.right} />
          </g>
          <path className="sf-body" fill={`url(#${g.body})`} d={SHAPES.main} />
          <path className="sf-core" fill={`url(#${g.core})`} d={SHAPES.core} />
          <path className="sf-heart" fill="#ffffff" d={SHAPES.heart} />

          {c.shards && (
            <g className="sf-shards" fill="none" stroke="#d8f6ff" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M40 128l-7-16 12 9 2 13-7 6Z" opacity=".55" />
              <path d="M160 128l7-16-12 9-2 13 7 6Z" opacity=".55" />
              <path d="M60 158l-5-13 9 7 1 10-5 4Z" opacity=".4" />
              <path d="M140 158l5-13-9 7-1 10 5 4Z" opacity=".4" />
            </g>
          )}
          {c.crown && (
            <g className="sf-shards" fill="none" stroke="#eafcff" strokeWidth="1.6" strokeLinejoin="round" opacity=".7">
              <path d="M100 6l5 16-6 3-4-8Z" />
              <path d="M84 44l-7-14 10 9" />
              <path d="M116 44l7-14-10 9" />
            </g>
          )}
        </svg>
      </span>

      {/* real orbit rings: comet heads travelling on tilted annuli */}
      <span className="sf-rings" aria-hidden>
        {Array.from({ length: c.rings }).map((_, i) => (
          <span key={i} className={`sf-ring r${i + 1}`}>
            <i />
          </span>
        ))}
      </span>

      <span className="sf-twinkles" aria-hidden>
        <b /><b /><b /><b /><b />
      </span>
      {sparks && (
        <span className="sf-sparks" aria-hidden>
          {Array.from({ length: c.sparks }).map((_, i) => (
            <span key={i} className={`sf-spark p${(i % 4) + 1}`}><i /></span>
          ))}
        </span>
      )}
    </span>
  );
}
