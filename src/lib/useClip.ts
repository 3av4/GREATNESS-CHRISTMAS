"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { isPlayableSrc } from "./audio";
import type { MemberAudio } from "./members";

/**
 * The clip engine shared by the big player, the little one on the card and the preview in the
 * customizer: it seeks to the member's own start point, stops by itself after the chosen window
 * (20/30/60 s) and can be replayed — with no download button and no link out anywhere.
 */
export function useClipPlayer(audio: MemberAudio, src: string | null, autoStart = false) {
  const el = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [failed, setFailed] = useState(false);
  const playable = isPlayableSrc(src);
  const { startSec, duration } = audio;
  const end = startSec + duration;

  // a different source or window → back to the beginning
  useEffect(() => { setPlaying(false); setPos(0); setFailed(false); }, [src, startSec, duration]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const a = el.current;
      if (!a) return;
      if (a.currentTime >= end - 0.02) {
        a.pause();
        setPlaying(false);
        setPos(duration);
        return;
      }
      setPos(Math.min(Math.max(a.currentTime - startSec, 0), duration));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, end, startSec, duration]);

  // a preview can be shorter than the chosen window: stop cleanly when the file itself ends
  useEffect(() => {
    const a = el.current;
    if (!a) return;
    const onEnd = () => { setPlaying(false); setPos(duration); };
    const onErr = () => { setPlaying(false); setFailed(true); };
    a.addEventListener("ended", onEnd);
    a.addEventListener("error", onErr);
    return () => { a.removeEventListener("ended", onEnd); a.removeEventListener("error", onErr); };
  }, [duration, src]);

  const begin = useCallback(async (at: number) => {
    const a = el.current;
    if (!a || !playable) return;
    try {
      setFailed(false);
      if (a.readyState >= 1) {
        a.currentTime = startSec + at;
        await a.play();
      } else {
        // keep the tap's gesture: start playing first, then move to the member's own point
        const started = a.play();
        await new Promise<void>((done) => {
          a.addEventListener("loadedmetadata", () => done(), { once: true });
          setTimeout(done, 3500);
        });
        try { a.currentTime = startSec + at; } catch { /* not seekable yet */ }
        await started;
      }
      setPos(at);
      setPlaying(true);
    } catch (e) {
      // a browser refusing to autoplay is not a broken clip
      setFailed((e as Error)?.name !== "NotAllowedError");
      setPlaying(false);
    }
  }, [playable, startSec]);

  const toggle = useCallback(() => {
    const a = el.current;
    if (!a) return;
    if (playing) { a.pause(); setPlaying(false); return; }
    void begin(pos >= duration - 0.25 ? 0 : pos);
  }, [playing, pos, duration, begin]);

  /** jump to a fraction (0..1) of the clip window — used by the waveform */
  const seek = useCallback((frac: number) => {
    const at = Math.min(1, Math.max(0, frac)) * duration;
    setPos(at);
    const a = el.current;
    if (a) {
      try { a.currentTime = startSec + at; } catch { /* not ready yet */ }
    }
  }, [duration, startSec]);

  // the profile asks the clip to come on by itself; browsers that block autoplay leave it paused
  useEffect(() => {
    if (!autoStart || !playable) return;
    const id = setTimeout(() => { void begin(0); }, 350);
    return () => clearTimeout(id);
  }, [autoStart, playable, begin]);

  return { el, playing, pos, failed, playable, toggle, begin, seek, pct: duration ? pos / duration : 0 };
}
