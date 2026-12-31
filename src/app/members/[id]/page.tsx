"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { CardFace, cardVars } from "@/components/MemberCard";
import Customizer from "@/components/Customizer";
import { RANKS, memberById } from "@/lib/members";
import AudioClip from "@/components/AudioClip";
import { useValue } from "@/lib/hooks";
import RankBadge from "@/components/streak/RankBadge";
import { useRankings } from "@/lib/rank";
import { ArrowLeft, ArrowRight, MessageCircle } from "lucide-react";
import { InstagramIcon } from "@/components/icons";

export default function ProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { tr, lang, styleOf, member: me, mode, promptSignIn } = useApp();
  const { messagePlace, streakPlace, streakOf } = useRankings();
  // an uploaded clip lives in its own node (it is big), so only this profile subscribes to it
  const { data: clipData } = useValue<string>(`memberAudio/${id}`);
  const m = memberById(id);
  if (!m) return <div className="glass panel text-center">{tr("العضو غير موجود.", "Member not found.")} <Link className="lg" href="/members">{tr("الأعضاء", "Members")}</Link></div>;
  const s = styleOf(m);
  const rank = RANKS[m.rank];
  // podium emblems: the leader of each race wears one on his own profile
  const msgP = messagePlace(m.id);
  const pairP = streakOf(m.id) ? streakPlace(m.id) : 0; // `useRankings` only ranks live streaks
  const partner = (() => { const row = streakOf(m.id); if (!row) return ""; const pid = row.a === m.id ? row.b : row.a; const p = memberById(pid); return p ? (lang === "ar" ? p.nick : p.nickEn) : ""; })();
  const facts = [
    [tr("الاسم المستعار", "Nickname"), lang === "ar" ? m.nick : m.nickEn],
    [tr("الاسم الحقيقي", "Real name"), lang === "ar" ? m.real : m.realEn],
    [tr("العمر", "Age"), String(m.age)],
    [tr("البلد", "Country"), lang === "ar" ? m.country : m.countryEn],
  ];
  return (
    <div data-profile className="profile-page mx-auto max-w-4xl">
      <Link href="/members" className="profile-back lg lg-sm mb-4">{lang === "ar" ? <ArrowRight /> : <ArrowLeft />} {tr("كل الأعضاء", "All members")}</Link>
      <div className="profile-layout grid items-start gap-6 md:grid-cols-[320px_1fr]">
        <div className="mcard mx-auto w-full max-w-[320px]" style={cardVars(s)}><CardFace member={m} style={s} /></div>
        <div className="profile-details glass panel">
          <h1 className="title" style={{ color: s.nameColor }}>{lang === "ar" ? m.nick : m.nickEn}</h1>
          <div className="my-2 flex flex-wrap items-center gap-2">
            {msgP >= 1 && msgP <= 3 && <RankBadge place={msgP} label={tr("الأكثر رسائل", "Most messages")} />}
            {pairP >= 1 && pairP <= 3 && <RankBadge place={pairP} label={`${tr("أعلى ستريك", "Top streak")}${partner ? ` · ${partner}` : ""}`} />}
            <span className="rank" style={{ background: rank.gradient }}>{rank.labelEn}</span>
            {m.isOwner && <span className="rank" style={{ background: RANKS.owner.gradient }}>OWNER</span>}
            <span>{[...m.badges, ...s.emblems].join(" ")}</span>
          </div>
          <p className="text-xl font-bold" dir="rtl">«{m.motto}»</p>
          {s.bio && (
            <blockquote className="profile-bio" dir="auto">
              <span className="profile-bio-mark" aria-hidden="true">”</span>
              <span className="profile-bio-label">{tr("نبذة", "About")}</span>
              {s.bio}
            </blockquote>
          )}
          <dl className="profile-facts mt-4">
            {facts.map(([k, v]) => <div className="row justify-between" key={k}><dt className="muted">{k}</dt><dd className="font-bold">{v}</dd></div>)}
          </dl>
          <div className="profile-actions mt-4 flex flex-wrap gap-2">
            <a className="lg lg-primary" href={m.instagram} target="_blank" rel="noreferrer"><InstagramIcon /> <span dir="ltr">{m.instagramHandle}</span></a>
            {me && me.id !== m.id && <Link className="lg" href={`/chat?dm=${m.id}`}><MessageCircle /> {tr("رسالة خاصة", "Direct message")}</Link>}
            {!me && mode !== "offline" && <button className="lg" onClick={() => promptSignIn(tr("سجّل الدخول لمراسلة الأعضاء.", "Sign in to message members."))}><MessageCircle /> {tr("رسالة خاصة", "Direct message")}</button>}
          </div>
        </div>
      </div>
      {s.audio && (
        <section className="profile-clip glass panel mt-6">
          <h2 className="text-xl font-black">{tr("مقطعي المفضّل", "My favourite clip")}</h2>
          <div className="mt-3">
            <AudioClip audio={s.audio} src={s.audio.sourceType === "upload" ? clipData ?? null : s.audio.urlOrData ?? null} autoStart />
          </div>
        </section>
      )}
      {me?.id === m.id && <div className="profile-customizer mt-6"><Customizer /></div>}
    </div>
  );
}
