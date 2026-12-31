"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { NEW_YEAR_CELEBRATION_MS } from "@/lib/newYear";
import { createNewYearAudio, type NewYearAudioController } from "./audio";

type FireworksProps = {
  motion: boolean;
  sound: boolean;
  tr: (ar: string, en: string) => string;
  onSoundChange: (sound: boolean) => void;
};

type Particle = {
  x: number; y: number; px: number; py: number;
  vx: number; vy: number; life: number; ttl: number;
  color: string; size: number; gravity: number;
};

type Rocket = {
  x: number; y: number; px: number; py: number;
  vx: number; vy: number; targetY: number; color: string;
};

type Star = { x: number; y: number; size: number; alpha: number; color: string };

const COLORS = ["#fff7d6", "#ffd76a", "#70e8ff", "#a78bfa", "#ffffff"];
const random = (min: number, max: number) => min + Math.random() * (max - min);

/** A small, self-contained canvas and sound effect: no per-frame React renders or audio assets. */
export default function Fireworks({ motion, sound, tr, onSoundChange }: FireworksProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<NewYearAudioController | null>(null);
  const soundRef = useRef(sound);
  const [soundBlocked, setSoundBlocked] = useState(false);

  useEffect(() => {
    const audio = createNewYearAudio(!soundRef.current, setSoundBlocked);
    audioRef.current = audio;
    void audio.unlock();
    audio.celebrate();
    audio.burst();
    return () => {
      audio.stop();
      if (audioRef.current === audio) audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    soundRef.current = sound;
    audioRef.current?.setMuted(!sound);
  }, [sound]);

  const toggleSound = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const blocked = audio.blocked();
    setSoundBlocked(blocked);
    if (sound && !blocked) {
      onSoundChange(false);
      audio.setMuted(true);
      return;
    }
    onSoundChange(true);
    audio.setMuted(false);
    audio.celebrate();
    void audio.unlock().then(() => setSoundBlocked(audio.blocked()));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let started = 0;
    let nextLaunch = 0;
    let stars: Star[] = [];
    const particles: Particle[] = [];
    const rockets: Rocket[] = [];
    const reduced = !motion || Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      stars = Array.from({ length: 80 }, (_, i) => ({
        x: random(0, width), y: random(0, height), size: random(.6, 2.1),
        alpha: random(.18, .65), color: i % 4 === 0 ? "#ffd76a" : "#b9f3ff",
      }));
      particles.length = 0;
      rockets.length = 0;
    };

    const paintStars = () => {
      ctx.globalCompositeOperation = "source-over";
      for (const star of stars) {
        ctx.globalAlpha = star.alpha;
        ctx.fillStyle = star.color;
        ctx.fillRect(star.x, star.y, star.size, star.size);
      }
      ctx.globalAlpha = 1;
    };

    const staticBurst = (x: number, y: number, color: string) => {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = .48;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 28; i += 1) {
        const angle = (i / 28) * Math.PI * 2;
        const inner = 5 + (i % 3) * 3;
        const outer = 24 + (i % 5) * 5;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
        ctx.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawStatic = () => {
      ctx.clearRect(0, 0, width, height);
      paintStars();
      staticBurst(width * .2, height * .23, "#70e8ff");
      staticBurst(width * .8, height * .2, "#ffd76a");
      staticBurst(width * .5, height * .34, "#a78bfa");
    };

    const burst = (x: number, y: number, count = 68) => {
      audioRef.current?.burst();
      for (let i = 0; i < count; i += 1) {
        const angle = random(0, Math.PI * 2);
        const speed = random(65, 230);
        const offset = random(8, 42);
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed;
        const x0 = x + Math.cos(angle) * offset;
        const y0 = y + Math.sin(angle) * offset;
        const ttl = random(1, 1.8);
        particles.push({
          x: x0, y: y0, px: x0 - vx * .025, py: y0 - vy * .025,
          vx, vy,
          life: ttl, ttl,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          size: random(1.1, 3), gravity: random(35, 85),
        });
      }
      if (particles.length > 520) particles.splice(0, particles.length - 520);
    };

    const launch = () => {
      if (rockets.length > 6 || width <= 0 || height <= 0) return;
      const x = random(width * .12, width * .88);
      rockets.push({
        x, y: height + 8, px: x, py: height + 8,
        vx: random(-25, 25), vy: -random(height * .42, height * .62),
        targetY: random(height * .16, height * .48),
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      });
      audioRef.current?.launch();
    };

    resize();
    if (reduced) {
      drawStatic();
      return;
    }

    const tick = (now: number) => {
      const dt = Math.min(.06, Math.max(0, (now - last) / 1000));
      last = now;
      const elapsed = now - started;
      ctx.clearRect(0, 0, width, height);
      paintStars();
      ctx.globalCompositeOperation = "lighter";

      if (elapsed >= nextLaunch && elapsed < 9000) {
        launch();
        nextLaunch = elapsed + random(420, 720);
      }

      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const rocket = rockets[i];
        rocket.px = rocket.x;
        rocket.py = rocket.y;
        rocket.vy += 55 * dt;
        rocket.x += rocket.vx * dt;
        rocket.y += rocket.vy * dt;
        if (rocket.y <= rocket.targetY) {
          burst(rocket.x, rocket.targetY, 56);
          rockets.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = .85;
        ctx.strokeStyle = rocket.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rocket.px, rocket.py);
        ctx.lineTo(rocket.x, rocket.y);
        ctx.stroke();
      }

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const particle = particles[i];
        particle.life -= dt;
        if (particle.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        particle.px = particle.x;
        particle.py = particle.y;
        const drag = Math.pow(.985, dt * 60);
        particle.vx *= drag;
        particle.vy = particle.vy * drag + particle.gravity * dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        ctx.globalAlpha = Math.max(0, particle.life / particle.ttl);
        ctx.strokeStyle = particle.color;
        ctx.fillStyle = particle.color;
        ctx.lineWidth = particle.size;
        ctx.beginPath();
        ctx.moveTo(particle.px, particle.py);
        ctx.lineTo(particle.x, particle.y);
        ctx.stroke();
        ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      if (elapsed < NEW_YEAR_CELEBRATION_MS) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, width, height);
    };

    const onResize = () => {
      resize();
      if (reduced) drawStatic();
    };
    addEventListener("resize", onResize);
    last = performance.now();
    started = last;
    nextLaunch = 250;
    // Seed several bursts so the first visible frame already reads as fireworks, not a lone dot.
    burst(width * .2, height * .23, 42);
    burst(width * .8, height * .2, 42);
    burst(width * .5, height * .34, 48);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", onResize);
    };
  }, [motion]);

  const soundLabel = sound && !soundBlocked
    ? tr("كتم صوت الاحتفال", "Mute celebration sound")
    : tr("تشغيل صوت المفرقعات", "Enable fireworks sound");

  return (
    <>
      <canvas ref={canvasRef} className="new-year-fireworks" aria-hidden="true" />
      <button
        type="button"
        className="new-year-sound-control"
        onClick={toggleSound}
        aria-label={soundLabel}
        title={soundLabel}
        aria-pressed={sound && !soundBlocked}
      >
        {sound && !soundBlocked ? <Volume2 size={19} /> : <VolumeX size={19} />}
      </button>
    </>
  );
}
