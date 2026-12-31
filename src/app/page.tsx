"use client";
import Link from "next/link";
import Logo from "@/components/Logo";
import InstallButton from "@/components/InstallButton";
import { useApp } from "@/components/AppProvider";
import { useNews } from "@/lib/news";
import { Info, Pin, Users } from "lucide-react";

export default function Home() {
  const { tr } = useApp();
  const { items, loading } = useNews();
  return (
    <div className="home-page">
      <section className="hero">
        <Logo background={false} sheen />
        <h1 className="text-3xl font-black sm:text-5xl" style={{ textShadow: "0 0 30px rgba(0,168,255,.6)" }}>{tr("أشخاص اختاروا أن يكونوا عظماء", "People who chose to be great")}</h1>
        <p className="chrome-text text-lg font-black tracking-[.28em] sm:text-2xl" dir="ltr">THE FROZEN LEGACY</p>
        <p className="muted text-lg">{tr("ثمانية أسماء، عالم واحد، وذاكرة لا تنتهي.", "Eight names, one world, and a memory that never ends.")}</p>
        <div className="hero-actions mt-2 flex flex-wrap justify-center gap-3">
          <Link href="/members" className="lg lg-primary"><Users /> {tr("اكتشف الأعضاء", "Discover the members")}</Link>
          <Link href="/news" className="lg">{tr("ادخل إلى أخبار العظمة", "Enter Greatness News")}</Link>
          <InstallButton />
          <Link href="/about" className="lg lg-sm self-center"><Info size={14} /> {tr("عنّا", "About")}</Link>
        </div>
      </section>
      <section className="news-section mx-auto mt-10 max-w-5xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-2xl font-black">{tr("آخر الأخبار", "Latest news")}</h2>
          <Link href="/news" className="lg lg-sm">{tr("الكل", "All")}</Link>
        </div>
        {items.length ? (
          <div className="news-grid grid gap-4 md:grid-cols-3">
            {items.slice(0, 3).map((n) => (
              <Link key={n.id} href="/news" className="news-card glass panel block">
                <b>{n.pinned && <Pin size={14} strokeWidth={2.4} className="ic-inline" />}{n.title}</b>
                <p className="muted mt-1 line-clamp-3 text-sm">{n.body}</p>
              </Link>
            ))}
          </div>
        ) : (
          <div className="glass panel muted text-center">{loading ? tr("جارٍ التحميل…", "Loading…") : tr("لا توجد أخبار منشورة بعد.", "No news published yet.")}</div>
        )}
      </section>
      <footer className="muted mt-14 text-center text-sm">
        <p dir="ltr">GREATNESS — THE FROZEN LEGACY — A LEGEND IS NEVER FROZEN.</p>
        <p className="mt-1">© {new Date().getFullYear()} العظمة</p>
      </footer>
    </div>
  );
}
