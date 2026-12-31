/* eslint-disable @next/next/no-img-element */
"use client";
import Link from "next/link";
import Logo from "@/components/Logo";
import { useApp } from "@/components/AppProvider";
import { useValue } from "@/lib/hooks";
import { MEMBERS } from "@/lib/members";
import { ArrowLeft, ArrowRight } from "lucide-react";

export default function AboutPage() {
  const { tr, lang } = useApp();
  const { data } = useValue<{ aboutAr?: string; aboutEn?: string }>("groupContent");
  const custom = lang === "ar" ? data?.aboutAr : data?.aboutEn || data?.aboutAr;
  return (
    <div className="about-page mx-auto max-w-4xl text-center">
      {/* «عنّا» left the bottom bar, so the page carries its own way home */}
      <div className="mb-3 flex justify-center">
        <Link href="/" className="lg lg-sm">{lang === "ar" ? <ArrowRight size={14} /> : <ArrowLeft size={14} />} {tr("الرئيسية", "Home")}</Link>
      </div>
      <header className="page-header">
        <p className="kicker">ABOUT GREATNESS</p>
        <h1 className="title chrome-text">{tr("عن العظمة", "About Greatness")}</h1>
      </header>
      <div className="about-logo my-6 flex justify-center"><Logo names={false} sheen /></div>
      <p className="text-2xl font-black">{tr("أشخاص اختاروا أن يكونوا عظماء", "People who chose to be great")}</p>
      <div className="about-copy glass panel mt-8 whitespace-pre-wrap text-start leading-8">
        {custom || tr(
          "العظمة مجموعة من ثمانية أسماء يجمعها عالم واحد. هذه هي النسخة الشتوية «الإرث المتجمّد»: أسطورة لا تتجمّد أبدًا.",
          "Greatness is a group of eight names sharing one world. This is the Winter Edition, The Frozen Legacy: a legend is never frozen.",
        )}
      </div>
      <section className="about-names glass panel mt-6">
        <h2 className="text-xl font-black">{tr("الأسماء الثمانية", "The eight names")}</h2>
        <img src="/brand/names.webp" alt={tr("أسماء الأعضاء الثمانية", "The eight member names")} className="mx-auto w-full max-w-md" style={{ filter: "drop-shadow(0 0 10px rgba(0,168,255,.7))" }} />
        <div className="about-member-links flex flex-wrap justify-center gap-2 py-3">
          {MEMBERS.map((m) => <Link key={m.id} href={`/members/${m.id}`} className="lg lg-sm">{lang === "ar" ? m.nick : m.nickEn}</Link>)}
        </div>
      </section>
      <section className="about-edition glass panel mt-6" dir="ltr">
        <p className="chrome-text text-xl font-black">GREATNESS — WINTER EDITION: THE FROZEN LEGACY</p>
        <p className="muted">A LEGEND IS NEVER FROZEN.</p>
      </section>
    </div>
  );
}
