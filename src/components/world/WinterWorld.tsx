"use client";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import type { SceneMode, World } from "./scene";
import { useApp } from "../AppProvider";

export type EngineState = "loading" | "webgpu" | "webgl2" | "css";

export default function WinterWorld({ mode, worldRef, onState }: { mode: SceneMode; worldRef: MutableRefObject<World | null>; onState: (s: EngineState) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<EngineState>("loading");
  const { prefs } = useApp();
  const latest = useRef({ mode, prefs });
  useEffect(() => { latest.current = { mode, prefs }; }, [mode, prefs]);

  useEffect(() => {
    let dead = false;
    const report = (s: EngineState) => { if (!dead) { setState(s); onState(s); } };
    // WebGPU first; if the device is lost, rebuild on WebGL 2; if that fails too, stay on the CSS fallback.
    // The 3D layer is a few megabytes of Babylon; on a low-end phone, a metered connection or with
    // "motion effects" off the CSS backdrop looks the same and costs nothing, so it is not imported.
    const conn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
    const weak = !!conn?.saveData
      || /(^|-)(2g|slow-2g)$/.test(conn?.effectiveType ?? "")
      || (navigator.hardwareConcurrency ?? 8) <= 3
      || (typeof mem === "number" && mem < 4);
    if (weak || !latest.current.prefs.motion) { report("css"); return; }

    const boot = (allowWebGPU: boolean) => {
      const fail = () => {
        const kind = worldRef.current?.kind;
        worldRef.current?.dispose();
        worldRef.current = null;
        if (kind === "webgpu" && !dead) boot(false);
        else report("css");
      };
      import("./scene")
        .then(({ createWorld }) => createWorld(host.current!, fail, allowWebGPU))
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
  }, [onState, worldRef, prefs.motion]);

  useEffect(() => { worldRef.current?.setMode(mode); }, [mode, worldRef]);
  useEffect(() => { worldRef.current?.setPrefs(prefs.motion, prefs.snow); }, [prefs.motion, prefs.snow, worldRef]);

  return (
    <div className="world" aria-hidden="true">
      <div className="world-bg" />
      <div ref={host} className="world-host" />
      {state === "css" && prefs.snow && <Snow count={50} />}
      <div className={`world-veil ${mode}`} />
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
