"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { useApp, type Prefs, type Quality } from "@/components/AppProvider";
import Customizer from "@/components/Customizer";
import InstallButton from "@/components/InstallButton";
import { fbAuth } from "@/lib/firebase";
import { RANKS } from "@/lib/members";
import { enablePush } from "@/lib/notify";
import { BellRing, Feather, Gauge, Moon, Play, ShieldCheck, Sun, Zap } from "lucide-react";

const QUALITIES: [Quality, string, ReactNode][] = [
  ["max", "أقصى", <Zap key="max" />],
  ["normal", "عادي", <Gauge key="normal" />],
  ["low", "منخفض", <Feather key="low" />],
];

export default function AccountPage() {
  const { tr, lang, setLang, member, mode, isStaff, logout, prefs, setPrefs, toast, promptSignIn, clearPasswordGate } = useApp();
  const router = useRouter();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);

  if (mode === "loading") return <div className="glass panel text-center">{tr("جارٍ التحميل…", "Loading…")}</div>;
  if (!member) {
    return (
      <div className="glass panel mx-auto max-w-md text-center">
        <p>{tr("صفحة الحساب للأعضاء فقط.", "The account page is for members only.")}</p>
        <button className="lg lg-primary mt-4" onClick={() => promptSignIn()}>{tr("تسجيل الدخول", "Sign in")}</button>
      </div>
    );
  }

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 6) return toast(tr("كلمة المرور الجديدة 6 أحرف على الأقل.", "New password needs at least 6 characters."));
    setBusy(true);
    try {
      const user = fbAuth().currentUser!;
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, cur));
      await updatePassword(user, next);
      setCur(""); setNext("");
      clearPasswordGate(); // the temporary-password gate is over for good
      toast(tr("تم تغيير كلمة المرور", "Password changed"));
    } catch {
      toast(tr("تعذّر التغيير. تحقق من كلمة المرور الحالية.", "Change failed. Check your current password."));
    }
    setBusy(false);
  };

  const toggle = (label: string, on: boolean, change: (v: boolean) => void) => (
    <label className="toggle"><span>{label}</span><input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} /></label>
  );
  const notifyLabels: [keyof Prefs["notify"], string][] = [
    ["chat", tr("رسائل الشات العام", "General chat messages")], ["dm", tr("الرسائل الخاصة", "Direct messages")], ["mention", tr("الإشارات", "Mentions")], ["reply", tr("الردود", "Replies")],
    ["reaction", tr("التفاعلات", "Reactions")], ["news", tr("الأخبار", "News")], ["event", tr("الفعاليات", "Events")], ["update", tr("التحديثات", "Updates")],
  ];
  const push = async () => {
    try {
      await enablePush(prefs.notify);
      toast(tr("تم تفعيل إشعارات الدفع", "Push notifications enabled"));
    } catch (e) {
      const m = (e as Error).message;
      toast(m === "unsupported" ? tr("المتصفح لا يدعم الإشعارات. على iPhone ثبّت الموقع أولًا.", "Push is unsupported here. On iPhone, install the site first.")
        : m === "denied" ? tr("تم رفض إذن الإشعارات.", "Notification permission denied.") : tr("تعذّر تفعيل الإشعارات.", "Could not enable push."));
    }
  };

  return (
    <div className="mx-auto grid max-w-4xl gap-5">
      <h1 className="title chrome-text text-center">{tr("الحساب والإعدادات", "Account & Settings")}</h1>
      <section className="glass panel">
        <h2 className="text-xl font-black">{lang === "ar" ? member.nick : member.nickEn}</h2>
        <p className="muted">{lang === "ar" ? member.real : member.realEn} · <span dir="ltr">{member.id}</span></p>
        <span className="rank" style={{ background: RANKS[member.rank].gradient }}>{RANKS[member.rank].labelEn}</span>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link className="lg" href={`/members/${member.id}`}>{tr("ملفي", "My profile")}</Link>
          {isStaff && <Link className="lg lg-primary" href="/admin"><ShieldCheck /> {tr("لوحة الإدارة", "Admin Panel")}</Link>}
          <InstallButton />
          <button className="lg lg-danger" onClick={async () => { await logout(); router.push("/gate"); }}>{tr("تسجيل الخروج", "Logout")}</button>
        </div>
      </section>
      <section className="glass panel">
        <h2 className="text-xl font-black">{tr("تغيير كلمة المرور", "Change password")}</h2>
        {cur === member.id && <p className="error mt-1">{tr("أنت ما زلت على كلمة المرور الأولية.", "You are still using the initial password.")}</p>}
        <p className="muted text-sm">{tr("كلمة المرور الأولية هي معرّفك؛ غيّرها لحماية حسابك.", "Your initial password is your ID — change it to protect your account.")}</p>
        <form onSubmit={changePassword} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input className="field" type="password" required value={cur} onChange={(e) => setCur(e.target.value)} placeholder={tr("الحالية", "Current")} autoComplete="current-password" />
          <input className="field" type="password" required value={next} onChange={(e) => setNext(e.target.value)} placeholder={tr("الجديدة", "New")} autoComplete="new-password" />
          <button className="lg lg-primary" disabled={busy} data-loading={busy}>{tr("تغيير", "Change")}</button>
        </form>
      </section>
      <section className="glass panel">
        <h2 className="text-xl font-black">{tr("التفضيلات", "Preferences")}</h2>
        <div className="my-2 flex flex-wrap gap-3">
          <div className="lg-group">
            <button className="lg lg-sm" aria-pressed={lang === "ar"} onClick={() => setLang("ar")}>العربية</button>
            <button className="lg lg-sm" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
          </div>
          <div className="lg-group">
            <button className="lg lg-sm" aria-pressed={prefs.theme === "dark"} onClick={() => setPrefs({ theme: "dark" })}><Moon /> {tr("داكن", "Dark")}</button>
            <button className="lg lg-sm" aria-pressed={prefs.theme === "light"} onClick={() => setPrefs({ theme: "light" })}><Sun /> {tr("فاتح", "Light")}</button>
          </div>
        </div>
        <div className="my-3">
          <p className="mb-1 font-black">{tr("جودة التشغيل", "Performance quality")}</p>
          <p className="muted mb-2 text-xs">
            {tr("تحدد قوة المشهد ثلاثي الأبعاد: أعلى تفاصيل للأجهزة القوية، ووضع خفيف للأجهزة الضعيفة أو باقة البيانات.",
                "Sets how hard the 3D scene runs: full detail on strong devices, a light mode for weak phones or metered data.")}
          </p>
          <div className="lg-group">
            {QUALITIES.map(([q, label, icon]) => (
              <button key={q} className="lg lg-sm" aria-pressed={prefs.quality === q} onClick={() => setPrefs({ quality: q })}>
                {icon} {label}
              </button>
            ))}
          </div>
        </div>
        {toggle(tr("الحركة والمؤثرات", "Motion effects"), prefs.motion, (v) => setPrefs({ motion: v }))}
        {toggle(tr("تساقط الثلج", "Snowfall"), prefs.snow, (v) => setPrefs({ snow: v }))}
        {toggle(tr("صوت المقدمة", "Intro sound"), prefs.sound, (v) => setPrefs({ sound: v }))}
        <button className="lg mt-2" onClick={() => dispatchEvent(new Event("gr-replay"))}><Play /> {tr("إعادة المقدمة", "Replay intro")}</button>
      </section>
      <section className="glass panel">
        <h2 className="text-xl font-black">{tr("الإشعارات", "Notifications")}</h2>
        {notifyLabels.map(([k, label]) => <div key={k}>{toggle(label, prefs.notify[k], (v) => setPrefs({ notify: { ...prefs.notify, [k]: v } }))}</div>)}
        <button className="lg lg-primary mt-2" onClick={push}><BellRing /> {tr("تفعيل / تحديث إشعارات الدفع", "Enable / update push")}</button>
      </section>
      <Customizer />
    </div>
  );
}
