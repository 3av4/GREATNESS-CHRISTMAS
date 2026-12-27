"use client";
import { useEffect, useState } from "react";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { KeyRound, LogOut, ShieldAlert } from "lucide-react";
import { fbAuth } from "@/lib/firebase";
import { useApp } from "./AppProvider";

/**
 * The temporary-password gate.
 *
 * Every member's first password is their member id (`m_abd1` → `m_abd1`), which is public in the
 * client bundle. The account therefore starts in "temporary" mode: the whole app is covered by this
 * dialog and nothing else is usable until the password is actually replaced. It cannot be dismissed
 * — the only other button is signing out.
 */
export default function PasswordGate() {
  const { tr, lang, member, mustChangePassword, clearPasswordGate, toast, logout } = useApp();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // the initial password is the id, so it is filled in for convenience (and stays editable)
  useEffect(() => { setCurrent(member?.id ?? ""); }, [member?.id]);

  // nothing behind the gate may scroll while it is up
  useEffect(() => {
    if (!mustChangePassword) return;
    document.documentElement.dataset.locked = "1";
    return () => { delete document.documentElement.dataset.locked; };
  }, [mustChangePassword]);

  if (!mustChangePassword || !member) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (next.length < 6) return setErr(tr("كلمة المرور الجديدة 6 أحرف على الأقل.", "The new password needs at least 6 characters."));
    if (next === member.id) return setErr(tr("اختر كلمة مرور غير معرّفك.", "Pick something other than your id."));
    if (next !== again) return setErr(tr("الكلمتان غير متطابقتين.", "The two passwords do not match."));
    setBusy(true);
    try {
      const user = fbAuth().currentUser;
      if (!user?.email) throw new Error("no-user");
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
      await updatePassword(user, next);
      clearPasswordGate();
      toast(tr("تم تغيير كلمة المرور ✓ صرت تقدر تستعمل الموقع.", "Password changed ✓ you can use the site now."));
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      setErr(code === "auth/wrong-password" || code === "auth/invalid-credential"
        ? tr("كلمة المرور الحالية غير صحيحة.", "The current password is wrong.")
        : tr("تعذّر تغيير كلمة المرور. تحقّق من الاتصال وحاول مرة أخرى.", "Could not change the password. Check the connection and try again."));
    }
    setBusy(false);
  };

  return (
    <div className="pw-gate" role="dialog" aria-modal="true" aria-labelledby="pw-gate-title">
      <div className="glass pw-gate-card">
        <span className="pw-gate-icon"><ShieldAlert size={30} strokeWidth={1.9} /></span>
        <h2 id="pw-gate-title" className="text-2xl font-black">{tr("كلمة مرورك مؤقتة", "Your password is temporary")}</h2>
        <p className="muted mt-2 text-sm">
          {tr(
            `${member.nick}، كلمة المرور المؤقتة لكل عضو هي معرّفه، وأي واحد يعرفه يقدر يدخل حسابك. غيّرها هلق — الموقع كله مقفول لحين ما تغيّرها.`,
            `${member.nickEn}, every member's temporary password is his id, so anyone who knows it can sign in as you. Change it now — the whole site stays locked until you do.`,
          )}
        </p>
        <form className="mt-4 grid gap-2 text-start" onSubmit={submit}>
          <label className="grid gap-1 text-sm">
            <span className="muted">{tr("كلمة المرور الحالية", "Current password")}</span>
            <input className="field" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="muted">{tr("كلمة المرور الجديدة", "New password")}</span>
            <input className="field" type="password" required value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" placeholder={tr("6 أحرف على الأقل", "6 characters at least")} />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="muted">{tr("تأكيد الكلمة الجديدة", "Repeat the new password")}</span>
            <input className="field" type="password" required value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
          </label>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="lg lg-primary mt-1 w-full" disabled={busy} data-loading={busy}>
            <KeyRound /> {tr("تغيير كلمة المرور ومتابعة", "Change password and continue")}
          </button>
        </form>
        <button className="lg mt-2 w-full" onClick={() => logout()}>
          <LogOut /> {tr("تسجيل الخروج", "Sign out")}
        </button>
        <p className="muted mt-3 text-[.68rem]">
          {tr("غيّرت كلمة المرور قبل هيك؟ اكتب كلمتك الحالية بدل معرّفك. لن يظهر هذا التنبيه مرة أخرى بعد التغيير.",
              "Changed your password before? Type your current one instead of the id. This prompt never appears again after the change.")}
        </p>
      </div>
    </div>
  );
}
