"use client";
import { useEffect, useState } from "react";
import { ref, remove, set } from "firebase/database";
import { fbDb } from "@/lib/firebase";
import { EMBLEMS, FRAMES, type CardStyle } from "@/lib/members";
import { useApp } from "./AppProvider";
import { CardFace, cardVars } from "./MemberCard";

/** A member edits only their own card (enforced by database rules). */
export default function Customizer() {
  const { member, styleOf, customs, tr, toast, reportDbError } = useApp();
  const [draft, setDraft] = useState<CardStyle | null>(null);
  const [busy, setBusy] = useState(false);
  const saved = member ? JSON.stringify(customs[member.id] ?? null) : "";
  useEffect(() => { if (member) setDraft(styleOf(member)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [member?.id, saved]);
  if (!member || !draft) return null;

  const run = async (op: () => Promise<void>, ok: string) => {
    setBusy(true);
    try { await op(); toast(ok); } catch (e) { reportDbError(e); toast(tr("تعذّر الحفظ. تحقق من قواعد Firebase والاتصال.", "Save failed. Check Firebase rules and connection.")); }
    setBusy(false);
  };
  const color = (k: "cardColor" | "borderColor" | "nameColor", label: string) => (
    <label className="toggle">
      <span>{label}</span>
      <input type="color" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} style={{ width: 54, height: 34, background: "transparent" }} />
    </label>
  );

  return (
    <section className="glass panel">
      <h2 className="text-xl font-black">{tr("تخصيص بطاقتي", "Customize my card")}</h2>
      <div className="mt-4 grid items-start gap-6 md:grid-cols-2">
        <div className="mx-auto w-full max-w-[280px]">
          <div className="mcard" style={cardVars(draft)}><CardFace member={member} style={draft} /></div>
          <p className="muted mt-2 text-center text-xs">{tr("معاينة حيّة", "Live preview")}</p>
        </div>
        <div>
          {color("cardColor", tr("لون البطاقة", "Card color"))}
          {color("borderColor", tr("لون الإطار", "Border color"))}
          {color("nameColor", tr("لون الاسم", "Name color"))}
          <p className="mt-3 mb-2">{tr("نمط الإطار", "Frame style")}</p>
          <div className="lg-group">
            {FRAMES.map((f) => <button key={f.id} className="lg lg-sm" aria-pressed={draft.frameStyle === f.id} onClick={() => setDraft({ ...draft, frameStyle: f.id })}>{tr(f.ar, f.en)}</button>)}
          </div>
          <p className="mt-4 mb-2">{tr("الشعارات (حتى اثنين)", "Emblems (up to 2)")} — {draft.emblems.length}/2</p>
          <div className="lg-group">
            {EMBLEMS.map((x) => {
              const on = draft.emblems.includes(x);
              return <button key={x} className="lg lg-sm lg-round" aria-pressed={on} disabled={!on && draft.emblems.length >= 2} onClick={() => setDraft({ ...draft, emblems: on ? draft.emblems.filter((e) => e !== x) : [...draft.emblems, x] })}>{x}</button>;
            })}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="lg lg-primary" disabled={busy} data-loading={busy} onClick={() => run(() => set(ref(fbDb(), `memberCustom/${member.id}`), draft), tr("تم حفظ البطاقة ❄️", "Card saved ❄️"))}>{tr("حفظ", "Save")}</button>
            <button className="lg" disabled={busy} onClick={() => run(async () => { await remove(ref(fbDb(), `memberCustom/${member.id}`)); setDraft(member.style); }, tr("عادت البطاقة للأصل", "Card reset"))}>{tr("إعادة الضبط", "Reset")}</button>
          </div>
        </div>
      </div>
    </section>
  );
}
