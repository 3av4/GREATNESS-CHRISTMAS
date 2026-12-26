/* eslint-disable @next/next/no-img-element */
"use client";
import Link from "next/link";
import { Flame, MessagesSquare, Trophy, Users } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { MEMBERS, memberById } from "@/lib/members";
import { STAGES, nextStageFor, partnerOf, stageFor, useGroupStreak, useMessageCounts, useStreaks } from "@/lib/streak";

export default function StreakPage() {
  const { tr, lang, member } = useApp();
  const { streaks, loading } = useStreaks();
  const group = useGroupStreak();
  const { counts } = useMessageCounts();

  const mine = member ? streaks.filter((s) => s.a === member.id || s.b === member.id) : [];
  const top = [...streaks].sort((a, b) => (b.days ?? 0) - (a.days ?? 0)).slice(0, 5);
  const topMsg = MEMBERS.map((m) => ({ m, n: counts[m.id] ?? 0 })).sort((a, b) => b.n - a.n).slice(0, 8);
  const bestMsg = topMsg[0]?.n || 1;
  const nick = (id: string) => {
    const m = memberById(id);
    return m ? (lang === "ar" ? m.nick : m.nickEn) : id;
  };

  return (
    <div className="mx-auto max-w-4xl">
      {/* ---------- hero ---------- */}
      <header className="mb-6 text-center">
        <p className="kicker">GREATNESS 2.0</p>
        <h1 className="title chrome-text">STREAK</h1>
        <p className="muted mx-auto mt-1 max-w-md text-sm">
          {tr("كل يوم تكتبون فيه لبعض، الشرارة تكبر. خمس مراحل، ومكان واحد للأبطال.",
              "Every day you write to each other the spark grows. Five stages, one place for the champions.")}
        </p>
      </header>

      <div className="stage-row">
        {STAGES.map((s, i) => (
          <div key={s.id} className="stage-card" data-active={mine.some((x) => stageFor(x.days ?? 0).id === s.id)}>
            <img src={s.img} alt={lang === "ar" ? s.ar : s.en} />
            <b style={{ color: s.glow }}>{lang === "ar" ? s.ar : s.en}</b>
            <span>{i === 0 ? tr("يوم 1", "Day 1") : tr(`${s.days} يوم`, `${s.days} days`)}</span>
          </div>
        ))}
      </div>

      {/* ---------- my streaks ---------- */}
      <section className="mt-6">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-black"><Flame size={18} strokeWidth={2.4} /> {tr("ستريكك", "Your streaks")}</h2>
        {!member && <div className="glass panel muted text-center text-sm">{tr("سجّل الدخول لحسابك عشان تشوف ستريكك.", "Sign in to see your streak.")}</div>}
        {member && loading && <div className="glass panel muted text-center text-sm">…</div>}
        {member && !loading && !mine.length && (
          <div className="glass panel muted text-center text-sm">
            {tr("ما عندك ستريك بعد — ابعت رسالة خاصة لأي عضو وخلوه يرد عليك، وبيطلع ستريككم من اليوم الأول.",
                "No streak yet — send a member a direct message, get a reply, and day one starts.")}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {mine.map((s) => {
            const partner = partnerOf(s, member!.id);
            const days = s.days ?? 0;
            const stage = stageFor(days);
            const next = nextStageFor(days);
            const pct = next ? Math.min(100, Math.round(((days - stage.days) / (next.days - stage.days)) * 100)) : 100;
            return (
              <article key={s.id} className="streak-card">
                <img className="art" src={stage.img} alt="" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <div className="days"><b className="chrome-text">{days}</b><span>{tr("يوم", "days")}</span></div>
                    <div className="min-w-0">
                      <div className="truncate font-black">{s.name || (lang === "ar" ? stage.ar : stage.en)}</div>
                      <div className="muted truncate text-xs">{tr("مع", "with")} {nick(partner)}</div>
                    </div>
                  </div>
                  <div className="streak-bar"><i style={{ width: `${pct}%` }} /></div>
                  <div className="muted mt-1 flex items-center justify-between gap-2 text-[.68rem]">
                    <span>{lang === "ar" ? stage.ar : stage.en}</span>
                    <span>{next ? tr(`بعد ${next.days - days} يوم → ${lang === "ar" ? next.ar : next.en}`, `${next.days - days} to ${next.en}`) : tr("وصلت النهاية", "Max stage")}</span>
                  </div>
                  <Link className="lg lg-sm mt-2" href={`/chat?dm=${partner}`}>{tr("افتح الشات", "Open chat")}</Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ---------- tiers ---------- */}
      <section className="mt-8">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-black"><Trophy size={18} strokeWidth={2.4} /> {tr("التصنيفات", "Tiers")}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="glass panel">
            <h3 className="mb-1 flex items-center gap-2 font-black"><Flame size={16} strokeWidth={2.4} /> {tr("أعلى الستريك", "Top Streaks")}</h3>
            <div className="muted mb-2 text-xs">{tr("أطول ستريك لكل ثنائي", "Longest streak per pair")}</div>
            {!top.length && <p className="muted text-sm">{tr("لا أرقام بعد.", "No numbers yet.")}</p>}
            {top.map((s, i) => (
              <div key={s.id} className="tier-row">
                <span className="medal" data-top={i + 1}>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate"><b>{nick(s.a)}</b> <span className="muted">×</span> <b>{nick(s.b)}</b>
                  {s.name && <span className="muted"> · {s.name}</span>}</span>
                <b className="whitespace-nowrap">{s.days ?? 0} {tr("يوم", "d")}</b>
              </div>
            ))}
          </div>

          <div className="glass panel">
            <h3 className="mb-1 flex items-center gap-2 font-black"><Users size={16} strokeWidth={2.4} /> {tr("ستريك المجموعة", "Group Streak")}</h3>
            <div className="muted mb-3 text-xs">{tr("أطول سلسلة أيام فيها نشاط في القنوات", "Longest run of active days in the channels")}</div>
            <div className="tier-big">
              <b className="num chrome-text">{group.days}</b>
              <div>
                <div className="font-black">{tr("الأيام الحالية", "Current days")}</div>
                <div className="muted text-xs">{tr("أفضل رقم", "Best")}: {group.best}</div>
              </div>
            </div>
          </div>

          <div className="glass panel md:col-span-2">
            <h3 className="mb-1 flex items-center gap-2 font-black"><MessagesSquare size={16} strokeWidth={2.4} /> {tr("الأكثر رسائل", "Top Messages")}</h3>
            <div className="muted mb-2 text-xs">{tr("عدد الرسائل المرسلة من كل عضو", "Messages sent by each member")}</div>
            {topMsg.map(({ m, n }, i) => (
              <div key={m.id} className="tier-row">
                <span className="medal" data-top={i + 1}>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-bold" style={{ color: m.style.nameColor }}>{lang === "ar" ? m.nick : m.nickEn}</span>
                <div className="streak-bar !mt-0 w-24"><i style={{ width: `${Math.round((n / bestMsg) * 100)}%` }} /></div>
                <b className="w-12 text-end whitespace-nowrap">{n}</b>
              </div>
            ))}
          </div>
        </div>
      </section>

      <p className="muted mt-6 text-center text-xs">
        {tr("الستريك يزيد يوماً واحداً كل يوم تكتبون فيه لبعض. المراحل: 1 → 3 → 10 → 30 → 100 يوم.",
            "A streak grows one day each day you both write. Stages: 1 → 3 → 10 → 30 → 100 days.")}
      </p>
    </div>
  );
}
