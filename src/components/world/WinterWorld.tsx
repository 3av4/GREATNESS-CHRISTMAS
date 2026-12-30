"use client";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import type { SceneMode, World } from "./scene";
import { useApp } from "../AppProvider";

export type EngineState = "loading" | "webgpu" | "webgl2" | "css";

// Fixed positions keep the CSS atmosphere stable while the router re-renders.
const WORLD_STARS = Array.from({ length: 28 }, (_, i) => {
  const r = (n: number) => {
    const x = Math.sin(i * 17.17 + n * 43.21) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    left: `${(r(1) * 100).toFixed(2)}%`,
    top: `${(r(2) * 72).toFixed(2)}%`,
    size: `${(1 + r(3) * 2).toFixed(2)}px`,
    delay: `${(r(4) * 7).toFixed(2)}s`,
    duration: `${(5 + r(5) * 5).toFixed(2)}s`,
  };
});

export default function WinterWorld({ mode, worldRef, onState }: { mode: SceneMode; worldRef: MutableRefObject<World | null>; onState: (s: EngineState) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<EngineState>("loading");
  const { prefs } = useApp();
  const latest = useRef({ mode, prefs });
  useEffect(() => { latest.current = { mode, prefs }; }, [mode, prefs]);

  useEffect(() => {
    let dead = false;
    const report = (s: EngineState) => { if (!dead) { setState(s); onState(s); } };
    // The 3D layer is a few megabytes of Babylon. It is not even downloaded when the member picks
    // "low" quality or turns motion off — only then the CSS backdrop is used. Otherwise the world is
    // always loaded and *tuned* by `scene.ts` (resolution, particles, effects), so a weak phone still
    // gets the 3D scene and a strong one runs it at full power. A "data saver" network is an explicit
    // choice too: it downgrades "normal", but never overrides "max".
    // WebGPU first; if the device is lost, rebuild on WebGL 2; if that fails too, keep the CSS layer.
    const conn = (navigator as unknown as { connection?: { saveData?: boolean } }).connection;
    const picked = latest.current.prefs.quality ?? "normal";
    const quality = conn?.saveData && picked === "normal" ? "low" : picked;
    if (!latest.current.prefs.motion || quality === "low") { report("css"); return; }

    const boot = (allowWebGPU: boolean) => {
      const fail = () => {
        const kind = worldRef.current?.kind;
        worldRef.current?.dispose();
        worldRef.current = null;
        if (kind === "webgpu" && !dead) boot(false);
        else report("css");
      };
      import("./scene")
        .then(({ createWorld }) => createWorld(host.current!, fail, { quality, allowWebGPU }))
        .then((w) => {
          if (dead) return w.dispose();
          worldRef.current = w;
          w.setMode(latest.current.mode);
          w.setPrefs(latest.current.prefs.motion, latest.current.prefs.snow);
          host.current?.setAttribute("data-engine", w.kind);
          report(w.kind);
        })
        .catch((e) => { console.warn("3D world unavailable, using 2D fallback:", (e as Error).message); report("css"); });
    };
    boot(true);
    return () => { dead = true; worldRef.current?.dispose(); worldRef.current = null; };
  }, [onState, worldRef, prefs.motion, prefs.quality]);

  useEffect(() => { worldRef.current?.setMode(mode); }, [mode, worldRef]);
  useEffect(() => { worldRef.current?.setPrefs(prefs.motion, prefs.snow); }, [prefs.motion, prefs.snow, worldRef]);

  return (
    <div className="world" aria-hidden="true">
      <div className="world-bg" />
      <div ref={host} className="world-host" />
      <div className={`world-veil ${mode}`} />
      <div className="world-atmosphere">
        <span className="world-aurora aurora-a" />
        <span className="world-aurora aurora-b" />
        <span className="world-aurora aurora-c" />
        {WORLD_STARS.map((star, i) => (
          <i
            key={i}
            className="world-star"
            style={{
              left: star.left,
              top: star.top,
              width: star.size,
              height: star.size,
              animationDelay: star.delay,
              animationDuration: star.duration,
            }}
          />
        ))}
      </div>
      {state === "css" && prefs.snow && <Snow count={50} />}
    </div>
  );
}

/** Lightweight CSS snowfall (fallback devices and intro overlay). */
export function Snow({ count = 40 }: { count?: number }) {
  return (
    <div className="css-snow" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, width: 2 + (i % 4), height: 2 + (i % 4), animationDuration: `${7 + (i % 9)}s`, animationDelay: `-${(i * 1.3) % 12}s`, opacity: 0.35 + (i % 5) / 10 }} />
      ))}
    </div>
  );
}
