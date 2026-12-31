"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Conversation, { type Room } from "@/components/chat/Conversation";
import { useApp } from "@/components/AppProvider";
import { useChannels, type Presence } from "@/lib/channels";
import { useValue } from "@/lib/hooks";
import { MEMBERS, memberById } from "@/lib/members";
import { Lock } from "lucide-react";

function Chat() {
  const { tr, lang, member, mode, promptSignIn, markChatRead } = useApp();
  const params = useSearchParams();
  const channels = useChannels();
  const { data: presence } = useValue<Record<string, Presence>>("presence");
  const [sel, setSel] = useState<{ c?: string; dm?: string }>(() => {
    const dm = params.get("dm");
    if (dm) return { dm };
    const c = params.get("c");
    if (c) return { c };
    // coming back to /chat without a link: reopen the room that was open last time
    try {
      const saved = JSON.parse(sessionStorage.getItem("gr_room") ?? "null") as { c?: string; dm?: string } | null;
      if (saved?.dm && memberById(saved.dm)) return { dm: saved.dm };
      if (saved?.c) return { c: saved.c };
    } catch { /* ignore */ }
    return { c: "general" };
  });
  const [side, setSide] = useState(false);
  useEffect(() => {
    try { sessionStorage.setItem("gr_room", JSON.stringify(sel)); } catch { /* ignore */ }
  }, [sel]);

  // while the chat page is open the green dot stays off (new messages are being read live)
  useEffect(() => {
    markChatRead();
    const t = setInterval(markChatRead, 15000);
    return () => clearInterval(t);
  }, [markChatRead]);

  const qc = params.get("c"), qdm = params.get("dm");
  useEffect(() => {
    if (qdm) setSel({ dm: qdm });
    else if (qc) setSel({ c: qc });
  }, [qc, qdm]);

  if (mode === "offline") return <div className="glass panel text-center">{tr("الشات غير متاح في وضع القراءة فقط.", "Chat is unavailable in read-only mode.")}</div>;

  // Never flash the public channel while a DM link is waiting for the session: a private message could land in public.
  if ((qdm || sel.dm) && mode === "loading") return <div className="glass panel text-center">{tr("جارٍ التحميل…", "Loading…")}</div>;

  const other = sel.dm ? memberById(sel.dm) : null;
  const channel = channels.find((c) => c.id === sel.c) ?? channels[0];
  const room: Room = member && other && other.id !== member.id
    ? { kind: "dm", pair: [member.id, other.id].sort().join("__"), other, title: lang === "ar" ? other.nick : other.nickEn }
    : { kind: "channel", id: channel.id, title: `# ${lang === "ar" ? channel.name : channel.nameEn || channel.name}`, locked: channel.locked };

  const statusOf = (id: string) => {
    const mine = Object.values(presence ?? {}).filter((p) => p.memberId === id);
    if (mine.some((p) => p.online)) return { on: true, text: tr("متصل الآن", "Online") };
    const last = Math.max(0, ...mine.map((p) => p.lastSeen ?? 0));
    return { on: false, text: last ? `${tr("آخر ظهور", "Last seen")} ${new Date(last).toLocaleString(lang === "ar" ? "ar" : "en", { dateStyle: "short", timeStyle: "short" })}` : "" };
  };
  const guests = Object.values(presence ?? {}).filter((p) => p.online && !p.memberId).length;
  const pick = (v: { c?: string; dm?: string }) => { setSel(v); setSide(false); };

  return (
    <div className="chat chat-page" data-side={side}>
      <aside className="glass chat-side">
        <p className="kicker">GREATNESS CHAT</p>
        <h2 className="my-2 font-black">{tr("القنوات", "Channels")}</h2>
        {channels.map((c) => (
          <button key={c.id} className="side-item" aria-current={room.kind === "channel" && room.id === c.id} onClick={() => pick({ c: c.id })}>
            <>{c.locked ? <Lock size={13} strokeWidth={2.4} className="ic-inline" /> : <span className="muted">#</span>} {lang === "ar" ? c.name : c.nameEn || c.name}</>
          </button>
        ))}
        <h2 className="mt-4 mb-2 font-black">{tr("الرسائل الخاصة", "Direct messages")}</h2>
        {MEMBERS.filter((m) => m.id !== member?.id).map((m) => {
          const s = statusOf(m.id);
          return (
            <button key={m.id} className="side-item" aria-current={room.kind === "dm" && room.other.id === m.id} onClick={() => (member ? pick({ dm: m.id }) : promptSignIn(tr("الرسائل الخاصة للأعضاء فقط.", "Direct messages are for members only.")))}>
              <span className={`online-dot ${s.on ? "on" : ""}`} />
              <span className="min-w-0">
                <span className="block">{lang === "ar" ? m.nick : m.nickEn}</span>
                <span className="muted block truncate text-[.68rem] font-normal">{s.text}</span>
              </span>
            </button>
          );
        })}
        {guests > 0 && <p className="muted mt-3 text-xs">{tr("زوار متصلون:", "Guests online:")} {guests}</p>}
      </aside>
      <Conversation key={room.kind === "dm" ? room.pair : room.id} room={room} onBack={() => setSide(true)} />
    </div>
  );
}

export default function ChatPage() {
  return <Suspense><Chat /></Suspense>;
}
