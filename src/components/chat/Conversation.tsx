/* eslint-disable @next/next/no-img-element */
"use client";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { onDisconnect, push, ref, remove, serverTimestamp, set, update } from "firebase/database";
import { ensureAuth, fbDb } from "@/lib/firebase";
import { entries, useValue } from "@/lib/hooks";
import { compressImage, compressPhoto } from "@/lib/image";
import { MEMBERS, memberById, type Member } from "@/lib/members";
import { notify } from "@/lib/notify";
import { MAX_STICKER_CHARS, STICKER_MAX_PX, isStickerImage, useStickers } from "@/lib/stickers";
import { useEscapedPair } from "@/lib/mascot";
import { bumpRoom, roomKeyOf } from "@/lib/roomStats";
import { MASCOT_GAP, mascotPostDue, mascotPostText, markMascotPosted, postAsMascot } from "@/lib/mascotPost";
import { stageFor } from "@/lib/streak";
import StageArt from "@/components/streak/StageArt";
import { bumpMessages, liveDays, pairKeyOf, renameChannel, renamePair, touchChannelStreak, touchGroupStreak, touchPairStreak, useChannelStreaks, useStreaks } from "@/lib/streak";
import StreakMascot from "@/components/streak/StreakMascot";
import { useApp } from "@/components/AppProvider";
import { Check, CheckCheck, Flame, ImagePlus, Lock, Menu, Pencil, Pin, PinOff, Reply, Search, Send, Smile, Snowflake, Sticker, Trash2, VolumeX, X } from "lucide-react";

export type Message = {
  id: string; uid: string; memberId?: string; name: string; text?: string; image?: string; sticker?: string;
  replyTo?: { id: string; name: string; text: string }; createdAt: number; editedAt?: number; pinned?: boolean;
  /** written by the streak itself in a public chat */
  mascot?: boolean;
  reactions?: Record<string, Record<string, boolean>>;
};
export type Room = { kind: "channel"; id: string; title: string; locked?: boolean } | { kind: "dm"; pair: string; other: Member; title: string };

// anti-spam budget for the whole tab (shared by every room, survives a reload)
const SPAM_WINDOW = 15000;
const SPAM_GAP = 980;
const SPAM_MAX = 7;
const SPAM_KEY = "gr_spam_log";

const EMOJI = "😀 😂 🤣 😊 😍 😎 🤔 😭 😡 🥶 🤝 👏 🙏 💪 👀 🔥 ❄️ ⚡ 👑 💎 ⭐ 🌙 ❤️ 💙 💔 ✅ ❌ 🎉 🎤 🎮 ⚽ 🕊️".split(" ");
const QUICK = ["❄️", "❤️", "😂", "🔥", "👑", "👍"];
export const handleOf = (m: Member) => m.nick.split(" / ")[0];
const HANDLES = new RegExp(`(@(?:${MEMBERS.map(handleOf).join("|")}))`, "g");

function RichText({ text }: { text: string }) {
  return <>{text.split(HANDLES).map((p, i) => (i % 2 ? <span key={i} className="mention">{p}</span> : <Fragment key={i}>{p}</Fragment>))}</>;
}

export default function Conversation({ room, onBack }: { room: Room; onBack: () => void }) {
  const { tr, lang, member, user, displayName, mode, isStaff, isOwnerRole, toast, promptSignIn, reportDbError } = useApp();
  const base = room.kind === "dm" ? `dms/${room.pair}` : null;
  const msgPath = base ? `${base}/messages` : `messages/${(room as { id: string }).id}`;
  const typingPath = base ? `${base}/typing` : `typing/${(room as { id: string }).id}`;
  const readsPath = base ? `${base}/reads` : `channelReads/${(room as { id: string }).id}`;
  const ready = room.kind === "channel" || !!member;

  const [limit, setLimit] = useState(20);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const keepOffset = useRef<number | null>(null);
  const { data, error } = useValue<Record<string, Omit<Message, "id">>>(ready ? msgPath : null, limit);
  const { data: typing } = useValue<Record<string, { name: string; at: number }>>(ready ? typingPath : null);
  const { data: reads } = useValue<Record<string, number | { name: string; at: number }>>(ready ? readsPath : null);
  const { data: mutes } = useValue<Record<string, unknown>>(member ? "mutes" : null);
  const { stickers } = useStickers();
  const { streaks } = useStreaks();
  const { streaks: channelStreaks } = useChannelStreaks();
  const escaped = useEscapedPair();
  const counterKey = roomKeyOf(room.kind === "channel" ? "channel" : "pair", room.kind === "channel" ? room.id : room.pair);
  const dmPairKey = room.kind === "dm" && member ? pairKeyOf(member.id, room.other.id) : null;
  const dmStreak = dmPairKey ? streaks.find((s) => s.id === dmPairKey) : undefined;
  const dmDays = liveDays(dmStreak);
  const chStreak = room.kind === "channel" ? channelStreaks.find((s) => s.id === room.id) : undefined;
  const chDays = liveDays(chStreak);
  const messages = useMemo(() => (entries<Omit<Message, "id">>(data) as Message[]).sort((a, b) => a.createdAt - b.createdAt), [data]);

  // The streak writes into the public chat by itself, like a member would, but rarely: the first
  // message lands 3–8 minutes after somebody opens the channel and then at most one per 30 min.
  const channelId = room.kind === "channel" ? room.id : null;
  const channelLocked = room.kind === "channel" && !!room.locked && !isStaff;
  useEffect(() => {
    if (!channelId || !member || mode !== "member" || channelLocked) return;
    if (!mascotPostDue(channelId)) return;
    const wait = 180000 + Math.random() * 300000;
    const timer = setTimeout(() => {
      if (!mascotPostDue(channelId)) return;
      markMascotPosted(channelId);
      postAsMascot(`messages/${channelId}`, mascotPostText(), roomKeyOf("channel", channelId)).catch(() => { /* offline / rules */ });
    }, wait);
    return () => clearTimeout(timer);
  }, [channelId, channelLocked, member, mode]);

  const [text, setText] = useState("");
  const [reply, setReply] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [panel, setPanel] = useState<null | "emoji" | "sticker">(null);
  const [search, setSearch] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);
  // Remembers whether the view is parked at the newest message, so leaving and coming back
  // (or receiving a message) keeps you at the bottom instead of the top of the history.
  const atBottom = useRef(true);
  const jumpedToEnd = useRef(false);
  const uid = user?.uid;
  const muted = !!uid && !!mutes?.[uid];
  const locked = room.kind === "channel" && room.locked && !isStaff;

  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 2000); return () => clearInterval(t); }, []);

  const count = messages.length;
  const lastId = messages[count - 1]?.id;
  // `count >= limit` alone asked for another page even when exactly 20 messages exist; once a
  // bigger page comes back with the same number of rows there is nothing older to fetch.
  const [noMore, setNoMore] = useState(false);
  const hasOlder = count >= limit && !noMore;

  // the room changed → back to the newest 20 messages
  useEffect(() => { setLimit(20); setLoadingOlder(false); keepOffset.current = null; setNoMore(false); }, [msgPath]);

  // scrolled to the very top → fetch the previous page and keep the reader where they were
  const onScroll = () => {
    const el = list.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    if (el.scrollTop > 40 || loadingOlder || !hasOlder || data === undefined) return;
    keepOffset.current = el.scrollHeight - el.scrollTop;
    setLoadingOlder(true);
    setLimit((l) => l + 20);
  };

  useEffect(() => {
    if (loadingOlder && count <= limit - 20) setNoMore(true);
    const el = list.current;
    if (!el || keepOffset.current === null) return;
    el.scrollTop = el.scrollHeight - keepOffset.current;
    keepOffset.current = null;
    setLoadingOlder(false);
  }, [count, limit]);

  // a hard spam limit: no flooding, no double-taps.
  // 1.4x stricter than the first version (700 ms / 10 per 15 s -> 980 ms / 7 per 15 s), and the
  // log is kept in sessionStorage so reloading the tab does not give a fresh allowance.
  const sendLog = useRef<number[] | null>(null);
  const spamCheck = () => {
    const now = Date.now();
    if (sendLog.current === null) {
      let saved: number[] = [];
      try {
        const raw = JSON.parse(sessionStorage.getItem(SPAM_KEY) ?? "[]") as unknown;
        if (Array.isArray(raw)) saved = raw.filter((t): t is number => typeof t === "number" && Number.isFinite(t));
      } catch { saved = []; }
      sendLog.current = saved;
    }
    const log = sendLog.current.filter((t) => now - t < SPAM_WINDOW);
    sendLog.current = log;
    const last = log[log.length - 1];
    if (last !== undefined && now - last < SPAM_GAP) {
      toast(tr("اسكت تراك أشغلتنا… على راحتك شوية.", "Quiet — you're flooding us. Slow down."));
      return false;
    }
    if (log.length >= SPAM_MAX) {
      toast(tr(`اسكت تراك أشغلتنا. حد الرسائل: ${SPAM_MAX} كل ${SPAM_WINDOW / 1000} ثانية.`,
        `Quiet — you're flooding us. Limit: ${SPAM_MAX} messages per ${SPAM_WINDOW / 1000} seconds.`));
      return false;
    }
    log.push(now);
    try { sessionStorage.setItem(SPAM_KEY, JSON.stringify(log)); } catch { /* private mode */ }
    return true;
  };

  // shared images load after the first paint and change the height of the list
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const onLoad = () => { if (atBottom.current) el.scrollTop = el.scrollHeight; };
    el.addEventListener("load", onLoad, true);
    return () => el.removeEventListener("load", onLoad, true);
  }, []);

  useEffect(() => {
    const el = list.current;
    const loaded = data !== undefined;
    // The very first render of a room (after opening the chat page again) always lands on the
    // newest message; afterwards we only follow updates while the reader is already at the end.
    const firstVisit = !jumpedToEnd.current && (loaded || count > 0);
    if (el && (firstVisit || atBottom.current || messages[count - 1]?.uid === uid)) {
      el.scrollTop = el.scrollHeight;
      atBottom.current = true;
    }
    if (firstVisit) jumpedToEnd.current = true;
    // mark as read
    if (!lastId || document.hidden) return;
    if (base && member) set(ref(fbDb(), `${base}/reads/${member.id}`), serverTimestamp()).catch(() => {});
    else if (!base && uid) set(ref(fbDb(), `${readsPath}/${uid}`), { name: displayName, at: serverTimestamp() }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, uid]);

  const typingNames = Object.entries(typing ?? {}).filter(([k, v]) => k !== uid && now - v.at < 6000).map(([, v]) => v.name);

  const onType = (v: string) => {
    setText(v);
    if (uid && !editing && Date.now() - lastTyping.current > 2500) {
      lastTyping.current = Date.now();
      const r = ref(fbDb(), `${typingPath}/${uid}`);
      onDisconnect(r).remove().catch(() => {});
      set(r, { name: displayName, at: serverTimestamp() }).catch(() => {});
    }
  };

  const fail = (e: unknown) => {
    reportDbError(e);
    const code = (e as { code?: string }).code ?? "";
    toast(code.includes("admin-restricted") || code.includes("operation-not-allowed")
      ? tr("دخول الزوار غير مفعّل في Firebase (Anonymous).", "Guest (Anonymous) sign-in is not enabled in Firebase.")
      : tr("تعذّر تنفيذ العملية. تحقق من الصلاحيات والاتصال.", "Action failed. Check permissions and connection."));
  };

  /** its card's «ابعتها للشات»: the streak writes the message, not the member who pressed it */
  const postQuote = async (quote: string) => {
    if (mode === "offline") return toast(tr("وضع القراءة فقط.", "Read-only mode."));
    try {
      await postAsMascot(msgPath, quote, counterKey);
      toast(tr("الستريك كتب بالشات ✓", "The streak wrote in the chat ✓"));
      // show it where it landed: the chat jumps to the newest message
      setTimeout(() => {
        const el = list.current;
        if (!el) return;
        atBottom.current = true;
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      }, 600);
    } catch { toast(tr("تعذّر الإرسال. تحقّق من الاتصال.", "Could not send. Check the connection.")); }
  };

  const send = async (extra: Partial<Message> = {}) => {
    // `extra.text` lets the mascot quote its book into the chat without touching the composer
    const direct = (extra.text ?? "").trim();
    const body = direct || text.trim();
    if (!body && !extra.image && !extra.sticker) return;
    if (mode === "offline") return toast(tr("وضع القراءة فقط.", "Read-only mode."));
    if (!editing && !spamCheck()) return;
    setBusy(true);
    try {
      const u = await ensureAuth();
      if (editing) {
        await update(ref(fbDb(), `${msgPath}/${editing.id}`), { text: body.slice(0, 2000), editedAt: serverTimestamp() });
        setEditing(null); setText("");
      } else {
        const msg = {
          uid: u.uid, memberId: member?.id ?? null, name: displayName,
          text: extra.sticker || extra.image ? null : body.slice(0, 2000),
          replyTo: reply ? { id: reply.id, name: reply.name, text: previewOf(reply).slice(0, 90) } : null,
          createdAt: serverTimestamp(), ...extra,
        };
        const target = push(ref(fbDb(), msgPath));
        if (!extra.image && !extra.sticker) setText("");
        setReply(null); setPanel(null);
        await set(target, msg);
        bumpRoom(counterKey);
        remove(ref(fbDb(), `${typingPath}/${u.uid}`)).catch(() => {});
        lastTyping.current = 0;
        if (member) {
          const preview = extra.sticker ? (isStickerImage(extra.sticker) ? tr("ملصق", "Sticker") : extra.sticker) : extra.image ? tr("صورة", "image") : body;
          if (room.kind === "dm") notify([room.other.id], "dm", member.nick, preview, `/chat?dm=${member.id}`);
          else {
            const url = `/chat?c=${room.id}`;
            const mentioned = MEMBERS.filter((m) => m.id !== member.id && body.includes("@" + handleOf(m))).map((m) => m.id);
            if (mentioned.length) notify(mentioned, "mention", `@ ${member.nick}`, preview, url);
            if (reply?.memberId && reply.memberId !== member.id && !mentioned.includes(reply.memberId)) notify([reply.memberId], "reply", member.nick, preview, url);
            // everyone else gets a plain "new message" notification (bell + phone push)
            const handled = new Set([...mentioned, ...(reply?.memberId ? [reply.memberId] : [])]);
            const rest = MEMBERS.map((m) => m.id).filter((id) => id !== member.id && !handled.has(id));
            // bell only: pushing 7 phones for every message in a busy channel was pure noise
            if (rest.length) notify(rest, "chat", `${member.nick} · ${room.title}`, preview, url, { push: false });
          }
          // streak bookkeeping: message totals, the pair streak (DM) and the group tier
          bumpMessages(member.id);
          if (room.kind === "dm") touchPairStreak(member.id, room.other.id);
          else {
            // public channels build a streak of their own, exactly like a DM
            touchChannelStreak(room.id, member.id);
            touchGroupStreak();
          }
        }
      }
    } catch (e) {
      if (body && !editing) setText(body);
      // the message never landed: give the allowance back so a failed send does not eat the budget
      if (!editing && sendLog.current?.length) {
        sendLog.current.pop();
        try { sessionStorage.setItem(SPAM_KEY, JSON.stringify(sendLog.current)); } catch { /* private mode */ }
      }
      fail(e);
    }
    setBusy(false);
  };

  const lastReact = useRef(0);
  const react = async (m: Message, emoji: string) => {
    if (mode === "offline") return;
    // reactions used to be unlimited and each one rings the author's phone
    const now = Date.now();
    if (now - lastReact.current < 700) return;
    lastReact.current = now;
    try {
      const u = await ensureAuth();
      const r = ref(fbDb(), `${msgPath}/${m.id}/reactions/${emoji}/${u.uid}`);
      if (m.reactions?.[emoji]?.[u.uid]) await remove(r);
      else {
        await set(r, true);
        if (member && m.memberId && m.memberId !== member.id) {
          notify([m.memberId], "reaction", `${emoji} ${member.nick}`, m.text ?? "", room.kind === "dm" ? `/chat?dm=${member.id}` : `/chat?c=${room.id}`);
        }
      }
    } catch (e) { fail(e); }
    setActive(null);
  };

  // ---------- shared sticker library ----------
  const uploadSticker = async (file: File) => {
    if (!member) return promptSignIn(tr("رفع الملصقات متاح للأعضاء.", "Uploading stickers is for members."));
    if (mode === "offline") return toast(tr("وضع القراءة فقط.", "Read-only mode."));
    try {
      const image = await compressPhoto(file, STICKER_MAX_PX, MAX_STICKER_CHARS - 2000);
      await set(push(ref(fbDb(), "stickers")), { image, memberId: member.id, createdAt: serverTimestamp() });
      toast(tr("أُضيف الملصق وصار متاحاً للجميع.", "Sticker added — available to everyone."));
    } catch (e) {
      fail(e);
      toast(tr("تعذّر رفع الملصق. جرّب صورة أخرى أو تأكد من نشر القواعد.", "Could not upload the sticker. Try another image or publish the rules."));
    }
  };
  // staff can remove any sticker, a member can remove their own
  const canEditSticker = (s: { memberId?: string }) => isStaff || (!!member && s.memberId === member.id);
  const removeSticker = async (id: string) => {
    if (!confirm(tr("حذف هذا الملصق من قائمة الجميع؟", "Remove this sticker for everyone?"))) return;
    try { await remove(ref(fbDb(), `stickers/${id}`)); toast(tr("حُذف الملصق.", "Sticker removed.")); } catch (e) { fail(e); }
  };

  const canModerate = (m: Message) => room.kind === "channel" && isStaff && !(isOwnerRole && m.memberId === "m_abd1");
  const pinned = messages.filter((m) => m.pinned);
  const shown = search ? messages.filter((m) => (m.text ?? "").toLowerCase().includes(search.toLowerCase()) || m.name.includes(search)) : messages;
  const mentionQuery = /(?:^|\s)@([^\s@]*)$/.exec(text)?.[1];
  const suggestions = mentionQuery !== undefined && room.kind === "channel" ? MEMBERS.filter((m) => handleOf(m).startsWith(mentionQuery) || m.nickEn.toLowerCase().startsWith(mentionQuery.toLowerCase())) : [];
  // the streak borrows the member's uid to post; that must not turn into "your last message"
  const myLast = [...messages].reverse().find((m) => m.uid === uid && !m.mascot);
  // Who actually saw my last message — names, in the order they opened it (guests included).
  const seenBy = useMemo(() => {
    if (!myLast || room.kind === "dm") return [] as string[];
    const stamp = myLast.createdAt;
    return Object.entries(reads ?? {})
      .filter(([k, v]) => k !== uid && !!v && typeof v === "object" && (v as { at: number }).at >= stamp)
      .sort((a, b) => (a[1] as { at: number }).at - (b[1] as { at: number }).at)
      .map(([, v]) => ((v as { name?: string }).name ?? "").trim())
      .filter(Boolean);
  }, [reads, myLast, room, uid]);
  const sentTick = <><Check size={12} strokeWidth={2.6} className="ic-inline" />{tr("أُرسلت", "Sent")}</>;
  const readLabel = (): ReactNode => {
    if (!myLast) return null;
    if (room.kind === "dm") {
      const isRead = Number(reads?.[room.other.id] ?? 0) >= myLast.createdAt;
      return isRead
        ? <><CheckCheck size={12} strokeWidth={2.6} className="ic-inline" />{tr("قرأها", "Read by")} {room.other.nick}</>
        : sentTick;
    }
    if (!seenBy.length) return sentTick;
    const MAX = 4;
    return (
      <>
        <CheckCheck size={12} strokeWidth={2.6} className="ic-inline" />
        {tr("تمت مشاهدة من", "Seen by")} {seenBy.slice(0, MAX).join("، ")}
        {seenBy.length > MAX ? ` ${tr(`و ${seenBy.length - MAX} آخرين`, `+${seenBy.length - MAX}`)}` : ""}
      </>
    );
  };
  // short description of a message for previews — never the raw base64 of a sticker or photo
  const previewOf = (m: { text?: string | null; sticker?: string | null; image?: string | null }) =>
    m.text ?? (m.sticker ? (isStickerImage(m.sticker) ? tr("ملصق", "Sticker") : m.sticker) : tr("صورة", "image"));
  const fmt = (t: number) => new Date(t).toLocaleTimeString(lang === "ar" ? "ar" : "en", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="glass chat-main">
      <header className="chat-header flex items-center gap-2 border-b border-[var(--line)] p-2">
        <button className="lg lg-sm lg-round min-[900px]:!hidden" onClick={onBack} aria-label={tr("رجوع", "Back")}><Menu /></button>
        <b className="flex flex-1 items-center gap-1 truncate">{room.title} {room.kind === "dm" && <Lock size={13} strokeWidth={2.4} />}
          {((room.kind === "dm" && dmStreak) || (room.kind === "channel" && chStreak)) && (
            <span className="streak-chip" title={tr("ستريك هذا الشات — من أول يوم تتبادلون فيه الرسائل", "This chat's streak — live from day zero")}>
              <Flame size={12} strokeWidth={2.6} /> {room.kind === "dm" ? dmDays : chDays}
            </span>
          )}</b>
        {search !== null && <input autoFocus className="field !min-h-8 !w-40 !py-1 text-sm" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr("بحث…", "Search…")} />}
        <button className="lg lg-sm lg-round" onClick={() => setSearch(search === null ? "" : null)} aria-label={tr("بحث", "Search")}><Search /></button>
      </header>
      {pinned.length > 0 && search === null && (
        <button className="truncate border-b border-[var(--line)] px-3 py-1 text-start text-xs" onClick={() => document.getElementById(`m-${pinned[pinned.length - 1].id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}>
          <Pin size={12} strokeWidth={2.4} className="ic-inline" />({pinned.length}) {pinned[pinned.length - 1].name}: {previewOf(pinned[pinned.length - 1])}
        </button>
      )}
      <div className="messages" ref={list} onScroll={onScroll}>
        {error && <p className="error m-auto">{tr("لا يمكن قراءة هذه المحادثة حاليًا.", "This conversation can't be read right now.")}</p>}
        {!error && data === undefined && <p className="muted m-auto">{tr("جارٍ التحميل…", "Loading…")}</p>}
        {!error && data !== undefined && loadingOlder && <p className="muted text-center text-xs">{tr("جارٍ تحميل الأقدم…", "Loading older…")}</p>}
        {!error && data !== undefined && !loadingOlder && hasOlder && <p className="muted text-center text-[.7rem]">{tr("↑ اسحب فوق لعرض الرسائل الأقدم", "↑ scroll up for older messages")}</p>}
        {!error && data === null && <p className="muted m-auto">{tr("لا رسائل بعد. ابدأ الحديث.", "No messages yet. Start the conversation.")}</p>}
        {shown.map((m) => {
          const mine = m.uid === uid && !m.mascot;
          const isStreak = !!m.mascot;
          const author = isStreak ? null : memberById(m.memberId);
          return (
            <div key={m.id} id={`m-${m.id}`} className={`msg ${mine ? "mine" : ""} ${member && m.text?.includes("@" + handleOf(member)) ? "mentioned" : ""}`} onClick={() => setActive(active === m.id ? null : m.id)}>
              <div className="msg-head">
                <span
                  className={`msg-ava${isStreak ? " streak" : author ? "" : " guest"}`}
                  style={author ? { borderColor: author.style.borderColor } : undefined}
                  aria-hidden="true"
                >
                  {isStreak
                    ? <StageArt stage={stageFor(room.kind === "channel" ? chDays : dmDays)} className="msg-ava-art" />
                    : author
                      ? <img src={author.image} alt="" loading="lazy" decoding="async" />
                      : <i>{(m.name || "?").trim().charAt(0)}</i>}
                </span>
                <b style={{ color: isStreak ? stageFor(room.kind === "channel" ? chDays : dmDays).glow : author?.style.nameColor }}>{author ? (lang === "ar" ? author.nick : author.nickEn) : m.name}</b>
                {isStreak && <span className="streak-flag"><Snowflake size={10} strokeWidth={2.8} /> {tr("الستريك", "the streak")}</span>}
                {!author && !isStreak && <span className="muted">({tr("زائر", "guest")})</span>}
                <span className="muted">{fmt(m.createdAt)}{m.editedAt ? ` · ${tr("مُعدّلة", "edited")}` : ""}{m.pinned && <Pin size={11} strokeWidth={2.4} className="ic-inline" />}</span>
              </div>
              {m.replyTo && <div className="muted mb-1 border-s-2 border-[var(--cyan)] ps-2 text-xs">{m.replyTo.name}: {m.replyTo.text}</div>}
              {m.text && <div className="whitespace-pre-wrap" dir="auto"><RichText text={m.text} /></div>}
              {m.sticker && (isStickerImage(m.sticker)
                ? <img className="msg-sticker" src={m.sticker} alt={tr("ملصق", "Sticker")} />
                : <div className="sticker">{m.sticker}</div>)}
              {m.image?.startsWith("data:image/") && <img className="shared" src={m.image} alt={tr("صورة مشاركة", "Shared image")} />}
              {m.reactions && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {Object.entries(m.reactions).map(([e, who]) => (
                    <button key={e} className={`reaction ${uid && who[uid] ? "me" : ""}`} onClick={(ev) => { ev.stopPropagation(); react(m, e); }}>{e} {Object.keys(who).length}</button>
                  ))}
                </div>
              )}
              {active === m.id && mode !== "offline" && (
                <div className="mt-2 flex flex-wrap gap-1" onClick={(e) => e.stopPropagation()}>
                  {QUICK.map((e) => <button key={e} className="lg lg-sm lg-round" aria-label={tr(`تفاعل ${e}`, `React ${e}`)} onClick={() => react(m, e)}>{e}</button>)}
                  <button className="lg lg-sm" onClick={() => { setReply(m); setEditing(null); setActive(null); }}><Reply /> {tr("رد", "Reply")}</button>
                  {mine && m.text && <button className="lg lg-sm" onClick={() => { setEditing(m); setReply(null); setText(m.text!); setActive(null); }}><Pencil /> {tr("تعديل", "Edit")}</button>}
                  {(mine || canModerate(m)) && <button className="lg lg-sm lg-danger" onClick={() => { if (confirm(tr("حذف الرسالة؟", "Delete message?"))) remove(ref(fbDb(), `${msgPath}/${m.id}`)).catch(fail); }}><Trash2 /> {tr("حذف", "Delete")}</button>}
                  {canModerate(m) && <button className="lg lg-sm" onClick={() => update(ref(fbDb(), `${msgPath}/${m.id}`), { pinned: !m.pinned || null }).catch(fail)}>{m.pinned ? <PinOff /> : <Pin />} {m.pinned ? tr("إلغاء التثبيت", "Unpin") : tr("تثبيت", "Pin")}</button>}
                  {canModerate(m) && !mine && <button className="lg lg-sm" onClick={() => set(ref(fbDb(), `mutes/${m.uid}`), mutes?.[m.uid] ? null : { name: m.name, at: serverTimestamp() }).then(() => toast(tr("تم", "Done"))).catch(fail)}><VolumeX /> {mutes?.[m.uid] ? tr("إلغاء الكتم", "Unmute") : tr("كتم", "Mute")}</button>}
                </div>
              )}
              {m.id === myLast?.id && <div className="muted mt-1 text-[.65rem]" title={seenBy.join("، ")}>{readLabel()}</div>}
            </div>
          );
        })}
      </div>
      <div className="muted h-5 px-3 text-xs">{typingNames.length > 0 && `${typingNames.slice(0, 3).join("، ")} ${tr("يكتب…", "is typing…")}`}</div>
      {muted || locked || mode === "offline" ? (
        <div className="composer muted flex items-center justify-center gap-1.5 text-center">{muted ? <><VolumeX size={16} strokeWidth={2} />{tr("أنت مكتوم من المشرفين.", "You have been muted by moderators.")}</> : mode === "offline" ? tr("وضع القراءة فقط.", "Read-only mode.") : <><Lock size={16} strokeWidth={2} />{tr("القناة مقفلة.", "This channel is locked.")}</>}</div>
      ) : (
        <div className="composer">
          {(reply || editing) && (
            <div className="mb-1 flex items-center gap-2 text-xs">
              <span className="flex flex-1 items-center gap-1 truncate">{editing ? <><Pencil size={14} strokeWidth={2.2} />{tr("تعديل الرسالة", "Editing message")}</> : <><Reply size={14} strokeWidth={2.2} />{reply!.name}: {previewOf(reply!)}</>}</span>
              <button className="lg lg-sm lg-round" onClick={() => { setReply(null); if (editing) setText(""); setEditing(null); }}><X /></button>
            </div>
          )}
          {suggestions.length > 0 && (
            <div className="lg-group mb-1">
              {suggestions.map((m) => <button key={m.id} className="lg lg-sm" onClick={() => setText(text.replace(/@[^\s@]*$/, `@${handleOf(m)} `))}>@{handleOf(m)}</button>)}
            </div>
          )}
          {panel === "emoji" && <div className="picker">{EMOJI.map((e) => <button key={e} aria-label={tr(`إيموجي ${e}`, `Emoji ${e}`)} onClick={() => setText(text + e)}>{e}</button>)}</div>}
          {panel === "sticker" && (
            <div className="picker stickers">
              {stickers.map((s) => (
                <div key={s.id} className="sticker-tile">
                  <button className="sticker-use" onClick={() => send({ sticker: s.image })} aria-label={tr("إرسال الملصق", "Send sticker")}>
                    <img src={s.image} alt="" />
                  </button>
                  {canEditSticker(s) && (
                    <button className="sticker-del" onClick={() => removeSticker(s.id)} aria-label={tr("حذف الملصق", "Delete sticker")}>
                      <Trash2 size={12} strokeWidth={2.8} />
                    </button>
                  )}
                </div>
              ))}
              {member ? (
                <label className="sticker-tile add" aria-label={tr("رفع ملصق", "Upload sticker")} title={tr("رفع ملصق جديد", "Upload a new sticker")}>
                  <ImagePlus />
                  <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                    const input = e.currentTarget;
                    const file = input.files?.[0];
                    input.value = "";
                    if (file) await uploadSticker(file);
                  }} />
                </label>
              ) : (
                <button className="sticker-tile add" onClick={() => promptSignIn(tr("رفع الملصقات متاح للأعضاء.", "Uploading stickers is for members."))} aria-label={tr("رفع ملصق", "Upload sticker")}>
                  <ImagePlus />
                </button>
              )}
              {!stickers.length && <p className="muted col-span-full py-2 text-xs">{tr("لا ملصقات بعد — ارفع أول ملصق ليستخدمه الجميع.", "No stickers yet — upload the first one for everyone.")}</p>}
            </div>
          )}
          <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <button type="button" className="lg lg-round" onClick={() => setPanel(panel === "emoji" ? null : "emoji")} aria-label="Emoji"><Smile /></button>
            <button type="button" className="lg lg-round" onClick={() => setPanel(panel === "sticker" ? null : "sticker")} aria-label={tr("ملصقات", "Stickers")}><Sticker /></button>
            <label className="lg lg-round" aria-label={tr("صورة", "Image")}>
              <ImagePlus />
              <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (!member) return promptSignIn(tr("إرسال الصور متاح للأعضاء.", "Sending images is for members."));
                try { await send({ image: await compressImage(file) }); } catch { toast(tr("تعذّر تجهيز الصورة.", "Could not process the image.")); }
              }} />
            </label>
            <input className="field min-w-0" value={text} maxLength={2000} dir="auto" onChange={(e) => onType(e.target.value)} placeholder={tr("اكتب رسالة…", "Write a message…")} />
            <button className="lg lg-primary lg-round" disabled={busy || !text.trim()} aria-label={tr("إرسال", "Send")}><Send /></button>
          </form>
        </div>
      )}
      {room.kind === "dm" && member && dmPairKey && dmStreak && (
        escaped === `pair:${dmPairKey}`
          ? <div className="muted px-3 py-1 text-center text-xs">{tr(`هرب… لاقيه في الصفحات ورجّعه لشاته.`, `${dmStreak.name ?? "It"} escaped… find it on the pages and bring it back.`)}</div>
          : <StreakMascot key={dmPairKey} id={dmPairKey} kind="pair" title={room.other.nick} days={dmDays} name={dmStreak.name} href={`/chat?dm=${room.other.id}`} onRename={(n) => renamePair(dmPairKey, n, member.id)} onPost={postQuote} />
      )}
      {room.kind === "channel" && member && chStreak && (
        escaped === `channel:${room.id}`
          ? <div className="muted px-3 py-1 text-center text-xs">{tr(`هرب… لاقيه في الصفحات ورجّعه لشاته.`, `${chStreak.name ?? "It"} escaped… find it on the pages and bring it back.`)}</div>
          : <StreakMascot key={`c-${room.id}`} id={room.id} kind="channel" title={room.title} days={chDays} name={chStreak.name} href={`/chat?c=${room.id}`} onRename={(n) => renameChannel(room.id, n, member.id)} onPost={postQuote} />
      )}
    </div>
  );
}
