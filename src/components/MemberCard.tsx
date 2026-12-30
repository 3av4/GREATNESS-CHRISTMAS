/* eslint-disable @next/next/no-img-element */
"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { OWNER_ID, RANKS, type CardStyle, type Member } from "@/lib/members";
import { useApp } from "./AppProvider";
import { Snow } from "./world/WinterWorld";
import { ClipChip, ClipLabel } from "./AudioClip";

export function Portrait({ member, transition }: { member: Member; transition?: boolean }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  const { tr } = useApp();
  useEffect(() => {
    // the image may have failed before hydration attached onError
    if (ref.current?.complete && !ref.current.naturalWidth) setFailed(true);
  }, []);
  const style: CSSProperties = transition ? { viewTransitionName: "portrait" } : {};
  if (failed) {
    return (
      <div className="portrait-ph" style={style} data-portrait role="img" aria-label={member.nick}>
        <img src="/brand/star.webp" alt="" aria-hidden="true" />
        <b aria-hidden="true">{member.nick.trim().slice(0, 1)}</b>
        <span className="sr-only">{tr("الصورة غير متاحة", "Portrait unavailable")}</span>
      </div>
    );
  }
  return <img ref={ref} className="portrait" src={member.image} alt={member.nick} onError={() => setFailed(true)} style={style} data-portrait />;
}

export function CardFace({ member, style, transition }: { member: Member; style: CardStyle; transition?: boolean }) {
  const { lang, tr, toast } = useApp();
  const rank = RANKS[member.rank];
  // the owner's mark: a golden 11 beside his name. It answers once, then the answer is gone.
  const eleven = () => toast(tr("بعدين تعرف", "You'll know later"));
  return (
    <>
      <div className={`mcard-inner${style.background ? " has-bg" : ""}`}>
        {style.background && (
          <>
            <span className="mcard-bg" style={{ backgroundImage: `url("${style.background}")` }} />
            <span className="mcard-scrim" />
          </>
        )}
        <Snow count={9} />
        <div className="mcard-portrait"><Portrait member={member} transition={transition} /></div>
        <span className="sweep" />
        <span className="frost a" />
        <span className="frost b" />
        <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-2 text-xl" dir="ltr">
          <span className="flex items-center gap-2">
            <span>{member.badges.join(" ")}</span>
            {/* the owner's mark, up here in the corner with the badges */}
            {member.id === OWNER_ID && (
              <span
                className="gold-11"
                role="button"
                tabIndex={0}
                aria-label="11"
                title="11"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); eleven(); }}
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  e.stopPropagation();
                  eleven();
                }}
              >
                <b>11</b>
              </span>
            )}
          </span>
          <span>{style.emblems.join(" ")}</span>
        </div>
        <div className="mcard-info">
          <div className="mcard-name" style={{ color: style.nameColor }}>{lang === "ar" ? member.nick : member.nickEn}</div>
          <div className="text-xs opacity-75">{lang === "ar" ? member.real : member.realEn} · {member.age} {tr("سنة", "yrs")}</div>
          <div className="mt-1 flex flex-wrap justify-center gap-1">
            <span className="rank" style={{ background: rank.gradient }}>{rank.labelEn}</span>
            {member.isOwner && <span className="rank" style={{ background: RANKS.owner.gradient }}>OWNER</span>}
          </div>
          <div className="mt-1 text-sm" dir="rtl">«{member.motto}»</div>
          {style.bio && <p className="mcard-bio" dir="auto">{style.bio}</p>}
          {style.audio && (
            <div className="mcard-clip">
              {style.audio.sourceType !== "upload" && style.audio.urlOrData
                ? <ClipChip audio={style.audio} src={style.audio.urlOrData} />
                : <ClipLabel audio={style.audio} />}
            </div>
          )}
        </div>
      </div>
      <span className={`frame frame-${style.frameStyle}`} />
    </>
  );
}

export const cardVars = (s: CardStyle) => ({ "--bc": s.borderColor, "--cc": s.cardColor }) as CSSProperties;

export default function MemberCard({ member }: { member: Member }) {
  const { styleOf, prefs } = useApp();
  const router = useRouter();
  const style = styleOf(member);

  const tilt = (e: PointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType === "touch" || !prefs.motion) return;
    const el = e.currentTarget, r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - y) * 10}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * 12}deg`);
    el.style.setProperty("--mx", `${x * 100}%`);
    el.style.setProperty("--my", `${y * 100}%`);
  };
  const reset = (e: PointerEvent<HTMLAnchorElement>) => {
    e.currentTarget.style.setProperty("--rx", "0deg");
    e.currentTarget.style.setProperty("--ry", "0deg");
  };

  // shared-element transition from the card portrait into the profile
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const href = `/members/${member.id}`;
    const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => unknown };
    if (!doc.startViewTransition || !prefs.motion) return router.push(href);
    const portrait = e.currentTarget.querySelector<HTMLElement>("[data-portrait]");
    if (portrait) portrait.style.viewTransitionName = "portrait";
    doc.startViewTransition(() => new Promise<void>((resolve) => {
      const started = Date.now();
      const wait = () => {
        if (document.querySelector("[data-profile]") || Date.now() - started > 600) resolve();
        else setTimeout(wait, 16);
      };
      router.push(href);
      wait();
    }));
  };

  // the route is asked for before the tap lands, so the shared-element transition has nothing to wait on
  const warm = () => router.prefetch(`/members/${member.id}`);

  return (
    <a
      href={`/members/${member.id}`}
      className="mcard"
      style={cardVars(style)}
      onClick={open}
      onPointerEnter={warm}
      onPointerDown={warm}
      onFocus={warm}
      onPointerMove={tilt}
      onPointerLeave={reset}
    >
      <CardFace member={member} style={style} />
    </a>
  );
}
