"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Share } from "lucide-react";
import { useApp } from "./AppProvider";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIP | null = null;

export default function InstallButton({ className = "" }: { className?: string }) {
  const { tr, toast } = useApp();
  const [help, setHelp] = useState<null | "ios" | "other">(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
    const grab = (e: Event) => { e.preventDefault(); deferred = e as BIP; };
    const done = () => setInstalled(true);
    addEventListener("beforeinstallprompt", grab);
    addEventListener("appinstalled", done);
    return () => { removeEventListener("beforeinstallprompt", grab); removeEventListener("appinstalled", done); };
  }, []);
  useEffect(() => {
    if (!help) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setHelp(null); };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [help]);

  if (installed) return null;

  const install = async () => {
    if (deferred) {
      await deferred.prompt();
      if ((await deferred.userChoice).outcome === "accepted") toast(tr("تم تثبيت الموقع", "Installed"));
      deferred = null;
      return;
    }
    setHelp(/iphone|ipad|ipod/i.test(navigator.userAgent) ? "ios" : "other");
  };

  return (
    <>
      <button className={`lg ${className}`} onClick={install}><Download /> {tr("تحميل الموقع", "Install Site")}</button>
      {help && createPortal(
        <div className="modal-back" onClick={() => setHelp(null)}>
          <div className="glass modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3 className="text-xl font-black">{tr("تحميل الموقع", "Install Site")}</h3>
            {help === "ios" ? (
              <ol className="muted mt-3 grid gap-2 text-start">
                <li>1. {tr("افتح الموقع في Safari.", "Open this site in Safari.")}</li>
                <li>2. <Share size={15} strokeWidth={2} className="ic-inline" />{tr("اضغط زر المشاركة.", "Tap the Share button.")}</li>
                <li>3. {tr("اختر «إضافة إلى الشاشة الرئيسية».", "Choose “Add to Home Screen”.")}</li>
              </ol>
            ) : (
              <p className="muted mt-3">{tr("من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».", "From the browser menu choose “Install app” or “Add to Home screen”.")}</p>
            )}
            <button className="lg lg-primary mt-4" onClick={() => setHelp(null)}>{tr("حسنًا", "Got it")}</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
