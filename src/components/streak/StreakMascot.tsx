/* eslint-disable @next/next/no-img-element */
"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { CornerUpLeft, Info, Pencil, Quote, Send, X } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import {
  ANGER_LINES, SCREAM_LINES, SPEAK_EVERY, TAP_LADDER, TAP_WINDOW, WALL_HIT,
  escapeIdOf, freshQuote, nextMascotLine, writeEscaped,
} from "@/lib/mascot";
import { DAY_OFFSET_MS, liveDays, stageFor, useChannelStreaks, useStreaks, type Stage } from "@/lib/streak";
import { roomKeyOf, useRoomCount } from "@/lib/roomStats";
import StageArt from "./StageArt";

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
  /** the mascot quoting its book into the chat as a real message */
  onPost?: (text: string) => void;
};

const DAY = 86400000;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export default function StreakMascot({ id, kind, title, days, name, href, onRename, loose = false, onPost }: Props) {
  const { tr, lang, member, toast } = useApp();
  const router = useRouter();
  const path = usePathname();
  const stage: Stage = stageFor(days);
  const layer = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const crumbs = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name ?? "");
  const [line, setLine] = useState("");
  const [talking, setTalking] = useState(true);
  const [dizzy, setDizzy] = useState(false);
  // pressed one time too many: it loses it, sprints around and drags every streak for five seconds
  const [mad, setMad] = useState(false);
  const madRef = useRef(false);
  // a reaction line stays on screen instead of being overwritten by the next idle thought
  const holdUntil = useRef(0);
  const taps = useRef<number[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current = []; }, []);
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); }, []);

  /* ---------------- the answers its card has to give ---------------- */
  const { streaks } = useStreaks();
  const { streaks: channelStreaks } = useChannelStreaks();
  const count = useRoomCount(roomKeyOf(kind, id));
  // every live streak of the group, channels and pairs together: its rank and the pack it drags
  const rows = useMemo(() => [
    ...streaks.map((s) => ({ key: `pair:${s.id}`, days: liveDays(s) })),
    ...channelStreaks.map((s) => ({ key: `channel:${s.id}`, days: liveDays(s) })),
  ].filter((r) => r.days > 0).sort((a, b) => b.days - a.days), [streaks, channelStreaks]);
  const rank = useMemo(() => {
    const at = rows.findIndex((r) => r.key === `${kind}:${id}`);
    return at < 0 ? null : { place: at + 1, total: rows.length };
  }, [rows, kind, id]);
  const [left, setLeft] = useState("--:--:--");
  useEffect(() => {
    if (!open) return;
    const tick = () => {
      const now = Date.now();
      const next = (Math.floor((now + DAY_OFFSET_MS) / DAY) + 1) * DAY - DAY_OFFSET_MS;
      const s = Math.max(0, Math.floor((next - now) / 1000));
      setLeft(`${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [open]);

  const label = name?.trim() || (lang === "ar" ? stage.ar : stage.en);
  const ar = lang === "ar";
  const escapeId = escapeIdOf(kind, id);
  const glow = useRef(stage.glow);
  useEffect(() => { glow.current = stage.glow; }, [stage.glow]);
  // set on every page change: the escaped mascot dashes in from the edge of the new page, so moving
  // between pages is something you can actually watch
  const hop = useRef(false);
  useEffect(() => { if (loose) hop.current = true; }, [path, loose]);

  /* --------------------------------------------------------------- *
   * Where it lives
   * Inside a chat it is pinned to the upper corner and only bobs there,
   * always in motion. Dragging it outside the chat makes it escape.
   * --------------------------------------------------------------- */
  /** Say something now, and keep the idle chatter quiet until it has been read. */
  const say = useCallback((text: string, hold = 5600) => {
    setLine(text);
    setTalking(true);
    holdUntil.current = Date.now() + hold;
  }, []);

  /* --------------------------------------------------------------- *
   * How it reacts to being touched
   * A tap is a poke: the first one makes it complain, and the second one
   * inside six seconds makes it lose it — it sprints around and drags every
   * streak with it for five seconds, then it is back to normal. Slamming it
   * into a wall hurts its head instead. A long press opens the card with the
   * chat numbers: messages, time left today, and its place between the streaks.
   * --------------------------------------------------------------- */
  const goMad = useCallback(() => {
    setOpen(false);
    madRef.current = true;
    setMad(true);
    const line = ANGER_LINES[Math.floor(Math.random() * ANGER_LINES.length)];
    say(tr(line.ar, line.en), 5000);
    later(() => { madRef.current = false; setMad(false); taps.current = []; }, 5000);
  }, [later, say, tr]);

  const poke = useCallback(() => {
    const now = Date.now();
    const kept = taps.current.filter((t) => now - t < TAP_WINDOW);
    kept.push(now);
    taps.current = kept;
    // first poke: it complains. Second one inside six seconds: it snaps and runs.
    if (kept.length < 2) { say(tr(TAP_LADDER[0].ar, TAP_LADDER[0].en), 4200); return; }
    if (madRef.current) return;
    goMad();
  }, [goMad, say, tr]);

  const hitWall = useCallback(() => {
    say(tr(WALL_HIT.ar, WALL_HIT.en), 4200);
    setDizzy(true);
    later(() => setDizzy(false), 950);
  }, [later, say, tr]);

  const acts = useRef({ poke, hitWall, open: () => setOpen(true) });
  useEffect(() => { acts.current = { poke, hitWall, open: () => setOpen(true) }; }, [poke, hitWall]);

  const goHome = useCallback(() => {
    writeEscaped(null);
    setOpen(false);
    router.push(href);
    toast(tr("رجّعته لشاته ✓", "Taken back to its chat ✓"));
  }, [href, router, toast, tr]);

  const escape = useCallback(() => {
    setOpen(false);
    writeEscaped(escapeId);
    toast(tr(`${label} هرب وهو يصارخ… شوف أثره وراه في الصفحات`, `${label} ran off screaming… follow its trail across the pages`));
  }, [escapeId, label, toast, tr]);

  const home = useRef(goHome);
  const runAway = useRef(escape);
  useEffect(() => { home.current = goHome; runAway.current = escape; }, [goHome, escape]);

  // The bubble speaks on a slow, readable rhythm. Every line is drawn at random from the group's
  // replies, skipping anything it said recently, and it always opens with its stage line so the
  // first thing you read makes sense. Computed after mount so the server and client never differ.
  useEffect(() => {
    // escaped: it spins hysterically and keeps screaming the two lines
    if (loose) {
      let i = 0;
      setLine(ar ? SCREAM_LINES[0].ar : SCREAM_LINES[0].en);
      setTalking(true);
      const t = setInterval(() => {
        const l = SCREAM_LINES[i % SCREAM_LINES.length];
        i += 1;
        setLine(ar ? l.ar : l.en);
        setTalking(true);
      }, 2800);
      return () => clearInterval(t);
    }
    setLine(nextMascotLine(stage, title, ar, true));
    // a hidden tab keeps its timers, but nobody is reading: pause the chatter until it is back
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer) return;
      timer = setInterval(() => {
        if (Date.now() < holdUntil.current) return;
        setLine(nextMascotLine(stage, title, ar));
        setTalking(true);
      }, SPEAK_EVERY);
    };
    const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
    const onVis = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener("visibilitychange", onVis);
    const hide = setTimeout(() => setTalking(false), 8000);
    return () => { stop(); clearTimeout(hide); document.removeEventListener("visibilitychange", onVis); };
  }, [stage, title, ar, loose]);

  /* ---------------- motion: anchored, but never still ---------------- */
  useEffect(() => {
    const el = body.current;
    const box = layer.current;
    if (!el || !box) return;
    const state = { x: 0, y: 0, vx: 0, vy: 0, size: 120, ready: false, drag: false, ox: 0, oy: 0, moved: 0, downAt: 0, downX: 0, downY: 0, samples: [] as { x: number; y: number; t: number }[] };
    const pointer = { x: -9999, y: -9999, active: false };
    let raf = 0;
    const t0 = performance.now();

    // measured once (and again on resize) instead of once per animation frame: reading layout at
    // 60 fps forced a synchronous reflow on every phone
    const size = { w: innerWidth, h: innerHeight };
    const bounds = () => {
      const r = box.getBoundingClientRect();
      size.w = r.width || innerWidth;
      size.h = r.height || innerHeight;
      return size;
    };

    // Where it parks (upper corner), how much room it has to float, and how far it swings.
    // The margins are kept inside the box on purpose: if the swing were clipped by the edges the
    // mascot would look frozen, which is exactly what used to happen on small chat panels.
    const geom = { baseX: 0, baseY: 0, ampX: 0, ampY: 0, roomX: 0, roomY: 0 };
    const place = () => {
      const b = bounds();
      // the official artwork has wide transparent margins, so the box is generous and the
      // picture itself is scaled up inside it: the flame reads clearly bigger on a phone
      state.size = loose ? clamp(Math.min(b.w, b.h) * 0.32, 120, 180) : clamp(Math.min(b.w, b.h) * 0.46, 126, 186);
      el.style.width = `${state.size}px`;
      el.style.height = `${state.size}px`;
      const r = state.size / 2;
      geom.roomX = Math.max(0, b.w - state.size - 10);
      geom.roomY = Math.max(0, b.h - state.size - 10);
      geom.ampX = loose ? Math.min(geom.roomX * 0.26, 56) : clamp(Math.min(geom.roomX * 0.24, 30), 6, 30);
      geom.ampY = loose ? Math.min(geom.roomY * 0.24, 44) : clamp(Math.min(geom.roomY * 0.22, 20), 5, 20);
      // the picture itself only fills the middle of its square, so the box may hang over the edge
      // a little: no visible pixel is ever cut off.
      const pad = state.size * 0.3;
      if (loose) {
        geom.baseX = pad + geom.roomX * 0.55;
        geom.baseY = pad + geom.roomY * 0.5;
      } else {
        // tucked into the upper corner — offset by the swing itself so the float is never cut
        // off by the panel edge (that clamping is what made it look frozen before)
        geom.baseX = geom.ampX + state.size * 0.36;
        geom.baseY = geom.ampY + state.size * 0.32;
      }
      geom.baseX = clamp(geom.baseX, pad, Math.max(pad, b.w - pad));
      geom.baseY = clamp(geom.baseY, pad, Math.max(pad, b.h - pad));
      if (!state.ready) {
        state.x = geom.baseX;
        state.y = geom.baseY;
        state.ready = true;
      }
      state.x = clamp(state.x, pad, Math.max(pad, b.w - pad));
      state.y = clamp(state.y, pad, Math.max(pad, b.h - pad));
    };

    const tick = (t: number) => {
      const time = (t - t0) / 1000;
      const b = size;
      const r = state.size / 2;
      const madNow = madRef.current;
      const speed = loose ? 1 : madNow ? 4.6 : 1.25;
      const pad0 = state.size * 0.3;

      // it arrives on every new page instead of just being there: edge → its spot, with a wake
      if (loose && hop.current) {
        hop.current = false;
        const fromLeft = Math.random() < 0.5;
        state.x = fromLeft ? pad0 : Math.max(pad0, b.w - pad0);
        state.y = clamp(geom.baseY + (Math.random() - 0.5) * geom.roomY * 0.55, pad0, Math.max(pad0, b.h - pad0));
        state.vx = 0;
        state.vy = 0;
        for (let i = 0; i < 10; i++) {
          crumb(state.x + (Math.random() - 0.5) * 30, state.y + state.size * 0.2 + (Math.random() - 0.5) * 30);
        }
        last = { x: state.x, y: state.y, t, on: true };
      }

      if (!state.drag) {
        // The float itself: two slow waves that never stop, so it is always visibly alive.
        // A loose mascot also wanders across the page instead of parking in one corner.
        const roamX = loose ? Math.sin(time * 0.12) * geom.roomX * 0.3 : madNow ? Math.sin(time * 3.1) * geom.roomX * 0.45 : 0;
        const roamY = loose ? Math.cos(time * 0.085) * geom.roomY * 0.26 : madNow ? Math.cos(time * 2.4) * geom.roomY * 0.42 : 0;
        const ax = geom.baseX + roamX + Math.sin(time * 0.62 * speed) * geom.ampX + Math.sin(time * 1.7 * speed) * geom.ampX * 0.12;
        const ay = geom.baseY + roamY + Math.cos(time * 0.48 * speed) * geom.ampY + Math.sin(time * 1.35 * speed) * geom.ampY * 0.12;
        state.vx += (ax - state.x) * 0.006;
        state.vy += (ay - state.y) * 0.006;
        if (pointer.active) {
          const dx = state.x - pointer.x;
          const dy = state.y - pointer.y;
          const d = Math.hypot(dx, dy) || 1;
          const R = 150;
          if (d < R) { const f = (1 - d / R) * 1.5; state.vx += (dx / d) * f; state.vy += (dy / d) * f; }
        }
        state.vx *= 0.93;
        state.vy *= 0.93;
        state.x += state.vx;
        state.y += state.vy;
      }
      const pad = state.size * 0.3;
      if (state.x < pad) { state.x = pad; state.vx = Math.abs(state.vx) * 0.5; }
      if (state.x > b.w - pad) { state.x = b.w - pad; state.vx = -Math.abs(state.vx) * 0.5; }
      if (state.y < pad) { state.y = pad; state.vy = Math.abs(state.vy) * 0.5; }
      if (state.y > b.h - pad) { state.y = b.h - pad; state.vy = -Math.abs(state.vy) * 0.5; }
      if (loose || madNow) {
        const dx = state.x - last.x;
        const dy = state.y - last.y;
        if (t - last.t > 105 && (!last.on || dx * dx + dy * dy > 6)) {
          // dropped a little behind the body, so the trail reads as a path and not as a dot
          crumb(state.x - dx * 0.4, state.y + state.size * 0.24 - dy * 0.4);
          last = { x: state.x, y: state.y, t, on: true };
        }
      }
      const tilt = Math.sin(time * 1.05 * speed) * 3.5;
      const breathe = 1 + Math.sin(time * 2.0 * speed) * 0.02;
      el.style.transform = `translate3d(${(state.x - r).toFixed(2)}px, ${(state.y - r).toFixed(2)}px, 0) rotate(${tilt.toFixed(2)}deg) scale(${breathe.toFixed(3)})`;
      raf = requestAnimationFrame(tick);
    };

    const onPointer = (e: PointerEvent) => {
      const r = box.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
      pointer.active = true;
    };
    /* --------------------------------------------------------------- *
     * The trail
     * A crumb is dropped behind it whenever it actually moves: a dash between pages leaves a long
     * sparkling wake, the slow roam leaves a dotted one, and dragging it paints the path by hand.
     * Crumb nodes are created and removed outside React so the 60 fps loop never re-renders.
     * --------------------------------------------------------------- */
    const trail = crumbs.current;
    let last = { x: 0, y: 0, t: 0, on: false };
    const crumb = (x: number, y: number) => {
      if (!trail) return;
      if (trail.childElementCount > 26) trail.firstElementChild?.remove();
      const dot = 7 + Math.random() * 7;
      const node = document.createElement("i");
      node.className = "mascot-crumb";
      node.style.left = `${x.toFixed(1)}px`;
      node.style.top = `${y.toFixed(1)}px`;
      node.style.width = `${dot.toFixed(1)}px`;
      node.style.height = `${dot.toFixed(1)}px`;
      node.style.margin = `${(-dot / 2).toFixed(1)}px 0 0 ${(-dot / 2).toFixed(1)}px`;
      node.style.setProperty("--crumb", glow.current);
      trail.appendChild(node);
      node.addEventListener("animationend", () => node.remove(), { once: true });
    };

    // a long press is "كبس": it opens the card with the chat numbers, a short tap is a poke
    let pressTimer: ReturnType<typeof setTimeout> | null = null;
    let longFired = false;
    const clearPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };

    const onDown = (e: PointerEvent) => {
      const node = body.current;
      if (!node) return;
      longFired = false;
      clearPress();
      pressTimer = setTimeout(() => { longFired = true; acts.current.open(); }, 430);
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
      if (state.moved > 8) clearPress();
      state.samples.push({ x: state.x, y: state.y, t: performance.now() });
      if (state.samples.length > 6) state.samples.shift();
    };
    const onUp = (e: PointerEvent) => {
      if (!state.drag) return;
      clearPress();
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
      // a long press already did its job (opened the card): nothing else happens
      if (longFired) { e.stopPropagation(); return; }

      // slammed into a wall: it hit its head. Fast release close to any edge of its own frame.
      const speed = Math.hypot(state.vx, state.vy);
      const pad2 = state.size * 0.3;
      const frame = bounds();
      const edge = state.x <= pad2 + 8 || state.x >= frame.w - pad2 - 8 || state.y <= pad2 + 8 || state.y >= frame.h - pad2 - 8;
      if (state.moved > 26 && (speed > 6.5 || (edge && speed > 3))) acts.current.hitWall();

      if (state.moved < 8 && now - state.downAt < 520) {
        // a poke: it complains, then warns, then explodes
        state.vy = -9;
        state.vx += (Math.random() - 0.5) * 4;
        const node = body.current;
        if (node) {
          node.classList.remove("pulse");
          void node.offsetWidth;
          node.classList.add("pulse");
          setTimeout(() => node.classList.remove("pulse"), 480);
        }
        acts.current.poke();
      }
      else if (!loose) {
        // dragging it out of the chat is the way to shoo it away
        const rect = box.getBoundingClientRect();
        const outside = e.clientX < rect.left - 6 || e.clientX > rect.right + 6 || e.clientY < rect.top - 6 || e.clientY > rect.bottom + 6;
        if (outside) runAway.current();
      }
      e.stopPropagation();
    };

    place();
    addEventListener("resize", place);
    const ro = new ResizeObserver(place);
    ro.observe(box);
    box.addEventListener("pointermove", onPointer, { passive: true });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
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

  // Escape closes the card (the close button stays for touch)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={`mascot-layer ${loose ? "loose" : ""}`} ref={layer}>
      {loose && <div className="mascot-crumbs" ref={crumbs} aria-hidden />}
      <div
        className={`mascot ${dizzy ? "dizzy" : ""}`}
        ref={body}
        role="button"
        tabIndex={0}
        aria-label={label}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggle(); }}
      >
        {loose && !open && (
          <span className="mascot-tag" style={{ borderColor: stage.glow }}>
            <CornerUpLeft size={11} /> {tr(`هرب من ${title}`, `Escaped from ${title}`)}
          </span>
        )}
        <span className={`mascot-glow stage-${stage.id}`} />
        <StageArt
          stage={stage}
          className={`mascot-art ${loose ? "hysteric" : ""} ${mad ? "mad" : ""}`}
          sparks
          alt={label}
          eager
        />
        <button
          type="button"
          className="mascot-info"
          aria-label={tr("معلومات الشات", "Chat info")}
          title={tr("معلومات الشات", "Chat info")}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        >
          <Info size={13} strokeWidth={2.6} />
        </button>
        {talking && !open && line && (
          <span className="mascot-bubble" style={{ borderColor: stage.glow }}>{line}</span>
        )}
      </div>

      {open && (
        <div className="mascot-modal-back" onClick={() => setOpen(false)}>
          <div className="glass mascot-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="mascot-x" onClick={() => setOpen(false)} aria-label={tr("إغلاق", "Close")}><X size={16} /></button>
            <StageArt stage={stage} className="mascot-modal-art" sparks />
            <h3 className="text-xl font-black" style={{ color: stage.glow }}>{label}</h3>
            <p className="muted text-sm">
              {tr(`${lang === "ar" ? stage.ar : stage.en} · ${days} يوم`, `${stage.en} · ${days} days`)}
            </p>
            <div className="mascot-stats">
              <div><b className="chrome-text">{days}</b><span>{tr("يوم ستريك", "day streak")}</span></div>
              <div><b className="chrome-text">{title}</b><span>{kind === "channel" ? tr("القناة", "channel") : tr("شريك الستريك", "streak partner")}</span></div>
            </div>
            {/* the chat numbers the poke/long-press is supposed to give: messages, next day, rank */}
            <div className="mascot-stats">
              <div><b className="chrome-text">{count ?? "—"}</b><span>{tr("رسالة وصلت", "messages here")}</span></div>
              <div><b className="chrome-text">{rank ? `${rank.place} / ${rank.total}` : "—"}</b><span>{tr("ترتيبه بين كل الستريكات", "rank between all streaks")}</span></div>
              <div className="span2"><b className="chrome-text tabular-nums">{left}</b><span>{tr("باقي على اليوم اللي بعده", "left until its next day")}</span></div>
            </div>
            <p className="muted mt-2 text-[.66rem]">
              {tr("كبسة طويلة عليه تطلّع هالمعلومات. ولا تلمسه أكثر من ٥ مرات.", "A long press shows this card. Don't poke it more than five times.")}
            </p>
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
            {/* its book: say a quote, or post it into the chat as a real message */}
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {/* what it quotes or sends comes off its list, so the same line is not repeated */}
              <button type="button" className="lg lg-sm" onClick={() => say(freshQuote(), 9000)}>
                <Quote /> {tr("اقتبس منه", "Quote it")}
              </button>
              {onPost && (
                <button type="button" className="lg lg-sm" onClick={() => { onPost(freshQuote()); setOpen(false); }}>
                  <Send /> {tr("ابعتها للشات", "Post to chat")}
                </button>
              )}
            </div>
            {loose ? (
              <>
                <p className="muted mt-2 text-xs">{tr("هرب من شاته وضايل يتنقّل بين الصفحات — الأثر اللي وراه يبيّن وين مرق.", "It left its chat and roams every page — the trail behind it shows where it went.")}</p>
                <button type="button" className="lg lg-primary mt-3 w-full" onClick={goHome}><CornerUpLeft /> {tr("رجّعه لشاته", "Take it home")}</button>
              </>
            ) : (
              <p className="muted mt-2 text-[.68rem]">{tr("اسحبه برّا الشات وهو يهرب لحاله.", "Drag it out of the chat and it slips away.")}</p>
            )}
          </div>
        </div>
      )}
      {mad && typeof document !== "undefined" && createPortal(
        <div className="streak-rush" aria-hidden>
          {rows.slice(0, 10).map((r, i) => (
            <span key={r.key} className="rush-item" style={{ ["--i" as string]: i }}>
              <StageArt stage={stageFor(r.days)} className="rush-art" />
              <b>{r.days}</b>
            </span>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
