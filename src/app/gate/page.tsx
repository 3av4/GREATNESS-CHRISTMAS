/* eslint-disable @next/next/no-img-element */
"use client";
import { navigate } from "@/lib/pageTransition";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import Logo from "@/components/Logo";
import InstallButton from "@/components/InstallButton";
import { MEMBERS, RANKS } from "@/lib/members";

export default function GatePage() {
  const { tr, lang, login, member, logout, enterOffline, leaveOffline, guestName, mode } = useApp();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [canOffline, setCanOffline] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setCanOffline(false);
    if (!id) return setErr(tr("اختر حسابك أولًا.", "Choose your account first."));
    setBusy(true);
    try {
      await login(id, pw);
      navigate("/");
    } catch (error) {
      const code = (error as { code?: string }).code ?? "";
      const noAccount = error instanceof Error && error.message === "no-account";
      const wrong = ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found"].includes(code);
      setErr(
        noAccount ? tr("هذا الحساب غير مُهيّأ في Firebase بعد — تواصل مع مشرف المجموعة.", "This account is not set up in Firebase yet — ask the group admin.")
          : wrong ? tr("كلمة المرور غير صحيحة.", "Incorrect password.")
          : code === "auth/too-many-requests" ? tr("محاولات كثيرة. انتظر قليلًا.", "Too many attempts. Please wait.")
          : tr("تعذّر الاتصال بخدمة الدخول.", "Could not reach the sign-in service."),
      );
      if (!wrong && !noAccount) setCanOffline(true);
    }
    setBusy(false);
  };

  return (
    <div className="gate-page grid min-h-[calc(100dvh-200px)] place-items-center">
      <div className="gate-card glass w-full max-w-md p-5 text-center sm:p-8">
        <div className="gate-brand flex justify-center"><Logo background={false} names={false} className="!w-24 sm:!w-36" sheen /></div>
        <p className="kicker">THE GATE</p>
        <h1 className="mt-1 text-3xl font-black">{tr("مرحباً بعودتك", "Welcome back")}</h1>
        <p className="muted">{tr("ادخل إلى عالم العظمة", "Enter the world of Greatness")}</p>
        {member ? (
          <div className="gate-actions mt-6 grid gap-3">
            <p>{tr("أنت مسجّل الدخول باسم", "Signed in as")} <b>{lang === "ar" ? member.nick : member.nickEn}</b></p>
            <button className="lg lg-primary" onClick={() => navigate("/")}>{tr("دخول", "Enter")}</button>
            <button className="lg" onClick={() => logout()}>{tr("تسجيل الخروج", "Logout")}</button>
          </div>
        ) : (
          <form onSubmit={submit} className="gate-form mt-4 grid gap-2.5 text-start">
            <fieldset>
              <legend className="muted mb-2 text-sm">{tr("اختر حسابك", "Choose your account")}</legend>
              <div className="gate-account-grid gap-1.5">
                {MEMBERS.map((m) => (
                  <button type="button" key={m.id} className={`lg lg-rect !flex-col !gap-0 !px-0.5 !whitespace-normal text-xs leading-5 sm:text-sm ${id === m.id ? "lg-primary" : ""}`} aria-pressed={id === m.id} onClick={() => { setId(m.id); setErr(""); }}>
                    <span>{lang === "ar" ? m.nick : m.nickEn}</span>
                    <span className="h-1 w-6 rounded-full" style={{ background: RANKS[m.rank].gradient }} />
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="gate-password relative">
              <input className="field !pe-14" type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} required placeholder={tr("كلمة المرور", "Password")} aria-label={tr("كلمة المرور", "Password")} autoComplete="current-password" />
              <button type="button" className="lg lg-sm lg-round absolute end-2 top-[7px]" onClick={() => setShow(!show)} aria-label={show ? tr("إخفاء كلمة المرور", "Hide password") : tr("إظهار كلمة المرور", "Show password")}>{show ? <EyeOff /> : <Eye />}</button>
            </div>
            {err && <p className="error text-center" role="alert">{err}</p>}
            <button className="lg lg-primary w-full" disabled={busy} data-loading={busy}>{tr("تسجيل الدخول", "Login")}</button>
            {canOffline && <button type="button" className="lg w-full" onClick={() => { enterOffline(); navigate("/"); }}>{tr("متابعة للقراءة فقط", "Continue read-only")}</button>}
            <button type="button" className="lg w-full" onClick={() => { if (mode === "offline") leaveOffline(); navigate("/"); }}>{tr("الدخول كزائر", "Continue as guest")}</button>
            <p className="gate-guest muted text-center text-xs">{tr("اسمك كزائر:", "Your guest name:")} {guestName}</p>
          </form>
        )}
        <div className="mt-4"><InstallButton className="lg-sm" /></div>
      </div>
    </div>
  );
}
