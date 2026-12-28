"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useApp } from "./AppProvider";
import { fmtTime, isPlayableSrc } from "@/lib/audio";
import type { MemberAudio } from "@/lib/members";

/**
 * The clip player that lives in a profile: no download button, no external player, no link out.
 * It starts at the member's own start point and stops by itself after the chosen window (20/30/60 s),
 * then it can be replayed.
 */
export default function AudioClip({ audio, src, compact = false, autoStart = false }: { audio: MemberAudio; src: string | null; compact?: boolean; autoStart?: boolean }) {
  const { tr } = useApp();
  const el = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [failed, setFailed] = useState(false);
  const end = audio.startSec + audio.duration;
  const playable = isPlayableSrc(src);

  // a new source or window → back to the beginning
  useEffect(() => { setPlaying(false); setPos(0); setFailed(false); }, [src, audio.startSec, audio.duration]);

  // the loop that stops the clip exactly at the end of its window
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const a = el.current;
      if (!a) return;
      if (a.currentTime >= end - 0.02) {
        a.pause();
        setPlaying(false);
        setPos(audio.duration);
        return;
      }
      setPos(Math.min(Math.max(a.currentTime - audio.startSec, 0), audio.duration));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, end, audio.startSec, audio.duration]);

  // the element must know the file before a seek is honoured, so wait one metadata tick
  const ready = (a: HTMLAudioElement) => a.readyState >= 1 ? Promise.resolve()
    : new Promise<void>((done) => { a.addEventListener("loadedmetadata", () => done(), { once: true }); setTimeout(done, 4000); });

  const start = async (from: number) => {
    const a = el.current;
    if (!a || !playable) return;
    try {
      await ready(a);
      a.currentTime = audio.startSec + from;
      await a.play();
      setPlaying(true);
    } catch (e) {
      // the browser refusing to autoplay is not a broken clip
      setFailed((e as Error)?.name !== "NotAllowedError");
      setPlaying(false);
    }
  };

  // the profile asks for the clip to come on by itself at the member's start point;
  // browsers that block autoplay simply leave it paused for the visitor to press.
  useEffect(() => {
    if (!autoStart || !playable) return;
    const id = setTimeout(() => { void start(0); }, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, playable, src, audio.startSec]);

  const toggle = () => {
    const a = el.current;
    if (!a) return;
    if (playing) { a.pause(); setPlaying(false); return; }
    // finished (or never started) → replay from the member's start point
    void start(pos >= audio.duration - 0.25 ? 0 : pos);
  };

  const pct = Math.min(100, Math.max(0, (pos / audio.duration) * 100));

  return (
    <div className={`clip${compact ? " clip-compact" : ""}`}>
      <audio ref={el} src={src ?? undefined} preload="metadata" onEnded={() => { setPlaying(false); setPos(audio.duration); }} />
      <button type="button" className="clip-play" onClick={toggle} disabled={!playable} aria-label={playing ? tr("إيقاف", "Pause") : tr("تشغيل", "Play")}>
        {playing ? <Pause size={18} strokeWidth={2.6} /> : <Play size={18} strokeWidth={2.6} />}
      </button>
      <div className="clip-body">
        <div className="clip-meta">
          <b title={audio.title}>{audio.title}</b>
          <span className="muted">{audio.artist || tr("مقطع مفضّل", "Favourite clip")} · {audio.duration}s</span>
        </div>
        <div className="clip-bar" role="progressbar" aria-valuemin={0} aria-valuemax={audio.duration} aria-valuenow={Math.round(pos)}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="clip-foot">
          <span className="muted tabular-nums">{fmtTime(pos)} / {fmtTime(audio.duration)}</span>
          <span className="clip-window">{tr(`من ${fmtTime(audio.startSec)}`, `from ${fmtTime(audio.startSec)}`)}</span>
          <button type="button" className="lg lg-sm lg-round" onClick={() => start(0)} disabled={!playable} aria-label={tr("من البداية", "Replay")}>
            <RotateCcw size={13} strokeWidth={2.6} />
          </button>
        </div>
        {(!playable || failed) && (
          <p className="muted mt-1 text-[.68rem]">
            {failed ? tr("تعذّر تشغيل المقطع على هذا الجهاز.", "This clip could not play on this device.")
                    : tr("المقطع غير متاح حاليًا.", "The clip is not available right now.")}
          </p>
        )}
      </div>
    </div>
  );
}
