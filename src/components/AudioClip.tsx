"use client";
import { useMemo } from "react";
import { Music, Pause, Play, RotateCcw } from "lucide-react";
import { useApp } from "./AppProvider";
import { fmtTime, waveBars } from "@/lib/audio";
import { useClipPlayer } from "@/lib/useClip";
import type { MemberAudio } from "@/lib/members";

/** the little bars under a clip — its own shape per song, and a tap jumps there */
export function ClipWave({ seed, pct, onSeek, small = false }: { seed: string; pct: number; onSeek?: (f: number) => void; small?: boolean }) {
  const bars = useMemo(() => waveBars(seed, small ? 24 : 44), [seed, small]);
  const lit = Math.round(Math.min(1, Math.max(0, pct)) * bars.length);
  return (
    <div
      className={`wave${small ? " wave-sm" : ""}${onSeek ? " wave-live" : ""}`}
      dir="ltr"
      onPointerDown={(e) => {
        if (!onSeek) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (r.width) onSeek((e.clientX - r.left) / r.width);
      }}
    >
      {bars.map((h, i) => (
        <i key={i} className={i < lit ? "on" : undefined} style={{ height: `${Math.round(h * 100)}%` }} />
      ))}
    </div>
  );
}

/**
 * The clip player that lives in a profile: no download button, no external player, no link out.
 * It starts at the member's own start point, stops by itself after the chosen window (20/30/60 s)
 * and can be replayed.
 */
export default function AudioClip({ audio, src, compact = false, autoStart = false }: { audio: MemberAudio; src: string | null; compact?: boolean; autoStart?: boolean }) {
  const { tr } = useApp();
  const { el, playing, pos, pct, failed, playable, toggle, begin, seek } = useClipPlayer(audio, src, autoStart);

  return (
    <div className={`clip${compact ? " clip-compact" : ""}${playing ? " is-playing" : ""}`}>
      <audio ref={el} src={src ?? undefined} preload="metadata" />
      <div className="clip-top">
        <button
          type="button"
          className="clip-play"
          onClick={toggle}
          disabled={!playable}
          aria-label={playing ? tr("إيقاف", "Pause") : tr("تشغيل", "Play")}
        >
          {playing ? <Pause size={17} strokeWidth={2.6} /> : <Play size={17} strokeWidth={2.6} />}
        </button>
        {audio.art && <img className="clip-art" src={audio.art} alt="" width={40} height={40} loading="lazy" />}
        <div className="clip-meta">
          <b title={audio.title}>{audio.title}</b>
          <span>{audio.artist || tr("مقطع مفضّل", "Favourite clip")} · {tr("من", "from")} {fmtTime(audio.startSec)}</span>
        </div>
        <button
          type="button"
          className="clip-mini"
          onClick={() => void begin(0)}
          disabled={!playable}
          aria-label={tr("من البداية", "Replay")}
          title={tr("من البداية", "Replay")}
        >
          <RotateCcw size={13} strokeWidth={2.6} />
        </button>
      </div>
      <ClipWave seed={`${audio.title}|${audio.artist ?? ""}`} pct={pct} onSeek={playable ? seek : undefined} small={compact} />
      <div className="clip-foot">
        <span className="clip-time" dir="ltr">{fmtTime(pos)} / {fmtTime(audio.duration)}</span>
        <span className="clip-tag">{fmtTime(audio.duration)}</span>
        {(!playable || failed) && (
          <span className="clip-err">
            {failed ? tr("تعذّر التشغيل على هذا الجهاز", "Can't play on this device") : tr("المقطع غير متاح", "Clip unavailable")}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * The same clip as one small pill, for the card in the grid — so a song can be heard from the
 * members page without opening the profile.
 */
export function ClipChip({ audio, src }: { audio: MemberAudio; src: string | null }) {
  const { tr } = useApp();
  const { el, playing, pct, failed, playable, toggle } = useClipPlayer(audio, src);
  return (
    <span
      className={`cchip${playing ? " is-playing" : ""}${!playable || failed ? " is-off" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={`${tr("شغّل", "Play")} ${audio.title}`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(); }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        e.stopPropagation();
        toggle();
      }}
    >
      <audio ref={el} src={src ?? undefined} preload="metadata" />
      <span className="cchip-ico">{playing ? <Pause size={11} strokeWidth={3} /> : <Play size={11} strokeWidth={3} />}</span>
      <span className="cchip-t">{audio.title}</span>
      <span className="cchip-eq" aria-hidden="true"><i /><i /><i /></span>
      <span className="cchip-bar" aria-hidden="true"><i style={{ width: `${pct * 100}%` }} /></span>
    </span>
  );
}

/** a clip that only lives in the database (an upload) — the card can only point at the profile */
export function ClipLabel({ audio }: { audio: MemberAudio }) {
  return (
    <span className="cchip is-soft" aria-hidden="true">
      <span className="cchip-ico"><Music size={11} strokeWidth={3} /></span>
      <span className="cchip-t">{audio.title}</span>
    </span>
  );
}
