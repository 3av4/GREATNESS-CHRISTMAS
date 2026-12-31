/* eslint-disable @next/next/no-img-element */
"use client";
import Link from "next/link";
import { useState } from "react";
import { push, ref, remove, serverTimestamp, set } from "firebase/database";
import { useApp } from "@/components/AppProvider";
import { fbDb } from "@/lib/firebase";
import { entries, useValue } from "@/lib/hooks";
import { useNews } from "@/lib/news";
import { CalendarDays, ExternalLink, MessageCircle, PenLine, Pin, X } from "lucide-react";

type Comment = { id: string; uid: string; name: string; text: string; createdAt: number };
type Event = { id: string; title: string; description?: string; date: string; location?: string };

function Comments({ id }: { id: string }) {
  const { tr, member, user, isSuper, mode, promptSignIn, toast, reportDbError } = useApp();
  const { data } = useValue<Record<string, Omit<Comment, "id">>>(`comments/${id}`);
  const list = (entries<Omit<Comment, "id">>(data) as Comment[]).sort((a, b) => a.createdAt - b.createdAt);
  const [text, setText] = useState("");
  return (
    <div className="comments mt-3 border-t border-[var(--line)] pt-3">
      {list.map((c) => (
        <div key={c.id} className="flex items-start gap-2 py-1 text-sm">
          <p className="flex-1"><b>{c.name}:</b> <span dir="auto">{c.text}</span></p>
          {(c.uid === user?.uid || isSuper) && <button className="lg lg-sm lg-round" onClick={() => remove(ref(fbDb(), `comments/${id}/${c.id}`)).catch(reportDbError)} aria-label={tr("حذف", "Delete")}><X /></button>}
        </div>
      ))}
      {!list.length && <p className="muted text-sm">{tr("لا تعليقات بعد.", "No comments yet.")}</p>}
      {mode !== "offline" && (
        <form className="comments-form mt-2 flex gap-2" onSubmit={async (e) => {
          e.preventDefault();
          if (!member || !user) return promptSignIn(tr("التعليق متاح للأعضاء.", "Commenting is for members."));
          if (!text.trim()) return;
          try {
            await set(push(ref(fbDb(), `comments/${id}`)), { uid: user.uid, memberId: member.id, name: member.nick, text: text.trim().slice(0, 500), createdAt: serverTimestamp() });
            setText("");
          } catch (err) { reportDbError(err); toast(tr("تعذّر إرسال التعليق.", "Could not post the comment.")); }
        }}>
          <input className="field" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={tr("أضف تعليقًا…", "Add a comment…")} />
          <button className="lg lg-primary">{tr("إرسال", "Send")}</button>
        </form>
      )}
    </div>
  );
}

export default function NewsPage() {
  const { tr, lang, isSuper } = useApp();
  const { items, loading, error } = useNews();
  const { data: eventData } = useValue<Record<string, Omit<Event, "id">>>("events");
  const events = (entries<Omit<Event, "id">>(eventData) as Event[]).sort((a, b) => a.date.localeCompare(b.date));
  const [tab, setTab] = useState("all");
  const [open, setOpen] = useState<string | null>(null);
  const tabs = [["all", tr("الكل", "All")], ["news", tr("أخبار", "News")], ["announcement", tr("إعلانات", "Announcements")], ["media", tr("وسائط", "Media")], ["events", tr("فعاليات", "Events")]];
  const shown = items.filter((n) => tab === "all" || (tab === "media" ? !!n.image : n.category === tab));
  const date = (t: number | string) => new Date(t).toLocaleDateString(lang === "ar" ? "ar" : "en", { dateStyle: "long" });

  return (
    <div className="news-page mx-auto max-w-3xl">
      <header className="page-header mb-6 text-center">
        <p className="kicker">GREATNESS NEWS</p>
        <h1 className="title chrome-text">{tr("أخبار العظمة", "Greatness News")}</h1>
        <div className="news-tabs lg-group mt-3 justify-center">
          {tabs.map(([k, l]) => <button key={k} className="lg lg-sm" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        {isSuper && <div className="mt-3"><Link href="/admin?tab=news" className="lg lg-sm"><PenLine /> {tr("إدارة النشر", "Manage publishing")}</Link></div>}
      </header>
      {error && !items.length && <div className="glass panel error text-center">{tr("تعذّر تحميل الأخبار.", "Could not load news.")}</div>}
      {tab === "events" ? (
        <div className="news-list grid gap-4">
          {events.map((ev) => (
            <article key={ev.id} className="news-card glass panel">
              <h2 className="text-xl font-black"><CalendarDays size={20} strokeWidth={2.2} className="ic-inline" />{ev.title}</h2>
              <p className="news-meta muted text-sm">{date(ev.date)}{ev.location ? ` · ${ev.location}` : ""}</p>
              {ev.description && <p className="mt-2 whitespace-pre-wrap">{ev.description}</p>}
            </article>
          ))}
          {!events.length && <div className="glass panel muted text-center">{tr("لا توجد فعاليات معلنة.", "No events announced.")}</div>}
        </div>
      ) : (
        <div className="news-list grid gap-4">
          {shown.map((n) => (
            <article key={n.id} className="news-card glass panel">
              <h2 className="text-xl font-black">{n.pinned && <Pin size={18} strokeWidth={2.4} className="ic-inline" />}{n.title}</h2>
              <p className="news-meta muted text-xs">{n.authorName} · {date(n.createdAt)}</p>
              {n.image && /^(data:image\/|https:\/\/)/.test(n.image) && <img src={n.image} alt="" className="news-image mt-3 w-full rounded-2xl" />}
              <p className="mt-3 whitespace-pre-wrap" dir="auto">{n.body}</p>
              <div className="news-actions">
                {n.link?.startsWith("https://") && <a className="lg lg-sm" href={n.link} target="_blank" rel="noreferrer"><ExternalLink /> {tr("فتح الرابط", "Open link")}</a>}
                <button className="lg lg-sm" onClick={() => setOpen(open === n.id ? null : n.id)}><MessageCircle /> {tr("التعليقات", "Comments")}</button>
              </div>
              {open === n.id && <Comments id={n.id} />}
            </article>
          ))}
          {!shown.length && !error && <div className="glass panel muted text-center">{loading ? tr("جارٍ التحميل…", "Loading…") : tr("لا توجد منشورات بعد.", "Nothing published yet.")}</div>}
        </div>
      )}
    </div>
  );
}
