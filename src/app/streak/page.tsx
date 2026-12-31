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

type RkTab = "overview" | "streaks" | "messages" | "channels";
const TABS: { id: RkTab; ar: string; en: string; icon: React.ReactNode }[] = [
  { id: "overview", ar: "نظرة عامة", en: "Overview", icon: <Trophy size={13} /> },
  { id: "streaks", ar: "الستريك", en: "Streaks", icon: <Flame size={13} /> },
  { id: "messages", ar: "الرسائل", en: "Messages", icon: <MessagesSquare size={13} /> },
  { id: "channels", ar: "القنوات", en: "Channels", icon: <Hash size={13} /> },
];

export default function RankPage() {
  const { tr, lang, member } = useApp();
  const { streaks, loading } = useStreaks();
  const { streaks: channelStreaks } = useChannelStreaks();
  const channels = useChannels();
  const group = useGroupStreak();
  const groupDays = liveDays({ days: group.days, lastDay: group.lastDay });
  const { counts } = useMessageCounts();
  const grown = useGrown();
  const [tab, setTab] = useState<RkTab>("overview");

  useEffect(() => {
    const fromHash = location.hash.replace("#", "") as RkTab;
    if (TABS.some((t) => t.id === fromHash)) setTab(fromHash);
  }, []);
  const go = (t: RkTab) => {
    setTab(t);
    try { history.replaceState(null, "", `#${t}`); } catch { /* ignored */ }
  };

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

  const myBest = mine[0]?.live ?? 0;
  const myStage = stageFor(myBest);
  const myMsgs = member ? counts[member.id] ?? 0 : 0;
  const liveStreaks = streaks.filter((s) => liveDays(s) > 0).length;

  const pair = (s: (typeof top)[number], i: number) => {
    const stage = stageFor(s.live);
    const pct = Math.max(3, Math.round((s.live / topDays) * 100));
    const place = s.live > 0 && i < 3 ? i + 1 : 0;
    return (
      <article key={s.id} className="top-pair" data-rank={place || undefined} style={{ "--glow": stage.glow } as React.CSSProperties}>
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
  };

  return (
    <div className="rk ranking-page">
      <header className="rk-head">
        <p className="kicker">GREATNESS 2.0</p>
        <h1 className="title chrome-text">{tr("الترتيب", "RANKING")}</h1>
        <div className="rk-stats">
          <div className="rk-stat" style={{ "--g": myStage.glow } as React.CSSProperties}>
            <Flame size={15} strokeWidth={2.4} />
            <b className="chrome-text">{myBest}</b>
            <span>{tr("أطول ستريك لك", "your best streak")}</span>
          </div>
          <div className="rk-stat">
            <MessagesSquare size={15} strokeWidth={2.4} />
            <b className="chrome-text">{myMsgs}</b>
            <span>{tr("رسائلك", "your messages")}</span>
          </div>
          <div className="rk-stat">
            <Users size={15} strokeWidth={2.4} />
            <b className="chrome-text">{groupDays}</b>
            <span>{tr("ستريك المجموعة", "group streak")}</span>
          </div>
        </div>
      </header>

      <nav className="rk-nav acc-nav" role="tablist" aria-label={tr("أقسام الترتيب", "Ranking sections")}>
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className="acc-tab" onClick={() => go(t.id)}>
            {t.icon} {tr(t.ar, t.en)}
          </button>
        ))}
      </nav>

      <div key={tab} className="tab-pane">
        {tab === "overview" && (
          <>
            <section className="stage-row">
              {STAGES.map((s, i) => (
                <div key={s.id} className="stage-card" data-active={stageFor(myBest).id === s.id}>
                  <StageArt stage={s} className="stage-card-art" alt={lang === "ar" ? s.ar : s.en} />
                  <b style={{ color: s.glow }}>{lang === "ar" ? s.ar : s.en}</b>
                  <span>{i === 0 ? tr("يوم 0", "Day 0") : tr(`${s.days} يوم`, `${s.days} days`)}</span>
                </div>
              ))}
            </section>

            <section className="rk-cards">
              <div className="glass panel rk-card">
                <span className="rk-card-ico"><Users size={16} strokeWidth={2.4} /></span>
                <b className="rk-card-num chrome-text">{groupDays}</b>
                <span className="rk-card-lbl">{tr("أيام المجموعة الحالية", "group days now")}</span>
                <span className="muted text-[.66rem]">{tr("أفضل رقم", "best")}: {group.best}</span>
              </div>
              <div className="glass panel rk-card">
                <span className="rk-card-ico"><Flame size={16} strokeWidth={2.4} /></span>
                <b className="rk-card-num chrome-text">{liveStreaks}</b>
                <span className="rk-card-lbl">{tr("ستريكات مشتعلة", "live streaks")}</span>
                <span className="muted text-[.66rem]">{tr("من", "of")} {Math.floor((MEMBERS.length * (MEMBERS.length - 1)) / 2)} {tr("احتمال", "pairs")}</span>
              </div>
              <div className="glass panel rk-card">
                <span className="rk-card-ico"><Trophy size={16} strokeWidth={2.4} /></span>
                <b className="rk-card-num chrome-text">{topDays}</b>
                <span className="rk-card-lbl">{tr("أعلى ستريك", "top streak")}</span>
                <span className="muted text-[.66rem]">{top[0] ? `${nick(top[0].a)} · ${nick(top[0].b)}` : tr("لا أرقام بعد", "no numbers yet")}</span>
              </div>
            </section>

            <section className="mt-6">
              <div className="section-head">
                <h2><Trophy size={17} strokeWidth={2.4} /> {tr("المنصة", "The podium")}</h2>
                <button className="lg lg-sm" onClick={() => go("streaks")}>{tr("كل الستريكات", "All streaks")}</button>
              </div>
              {!top.length && <div className="glass panel muted text-center text-sm">{tr("لا أرقام بعد.", "No numbers yet.")}</div>}
              <div className="grid gap-3 md:grid-cols-2">{top.slice(0, 3).map(pair)}</div>
            </section>
          </>
        )}

        {tab === "streaks" && (
          <>
            <section>
              <div className="section-head">
                <h2><Flame size={17} strokeWidth={2.4} /> {tr("ستريكك", "Your streaks")}</h2>
                {myBest > 0 && <span className="sec-pill">{tr(`${myBest} يوم`, `${myBest} days`)}</span>}
              </div>
              {!member && <div className="glass panel muted text-center text-sm">{tr("سجّل الدخول لحسابك عشان تشوف ستريكك.", "Sign in to see your streak.")}</div>}
              {member && loading && <div className="glass panel muted text-center text-sm">…</div>}
              {member && !loading && !mine.length && (
                <div className="glass panel muted text-center text-sm">
                  {tr("ما عندك ستريك بعد — ابعت رسالة لأي عضو وخلوه يرد.", "No streak yet — message a member and wait for a reply.")}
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

            <section className="mt-7">
              <div className="section-head"><h2><Trophy size={17} strokeWidth={2.4} /> {tr("أعلى الستريك", "Top streaks")}</h2></div>
              {!top.length && <div className="glass panel muted text-center text-sm">{tr("لا أرقام بعد.", "No numbers yet.")}</div>}
              <div className="grid gap-3 md:grid-cols-2">{top.map(pair)}</div>
            </section>
          </>
        )}

        {tab === "messages" && (
          <section className="glass panel board">
            <div className="section-head">
              <h2><MessagesSquare size={17} strokeWidth={2.4} /> {tr("أكثر رسائل", "Top messages")}</h2>
              <span className="muted text-[.66rem]">{tr("كل الأعضاء", "all members")}</span>
            </div>
            <div className="board-list">
              {topMsg.map(({ m, n }, i) => (
                <MessageRow key={m.id} m={m} n={n} i={i} best={bestMsg} grown={grown} lang={lang} label={tr("الأكثر رسائل", "Most messages")} place={n > 0 && i < 3 ? i + 1 : 0} />
              ))}
            </div>
          </section>
        )}

        {tab === "channels" && (
          <section>
            <div className="section-head"><h2><Hash size={17} strokeWidth={2.4} /> {tr("ستريك القنوات", "Channel streaks")}</h2></div>
            {!myChannels.length && <div className="glass panel muted text-center text-sm">{tr("القنوات ما عندها ستريك بعد.", "No channel streak yet.")}</div>}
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
        )}
      </div>
    </div>
  );
}

function MessageRow({ m, n, i, best, grown, lang, label, place }: { m: (typeof MEMBERS)[number]; n: number; i: number; best: number; grown: boolean; lang: string; label: string; place: number }) {
  const value = useCountUp(n);
  const pct = Math.max(2, Math.round((n / best) * 100));
  return (
    <div className="board-row" data-top={place || undefined} style={{ animationDelay: `${Math.min(i, 8) * 28}ms` }}>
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
