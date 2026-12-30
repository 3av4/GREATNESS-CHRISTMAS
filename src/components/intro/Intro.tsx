/* eslint-disable @next/next/no-img-element */
"use client";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { FastForward, Volume2, VolumeX } from "lucide-react";
import type { World } from "../world/scene";
import { Snow, type EngineState } from "../world/WinterWorld";
import Logo from "../Logo";
import { useApp } from "../AppProvider";
import { createArcticAudio, type ArcticAudio } from "./audio";

const DURATION = 25;

/** the night sky behind the star: fixed positions, so a 24 fps repaint never re-rolls them */
const SKY = Array.from({ length: 30 }, (_, i) => {
  const r = (n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
  return { left: `${(r(1) * 100).toFixed(2)}%`, top: `${(r(2) * 58).toFixed(2)}%`, delay: `${(r(3) * 6).toFixed(2)}s`, size: `${(1 + r(4) * 2).toFixed(2)}px` };
});
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ramp = (a: number, b: number, t: number) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };

export default function Intro({ engine, worldRef, onDone }: { engine: EngineState; worldRef: MutableRefObject<World | null>; onDone: () => void }) {
  const { tr, prefs, setPrefs } = useApp();
  const [t, setT] = useState(0);
  const [fast, setFast] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  // "Skip" is offered after the first two seconds, no matter how long the 3D engine takes to wake
  const [canSkip, setCanSkip] = useState(false);
  useEffect(() => { const t = setTimeout(() => setCanSkip(true), 2000); return () => clearTimeout(t); }, []);
  const audio = useRef<ArcticAudio | null>(null);
  const live = useRef({ engine, fast, motion: prefs.motion, done: onDone });
  useEffect(() => { live.current = { engine, fast, motion: prefs.motion, done: onDone }; });

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("gr_prefs") ?? "{}");
      audio.current = createArcticAudio(saved.sound === false);
    } catch { /* audio is optional */ }
    return () => audio.current?.stop();
  }, []);

  useEffect(() => { audio.current?.setMuted(!prefs.sound); }, [prefs.sound]);

  useEffect(() => {
    let raf = 0, clock = 0, wall = 0, speed = 1, last = performance.now(), started = false;
    let paint = 0, blocked = false;
    const mounted = last;
    const cues: [number, "star" | "flash" | "names" | "reveal"][] = [[5.2, "star"], [13, "flash"], [16.6, "names"], [19.6, "reveal"]];
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const s = live.current;
      // wait briefly for the 3D engine, but never hold the site hostage
      if (!started && (s.engine !== "loading" || now - mounted > 4500)) {
        started = true;
        if (!s.motion) clock = 18.5; // reduced motion: show the finished identity only
      }
      if (started) {
        wall += dt;
        speed += ((s.fast ? 7 : 1) - speed) * Math.min(1, dt * 2.2); // smooth fast-forward
        const before = clock;
        clock += dt * speed;
        for (const [at, name] of cues) if (before < at && clock >= at) audio.current?.cue(name);
        // the scene follows every frame; React only repaints ~24 times a second,
        // which is what kept the whole intro from stuttering on a phone
        worldRef.current?.setIntroTime(clock);
        if (now - paint > 40) { paint = now; setT(clock); }
        const b = !!audio.current?.blocked();
        if (b !== blocked) { blocked = b; setSoundBlocked(b); }
        if (clock >= DURATION || wall > 40) return s.done();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [worldRef]);

  const flash = Math.max(0, 1 - Math.abs(t - 13.1) / (t < 13.1 ? 0.3 : 1.1));
  const dim = ramp(12.2, 12.95, t) * (1 - ramp(13, 13.08, t));
  const impact = t >= 13 ? Math.exp(-(t - 13) * 3.4) : 0;
  const shake = prefs.motion ? impact * 14 : 0;
  const shock = ramp(13, 14.5, t);
  const assemble = ramp(13.1, 14.4, t);
  const settle = 1 - Math.exp(-Math.max(0, t - 13.1) * 5) * Math.cos(Math.max(0, t - 13.1) * 11);
  const reveal = ramp(19.3, 20.6, t);
  const out = ramp(23.6, DURATION, t);
  const word = ramp(15, 16.4, t);
  // a straight light sweep reveals the names without drawing a ring around the star
  const trace = ramp(16.6, 18.9, t);
  const namesGlow = ramp(18.6, 19.2, t) * (1 - ramp(19.2, 20.4, t));
  const cssStar = engine === "css" || engine === "loading";
  const motto = "أشخاص اختاروا أن يكونوا عظماء".split(" ");

  return (
    <div
      className="intro"
      style={{ opacity: 1 - out, transform: `scale(${1 + out * 0.06})`, filter: out > 0 ? `blur(${out * 8}px)` : undefined }}
      role="dialog"
      aria-label="THE GREATNESS AWAKENING"
    >
      <div className="intro-sky" aria-hidden="true">
        {SKY.map((s, i) => <i key={i} style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay }} />)}
      </div>
      <span className="intro-vignette" aria-hidden="true" />
      {cssStar && t < 13.3 && (
        <div className="intro-center" style={{ opacity: ramp(5, 6.5, t) * (1 - ramp(12.2, 13.3, t)) }}>
          <div
            className="star3d"
            style={{
              transform: `translateY(${(1 - ramp(5, 11, t)) * 5}vh) translateZ(${(ramp(5, 12, t) - 1) * 900}px) rotateY(${(1 - ramp(5, 12, t)) * -140}deg)`,
              filter: `blur(${ramp(11.4, 13.3, t) * 5}px)`,
            }}
          >
            {[5, 4, 3, 2, 1, 0].map((i) => <img key={i} src="/brand/star.webp" alt="" style={{ transform: `translateZ(${-i * 5}px)`, opacity: i ? 0.36 - i * 0.06 : 1 }} />)}
          </div>
        </div>
      )}
      {/* the sea under the light: the star's own reflection, its beam, and slow water */}
      <div className="intro-sea" aria-hidden="true">
        <span className="sea-beam" style={{ opacity: 0.12 + 0.42 * ramp(5, 9.5, t) }} />
        <span className="sea-glow" style={{ opacity: 0.15 + 0.5 * ramp(5, 9, t) }} />
        <span
          className="sea-mirror"
          style={{
            opacity: 0.66 * ramp(5.4, 8.6, t) * (1 - 0.5 * reveal),
            transform: `translateX(-50%) scale(${0.88 + 0.12 * ramp(5, 13, t)})`,
          }}
        >
          <img src="/brand/star.webp" alt="" />
        </span>
        <span className="sea-ripples">
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} style={{ top: `${14 + i * 15}%`, animationDelay: `${i * 0.9}s` }} />
          ))}
        </span>
        <span className="sea-horizon" />
      </div>
      {t > 13 && (
        <div
          className="intro-center intro-assemble"
          style={{
            transform: `translate(${Math.sin(t * 90) * shake}px, ${Math.cos(t * 77) * shake}px) translateY(${reveal * -11}vh) scale(${(1.22 - settle * 0.22) * (1 - reveal * 0.22 + out * 0.08)})`,
          }}
        >
          <Logo
            className="intro-logo"
            sheen
            layers={{
              bg: { opacity: ramp(13.4, 15.4, t), transform: `scale(${1.25 - ramp(13.1, 16, t) * 0.25})` },
              star: {
                opacity: assemble,
                transform: `scale(${1.3 - assemble * 0.3}) rotate(${(1 - assemble) * -24}deg)`,
                filter: `brightness(${1 + impact * 2.4}) drop-shadow(0 0 ${8 + impact * 40}px rgba(120,220,255,${0.35 + impact * 0.6}))`,
              },
              word: {
                opacity: word,
                transform: `perspective(600px) translateZ(${(1 - word) * 260}px) rotateX(${(1 - word) * 28}deg)`,
                filter: `blur(${(1 - word) * 12}px) brightness(${1 + (1 - word) * 1.8})`,
              },
              names: {
                opacity: trace > 0 ? 1 : 0,
                clipPath: trace < 1 ? `inset(0 ${100 - trace * 100}% 0 0)` : undefined,
                transform: `translateX(${(1 - trace) * -18}px) scale(${0.96 + trace * 0.04})`,
                filter: `drop-shadow(0 0 ${4 + namesGlow * 14}px rgba(112,232,255,${0.25 + namesGlow * 0.6})) brightness(${1 + namesGlow * 0.6})`,
              },
            }}
          />
        </div>
      )}
      {prefs.motion && t > 13 && shock < 1 && (
        <div className="intro-center" aria-hidden="true">
          <div className="intro-shock" style={{ transform: `scale(${0.2 + (1 - Math.pow(1 - shock, 3)) * 2.6})`, opacity: Math.pow(1 - shock, 1.6) }} />
        </div>
      )}
      {t > 13.5 && <Snow count={24} />}
      <div className="intro-text">
        <p className="intro-motto" dir="rtl">
          {motto.map((w, i) => {
            const k = ramp(19.4 + i * 0.16, 20.3 + i * 0.16, t);
            return (
              <span key={i} className="intro-word" style={{ opacity: k, transform: `translateY(${(1 - k) * 22}px) scale(${1.08 - k * 0.08})`, filter: `blur(${(1 - k) * 8}px)` }}>
                {w}
              </span>
            );
          })}
        </p>
        <p className="intro-edition chrome-text" dir="ltr" style={{ opacity: ramp(21, 22.2, t), letterSpacing: `${0.6 - ramp(21, 23.2, t) * 0.42}em`, filter: `blur(${(1 - ramp(21, 22.4, t)) * 6}px)` }}>GREATNESS — WINTER EDITION</p>
      </div>
      <div className="intro-dim" style={{ opacity: dim * (prefs.motion ? 0.7 : 0) }} />
      <div className="intro-flash" style={{ opacity: flash * (prefs.motion ? 0.95 : 0) }} />
      <div className="intro-controls">
        <button
          className="lg lg-round"
          onClick={() => { audio.current?.unlock(); setPrefs({ sound: soundBlocked ? true : !prefs.sound }); }}
          aria-label={prefs.sound ? tr("كتم الصوت", "Mute") : tr("تشغيل الصوت", "Unmute")}
          title={soundBlocked ? tr("المس لتشغيل الصوت", "Tap for sound") : undefined}
        >
          {prefs.sound && !soundBlocked ? <Volume2 /> : <VolumeX />}
        </button>
        {soundBlocked && prefs.sound && <span className="muted text-xs">{tr("المس لتشغيل الصوت", "Tap for sound")}</span>}
        <span className="flex-1" />
        {canSkip && (
          <button className="lg fade-in" onClick={() => setFast(true)} disabled={fast}>
            {tr("تخطّي", "Skip")} <FastForward />
          </button>
        )}
      </div>
      <div className="intro-progress" style={{ width: `${(t / DURATION) * 100}%` }} />
    </div>
  );
}
