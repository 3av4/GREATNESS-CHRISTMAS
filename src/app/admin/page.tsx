/* eslint-disable @next/next/no-img-element */
"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { get, push, ref, remove, serverTimestamp, set, update } from "firebase/database";
import { useApp } from "@/components/AppProvider";
import { useChannels, type Channel, type Presence } from "@/lib/channels";
import { fbDb } from "@/lib/firebase";
import { entries, useValue } from "@/lib/hooks";
import { compressImage } from "@/lib/image";
import { MEMBERS, RANKS, SUPER_ID } from "@/lib/members";
import { useNews, type News } from "@/lib/news";
import { notify, type NoticeType } from "@/lib/notify";
import { useStickers } from "@/lib/stickers";
import { Image as ImageIcon, Lock, Megaphone, Pencil, Pin, PinOff, Trash2 } from "lucide-react";

/** Runs a database write and reports success/failure. Rules enforce the real permissions. */
function useAction() {
  const { tr, toast, reportDbError } = useApp();
  return async (op: () => Promise<unknown>) => {
    try { await op(); toast(tr("تم", "Done")); return true; }
    catch (e) { reportDbError(e); toast(tr("رفضت قاعدة البيانات العملية.", "The database rejected this action.")); return false; }
  };
}
const del = (path: string) => remove(ref(fbDb(), path));

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return <div className="admin-stat glass panel text-center"><div className="stat chrome-text">{value}</div><div className="muted text-sm">{label}</div></div>;
}
function ChannelCount({ channel }: { channel: Channel }) {
  const { data } = useValue<Record<string, unknown>>(`messages/${channel.id}`, 500);
  const n = Object.keys(data ?? {}).length;
  return <div className="row justify-between"><span># {channel.name}</span><b>{data === undefined ? "…" : n === 500 ? "500+" : n}</b></div>;
}

function Overview() {
  const { tr } = useApp();
  const channels = useChannels();
  const { data: presence } = useValue<Record<string, Presence>>("presence");
  const { data: events } = useValue<Record<string, unknown>>("events");
  const { items } = useNews();
  const online = Object.values(presence ?? {}).filter((p) => p.online);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={tr("أعضاء متصلون", "Members online")} value={`${new Set(online.filter((p) => p.memberId).map((p) => p.memberId)).size}/8`} />
        <Stat label={tr("زوار متصلون", "Guests online")} value={online.filter((p) => !p.memberId).length} />
        <Stat label={tr("الأخبار", "News")} value={items.length} />
        <Stat label={tr("الفعاليات", "Events")} value={Object.keys(events ?? {}).length} />
      </div>
      <div className="glass panel mt-4"><h3 className="font-black">{tr("الرسائل لكل قناة", "Messages per channel")}</h3>{channels.map((c) => <ChannelCount key={c.id} channel={c} />)}</div>
    </>
  );
}

function Members() {
  const { tr, lang, isSuper, member: me, styleOf, customs } = useApp();
  const act = useAction();
  const { data: uids } = useValue<Record<string, string>>("memberUids");
  const { data: mutes } = useValue<Record<string, { name?: string }>>("mutes");
  const { data: presence } = useValue<Record<string, Presence>>("presence");
  return (
    <div className="glass panel">
      {MEMBERS.map((m) => {
        const uid = Object.entries(uids ?? {}).find(([, v]) => v === m.id)?.[0];
        const muted = !!uid && !!mutes?.[uid];
        const protectedRow = m.id === me?.id || (!isSuper && m.id === SUPER_ID);
        const online = Object.values(presence ?? {}).some((p) => p.memberId === m.id && p.online);
        return (
          <div className="row" key={m.id}>
            <span className={`online-dot ${online ? "on" : ""}`} />
            <span className="h-4 w-4 rounded-full border border-white/40" style={{ background: styleOf(m).borderColor }} />
            <b className="min-w-24">{lang === "ar" ? m.nick : m.nickEn}</b>
            <span className="rank" style={{ background: RANKS[m.rank].gradient }}>{RANKS[m.rank].labelEn}</span>
            <span className="muted flex-1 text-xs">{uid ? "" : tr("لم يسجّل الدخول بعد", "never signed in")}</span>
            <button className="lg lg-sm" disabled={!customs[m.id] || protectedRow} onClick={() => act(() => del(`memberCustom/${m.id}`))}>{tr("إعادة ضبط البطاقة", "Reset card")}</button>
            <button className={`lg lg-sm ${muted ? "lg-primary" : ""}`} disabled={!uid || protectedRow} onClick={() => act(() => set(ref(fbDb(), `mutes/${uid}`), muted ? null : { name: m.nick, at: serverTimestamp() }))}>{muted ? tr("إلغاء الكتم", "Unmute") : tr("كتم", "Mute")}</button>
          </div>
        );
      })}
    </div>
  );
}

type Msg = { id: string; name: string; text?: string; sticker?: string; memberId?: string; pinned?: boolean; createdAt: number };
function ChatModeration() {
  const { tr, isSuper } = useApp();
  const act = useAction();
  const channels = useChannels();
  const [c, setC] = useState("general");
  const { data } = useValue<Record<string, Omit<Msg, "id">>>(`messages/${c}`, 60);
  const { data: mutes } = useValue<Record<string, { name?: string }>>("mutes");
  const msgs = (entries<Omit<Msg, "id">>(data) as Msg[]).sort((a, b) => b.createdAt - a.createdAt);
  return (
    <>
      <div className="glass panel">
        <select className="field" value={c} onChange={(e) => setC(e.target.value)}>{channels.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        {msgs.map((m) => {
          const locked = !isSuper && m.memberId === SUPER_ID;
          return (
            <div className="row" key={m.id}>
              <span className="min-w-0 flex-1 truncate"><b>{m.name}:</b> {m.text ?? m.sticker ?? <ImageIcon size={14} strokeWidth={2} className="ic-inline" />}</span>
              <button className="lg lg-sm" disabled={locked} onClick={() => act(() => update(ref(fbDb(), `messages/${c}/${m.id}`), { pinned: !m.pinned || null }))}>{m.pinned ? <><PinOff /> {tr("إلغاء التثبيت", "Unpin")}</> : <Pin />}</button>
              <button className="lg lg-sm lg-danger" disabled={locked} onClick={() => act(() => del(`messages/${c}/${m.id}`))} aria-label={tr("حذف", "Delete")}><Trash2 /></button>
            </div>
          );
        })}
        {!msgs.length && <p className="muted py-3 text-center">{tr("لا رسائل.", "No messages.")}</p>}
      </div>
      <div className="glass panel mt-4">
        <h3 className="font-black">{tr("المكتومون", "Muted users")}</h3>
        {Object.entries(mutes ?? {}).map(([uid, v]) => <div className="row justify-between" key={uid}><span>{v.name ?? uid}</span><button className="lg lg-sm" onClick={() => act(() => del(`mutes/${uid}`))}>{tr("إلغاء الكتم", "Unmute")}</button></div>)}
        {!Object.keys(mutes ?? {}).length && <p className="muted">{tr("لا أحد.", "Nobody.")}</p>}
      </div>
    </>
  );
}

function Channels() {
  const { tr } = useApp();
  const act = useAction();
  const channels = useChannels();
  const [name, setName] = useState("");
  const [nameEn, setNameEn] = useState("");
  return (
    <div className="glass panel">
      <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={async (e) => {
        e.preventDefault();
        if (await act(() => set(push(ref(fbDb(), "channels")), { name: name.trim(), nameEn: nameEn.trim(), order: Date.now() }))) { setName(""); setNameEn(""); }
      }}>
        <input className="field" required value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("اسم القناة", "Channel name (Arabic)")} />
        <input className="field" value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="English name" />
        <button className="lg lg-primary">{tr("إنشاء", "Create")}</button>
      </form>
      {channels.map((c) => (
        <div className="row" key={c.id}>
          <b className="flex flex-1 items-center gap-1"># {c.name} {c.locked && <Lock size={13} strokeWidth={2.4} />}</b>
          <button className="lg lg-sm" onClick={() => { const n = prompt(tr("الاسم الجديد", "New name"), c.name); if (n?.trim()) act(() => update(ref(fbDb(), `channels/${c.id}`), { name: n.trim() })); }}>{tr("إعادة تسمية", "Rename")}</button>
          <button className="lg lg-sm" onClick={() => act(() => update(ref(fbDb(), `channels/${c.id}`), { name: c.name, locked: !c.locked }))}>{c.locked ? tr("فتح", "Unlock") : tr("قفل", "Lock")}</button>
          <button className="lg lg-sm lg-danger" disabled={c.id === "general"} onClick={() => { if (confirm(tr("حذف القناة ورسائلها؟", "Delete the channel and its messages?"))) act(async () => { await del(`channels/${c.id}`); await del(`channelStreaks/${c.id}`).catch(() => {}); const snap = await get(ref(fbDb(), `messages/${c.id}`)).catch(() => null); const ids = Object.keys((snap?.val() as Record<string, unknown>) ?? {}); await Promise.allSettled(ids.map((mid) => del(`messages/${c.id}/${mid}`))); }); }} aria-label={tr("حذف القناة", "Delete channel")}><Trash2 /></button>
        </div>
      ))}
    </div>
  );
}

const EMPTY = { title: "", body: "", category: "news", image: "", link: "", pinned: false };
function NewsAdmin() {
  const { tr, member, toast } = useApp();
  const act = useAction();
  const { items } = useNews();
  const [f, setF] = useState(EMPTY);
  const [editing, setEditing] = useState<News | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...f, title: f.title.trim(), body: f.body.trim(), authorId: member!.id, authorName: editing?.authorName ?? member!.nick, createdAt: editing?.createdAt ?? serverTimestamp() };
    const target = editing ? ref(fbDb(), `news/${editing.id}`) : push(ref(fbDb(), "news"));
    if (await act(() => set(target, payload))) {
      if (!editing) notify("all", "news", payload.title, payload.body, "/news");
      setF(EMPTY); setEditing(null);
    }
  };
  return (
    <>
      <form className="glass panel grid gap-2" onSubmit={submit}>
        <input className="field" required maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={tr("العنوان", "Title")} />
        <textarea className="field" required rows={4} maxLength={5000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder={tr("النص", "Body")} />
        <div className="grid gap-2 sm:grid-cols-2">
          <select className="field" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="news">{tr("خبر", "News")}</option><option value="announcement">{tr("إعلان", "Announcement")}</option></select>
          <input className="field" type="url" pattern="https://.*" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="https://…" />
        </div>
        <label className="lg justify-self-start"><ImageIcon /> {f.image ? tr("تغيير الصورة", "Change image") : tr("إضافة صورة", "Add image")}
          <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; try { const image = await compressImage(file); setF((x) => ({ ...x, image })); } catch { toast(tr("تعذّر تجهيز الصورة.", "Could not process the image.")); } }} />
        </label>
        {f.image && <img src={f.image} alt="" className="max-h-40 justify-self-start rounded-xl" />}
        <label className="toggle"><span><Pin size={14} strokeWidth={2.4} className="ic-inline" />{tr("تثبيت", "Pin")}</span><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} /></label>
        <div className="flex gap-2"><button className="lg lg-primary">{editing ? tr("حفظ التعديل", "Save changes") : tr("نشر", "Publish")}</button>{editing && <button type="button" className="lg" onClick={() => { setEditing(null); setF(EMPTY); }}>{tr("إلغاء", "Cancel")}</button>}</div>
      </form>
      <div className="glass panel mt-4">
        {items.map((n) => (
          <div className="row" key={n.id}>
            <b className="min-w-0 flex-1 truncate">{n.title}</b>
            <button className="lg lg-sm" onClick={() => act(() => update(ref(fbDb(), `news/${n.id}`), { pinned: !n.pinned }))}>{n.pinned ? <><PinOff /> {tr("إلغاء التثبيت", "Unpin")}</> : <Pin />}</button>
            <button className="lg lg-sm" onClick={() => { setEditing(n); setF({ title: n.title, body: n.body, category: n.category, image: n.image ?? "", link: n.link ?? "", pinned: !!n.pinned }); scrollTo({ top: 0, behavior: "smooth" }); }} aria-label={tr("تعديل", "Edit")}><Pencil /></button>
            <button className="lg lg-sm lg-danger" onClick={() => { if (confirm(tr("حذف؟", "Delete?"))) act(() => del(`news/${n.id}`).then(() => del(`comments/${n.id}`))); }} aria-label={tr("حذف", "Delete")}><Trash2 /></button>
          </div>
        ))}
        {!items.length && <p className="muted text-center">{tr("لا منشورات.", "No posts.")}</p>}
      </div>
    </>
  );
}

type Ev = { id: string; title: string; description: string; date: string; location: string };
function EventsAdmin() {
  const { tr } = useApp();
  const act = useAction();
  const { data } = useValue<Record<string, Omit<Ev, "id">>>("events");
  const blank = { title: "", description: "", date: "", location: "" };
  const [f, setF] = useState(blank);
  const [id, setId] = useState<string | null>(null);
  return (
    <>
      <form className="glass panel grid gap-2" onSubmit={async (e) => {
        e.preventDefault();
        const target = id ? ref(fbDb(), `events/${id}`) : push(ref(fbDb(), "events"));
        const created = id ? (data?.[id] as { createdAt?: number } | undefined)?.createdAt ?? serverTimestamp() : serverTimestamp();
        if (await act(() => set(target, { ...f, createdAt: created }))) {
          if (!id) notify("all", "event", f.title, f.date, "/news");
          setF(blank); setId(null);
        }
      }}>
        <input className="field" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={tr("اسم الفعالية", "Event title")} />
        <input className="field" required type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <input className="field" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder={tr("المكان", "Location")} />
        <textarea className="field" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder={tr("الوصف", "Description")} />
        <button className="lg lg-primary justify-self-start">{id ? tr("حفظ", "Save") : tr("إضافة", "Add")}</button>
      </form>
      <div className="glass panel mt-4">
        {(entries<Omit<Ev, "id">>(data) as Ev[]).map((ev) => (
          <div className="row" key={ev.id}>
            <b className="flex-1">{ev.title} <span className="muted text-xs">{ev.date}</span></b>
            <button className="lg lg-sm" onClick={() => { setId(ev.id); setF({ title: ev.title, description: ev.description ?? "", date: ev.date, location: ev.location ?? "" }); }} aria-label={tr("تعديل", "Edit")}><Pencil /></button>
            <button className="lg lg-sm lg-danger" onClick={() => act(() => del(`events/${ev.id}`))} aria-label={tr("حذف", "Delete")}><Trash2 /></button>
          </div>
        ))}
        {!data && <p className="muted text-center">{tr("لا فعاليات.", "No events.")}</p>}
      </div>
    </>
  );
}

function GroupForm({ initial }: { initial: { aboutAr?: string; aboutEn?: string } }) {
  const { tr } = useApp();
  const act = useAction();
  const [ar, setAr] = useState(initial.aboutAr ?? "");
  const [en, setEn] = useState(initial.aboutEn ?? "");
  return (
    <form className="glass panel grid gap-2" onSubmit={(e) => { e.preventDefault(); act(() => set(ref(fbDb(), "groupContent"), { aboutAr: ar.trim(), aboutEn: en.trim() })); }}>
      <textarea className="field" rows={6} dir="rtl" value={ar} onChange={(e) => setAr(e.target.value)} placeholder={tr("نبذة المجموعة (عربي)", "About text (Arabic)")} />
      <textarea className="field" rows={6} dir="ltr" value={en} onChange={(e) => setEn(e.target.value)} placeholder="About text (English)" />
      <button className="lg lg-primary justify-self-start">{tr("حفظ", "Save")}</button>
    </form>
  );
}
function StickerLibrary() {
  const { tr } = useApp();
  const act = useAction();
  const { stickers, loading } = useStickers();
  return (
    <div className="glass panel mt-4">
      <b className="mb-1 block">{tr("مكتبة الملصقات", "Sticker library")} ({stickers.length})</b>
      <p className="muted mb-2 text-xs">{tr("أي عضو يرفع ملصقاً يصبح متاحاً للجميع. الحذف هنا يزيله من قائمة الجميع فوراً — الرسائل القديمة تحتفظ بنسختها.", "Any member can add a sticker for everyone. Deleting removes it from everyone's picker — old messages keep their copy.")}</p>
      <div className="picker stickers">
        {stickers.map((s) => (
          <div key={s.id} className="sticker-tile">
            <span className="sticker-use"><img src={s.image} alt="" /></span>
            <button className="sticker-del" onClick={() => { if (confirm(tr("حذف الملصق؟", "Delete this sticker?"))) act(() => del(`stickers/${s.id}`)); }} aria-label={tr("حذف الملصق", "Delete sticker")}><Trash2 size={12} strokeWidth={2.8} /></button>
          </div>
        ))}
      </div>
      {loading && <p className="muted text-sm">…</p>}
      {!loading && !stickers.length && <p className="muted text-sm">{tr("لا ملصقات بعد.", "No stickers yet.")}</p>}
    </div>
  );
}

function GroupContent() {
  const { data } = useValue<{ aboutAr?: string; aboutEn?: string }>("groupContent");
  return (
    <>
      {data === undefined ? <div className="glass panel">…</div> : <GroupForm initial={data ?? {}} />}
      <StickerLibrary />
    </>
  );
}

function Notifications() {
  const { tr } = useApp();
  const act = useAction();
  const { data } = useValue<Record<string, { title: string; createdAt: number }>>("announcements", 30);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [type, setType] = useState<NoticeType>("update");
  return (
    <>
      <form className="glass panel grid gap-2" onSubmit={async (e) => {
        e.preventDefault();
        if (await act(() => notify("all", type, title, body, type === "update" ? "/" : "/news"))) { setTitle(""); setBody(""); }
      }}>
        <input className="field" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("عنوان الإشعار", "Notification title")} />
        <input className="field" maxLength={160} value={body} onChange={(e) => setBody(e.target.value)} placeholder={tr("النص", "Body")} />
        <select className="field" value={type} onChange={(e) => setType(e.target.value as NoticeType)}><option value="update">{tr("تحديث", "Update")}</option><option value="news">{tr("خبر", "News")}</option><option value="event">{tr("فعالية", "Event")}</option></select>
        <button className="lg lg-primary justify-self-start"><Megaphone /> {tr("إرسال للجميع", "Broadcast")}</button>
      </form>
      <div className="glass panel mt-4">
        {entries<{ title: string; createdAt: number }>(data).reverse().map((a) => <div className="row" key={a.id}><span className="flex-1">{a.title}</span><button className="lg lg-sm lg-danger" onClick={() => act(() => del(`announcements/${a.id}`))} aria-label={tr("حذف", "Delete")}><Trash2 /></button></div>)}
        {!data && <p className="muted text-center">{tr("لا إعلانات مرسلة.", "No broadcasts yet.")}</p>}
      </div>
    </>
  );
}

const TABS = [
  { id: "overview", ar: "نظرة عامة", en: "Overview", View: Overview, owner: false },
  { id: "members", ar: "الأعضاء", en: "Members", View: Members, owner: true },
  { id: "chat", ar: "الشات", en: "Chat", View: ChatModeration, owner: true },
  { id: "channels", ar: "القنوات", en: "Channels", View: Channels, owner: true },
  { id: "news", ar: "الأخبار", en: "News", View: NewsAdmin, owner: false },
  { id: "events", ar: "الفعاليات", en: "Events", View: EventsAdmin, owner: false },
  { id: "group", ar: "محتوى المجموعة", en: "Group Content", View: GroupContent, owner: false },
  { id: "notifications", ar: "الإشعارات", en: "Notifications", View: Notifications, owner: false },
];

function Admin() {
  const { tr, isStaff, isSuper, mode } = useApp();
  const wanted = useSearchParams().get("tab");
  const [tab, setTab] = useState(wanted ?? "");
  if (mode === "loading") return <div className="glass panel text-center">…</div>;
  if (!isStaff) return <div className="glass panel mx-auto max-w-md text-center"><Lock size={22} strokeWidth={2} className="mx-auto mb-2" />{tr("لا تملك صلاحية الدخول إلى لوحة الإدارة.", "You don't have access to the Admin Panel.")}</div>;
  const tabs = TABS.filter((t) => isSuper || t.owner);
  const current = tabs.find((t) => t.id === tab) ?? tabs[0];
  return (
    <div className="admin-page mx-auto max-w-4xl">
      <header className="admin-header">
        <h1 className="title chrome-text text-center">{tr("لوحة الإدارة", "Admin Panel")}</h1>
        <p className="admin-role muted mb-3 text-center text-sm">{isSuper ? "SUPER ADMIN" : "OWNER"}</p>
      </header>
      <div className="admin-tabbar mb-4 flex justify-center"><div className="admin-tabs lg-group justify-center">{tabs.map((t) => <button key={t.id} className="lg lg-sm" aria-pressed={current.id === t.id} onClick={() => setTab(t.id)}>{tr(t.ar, t.en)}</button>)}</div></div>
      <current.View />
    </div>
  );
}

export default function AdminPage() {
  return <Suspense><Admin /></Suspense>;
}
