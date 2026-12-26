/* eslint-disable @next/next/no-img-element */
"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, X } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { SPEAK_EVERY, mascotLine, writeEscaped } from "@/lib/mascot";
import { stageFor, type Stage } from "@/lib/streak";

type Props = {
  /** pair key or channel id — the mascot always belongs to one chat */
  id: string;
  kind: "pair" | "channel";
  /** who it is shared with: the partner nick, or the channel name */
  title: string;
  days: number;
  name?: string;
  /** where it belongs (its own chat) */
  href: string;
  onRename?: (name: string) => Promise<unknown> | void;
  /** escaped mascots roam the whole site and only go home through their own chat */
  loose?: boolean;
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export default function StreakMascot({ id, kind, title, days, name, href, onRename, loose = false }: Props) {
  const { tr, lang, member, toast } = useApp();
  const router = useRouter();
  const stage: Stage = stageFor(days);
  const layer = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name ?? "");
  const [turn, setTurn] = useState(0);
  const [talking, setTalking] = useState(true);
  const [alive, setAlive] = useState(true);

  const label = name?.trim() || (lang === "ar" ? stage.ar : stage.en);
  const line = useMemo(() => mascotLine(stage, turn, title, lang === "ar"), [stage, turn, title, lang]);
  const escapeId = `${kind}:${id}`;

  const goHome = useCallback(() => {
    writeEscaped(null);
    setAlive(false);
    router.push(href);
    toast(tr("رجّعته لشاته", "Taken back to its chat"));
  }, [href, router, toast, tr]);

  // the bubble changes on a slow, readable rhythm
  useEffect(() => {
    const t = setInterval(() => { setTurn((n) => n + 1); setTalking(true); }, SPEAK_EVERY);
    const hide = setTimeout(() => setTalking(false), 7000);
    return () => { clearInterval(t); clearTimeout(hide); };
  }, [turn]);

  /* ---------------- floating physics: always in motion, dodges the cursor, drag & throw ---------------- */
  useEffect(() => {
    if (!alive) return;
    const el = body.current;
    const box = layer.current;
    if (!el || !box) return;
    const state = { x: 0, y: 0, vx: 0, vy: 0, size: loose ? 108 : 132, ready: false, drag: false, ox: 0, oy: 0, moved: 0, downAt: 0, downX: 0, downY: 0, samples: [] as { x: number; y: number; t: number }[] };
    const pointer = { x: -9999, y: -9999, active: false };
    let raf = 0;
    const t0 = performance.now();

    const bounds = () => {
      const r = box.getBoundingClientRect();
      return { w: r.width || innerWidth, h: r.height || innerHeight };
    };
    const place = () => {
      const b = bounds();
      state.size = loose ? clamp(Math.min(b.w, b.h) * 0.2, 84, 132) : clamp(Math.min(b.w, b.h) * 0.3, 90, 138);
      el.style.width = `${state.size}px`;
      el.style.height = `${state.size}px`;
      if (!state.ready) {
        state.x = loose ? b.w * 0.74 : b.w * 0.2;
        state.y = loose ? b.h * 0.62 : b.h * 0.32;
        state.vx = 0.35;
        state.vy = 0.22;
        state.ready = true;
      }
      state.x = clamp(state.x, state.size / 2, b.w - state.size / 2);
      state.y = clamp(state.y, state.size / 2, b.h - state.size / 2);
    };

    const tick = (t: number) => {
      const time = (t - t0) / 1000;
      const b = bounds();
      if (!state.drag) {
        // A slow orbit around its own anchor plus a constant breathing wander: the mascot is never
        // a static sticker, even when nobody touches it.
        const orbit = Math.min(b.w, b.h) * (loose ? 0.16 : 0.09);
        const ax = loose
          ? b.w * (0.3 + 0.4 * (0.5 + 0.5 * Math.sin(time * 0.21))) + Math.sin(time * 0.63) * orbit * 0.5
          : b.w * 0.26 + Math.sin(time * 0.5) * orbit;
        const ay = loose
          ? b.h * (0.32 + 0.36 * (0.5 + 0.5 * Math.cos(time * 0.27))) + Math.cos(time * 0.71) * orbit * 0.5
          : b.h * 0.36 + Math.cos(time * 0.42) * orbit;
        state.vx += (ax - state.x) * 0.0038 + Math.sin(time * 0.9) * 0.022;
        state.vy += (ay - state.y) * 0.0038 + Math.cos(time * 0.74) * 0.022;
        if (pointer.active) {
          const dx = state.x - pointer.x;
          const dy = state.y - pointer.y;
          const d = Math.hypot(dx, dy) || 1;
          const R = 150;
          if (d < R) { const f = (1 - d / R) * 1.7; state.vx += (dx / d) * f; state.vy += (dy / d) * f; }
        }
        state.vx *= 0.94;
        state.vy *= 0.94;
        state.x += state.vx;
        state.y += state.vy;
      }
      const r = state.size / 2;
      if (state.x < r) { state.x = r; state.vx = Math.abs(state.vx) * 0.55 + 0.1; }
      if (state.x > b.w - r) { state.x = b.w - r; state.vx = -Math.abs(state.vx) * 0.55 - 0.1; }
      if (state.y < r) { state.y = r; state.vy = Math.abs(state.vy) * 0.55 + 0.1; }
      if (state.y > b.h - r) { state.y = b.h - r; state.vy = -Math.abs(state.vy) * 0.55 - 0.1; }
      el.style.transform = `translate3d(${state.x - r}px, ${state.y - r}px, 0)`;
      raf = requestAnimationFrame(tick);
    };

    const onPointer = (e: PointerEvent) => {
      const r = box.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
      pointer.active = true;
    };
    const onDown = (e: PointerEvent) => {
      const node = body.current;
      if (!node) return;
      state.drag = true;
      state.moved = 0;
      state.downAt = performance.now();
      state.downX = e.clientX;
      state.downY = e.clientY;
      const box0 = box.getBoundingClientRect();
      const r0 = node.getBoundingClientRect();
      state.ox = e.clientX - r0.left - state.size / 2;
      state.oy = e.clientY - r0.top - state.size / 2;
      void box0;
      state.samples = [];
      state.vx = state.vy = 0;
      node.setPointerCapture(e.pointerId);
      node.classList.add("dragging");
      e.stopPropagation();
    };
    const onMove = (e: PointerEvent) => {
      if (!state.drag) return;
      const r = box.getBoundingClientRect();
      state.x = e.clientX - r.left - state.ox;
      state.y = e.clientY - r.top - state.oy;
      state.moved = Math.max(state.moved, Math.hypot(e.clientX - state.downX, e.clientY - state.downY));
      state.samples.push({ x: state.x, y: state.y, t: performance.now() });
      if (state.samples.length > 6) state.samples.shift();
    };
    const onUp = (e: PointerEvent) => {
      if (!state.drag) return;
      state.drag = false;
      body.current?.classList.remove("dragging");
      const now = performance.now();
      const recent = state.samples.filter((s) => now - s.t < 120);
      if (recent.length >= 2) {
        const a = recent[0], z = recent[recent.length - 1];
        const dt = Math.max(1, z.t - a.t) / 16.67;
        state.vx = clamp((z.x - a.x) / dt, -26, 26);
        state.vy = clamp((z.y - a.y) / dt, -26, 26);
      }
      // a tap (not a drag) is the interaction
      if (state.moved < 8 && now - state.downAt < 500) {
        if (loose) goHome();
        else setOpen((o) => !o);
      }
      e.stopPropagation();
    };

    place();
    addEventListener("resize", place);
    addEventListener("pointermove", onPointer, { passive: true });
    box.addEventListener("pointermove", onPointer, { passive: true });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", place);
      removeEventListener("pointermove", onPointer);
      box.removeEventListener("pointermove", onPointer);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, [alive, loose, goHome]);

  const dismiss = () => {
    setOpen(false);
    setAlive(false);
    writeEscaped(escapeId);
    toast(tr(`${label} هرب… دوّر عليه في الصفحات`, `${label} ran away… find it across the pages`));
  };

  const save = async () => {
    const clean = draft.trim().slice(0, 24);
    if (!clean || !member || !onRename) return;
    try {
      await onRename(clean);
      setEditing(false);
      toast(tr(`صار اسمه ${clean}`, `Named it ${clean}`));
    } catch { toast(tr("تعذّر حفظ الاسم.", "Could not save the name.")); }
  };

  return (
    <div className={`mascot-layer ${loose ? "loose" : ""}`} ref={layer}>
      <div className="mascot" ref={body} role="button" tabIndex={0} aria-label={label}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { if (loose) goHome(); else setOpen((o) => !o); } }}>
        <span className={`mascot-glow stage-${stage.id}`} />
        <img src={stage.img} alt={label} draggable={false} />
        {talking && !open && (
          <span className="mascot-bubble" style={{ borderColor: stage.glow }}>
            {loose ? tr(`${label}: خدني لشاتي`, `${label}: take me to my chat`) : line}
          </span>
        )}
      </div>

      {open && (
        <div className="mascot-modal-back" onClick={() => setOpen(false)}>
          <div className="glass mascot-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button className="mascot-x" onClick={() => setOpen(false)} aria-label={tr("إغلاق", "Close")}><X size={16} /></button>
            <img className="mascot-modal-art" src={stage.img} alt="" />
            <h3 className="text-xl font-black" style={{ color: stage.glow }}>{label}</h3>
            <p className="muted text-sm">{lang === "ar" ? stage.ar : stage.en} · {tr("من", "from")} {stage.days} {tr("يوم", "days")}</p>
            <div className="mascot-stats">
              <div><b className="chrome-text">{days}</b><span>{tr("يوم ستريك", "day streak")}</span></div>
              <div><b className="chrome-text">{title}</b><span>{kind === "channel" ? tr("القناة", "channel") : tr("شريك الستريك", "streak partner")}</span></div>
            </div>
            {editing ? (
              <div className="mt-3 flex gap-2">
                <input className="field" maxLength={24} value={draft} autoFocus placeholder={tr("اسمه…", "Its name…")} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
                <button className="lg lg-primary lg-sm" onClick={save} disabled={!draft.trim() || !member || !onRename}>{tr("حفظ", "Save")}</button>
              </div>
            ) : (
              <button className="lg lg-sm mt-3" onClick={() => { setDraft(name ?? ""); setEditing(true); }} disabled={!member || !onRename}>
                <Pencil /> {name ? tr("غيّر الاسم", "Rename") : tr("سمّه", "Name it")}
              </button>
            )}
            <p className="muted mt-2 text-xs">{tr("الاسم يُحفظ للجميع ويشوفه كل من في هذا الشات.", "The name is saved for everyone in this chat.")}</p>
            {!loose && <button className="lg lg-sm lg-danger mt-3 w-full" onClick={dismiss}>{tr("اطرده من الشات", "Shoo it away")}</button>}
          </div>
        </div>
      )}
    </div>
  );
}
