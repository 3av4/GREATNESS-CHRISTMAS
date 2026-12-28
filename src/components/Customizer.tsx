"use client";
import { useEffect, useState } from "react";
import { ref, remove, update } from "firebase/database";
import { fbDb } from "@/lib/firebase";
import { BACKGROUND_MAX_PX, EMBLEMS, FRAMES, MAX_BACKGROUND_CHARS, MAX_BIO, cleanBio, type CardStyle } from "@/lib/members";
import { compressPhoto } from "@/lib/image";
import { useApp } from "./AppProvider";
import { CardFace, cardVars } from "./MemberCard";
import AudioPicker from "./AudioPicker";
import { ImagePlus, RotateCcw, Save, Trash2 } from "lucide-react";

/** A member edits only their own card (enforced by database rules). */
export default function Customizer() {
  const { member, styleOf, customs, tr, lang, toast, reportDbError } = useApp();
  const [draft, setDraft] = useState<CardStyle | null>(null);
  const [busy, setBusy] = useState(false);
  const saved = member ? JSON.stringify(customs[member.id] ?? null) : "";
  useEffect(() => { if (member) setDraft(styleOf(member)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [member?.id, saved]);
  if (!member || !draft) return null;

  // `update()` (not `set()`) so the clip, which the audio section owns, is never wiped by a card
  // save. A missing background/bio is written as null, which is what deletes that child.
  const payload = () => {
    const { background, audio, ...rest } = draft;
    void audio;
    return { ...rest, background: background ?? null, bio: cleanBio(draft.bio) || null };
  };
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
    <>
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
          <div className="bio-head">
            <p className="pick-label m-0">{tr("نبذة عنك (البايو)", "Your bio")}</p>
            <span className={`bio-count${cleanBio(draft.bio).length >= MAX_BIO ? " is-full" : ""}`}>
              {cleanBio(draft.bio).length}/{MAX_BIO}
            </span>
          </div>
          <textarea
            className="field bio-field"
            rows={3}
            maxLength={MAX_BIO}
            value={draft.bio ?? ""}
            placeholder={tr("سطرين عنك… يظهرون على بطاقتك وفي بروفايلك.", "A couple of lines about you… they show on your card and profile.")}
            onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
          />
          <div className="bio-ideas">
            {(lang === "ar"
              ? ["عاشق للشتاء ❄️", "أسطورة الرسائل 💬", "هنا من أول يوم ⭐", "صاحب أطول ستريك 🔥"]
              : ["Winter person ❄️", "Message legend 💬", "Here from day one ⭐", "Longest streak 🔥"]
            ).map((idea) => (
              <button
                type="button"
                key={idea}
                className="bio-idea"
                onClick={() => setDraft({ ...draft, bio: cleanBio(`${draft.bio ? `${draft.bio} · ` : ""}${idea}`) })}
              >
                {idea}
              </button>
            ))}
          </div>
          <span className="bio-meter" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (cleanBio(draft.bio).length / MAX_BIO) * 100)}%` }}
               className={cleanBio(draft.bio).length >= MAX_BIO ? "is-full" : undefined} />
          </span>
          <p className="muted mt-1 text-xs">
            {tr("البايو يُحفظ مع البطاقة، ويشوفه كل الزوار، وتقدر تغيّره أو تمسحه وقت ما تريد.",
                "The bio is saved with the card, everyone sees it, and you can change or clear it whenever you want.")}
          </p>
          <p className="mt-4 mb-2">{tr("خلفية البطاقة", "Card background")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="lg cursor-pointer">
              <ImagePlus /> {draft.background ? tr("تغيير الصورة", "Change image") : tr("رفع صورة", "Upload image")}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const input = e.currentTarget;
                  const file = input.files?.[0];
                  input.value = "";
                  if (!file) return;
                  try {
                    const background = await compressPhoto(file, BACKGROUND_MAX_PX, MAX_BACKGROUND_CHARS - 2000);
                    setDraft((d) => (d ? { ...d, background } : d));
                    toast(tr("الصورة جاهزة بجودة عالية — اضغط «حفظ» لتظهر للجميع.", "High-quality image ready — press Save to show it to everyone."));
                  } catch {
                    toast(tr("تعذّر تجهيز الصورة. جرّب صورة أصغر.", "Could not process the image. Try a smaller one."));
                  }
                }}
              />
            </label>
            {draft.background && (
              <button className="lg lg-sm" disabled={busy} onClick={() => setDraft({ ...draft, background: undefined })}>
                <Trash2 /> {tr("إزالة الخلفية", "Remove background")}
              </button>
            )}
          </div>
          <p className="muted mt-1 text-xs">
            {tr("تظهر الخلفية لكل الزوار على بطاقتك، وتبقى محفوظة حتى تغيّرها أو تزيلها.",
                "Everyone sees it on your card, and it stays saved until you change or remove it.")}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="lg lg-primary" disabled={busy} data-loading={busy} onClick={() => run(() => update(ref(fbDb(), `memberCustom/${member.id}`), payload()), tr("تم حفظ البطاقة", "Card saved"))}><Save /> {tr("حفظ", "Save")}</button>
            <button className="lg" disabled={busy} onClick={() => run(async () => {
              await remove(ref(fbDb(), `memberCustom/${member.id}`));
              await remove(ref(fbDb(), `memberAudio/${member.id}`)).catch(() => {});
              setDraft(member.style);
            }, tr("عادت البطاقة للأصل", "Card reset"))}><RotateCcw /> {tr("إعادة الضبط", "Reset")}</button>
          </div>
        </div>
      </div>
    </section>
    <div className="mt-6"><AudioPicker memberId={member.id} /></div>
    </>
  );
}
