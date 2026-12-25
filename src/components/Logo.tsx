import type { CSSProperties } from "react";
import { MEMBERS } from "@/lib/members";

/**
 * The official logo mark. The chrome star is a raster layer (it is also used as a texture by the
 * 3D world and as a CSS mask), while the wordmark and the ring of member names are rendered as
 * real text: they stay crisp at any size, follow the theme, and never depend on a missing file.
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
      <span className="logo-word" style={layers?.word} aria-hidden="true">GREATNESS</span>
      {names && (
        <span className="logo-names" style={layers?.names} aria-hidden="true">
          {MEMBERS.map((m, i) => {
            const angle = (i * 2 * Math.PI) / MEMBERS.length - Math.PI / 2;
            return (
              <span
                key={m.id}
                className="logo-name"
                style={{ left: `${50 + 46 * Math.cos(angle)}%`, top: `${50 + 46 * Math.sin(angle)}%` }}
              >
                {m.nickEn}
              </span>
            );
          })}
        </span>
      )}
    </div>
  );
}
