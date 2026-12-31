"use client";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useApp } from "./AppProvider";
import FloatingNav from "./FloatingNav";
import WinterWorld, { type EngineState } from "./world/WinterWorld";
import type { SceneMode, World } from "./world/scene";
import Intro from "./intro/Intro";
import LooseMascot from "./streak/LooseMascot";
import NewYearExperience from "./new-year/NewYearExperience";
import { registerRouter, setPageMotion } from "@/lib/pageTransition";

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { mode, tr, dbBlocked, isSuper, mustChangePassword } = useApp();
  const worldRef = useRef<World | null>(null);
  const [engine, setEngine] = useState<EngineState>("loading");
  const [intro, setIntro] = useState<boolean | null>(null);
  const onState = useCallback((s: EngineState) => setEngine(s), []);

  useEffect(() => { registerRouter(router); }, [router]);
  const previousPath = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (previousPath.current !== null && previousPath.current !== path) setPageMotion(previousPath.current, path);
    previousPath.current = path;
  }, [path]);

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem("gr_intro") === "1"; } catch { /* ignore */ }
    setIntro(!seen);
    const replay = () => setIntro(true);
    addEventListener("gr-replay", replay);
    return () => removeEventListener("gr-replay", replay);
  }, []);

  useEffect(() => {
    if (intro !== null) document.documentElement.classList.remove("intro-pending");
  }, [intro]);

  // the temporary-password gate covers the whole app, so the 25 s intro must not run behind it —
  // it also marks itself as seen, so it is not replayed after the password is changed
  useEffect(() => {
    if (!mustChangePassword) return;
    setIntro((cur) => {
      if (!cur) return cur;
      try { sessionStorage.setItem("gr_intro", "1"); } catch { /* ignore */ }
      return false;
    });
  }, [mustChangePassword]);

  const modeRef = useRef(mode);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  const done = useCallback(() => {
    try { sessionStorage.setItem("gr_intro", "1"); } catch { /* ignore */ }
    setIntro(false);
    if (modeRef.current !== "member" && modeRef.current !== "offline") router.replace("/gate");
  }, [router]);

  const scene: SceneMode = intro ? "intro" : path === "/" ? "home" : path === "/gate" ? "gate" : "ambient";

  return (
    <>
      <WinterWorld mode={scene} worldRef={worldRef} onState={onState} />
      {intro && !mustChangePassword && <Intro engine={engine} worldRef={worldRef} onDone={done} />}
      <div className={`app ${intro ? "app-hidden" : ""}`} inert={!!intro}>
        {/* Keep the sign-in page itself unobstructed; guests see the campaign after continuing. */}
        <NewYearExperience active={intro === false && !mustChangePassword && path !== "/gate"} />
        <FloatingNav />
        {mode === "offline" && <div className="banner glass">{tr("وضع القراءة فقط — تعذّر الاتصال بـ Firebase.", "Read-only mode — Firebase is unreachable.")}</div>}
        {dbBlocked && (
          <div className="banner glass">
            {isSuper
              ? tr("قاعدة البيانات ترفض الوصول. انشر ملف database.rules.json في وحدة تحكم Firebase.", "Database access denied. Publish database.rules.json in the Firebase console.")
              : tr("بعض البيانات غير متاحة حاليًا.", "Some data is currently unavailable.")}
          </div>
        )}
        <main className="page" key={path}>{children}</main>
        <LooseMascot />
      </div>
    </>
  );
}
