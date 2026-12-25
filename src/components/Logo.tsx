/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from "react";

/**
 * The official logo assembled from its official layers. Offsets were measured against the
 * official composite: star and names use the full canvas; the wordmark canvas sits at
 * left 34.16% / top 30.95% with 31.39% size.
 */
export default function Logo({ layers, background = true, names = true, className = "", sheen = false }: {
  layers?: { bg?: CSSProperties; star?: CSSProperties; word?: CSSProperties; names?: CSSProperties };
  background?: boolean;
  names?: boolean;
  className?: string;
  sheen?: boolean;
}) {
  return (
    <div className={`logo ${background ? "with-bg" : ""} ${className}`} role="img" aria-label="العظمة — GREATNESS">
      {background && <img src="/brand/background.jpg" alt="" className="logo-bg" style={layers?.bg} />}
      <img src="/brand/star.webp" alt="" style={layers?.star} />
      {sheen && <div className="sheen" style={{ opacity: layers?.star?.opacity }} />}
      <img src="/brand/wordmark.webp" alt="" className="logo-word" style={layers?.word} />
      {names && <img src="/brand/names.webp" alt="" style={layers?.names} />}
    </div>
  );
}
