"use client";
import { useRef, useState } from "react";

/**
 * A range the finger can actually drag. The native one is tiny and, on some phones, dead when the
 * value is set from code — this one has a 40 px touch area, follows the pointer 1:1, jumps on tap
 * and answers to the arrow keys.
 */
export default function RangeSlider({
  value, max, step = 1, onChange, disabled = false, ticks = 4, label, hint,
}: {
  value: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  ticks?: number;
  label: string;
  hint?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const safeMax = Math.max(0, max);
  const pct = safeMax > 0 ? Math.min(1, Math.max(0, value / safeMax)) : 0;

  const apply = (clientX: number) => {
    const el = track.current;
    if (!el || disabled || safeMax <= 0) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    onChange(Math.round((f * safeMax) / step) * step);
  };

  return (
    <div className="rs-wrap">
      <div
        ref={track}
        dir="ltr"
        className={`rs${drag ? " is-drag" : ""}${disabled || safeMax <= 0 ? " is-off" : ""}`}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={value}
        onPointerDown={(e) => {
          if (disabled || safeMax <= 0) return;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
          setDrag(true);
          apply(e.clientX);
        }}
        onPointerMove={(e) => { if (drag) apply(e.clientX); }}
        onPointerUp={(e) => { setDrag(false); try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* noop */ } }}
        onPointerCancel={() => setDrag(false)}
        onKeyDown={(e) => {
          const big = safeMax > 90 ? 5 : 1;
          if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); onChange(Math.min(safeMax, value + big)); }
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); onChange(Math.max(0, value - big)); }
          if (e.key === "Home") { e.preventDefault(); onChange(0); }
          if (e.key === "End") { e.preventDefault(); onChange(safeMax); }
        }}
      >
        <span className="rs-fill" style={{ width: `${pct * 100}%` }} />
        {Array.from({ length: ticks + 1 }, (_, i) => (
          <span key={i} className="rs-tick" style={{ left: `${(i / ticks) * 100}%` }} />
        ))}
        <span className="rs-knob" style={{ left: `${pct * 100}%` }}>
          <i aria-hidden="true" />
        </span>
      </div>
      {hint && <p className="rs-hint">{hint}</p>}
    </div>
  );
}
