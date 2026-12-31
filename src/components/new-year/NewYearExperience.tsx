"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import Fireworks from "./Fireworks";
import {
  NEW_YEAR_CELEBRATION_MS,
  NEW_YEAR_END,
  NEW_YEAR_START_ISO,
  newYearCountdown,
  newYearPhase,
} from "@/lib/newYear";

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * Temporary New Year campaign, mounted inside the app shell so the existing navigation can stay
 * above it. `active` is false while the Intro, sign-in page, or password gate owns the screen.
 * One celebration per mounted page load; a reload or the existing Intro replay can replay it during
 * the temporary window.
 */
export default function NewYearExperience({ active }: { active: boolean }) {
  const { tr, prefs, setPrefs } = useApp();
  const [now, setNow] = useState<number | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const celebrated = useRef(false);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      const current = Date.now();
      setNow(current);
      if (current >= NEW_YEAR_END && timer) {
        clearInterval(timer);
        timer = undefined;
      }
    };
    update();
    if (Date.now() < NEW_YEAR_END) timer = setInterval(update, 1000);
    return () => { if (timer) clearInterval(timer); };
  }, []);

  useEffect(() => {
    const replay = () => {
      celebrated.current = false;
      setCelebrating(false);
    };
    addEventListener("gr-replay", replay);
    return () => removeEventListener("gr-replay", replay);
  }, []);

  useEffect(() => {
    if (!active || now === null || celebrated.current || newYearPhase(now) !== "during") return;
    celebrated.current = true;
    setCelebrating(true);
  }, [active, now]);

  useEffect(() => {
    if (!celebrating) return;
    const timer = setTimeout(() => setCelebrating(false), NEW_YEAR_CELEBRATION_MS);
    return () => clearTimeout(timer);
  }, [celebrating]);

  const phase = now === null ? "after" : newYearPhase(now);
  if (!active || now === null || phase === "after") return null;

  if (phase === "during") {
    if (!celebrating) return null;
    return (
      <section className="new-year-celebration" aria-label={tr("احتفال رأس السنة 2027", "New Year 2027 celebration")}>
        <div className="new-year-aurora" aria-hidden="true" />
        <Fireworks
          motion={prefs.motion}
          sound={prefs.sound}
          tr={tr}
          onSoundChange={(sound) => setPrefs({ sound })}
        />
        <div className="new-year-vignette" aria-hidden="true" />
        <div className="new-year-content">
          <p className="new-year-kicker">{tr("العظمة · سنة جديدة", "GREATNESS · A NEW YEAR")}</p>
          <div className="new-year-number" dir="ltr" aria-label="2027">2027</div>
          {/* This campaign greeting is intentionally kept verbatim in every language. */}
          <p className="new-year-message" role="status" aria-label={tr("نتمنى للعظمة سنة سعيدة", "Happy New Year to GREATNESS")}>نتمنى للعظمة سنة سعيدة</p>
        </div>
      </section>
    );
  }

  const countdown = newYearCountdown(now);
  const units = [
    { value: String(countdown.days), label: tr("يوم", "days") },
    { value: pad(countdown.hours), label: tr("ساعة", "hours") },
    { value: pad(countdown.minutes), label: tr("دقيقة", "minutes") },
    { value: pad(countdown.seconds), label: tr("ثانية", "seconds") },
  ];

  return (
    <aside className="new-year-countdown glass" aria-label={tr("العدّ التنازلي لرأس السنة 2027", "Countdown to New Year 2027")}>
      <div className="new-year-countdown-heading">
        <span>{tr("العدّ التنازلي لعام 2027", "COUNTDOWN TO 2027")}</span>
        <time dateTime={NEW_YEAR_START_ISO}>{tr("1 يناير · UTC+01:00", "Jan 1 · UTC+01:00")}</time>
      </div>
      <div className="new-year-countdown-units" dir="ltr">
        {units.map((unit) => (
          <div className="new-year-countdown-unit" key={unit.label}>
            <strong>{unit.value}</strong>
            <span>{unit.label}</span>
          </div>
        ))}
      </div>
    </aside>
  );
}

