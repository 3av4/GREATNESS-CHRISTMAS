"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { useApp, type Prefs, type Quality } from "@/components/AppProvider";
import Customizer from "@/components/Customizer";
import InstallButton from "@/components/InstallButton";
import { Portrait } from "@/components/MemberCard";
import { ClipChip, ClipLabel } from "@/components/AudioClip";
import { useValue } from "@/lib/hooks";
import { fbAuth } from "@/lib/firebase";
import { RANKS } from "@/lib/members";
import { enablePush } from "@/lib/notify";
import { useRankings } from "@/lib/rank";
import {
  BellRing, Eye, EyeOff, Feather, Gauge, KeyRound, Languages, LogOut, MonitorSmartphone,
  Moon, Palette, Play, RotateCcw, ShieldCheck, Sparkles, Sun, UserRound, Zap,
} from "lucide-react";

const QUALITIES: [Quality, string, string][] = [
  ["max", "أقصى", "Max"],
  ["normal", "عادي", "Normal"],
  ["low", "منخفض", "Low"],
];

type AccountTab = "look" | "card" | "notify" | "secure" | "app";
const TABS: { id: AccountTab; label: [string, string]; icon: ReactNode }[] = [
  { id: "look", label: ["المظهر", "Look"], icon: <Palette size={13} /> },
  { id: "card", label: ["بطاقتي", "My card"], icon: <Sparkles size={13} /> },
  { id: "notify", label: ["الإشعارات", "Alerts"], icon: <BellRing size={13} /> },
  { id: "secure", label: ["الأمان", "Security"], icon: <KeyRound size={13} /> },
  { id: "app", label: ["التطبيق", "App"], icon: <MonitorSmartphone size={13} /> },
];

function Panel({ id, icon, title, note, children }: { id: string; icon: ReactNode; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} className="glass panel acc-panel acc-anchor">
      <header className="acc-phead">
        <span className="acc-pico">{icon}</span>
        <div className="min-w-0">
          <h2 className="text-lg font-black leading-tight">{title}</h2>
          {note && <p className="muted text-[.7rem] leading-snug">{note}</p>}
        </div>
      </header>
      <div className="acc-body">{children}</div>
    </section>
  );
}

export default function AccountPage() {
  const {
    tr, lang, setLang, member, mode, isStaff, logout, prefs, setPrefs, toast, promptSignIn,
    clearPasswordGate, styleOf, customs,
  } = useApp();
  const router = useRouter();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const [tab, setTab] = useState<AccountTab>("look");

  // a real tab switch: one section at a time, and the address keeps the choice
  const go = (t: AccountTab) => {
    setTab(t);
    try { history.replaceState(null, "", `#${t}`); } catch { /* ignored */ }
  };
  useEffect(() => {
    const fromHash = location.hash.replace("#", "") as AccountTab;
    if (TABS.some((t) => t.id === fromHash)) setTab(fromHash);
  }, []);

  const style = member ? styleOf(member) : null;
  const { data: messages } = useValue<number>(member ? `messageCounts/${member.id}` : null);
  const { streakOf } = useRankings();
  const streak = member ? streakOf(member.id)?.days ?? 0 : 0;

  if (mode === "loading") return <div className="glass panel text-center">{tr("جارٍ التحميل…", "Loading…")}</div>;
  if (!member || !style) {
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
      clearPasswordGate();
      toast(tr("تم تغيير كلمة المرور", "Password changed"));
    } catch {
      toast(tr("تعذّر التغيير. تحقق من كلمة المرور الحالية.", "Change failed. Check your current password."));
    }
    setBusy(false);
  };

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

  const allNotify = Object.values(prefs.notify).every(Boolean);
  const setAllNotify = (v: boolean) =>
    setPrefs({ notify: Object.fromEntries(Object.keys(prefs.notify).map((k) => [k, v])) as Prefs["notify"] });

  const notifyLabels: [keyof Prefs["notify"], string][] = [
    ["chat", tr("رسائل الشات العام", "General chat")],
    ["dm", tr("الرسائل الخاصة", "Direct messages")],
    ["mention", tr("الإشارات", "Mentions")],
    ["reply", tr("الردود", "Replies")],
    ["reaction", tr("التفاعلات", "Reactions")],
    ["news", tr("الأخبار", "News")],
    ["event", tr("الفعاليات", "Events")],
    ["update", tr("التحديثات", "Updates")],
  ];

  const hardReload = async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      const regs = await navigator.serviceWorker?.getRegistrations?.() ?? [];
      await Promise.all(regs.map((r) => r.unregister()));
    } catch { /* nothing cached, nothing to clear */ }
    location.reload();
  };

  const me = lang === "ar" ? member.nick : member.nickEn;
  const rank = RANKS[member.rank];
  const bio = style.bio;
  const clip = style.audio;

  return (
    <div className="acc pg-grid account-page">
      {/* ── who I am ── */}
      <section className="glass acc-hero">
        <div className="acc-hero-top">
          <div className="acc-portrait"><Portrait member={member} /></div>
          <div className="acc-id">
            <h1 className="acc-name" style={{ color: style.nameColor }}>{me}</h1>
            <p className="acc-sub">
              {lang === "ar" ? member.real : member.realEn} · {member.age} {tr("سنة", "yrs")} ·{" "}
              <span dir="ltr">{member.id}</span>
            </p>
            <div className="acc-badges">
              <span className="rank" style={{ background: rank.gradient }}>{rank.labelEn}</span>
              {member.isOwner && <span className="rank" style={{ background: RANKS.owner.gradient }}>OWNER</span>}
              <span>{[...member.badges, ...style.emblems].join(" ")}</span>
            </div>
          </div>
        </div>

        {bio && (
          <blockquote className="profile-bio acc-bio" dir="auto">
            <span className="profile-bio-mark" aria-hidden="true">”</span>
            {bio}
          </blockquote>
        )}

        {clip && (
          <div className="acc-clip">
            {clip.sourceType !== "upload" && clip.urlOrData
              ? <ClipChip audio={clip} src={clip.urlOrData} />
              : <ClipLabel audio={clip} />}
            <Link className="acc-clip-link" href={`/members/${member.id}`}>{tr("المقطع في البروفايل", "Clip on the profile")}</Link>
          </div>
        )}

        <div className="acc-stats">
          <div className="acc-stat"><b>{messages ?? 0}</b><span>{tr("رسالة", "messages")}</span></div>
          <div className="acc-stat"><b>{streak}</b><span>{tr("يوم ستريك", "streak days")}</span></div>
          <div className="acc-stat"><b>{customs[member.id] ? "✓" : "—"}</b><span>{tr("بطاقة مخصصة", "custom card")}</span></div>
        </div>

        <div className="acc-hero-actions">
          <Link className="lg lg-sm" href={`/members/${member.id}`}><UserRound size={14} /> {tr("ملفي", "My profile")}</Link>
          <button className="lg lg-sm" onClick={() => go("card")}><Palette size={14} /> {tr("تخصيص بطاقتي", "Customize")}</button>
          {isStaff && <Link className="lg lg-sm" href="/admin"><ShieldCheck size={14} /> {tr("الإدارة", "Admin")}</Link>}
          <InstallButton />
        </div>
      </section>

      {/* ── the sections: one at a time ── */}
      <nav className="acc-nav" role="tablist" aria-label={tr("أقسام الحساب", "Account sections")}>
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className="acc-tab" onClick={() => go(t.id)}>
            {t.icon} {tr(t.label[0], t.label[1])}
          </button>
        ))}
      </nav>

      <div key={tab} className="tab-pane">
      {tab === "look" && <Panel id="look" icon={<Palette size={16} />} title={tr("الشكل واللغة", "Look & language")} note={tr("كل ما يخص طريقة عرض الموقع لك وحدك.", "Everything about how the site looks — just for you.")}>
        <div className="acc-row">
          <span className="acc-lbl"><Moon size={14} /> {tr("الثيم", "Theme")}</span>
          <div className="lg-group">
            <button className="lg lg-sm" aria-pressed={prefs.theme === "dark"} onClick={() => setPrefs({ theme: "dark" })}><Moon size={13} /> {tr("داكن", "Dark")}</button>
            <button className="lg lg-sm" aria-pressed={prefs.theme === "light"} onClick={() => setPrefs({ theme: "light" })}><Sun size={13} /> {tr("فاتح", "Light")}</button>
            <button className="lg lg-sm" aria-pressed={prefs.theme === "auto"} onClick={() => setPrefs({ theme: "auto" })}><MonitorSmartphone size={13} /> {tr("حسب الجهاز", "System")}</button>
          </div>
        </div>
        <div className="acc-row">
          <span className="acc-lbl"><Languages size={14} /> {tr("اللغة", "Language")}</span>
          <div className="lg-group">
            <button className="lg lg-sm" aria-pressed={lang === "ar"} onClick={() => setLang("ar")}>العربية</button>
            <button className="lg lg-sm" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
          </div>
        </div>
        <div className="acc-block">
          <p className="acc-lbl"><Gauge size={14} /> {tr("جودة المشهد", "Scene quality")}</p>
          <p className="muted mb-2 text-[.7rem]">
            {tr("تحدد قوة ثلاثي الأبعاد: أعلى تفاصيل للأجهزة القوية، ووضع خفيف للهواتف الضعيفة أو باقة البيانات.",
                "How hard the 3D scene runs: full detail on strong devices, a light mode for weak phones or metered data.")}
          </p>
          <div className="lg-group">
            {QUALITIES.map(([q, ar, en]) => (
              <button key={q} className="lg lg-sm" aria-pressed={prefs.quality === q} onClick={() => setPrefs({ quality: q })}>
                {q === "max" ? <Zap size={13} /> : q === "low" ? <Feather size={13} /> : <Gauge size={13} />} {tr(ar, en)}
              </button>
            ))}
          </div>
        </div>
        <div className="acc-toggles">
          <label className="toggle"><span><Sparkles size={14} /> {tr("الحركة والمؤثرات", "Motion effects")}</span><input type="checkbox" checked={prefs.motion} onChange={(e) => setPrefs({ motion: e.target.checked })} /></label>
          <label className="toggle"><span><Feather size={14} /> {tr("تساقط الثلج", "Snowfall")}</span><input type="checkbox" checked={prefs.snow} onChange={(e) => setPrefs({ snow: e.target.checked })} /></label>
          <label className="toggle"><span><BellRing size={14} /> {tr("صوت المقدمة", "Intro sound")}</span><input type="checkbox" checked={prefs.sound} onChange={(e) => setPrefs({ sound: e.target.checked })} /></label>
        </div>
      </Panel>}

      {/* ── the card + the clip ── */}
      {tab === "card" && <div id="card" className="acc-anchor acc-embed">
        <Customizer />
      </div>}

      {tab === "notify" && <Panel id="notify" icon={<BellRing size={16} />} title={tr("الإشعارات", "Notifications")} note={tr("اختر ما يصلك، والباقي يبقى صامتًا.", "Choose what reaches you; the rest stays quiet.")}>
        <div className="acc-row">
          <span className="acc-lbl">{tr("الكل", "Everything")}</span>
          <label className="toggle m-0 border-0 p-0"><input type="checkbox" checked={allNotify} onChange={(e) => setAllNotify(e.target.checked)} /></label>
        </div>
        <div className="acc-grid2">
          {notifyLabels.map(([k, label]) => (
            <label className="toggle" key={k}>
              <span>{label}</span>
              <input type="checkbox" checked={prefs.notify[k]} onChange={(e) => setPrefs({ notify: { ...prefs.notify, [k]: e.target.checked } })} />
            </label>
          ))}
        </div>
        <button className="lg lg-primary mt-3" onClick={push}><BellRing size={15} /> {tr("تفعيل / تحديث إشعارات الدفع", "Enable / update push")}</button>
      </Panel>}

      {tab === "secure" && <Panel id="secure" icon={<KeyRound size={16} />} title={tr("الأمان", "Security")} note={tr("كلمة المرور الأولية هي معرّفك؛ غيّرها لتحمي حسابك.", "Your first password is your ID — change it to protect the account.")}>
        {cur === member.id && <p className="acc-warn">{tr("أنت ما زلت على كلمة المرور الأولية.", "You are still using the initial password.")}</p>}
        <form onSubmit={changePassword} className="acc-form">
          <div className="acc-field">
            <input className="field" type={show ? "text" : "password"} required value={cur} onChange={(e) => setCur(e.target.value)} placeholder={tr("كلمة المرور الحالية", "Current password")} autoComplete="current-password" />
          </div>
          <div className="acc-field">
            <input className="field" type={show ? "text" : "password"} required value={next} onChange={(e) => setNext(e.target.value)} placeholder={tr("الجديدة (٦ أحرف على الأقل)", "New (6+ characters)")} autoComplete="new-password" />
            <button type="button" className="acc-eye" onClick={() => setShow((v) => !v)} aria-label={show ? tr("إخفاء", "Hide") : tr("إظهار", "Show")}>
              {show ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <button className="lg lg-primary" disabled={busy} data-loading={busy}>{tr("تغيير كلمة المرور", "Change password")}</button>
        </form>
        <div className="acc-danger">
          {!confirmOut ? (
            <button className="lg lg-sm lg-danger-soft" onClick={() => setConfirmOut(true)}><LogOut size={14} /> {tr("تسجيل الخروج", "Log out")}</button>
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-xs">{tr("متأكد؟", "Sure?")}</span>
              <button className="lg lg-sm lg-danger" onClick={async () => { await logout(); router.push("/gate"); }}>{tr("نعم، اخرج", "Yes, log out")}</button>
              <button className="lg lg-sm" onClick={() => setConfirmOut(false)}>{tr("إلغاء", "Cancel")}</button>
            </span>
          )}
        </div>
      </Panel>}

      {tab === "app" && <Panel id="app" icon={<MonitorSmartphone size={16} />} title={tr("التطبيق", "The app")} note={tr("ثبّت الموقع على شاشتك، وحدّثه متى شئت.", "Install the site on your home screen and refresh it whenever you like.")}>
        <div className="acc-row">
          <span className="acc-lbl">{tr("تثبيت على الشاشة", "Install on home screen")}</span>
          <InstallButton />
        </div>
        <div className="acc-row">
          <span className="acc-lbl"><Play size={14} /> {tr("المقدمة", "The intro")}</span>
          <button className="lg lg-sm" onClick={() => dispatchEvent(new Event("gr-replay"))}><RotateCcw size={13} /> {tr("أعد تشغيلها", "Replay it")}</button>
        </div>
        <div className="acc-row">
          <span className="acc-lbl">{tr("تحديث الموقع", "Refresh the site")}</span>
          <button className="lg lg-sm" onClick={hardReload}>{tr("امسح الكاش وأعد التحميل", "Clear cache & reload")}</button>
        </div>
        <p className="muted mt-2 text-[.66rem]">{tr("لو ظهرت لك نسخة قديمة بعد تحديث، استخدم الزر أعلاه.", "If an update leaves you on an old copy, use the button above.")}</p>
      </Panel>}
      </div>
    </div>
  );
}
