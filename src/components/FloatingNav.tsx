"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp } from "./AppProvider";
import { Trash2 } from "lucide-react";

const I = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const ICONS = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  members: "M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7M17 4a3.5 3.5 0 010 6M21 19v-1a4 4 0 00-3-3.8",
  about: "M12 2l2 7 7-2-5 5 5 5-7-2-2 7-2-7-7 2 5-5-5-5 7 2z",
  news: "M4 5h13v14H5a1 1 0 01-1-1zM17 9h3v9a1 1 0 01-1 1h-2M7 9h7M7 13h7M7 16h4",
  chat: "M21 12a8 8 0 01-8 8H4l2-3a8 8 0 1115-5zM8 11h8M8 14h5",
  account: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
  logout: "M9 4H5v16h4M16 8l4 4-4 4M20 12H9",
  admin: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
  bell: "M6 9a6 6 0 0112 0c0 7 3 7 3 9H3c0-2 3-2 3-9M10 21h4",
  streak: "M12 2c2.6 3.2 4 5.6 4 8a4 4 0 01-8 0c0-1.2.4-2.2 1-3.2.2 1.2.8 2 1.6 2.4C10.6 6.7 11 4.2 12 2zM7.5 13.5c-.6 1-1 2-1 3a5.5 5.5 0 0011 0c0-1.4-.6-2.7-1.5-3.8",
};

export default function FloatingNav() {
  const { tr, mode, isStaff, logout, leaveOffline, notices, markNoticesRead, clearNotices, chatUnread, lang, setLang, member } = useApp();
  const path = usePathname();
  const router = useRouter();
  const [mini, setMini] = useState(false);
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState({ x: 0, w: 0 });

  useEffect(() => {
    let last = 0;
    const onScroll = (e: Event) => {
      const el = e.target === document ? document.documentElement : (e.target as HTMLElement);
      if (el.closest?.(".messages")) return;
      const y = el.scrollTop;
      if (Math.abs(y - last) < 8) return;
      setMini(y > last && y > 60);
      last = y;
    };
    addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  const items = [
    { href: "/", icon: "home", label: tr("الرئيسية", "Home") },
    { href: "/members", icon: "members", label: tr("الأعضاء", "Members") },
    ...(mode !== "offline" ? [{ href: "/about", icon: "about", label: tr("عنّا", "About") }] : []),
    { href: "/news", icon: "news", label: tr("الأخبار", "News") },
    ...(mode !== "offline" ? [{ href: "/chat", icon: "chat", label: tr("الشات", "Chat") }] : []),
    { href: "/streak", icon: "streak", label: tr("الترتيب", "Ranking") },
    ...(mode === "member" ? [{ href: "/account", icon: "account", label: tr("حسابي", "Account") }] : []),
    ...(isStaff ? [{ href: "/admin", icon: "admin", label: tr("الإدارة", "Admin"), desktop: true }] : []),
    ...(mode === "guest" || mode === "loading" ? [{ href: "/gate", icon: "account", label: tr("دخول", "Sign in") }] : []),
  ] as { href: string; icon: keyof typeof ICONS; label: string; desktop?: boolean }[];

  const active = items.find((i) => (i.href === "/" ? path === "/" : path.startsWith(i.href)))?.href;

  useLayoutEffect(() => {
    const move = () => {
      const el = bar.current?.querySelector<HTMLElement>("[data-active='true']");
      setPill(el ? { x: el.offsetLeft, w: el.offsetWidth } : { x: 0, w: 0 });
    };
    move();
    const ro = new ResizeObserver(move);
    if (bar.current) ro.observe(bar.current);
    return () => ro.disconnect();
  }, [active, items.length, mini, lang]);

  const unread = notices.filter((n) => !n.read).length;

  return (
    <>
      <div className="corner-tools">
        <button className="lg lg-round" onClick={() => setLang(lang === "ar" ? "en" : "ar")} aria-label="Language">{lang === "ar" ? "EN" : "ع"}</button>
        <button className="lg lg-round relative" onClick={() => { setOpen(!open); if (open) markNoticesRead(); }} aria-label={tr("الإشعارات", "Notifications")}>
          <I d={ICONS.bell} />
          {unread > 0 && <span className="badge-count">{unread}</span>}
        </button>
        {open && (
          <div className="glass notices">
            <div className="mb-2 flex items-center justify-between">
              <b>{tr("الإشعارات", "Notifications")}</b>
              <div className="flex gap-1">
                <button className="lg lg-sm" onClick={() => { markNoticesRead(); setOpen(false); }}>{tr("تمت القراءة", "Mark read")}</button>
                <button className="lg lg-sm" onClick={clearNotices}><Trash2 /> {tr("مسح الكل", "Clear all")}</button>
              </div>
            </div>
            {!notices.length && <p className="muted py-4 text-center text-sm">{tr("لا توجد إشعارات بعد.", "No notifications yet.")}</p>}
            {notices.map((n) => (
              <button key={n.id} className={`notice ${n.read ? "" : "unread"}`} onClick={() => { markNoticesRead(); setOpen(false); router.push(n.url?.startsWith("/") ? n.url : "/"); }}>
                <b>{n.title}</b>
                {n.body && <span className="muted">{n.body}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      <nav className={`floating-nav ${mini ? "mini" : ""}`} aria-label={tr("التنقل", "Navigation")}>
        <div className="nav-capsule glass" ref={bar}>
          <span className="nav-pill" style={{ transform: `translateX(${pill.x}px)`, width: pill.w, opacity: pill.w ? 1 : 0 }} />
          {items.map((i) => (
            <Link key={i.href} href={i.href} className={`nav-item ${i.desktop ? "desktop-only" : ""}`} data-active={active === i.href} aria-current={active === i.href ? "page" : undefined}>
              <I d={ICONS[i.icon]} />
              {i.href === "/chat" && chatUnread > 0 && <span className="nav-dot" title={tr("رسائل غير مقروءة", "Unread messages")} />}
              <span>{i.label}</span>
            </Link>
          ))}
          {(member || mode === "offline") && (
            <button className="nav-item" onClick={async () => { if (mode === "offline") leaveOffline(); else await logout(); router.push("/gate"); }}>
              <I d={ICONS.logout} />
              <span>{tr("خروج", "Logout")}</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
}
