/* eslint-disable @next/next/no-img-element */
"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerUpLeft, Pencil, X } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { SPEAK_EVERY, mascotLine, writeEscaped } from "@/lib/mascot";
import { stageFor, type Stage } from "@/lib/streak";

type Props = {
  /** pair key or channel id — the mascot always belongs to one chat */
  id: string;
  kind: "pair" | "channel";
  /** who it is shared with: the partner nick, or the channel title */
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

  const label = name?.trim() || (lang === "ar" ? stage.ar : stage.en);
  const line = useMemo(() => mascotLine(stage, turn, title, lang === "ar"), [stage, turn, title, lang]);
  const escapeId = `${kind}:${id}`;

  /* --------------------------------------------------------------- *
   * Where it lives
   * Inside a chat it is pinned to the upper corner and only bobs there,
   * always in motion. Dragging it outside the chat makes it escape.
   * --------------------------------------------------------------- */
  const goHome = useCallback(() => {
    writeEscaped(null);
    setOpen(false);
    router.push(href);
    toast(tr("رجّعته لشاته ✓", "Taken back to its chat ✓"));
  }, [href, router, toast, tr]);

  const escape = useCallback(() => {
    setOpen(false);
    writeEscaped(escapeId);
    toast(tr(`${label} هرب من الشات… لاقيه في الصفحات`, `${label} ran away… find it across the pages`));
  }, [escapeId, label, toast, tr]);

  const home = useRef(goHome);
  const runAway = useRef(escape);
  home.current = goHome;
  runAway.current = escape;

  // the bubble changes on a slow, readable rhythm
  useEffect(() => {
    const t = setInterval(() => { setTurn((n) => n + 1); setTalking(true); }, SPEAK_EVERY);
    const hide = setTimeout(() => setTalking(false), 7000);
    return () => { clearInterval(t); clearTimeout(hide); };
  }, [turn]);

  /* ---------------- motion: anchored, but never still ---------------- */
  useEffect(() => {
    const el = body.current;
    const box = layer.current;
    if (!el || !box) return;
    const state = { x: 0, y: 0, vx: 0, vy: 0, size: 120, ready: false, drag: false, ox: 0, oy: 0, moved: 0, downAt: 0, downX: 0, downY: 0, samples: [] as { x: number; y: number; t: number }[] };
    const pointer = { x: -9999, y: -9999, active: false };
    let raf = 0;
    const t0 = performance.now();

    const bounds = () => {
      const r = box.getBoundingClientRect();
      return { w: r.width || innerWidth, h: r.height || innerHeight };
    };
    const place = () => {
      const b = bounds();
      // the official artwork has wide transparent margins, so the box is generous and the
      // picture itself is scaled up inside it: the flame reads clearly bigger on a phone
      state.size = loose ? clamp(Math.min(b.w, b.h) * 0.32, 120, 180) : clamp(Math.min(b.w, b.h) * 0.46, 126, 186);
      el.style.width = `${state.size}px`;
      el.style.height = `${state.size}px`;
      if (!state.ready) {
        state.x = loose ? b.w * 0.72 : Math.min(b.w * 0.24, 140);
        state.y = loose ? b.h * 0.6 : Math.min(b.h * 0.22, 165);
        state.ready = true;
      }
      state.x = clamp(state.x, state.size / 2, b.w - state.size / 2);
      state.y = clamp(state.y, state.size / 2, b.h - state.size / 2);
    };

    const tick = (t: number) => {
      const time = (t - t0) / 1000;
      const b = bounds();
      const r = state.size / 2;
      if (!state.drag) {
        // A live anchor: it stays in its corner but keeps orbiting, breathing and turning.
        const orbit = loose ? Math.min(b.w, b.h) * 0.2 : clamp(Math.min(b.w, b.h) * 0.07, 9, 22);
        const fast = loose ? 0.16 : 0.9;
        const ax = (loose ? b.w * 0.3 : Math.min(b.w * 0.24, 140)) + Math.sin(time * fast * 1.3) * orbit;
        const ay = (loose ? b.h * 0.4 : Math.min(b.h * 0.22, 165)) + Math.cos(time * fast) * orbit * 0.9;
        state.vx += (ax - state.x) * 0.02;
        state.vy += (ay - state.y) * 0.02;
        if (pointer.active) {
          const dx = state.x - pointer.x;
          const dy = state.y - pointer.y;
          const d = Math.hypot(dx, dy) || 1;
          const R = 130;
          if (d < R) { const f = (1 - d / R) * 2.4; state.vx += (dx / d) * f; state.vy += (dy / d) * f; }
        }
        state.vx *= 0.86;
        state.vy *= 0.86;
        state.x += state.vx;
        state.y += state.vy;
      }
      if (state.x < r) { state.x = r; state.vx = Math.abs(state.vx) * 0.5; }
      if (state.x > b.w - r) { state.x = b.w - r; state.vx = -Math.abs(state.vx) * 0.5; }
      if (state.y < r) { state.y = r; state.vy = Math.abs(state.vy) * 0.5; }
      if (state.y > b.h - r) { state.y = b.h - r; state.vy = -Math.abs(state.vy) * 0.5; }
      const tilt = Math.sin(time * (loose ? 0.9 : 1.6)) * (loose ? 7 : 5);
      const breathe = 1 + Math.sin(time * (loose ? 1.1 : 2.1)) * 0.035;
      el.style.transform = `translate3d(${state.x - r}px, ${state.y - r}px, 0) rotate(${tilt.toFixed(2)}deg) scale(${breathe.toFixed(3)})`;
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
      const r0 = node.getBoundingClientRect();
      state.ox = e.clientX - r0.left - r0.width / 2;
      state.oy = e.clientY - r0.top - r0.height / 2;
      state.samples = [];
      state.vx = state.vy = 0;
      node.setPointerCapture(e.pointerId);
      node.classList.add("dragging");
      e.stopPropagation();
    };
    const onMove = (e: PointerEvent) => {
      if (!state.drag) return;
      const rect = box.getBoundingClientRect();
      state.x = e.clientX - rect.left - state.ox;
      state.y = e.clientY - rect.top - state.oy;
      state.moved = Math.max(state.moved, Math.hypot(e.clientX - state.downX, e.clientY - state.downY));
      state.samples.push({ x: state.x, y: state.y, t: performance.now() });
      if (state.samples.length > 6) state.samples.shift();
    };
    const onUp = (e: PointerEvent) => {
      if (!state.drag) return;
      state.drag = false;
      body.current?.classList.remove("dragging");
      const now = performance.now();
      const recent = state.samples.filter((s) => now - s.t < 140);
      if (recent.length >= 2) {
        const a = recent[0], z = recent[recent.length - 1];
        const dt = Math.max(1, z.t - a.t) / 16.67;
        state.vx = clamp((z.x - a.x) / dt, -20, 20);
        state.vy = clamp((z.y - a.y) / dt, -20, 20);
      }
      // a tap (not a drag) opens its card
      if (state.moved < 8 && now - state.downAt < 520) setOpen((o) => !o);
      else {
        // dragging it out of the chat is the way to shoo it away
        const rect = box.getBoundingClientRect();
        const outside = e.clientX < rect.left - 6 || e.clientX > rect.right + 6 || e.clientY < rect.top - 6 || e.clientY > rect.bottom + 6;
        if (!loose && outside) runAway.current();
      }
      e.stopPropagation();
    };

    place();
    addEventListener("resize", place);
    box.addEventListener("pointermove", onPointer, { passive: true });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", place);
      box.removeEventListener("pointermove", onPointer);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, [loose]);

  const save = async () => {
    const clean = draft.trim().slice(0, 24);
    if (!clean || !member || !onRename) return;
    try {
      await onRename(clean);
      setEditing(false);
      toast(tr(`صار اسمه ${clean}`, `Named it ${clean}`));
    } catch { toast(tr("تعذّر حفظ الاسم.", "Could not save the name.")); }
  };

  const toggle = () => setOpen((o) => !o);

  return (
    <div className={`mascot-layer ${loose ? "loose" : ""}`} ref={layer}>
      <div
        className="mascot"
        ref={body}
        role="button"
        tabIndex={0}
        aria-label={label}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggle(); }}
      >
        <span className={`mascot-glow stage-${stage.id}`} />
        <img src={stage.img} alt={label} draggable={false} />
        {talking && !open && (
          <span className="mascot-bubble" style={{ borderColor: stage.glow }}>{line}</span>
        )}
      </div>

      {open && (
        <div className="mascot-modal-back" onClick={() => setOpen(false)}>
          <div className="glass mascot-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="mascot-x" onClick={() => setOpen(false)} aria-label={tr("إغلاق", "Close")}><X size={16} /></button>
            <img className="mascot-modal-art" src={stage.img} alt="" />
            <h3 className="text-xl font-black" style={{ color: stage.glow }}>{label}</h3>
            <p className="muted text-sm">
              {tr(`${lang === "ar" ? stage.ar : stage.en} · ${days} يوم`, `${stage.en} · ${days} days`)}
            </p>
            <div className="mascot-stats">
              <div><b className="chrome-text">{days}</b><span>{tr("يوم ستريك", "day streak")}</span></div>
              <div><b className="chrome-text">{title}</b><span>{kind === "channel" ? tr("القناة", "channel") : tr("شريك الستريك", "streak partner")}</span></div>
            </div>
            {editing ? (
              <div className="mt-3 flex gap-2">
                <input className="field" maxLength={24} value={draft} autoFocus placeholder={tr("اسمه…", "Its name…")} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
                <button type="button" className="lg lg-primary lg-sm" onClick={save} disabled={!draft.trim() || !member || !onRename}>{tr("حفظ", "Save")}</button>
              </div>
            ) : (
              <button type="button" className="lg lg-sm mt-3" onClick={() => { setDraft(name ?? ""); setEditing(true); }} disabled={!member || !onRename}>
                <Pencil /> {name ? tr("غيّر الاسم", "Rename") : tr("سمّه", "Name it")}
              </button>
            )}
            <p className="muted mt-2 text-xs">{tr("الاسم يُحفظ للجميع ويشوفه كل من في هذا الشات.", "The name is saved for everyone in this chat.")}</p>
            {loose ? (
              <button type="button" className="lg lg-primary mt-3 w-full" onClick={goHome}><CornerUpLeft /> {tr("رجّعه لشاته", "Take it home")}</button>
            ) : (
              <p className="muted mt-2 text-[.68rem]">{tr("اسحبه برّا الشات وهو يهرب لحاله.", "Drag it out of the chat and it slips away.")}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
