"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { onDisconnect, onValue, ref, remove, serverTimestamp, set, update } from "firebase/database";
import { fbAuth, fbDb, initAnalytics } from "@/lib/firebase";
import { Snowflake } from "lucide-react";
import { MEMBERS, OWNER_ID, SUPER_ID, memberByEmail, memberById, memberEmail, mergeStyle, type CardStyle, type Member } from "@/lib/members";
import { disablePush, syncPushPrefs } from "@/lib/notify";
import PasswordGate from "./PasswordGate";

export type Mode = "loading" | "member" | "guest" | "offline";
export type Lang = "ar" | "en";
/** How hard the 3D world is allowed to run: full power, balanced, or barely anything. */
export type Quality = "max" | "normal" | "low";
export type Prefs = {
  motion: boolean;
  snow: boolean;
  sound: boolean;
  /** `auto` follows the phone's own light/dark setting */
  theme: "dark" | "light" | "auto";
  quality: Quality;
  notify: { chat: boolean; dm: boolean; mention: boolean; reply: boolean; reaction: boolean; news: boolean; event: boolean; update: boolean };
};
export type Notice = { id: string; type: string; title: string; body?: string; url?: string; createdAt: number; read?: boolean; broadcast?: boolean };

const DEFAULT_PREFS: Prefs = {
  motion: true, snow: true, sound: true, theme: "dark", quality: "normal",
  notify: { chat: true, dm: true, mention: true, reply: true, reaction: true, news: true, event: true, update: true },
};

type Ctx = {
  ready: boolean;
  mode: Mode;
  user: User | null;
  member: Member | null;
  isSuper: boolean;
  isOwnerRole: boolean;
  isStaff: boolean;
  guestName: string;
  displayName: string;
  lang: Lang;
  setLang: (l: Lang) => void;
  tr: (ar: string, en: string) => string;
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  /** true while the account still signs in with its temporary password (the member id) */
  mustChangePassword: boolean;
  clearPasswordGate: () => void;
  customs: Record<string, Partial<CardStyle>>;
  styleOf: (m: Member) => CardStyle;
  login: (id: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  enterOffline: () => void;
  leaveOffline: () => void;
  toast: (msg: string) => void;
  promptSignIn: (reason?: string) => void;
  dbBlocked: boolean;
  reportDbError: (e: unknown) => void;
  notices: Notice[];
  markNoticesRead: () => void;
  markChatRead: () => void;
  clearNotices: () => void;
  chatUnread: number;
};

/** Notifications that belong to the chat (they drive the green dot on the chat tab). */
const CHAT_NOTICES = new Set(["chat", "dm", "mention", "reply", "reaction"]);

const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
};

/**
 * "Temporary password" bookkeeping.
 * Firebase never tells us the current password, so the only moment we know the account still uses
 * the initial one (its member id) is the sign-in call. The flag is remembered per browser so the
 * gate survives a reload until the member actually changes it.
 */
const PW_FLAG = "gr_pw_temp";
const PW_OK = "gr_pw_ok";
type PwState = "temp" | "ok" | "unknown";
/** `ok` means this browser saw the member sign in with a password that is not his id. */
const passwordState = (id: string): PwState => {
  try {
    if (localStorage.getItem(PW_FLAG) === id) return "temp";
    if (localStorage.getItem(PW_OK) === id) return "ok";
  } catch { /* private mode */ }
  return "unknown";
};
const rememberTemporaryPassword = (id: string, temporary: boolean) => {
  try {
    if (temporary) {
      localStorage.setItem(PW_FLAG, id);
      if (localStorage.getItem(PW_OK) === id) localStorage.removeItem(PW_OK);
    } else {
      if (localStorage.getItem(PW_FLAG) === id) localStorage.removeItem(PW_FLAG);
      localStorage.setItem(PW_OK, id);
    }
  } catch { /* private mode */ }
};

const GUEST_WORDS = ["الجليد", "الشفق", "النيزك", "الثلج", "القطب", "الصقيع", "الكريستال", "العاصفة"];
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

export default function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [offline, setOffline] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [lang, setLangState] = useState<Lang>("ar");
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [customs, setCustoms] = useState<Record<string, Partial<CardStyle>>>({});
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [dbBlocked, setDbBlocked] = useState(false);
  const [personal, setPersonal] = useState<Notice[]>([]);
  const [broadcast, setBroadcast] = useState<Notice[]>([]);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [seenAt, setSeenAt] = useState(0);
  const [seenChat, setSeenChat] = useState(0);
  const [cleared, setCleared] = useState(0);
  const seenChatRef = useRef(0);
  const bootAt = useRef(0);

  const member = offline ? null : memberByEmail(user?.email);
  const mode: Mode = offline ? "offline" : !ready ? "loading" : member ? "member" : "guest";
  const tr = useCallback((ar: string, en: string) => (lang === "ar" ? ar : en), [lang]);

  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const clearBlocked = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reportDbError = useCallback((e: unknown) => {
    const text = String((e as { code?: string; message?: string })?.code ?? (e as Error)?.message ?? e).toLowerCase();
    if (!text.includes("permission")) return;
    setDbBlocked(true);
    // the banner used to stay forever after one rejected read; retry quietly after a while
    if (clearBlocked.current) clearTimeout(clearBlocked.current);
    clearBlocked.current = setTimeout(() => setDbBlocked(false), 30000);
  }, []);

  // boot
  useEffect(() => {
    bootAt.current = Date.now();
    let g = store.get("gr_guest");
    if (!g) {
      g = `ضيف ${GUEST_WORDS[Math.floor(Math.random() * GUEST_WORDS.length)]} #${Math.floor(1000 + Math.random() * 9000)}`;
      store.set("gr_guest", g);
    }
    setGuestName(g);
    setLangState(store.get("gr_lang") === "en" ? "en" : "ar");
    setSeenAt(Number(store.get("gr_seen") ?? 0));
    const seenChatStored = Number(store.get("gr_seen_chat") ?? 0);
    seenChatRef.current = seenChatStored;
    setSeenChat(seenChatStored);
    setCleared(Number(store.get("gr_cleared") ?? 0));
    try {
      const p = JSON.parse(store.get("gr_prefs") ?? "null");
      if (p) setPrefsState({ ...DEFAULT_PREFS, ...p, notify: { ...DEFAULT_PREFS.notify, ...p.notify } });
      else if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPrefsState({ ...DEFAULT_PREFS, motion: false });
    } catch { /* ignore corrupt prefs */ }
    try { setOffline(sessionStorage.getItem("gr_offline") === "1"); } catch { /* private mode */ }
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
    initAnalytics();
    const timeout = setTimeout(() => setReady(true), 5000);
    let unsub = () => {};
    try {
      unsub = onAuthStateChanged(fbAuth(), (u) => { setUser(u); setReady(true); }, () => setReady(true));
    } catch { setReady(true); }
    return () => { clearTimeout(timeout); unsub(); };
  }, []);

  // Escape closes the sign-in prompt like every other dialog on the site
  useEffect(() => {
    if (!prompt) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPrompt(null); };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [prompt]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: light)");
    const paint = () => {
      document.documentElement.dataset.theme =
        prefs.theme === "auto" ? (mq.matches ? "light" : "dark") : prefs.theme;
    };
    paint();
    document.documentElement.dataset.motion = prefs.motion ? "on" : "off";
    if (prefs.theme !== "auto") return;
    mq.addEventListener("change", paint);
    return () => mq.removeEventListener("change", paint);
  }, [prefs.theme, prefs.motion]);

  // card customizations (public read)
  useEffect(() => {
    try {
      return onValue(ref(fbDb(), "memberCustom"), (s) => setCustoms(s.val() ?? {}), reportDbError);
    } catch (e) { reportDbError(e); }
  }, [reportDbError, user?.uid]);

  // presence + uid mapping
  const uid = user?.uid;
  useEffect(() => {
    if (!uid || offline) return;
    const db = fbDb();
    if (member) set(ref(db, `memberUids/${uid}`), member.id).catch(reportDbError);
    const pRef = ref(db, `presence/${uid}`);
    const name = member?.nick ?? guestName;
    return onValue(ref(db, ".info/connected"), (s) => {
      if (!s.val()) return;
      onDisconnect(pRef).update({ online: false, lastSeen: serverTimestamp() }).catch(() => {});
      update(pRef, { name, memberId: member?.id ?? null, online: true, lastSeen: serverTimestamp() }).catch(reportDbError);
    });
  }, [uid, member, guestName, offline, reportDbError]);

  // notifications
  const memberId = member?.id;
  useEffect(() => {
    const toList = (v: Record<string, Omit<Notice, "id">> | null) => Object.entries(v ?? {}).map(([id, n]) => ({ ...n, id }));
    const db = fbDb();
    const a = onValue(ref(db, "announcements"), (s) => setBroadcast(toList(s.val()).map((n) => ({ ...n, broadcast: true }))), () => {});
    const b = memberId ? onValue(ref(db, `notifications/${memberId}`), (s) => setPersonal(toList(s.val())), reportDbError) : () => {};
    return () => { a(); b(); setPersonal([]); };
  }, [memberId, reportDbError]);

  const notices = useMemo(
    () => [...personal, ...broadcast]
      .filter((n) => (n.createdAt ?? 0) > cleared)
      .filter((n) => prefs.notify[n.type as keyof Prefs["notify"]] !== false)
      // chat notifications go quiet as soon as the chat is opened, without touching the rest
      .map((n) => ({ ...n, read: n.createdAt <= (CHAT_NOTICES.has(n.type) ? Math.max(seenAt, seenChat) : seenAt) }))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 50),
    [personal, broadcast, cleared, seenAt, seenChat, prefs.notify],
  );
  const chatUnread = useMemo(() => notices.filter((n) => !n.read && CHAT_NOTICES.has(n.type)).length, [notices]);

  const announced = useRef(new Set<string>());
  useEffect(() => {
    for (const n of notices) {
      if (announced.current.has(n.id)) continue;
      announced.current.add(n.id);
      if (n.createdAt > bootAt.current && !n.read) toast(n.title);
    }
  }, [notices, toast]);

  const markNoticesRead = useCallback(() => {
    const now = Date.now();
    store.set("gr_seen", String(now));
    store.set("gr_seen_chat", String(now));
    seenChatRef.current = now;
    setSeenAt(now);
    setSeenChat(now);
  }, []);

  /** Opening the chat room clears the green dot without hiding anything in the bell list. */
  const markChatRead = useCallback(() => {
    const now = Date.now();
    if (now - seenChatRef.current < 4000) return;
    seenChatRef.current = now;
    store.set("gr_seen_chat", String(now));
    setSeenChat(now);
  }, []);

  /** "Clear all": wipes the member's own inbox and hides the broadcasts they have already seen. */
  const clearNotices = useCallback(() => {
    const now = Date.now();
    store.set("gr_cleared", String(now));
    setCleared(now);
    markNoticesRead();
    if (member?.id) remove(ref(fbDb(), `notifications/${member.id}`)).catch(() => {});
  }, [member?.id, markNoticesRead]);

  // restore/refresh the "temporary password" gate for the signed-in member
  useEffect(() => {
    if (!memberId) { setMustChangePassword(false); return; }
    const known = passwordState(memberId);
    // Every account started with its id as the password, so a session this browser never saw sign
    // in (first visit, or one restored from before this round) counts as temporary until the member
    // proves otherwise inside the gate — that is what makes the gate impossible to skip.
    if (known === "unknown") rememberTemporaryPassword(memberId, true);
    setMustChangePassword(known !== "ok");
  }, [memberId]);

  const clearPasswordGate = useCallback(() => {
    if (member?.id) rememberTemporaryPassword(member.id, false);
    setMustChangePassword(false);
  }, [member?.id]);

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((old) => {
      const next = { ...old, ...p };
      store.set("gr_prefs", JSON.stringify(next));
      // the phone only hears what the server knows: keep its copy of the categories in sync
      if (p.notify) syncPushPrefs(next.notify).catch(() => {});
      return next;
    });
  }, []);

  const login = useCallback(async (id: string, password: string) => {
    const m = memberById(id);
    if (!m) throw new Error("unknown-member");
    const auth = fbAuth();
    const email = memberEmail(id);
    // The first password of every member is their id ("temporary password"). A missing account is
    // provisioned with it so the group can sign in without touching the console, and the app then
    // refuses to do anything until that temporary password is replaced (`PasswordGate`).
    let temporary = password === id;
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      const bad = ["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password"].includes(code);
      if (bad && password === id) {
        try {
          await createUserWithEmailAndPassword(auth, email, password);
          temporary = true;
        } catch (e2) {
          if ((e2 as { code?: string }).code === "auth/email-already-in-use") throw e;
          throw e2;
        }
      } else throw e;
    }
    rememberTemporaryPassword(id, temporary);
    try { sessionStorage.removeItem("gr_offline"); } catch { /* private mode */ }
    setOffline(false);
    setUser(auth.currentUser);
    setPrompt(null);
  }, []);

  const logout = useCallback(async () => {
    const u = fbAuth().currentUser;
    if (u) await update(ref(fbDb(), `presence/${u.uid}`), { online: false, lastSeen: serverTimestamp() }).catch(() => {});
    if (memberByEmail(u?.email)) {
      try { await disablePush(); } catch { /* push is optional */ }
    }
    await signOut(fbAuth());
  }, []);

  const enterOffline = useCallback(() => { try { sessionStorage.setItem("gr_offline", "1"); } catch { /* private mode */ } setOffline(true); }, []);
  const leaveOffline = useCallback(() => { try { sessionStorage.removeItem("gr_offline"); } catch { /* private mode */ } setOffline(false); }, []);

  const value: Ctx = {
    ready, mode, user, member,
    isSuper: member?.id === SUPER_ID,
    isOwnerRole: member?.id === OWNER_ID,
    isStaff: member?.id === SUPER_ID || member?.id === OWNER_ID,
    guestName,
    displayName: member ? member.nick : guestName,
    lang,
    setLang: (l) => { store.set("gr_lang", l); setLangState(l); },
    tr, prefs, setPrefs, mustChangePassword, clearPasswordGate, customs,
    styleOf: (m) => mergeStyle(m.style, customs[m.id]),
    login, logout, enterOffline, leaveOffline, toast,
    promptSignIn: (r) => setPrompt(r ?? tr("هذه الميزة للأعضاء فقط.", "This feature is for members only.")),
    dbBlocked, reportDbError, notices, markNoticesRead, markChatRead, clearNotices, chatUnread,
  };

  return (
    <AppCtx.Provider value={value}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className="glass toast">{t.msg}</div>)}
      </div>
      <PasswordGate />
      {prompt && (
        <div className="modal-back" onClick={() => setPrompt(null)}>
          <div className="glass modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <Snowflake size={40} strokeWidth={1.7} className="mx-auto text-[var(--cyan)]" aria-hidden="true" />
            <h3 className="mt-2 text-xl font-black">{tr("بوابة الأعضاء", "Members' Gate")}</h3>
            <p className="muted mt-2">{prompt}</p>
            <QuickSignIn close={() => setPrompt(null)} />
          </div>
        </div>
      )}
    </AppCtx.Provider>
  );
}

/** Inline sign-in so the visitor never loses the current page. */
function QuickSignIn({ close }: { close: () => void }) {
  const { tr, lang, login } = useApp();
  const [id, setId] = useState(MEMBERS[0].id);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-4 grid gap-3 text-start"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setErr("");
        try { await login(id, pw); close(); }
        catch (e) {
          setErr(e instanceof Error && e.message === "no-account"
            ? tr("الحساب غير مُهيّأ في Firebase — تواصل مع المشرف.", "Account not set up in Firebase — ask the admin.")
            : tr("تعذّر تسجيل الدخول. تحقق من كلمة المرور والاتصال.", "Sign-in failed. Check password and connection."));
        }
        setBusy(false);
      }}
    >
      <select className="field" value={id} onChange={(e) => setId(e.target.value)} aria-label={tr("العضو", "Member")}>
        {MEMBERS.map((m) => <option key={m.id} value={m.id}>{lang === "ar" ? m.nick : m.nickEn}</option>)}
      </select>
      <input className="field" type="password" required autoFocus value={pw} onChange={(e) => setPw(e.target.value)} placeholder={tr("كلمة المرور", "Password")} autoComplete="current-password" />
      {err && <p className="error">{err}</p>}
      <div className="flex gap-2">
        <button className="lg lg-primary flex-1" disabled={busy} data-loading={busy}>{tr("دخول", "Sign in")}</button>
        <button type="button" className="lg" onClick={close}>{tr("لاحقًا", "Later")}</button>
      </div>
    </form>
  );
}
