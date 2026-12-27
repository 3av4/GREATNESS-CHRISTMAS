/* eslint-disable @next/next/no-img-element */
"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Flame, Hash, MessagesSquare, Trophy, Users } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { useChannels } from "@/lib/channels";
import { MEMBERS, memberById } from "@/lib/members";
import { STAGES, liveDays, nextStageFor, partnerOf, stageFor, useChannelStreaks, useGroupStreak, useMessageCounts, useStreaks } from "@/lib/streak";
import RankBadge from "@/components/streak/RankBadge";
import StageArt from "@/components/streak/StageArt";

/** Numbers roll up from zero instead of appearing frozen. */
function useCountUp(n: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setV(Math.round(n * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [n, ms]);
  return v;
}

/** Bars stay at zero for one frame, then glide to their value. */
function useGrown() {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(t); }, []);
  return on;
}

function PairPerson({ id, nick, real }: { id: string; nick: string; real: string }) {
  return (
    <span className="tp-person">
      <Avatar id={id} size={52} />
      <b>{nick}</b>
      {real && real !== nick && <em>{real}</em>}
    </span>
  );
}

function Avatar({ id, size = 44 }: { id: string; size?: number }) {
  const m = memberById(id);
  if (!m) return <span className="lb-avatar ghost" style={{ width: size, height: size }}>?</span>;
  return (
    <span className="lb-avatar" style={{ width: size, height: size, borderColor: m.style.borderColor }}>
      <img src={m.image} alt={m.nick} />
    </span>
  );
}

export default function RankPage() {
  const { tr, lang, member } = useApp();
  const { streaks, loading } = useStreaks();
  const { streaks: channelStreaks } = useChannelStreaks();
  const channels = useChannels();
  const group = useGroupStreak();
  const groupDays = liveDays({ days: group.days, lastDay: group.lastDay });
  const { counts } = useMessageCounts();
  const grown = useGrown();

  const nick = (id: string) => {
    const m = memberById(id);
    return m ? (lang === "ar" ? m.nick : m.nickEn) : id;
  };
  const real = (id: string) => {
    const m = memberById(id);
    return m ? (lang === "ar" ? m.real : m.realEn) : "";
  };

  const mine = (member ? streaks.filter((s) => s.a === member.id || s.b === member.id) : [])
    .map((s) => ({ ...s, live: liveDays(s) }))
    .sort((a, b) => b.live - a.live);
  const top = streaks
    .map((s) => ({ ...s, live: liveDays(s) }))
    .filter((s) => s.live > 0)
    .sort((a, b) => b.live - a.live || a.id.localeCompare(b.id))
    .slice(0, 6);
  const topDays = Math.max(1, top[0]?.live ?? 0);
  const topMsg = MEMBERS.map((m) => ({ m, n: counts[m.id] ?? 0 })).sort((a, b) => b.n - a.n).slice(0, 8);
  const bestMsg = Math.max(1, topMsg[0]?.n ?? 0);
  const myChannels = channelStreaks
    .map((c) => ({ ...c, live: liveDays(c), ch: channels.find((x) => x.id === c.id) }))
    .sort((a, b) => b.live - a.live);

  return (
    <div className="mx-auto max-w-5xl">
      {/* ---------- hero ---------- */}
      <header className="mb-5 text-center">
        <p className="kicker">GREATNESS 2.0</p>
        <h1 className="title chrome-text">{tr("الترتيب", "RANKING")}</h1>
        <p className="muted mx-auto mt-1 max-w-md text-sm">
          {tr("الستريك يشتعل من أول يوم تتبادلون فيه رسالتين — والشاتات العامة عندها ستريك مثل الخاص.",
              "A streak lights up on day zero, the first day you both write — public channels get one too.")}
        </p>
      </header>

      <div className="stage-row">
        {STAGES.map((s, i) => (
          <div key={s.id} className="stage-card" data-active={mine.some((x) => stageFor(x.days ?? 0).id === s.id)}>
            <StageArt stage={s} className="stage-card-art" alt={lang === "ar" ? s.ar : s.en} />
            <b style={{ color: s.glow }}>{lang === "ar" ? s.ar : s.en}</b>
            <span>{i === 0 ? tr("يوم 0", "Day 0") : tr(`${s.days} يوم`, `${s.days} days`)}</span>
          </div>
        ))}
      </div>

      {/* ---------- my streaks ---------- */}
      <section className="mt-7">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-black"><Flame size={18} strokeWidth={2.4} /> {tr("ستريكك", "Your streaks")}</h2>
        {!member && <div className="glass panel muted text-center text-sm">{tr("سجّل الدخول لحسابك عشان تشوف ستريكك.", "Sign in to see your streak.")}</div>}
        {member && loading && <div className="glass panel muted text-center text-sm">…</div>}
        {member && !loading && !mine.length && (
          <div className="glass panel muted text-center text-sm">
            {tr("ما عندك ستريك بعد — ابعت رسالة لأي عضو وخلوه يرد، والستريك بيشتعل من يوم 0.",
                "No streak yet — message a member, get a reply, and it lights up at day 0.")}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {mine.map((s) => {
            const partner = partnerOf(s, member!.id);
            const days = s.live;
            const stage = stageFor(days);
            const next = nextStageFor(days);
            const pct = next ? Math.min(100, Math.round(((days - stage.days) / (next.days - stage.days)) * 100)) : 100;
            return (
              <article key={s.id} className="streak-card">
                <StageArt stage={stage} className="art" />
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-2">
                    <Avatar id={partner} size={38} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-black">{nick(partner)}</div>
                      <div className="muted truncate text-[.7rem]">{real(partner)}</div>
                    </div>
                    <div className="days"><b className="chrome-text">{days}</b><span>{tr("يوم", "d")}</span></div>
                  </div>
                  <div className="streak-bar"><i style={{ width: grown ? `${pct}%` : 0 }} /></div>
                  <div className="muted mt-1 flex items-center justify-between gap-2 text-[.68rem]">
                    <span>{lang === "ar" ? stage.ar : stage.en}{s.name ? ` · ${s.name}` : ""}</span>
                    <span>{next ? tr(`${next.days - days} يوم → ${lang === "ar" ? next.ar : next.en}`, `${next.days - days} → ${next.en}`) : tr("النهاية", "Max")}</span>
                  </div>
                  <Link className="lg lg-sm mt-2" href={`/chat?dm=${partner}`}>{tr("افتح الشات", "Open chat")}</Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ---------- top streaks ---------- */}
      <section className="mt-8">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-black"><Trophy size={18} strokeWidth={2.4} /> {tr("أعلى الستريك", "Top Streaks")}</h2>
        {!top.length && <div className="glass panel muted text-center text-sm">{tr("لا أرقام بعد.", "No numbers yet.")}</div>}
        <div className="grid gap-3 md:grid-cols-2">
          {top.map((s, i) => {
            const stage = stageFor(s.live);
            const pct = Math.max(3, Math.round((s.live / topDays) * 100));
            const place = s.live > 0 && i < 3 ? i + 1 : 0;
            return (
              <article
                key={s.id}
                className="top-pair"
                data-rank={place || undefined}
                style={{ "--glow": stage.glow } as React.CSSProperties}
              >
                <div className="tp-top">
                  <span className="pair-rank" data-top={place || undefined}>{i + 1}</span>
                  <span className="tp-stage"><StageArt stage={stage} /></span>
                  <span className="tp-days"><b className="chrome-text">{s.live}</b><span>{tr("يوم", "days")}</span></span>
                  {place === 1 && <RankBadge place={1} label={tr("الأول", "#1")} compact />}
                </div>
                <div className="tp-people">
                  <PairPerson id={s.a} nick={nick(s.a)} real={real(s.a)} />
                  <span className="tp-join"><Flame strokeWidth={2.8} /></span>
                  <PairPerson id={s.b} nick={nick(s.b)} real={real(s.b)} />
                </div>
                <div className="pair-bar"><i style={{ width: grown ? `${pct}%` : 0, background: stage.glow }} /></div>
                {s.name && <div className="pair-name">«{s.name}»</div>}
              </article>
            );
          })}
        </div>
      </section>

      {/* ---------- channel streaks ---------- */}
      <section className="mt-8">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-black"><Hash size={18} strokeWidth={2.4} /> {tr("ستريك القنوات", "Channel streaks")}</h2>
        {!myChannels.length && <div className="glass panel muted text-center text-sm">{tr("القنوات ما عندها ستريك بعد — رسالتين من عضوين وشعلّتها بتضوي.", "No channel streak yet — two members, two messages, and it lights up.")}</div>}
        <div className="grid gap-3 sm:grid-cols-2">
          {myChannels.map((c) => {
            const stage = stageFor(c.live);
            return (
              <Link key={c.id} href={`/chat?c=${c.id}`} className="streak-card channel">
                <StageArt stage={stage} className="art" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-black"># {lang === "ar" ? c.ch?.name ?? c.id : c.ch?.nameEn || c.ch?.name || c.id}</div>
                  <div className="muted text-[.7rem]">{lang === "ar" ? stage.ar : stage.en}{c.name ? ` · ${c.name}` : ""}</div>
                </div>
                <div className="days"><b className="chrome-text">{c.live}</b><span>{tr("يوم", "d")}</span></div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ---------- group streak ---------- */}
      <section className="mt-8">
        <div className="glass panel">
          <h3 className="mb-1 flex items-center gap-2 font-black"><Users size={16} strokeWidth={2.4} /> {tr("ستريك المجموعة", "Group Streak")}</h3>
          <div className="muted mb-3 text-xs">{tr("أطول سلسلة أيام فيها نشاط في القنوات", "Longest run of active days in the channels")}</div>
          <div className="tier-big">
            <b className="num chrome-text">{groupDays}</b>
            <div>
              <div className="font-black">{tr("الأيام الحالية", "Current days")}</div>
              <div className="muted text-xs">{tr("أفضل رقم", "Best")}: {group.best}</div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- top messages ---------- */}
      <section className="mt-8">
        <div className="glass panel board">
          <h3 className="mb-1 flex items-center gap-2 font-black"><MessagesSquare size={16} strokeWidth={2.4} /> {tr("أكثر رسائل", "Top Messages")}</h3>
          <div className="muted mb-3 text-xs">{tr("عدد الرسائل المرسلة من كل عضو", "Messages sent by each member")}</div>
          <div className="board-list">
            {topMsg.map(({ m, n }, i) => (
              <MessageRow key={m.id} m={m} n={n} i={i} best={bestMsg} grown={grown} lang={lang} label={tr("الأكثر رسائل", "Most messages")} place={n > 0 && i < 3 ? i + 1 : 0} />
            ))}
          </div>
        </div>
      </section>

      <p className="muted mt-6 text-center text-xs">
        {tr("الستريك يزيد يوماً واحداً كل يوم تكتبون فيه لبعض، ويبدأ من 0. المراحل: 0 → 3 → 10 → 30 → 100 يوم.",
            "A streak grows one day each day you both write, and starts at 0. Stages: 0 → 3 → 10 → 30 → 100 days.")}
      </p>
    </div>
  );
}

function MessageRow({ m, n, i, best, grown, lang, label, place }: { m: (typeof MEMBERS)[number]; n: number; i: number; best: number; grown: boolean; lang: string; label: string; place: number }) {
  const value = useCountUp(n);
  const pct = Math.max(2, Math.round((n / best) * 100));
  return (
    <div className="board-row" data-top={place || undefined} style={{ animationDelay: `${i * 70}ms` }}>
      <span className="medal" data-top={place || undefined}>{i + 1}</span>
      <Avatar id={m.id} size={40} />
      <span className="board-who">
        <span className="bw-line">
          <b style={{ color: m.style.nameColor }}>{lang === "ar" ? m.nick : m.nickEn}</b>
          {place === 1 && <RankBadge place={1} label={label} compact />}
        </span>
        <em>{lang === "ar" ? m.real : m.realEn}</em>
      </span>
      <span className="board-bar"><i style={{ width: grown ? `${pct}%` : 0, background: m.style.nameColor, boxShadow: `0 0 14px ${m.style.nameColor}` }} /></span>
      <b className="board-num chrome-text">{value}</b>
    </div>
  );
}
