"use client";
import { useEffect, useRef, useState } from "react";
import { ref, remove, set, update } from "firebase/database";
import { Check, Link2, Music, Search, Trash2, Upload } from "lucide-react";
import { fbDb } from "@/lib/firebase";
import { useValue } from "@/lib/hooks";
import { CLIP_LENGTHS, type ClipSeconds, type MemberAudio } from "@/lib/members";
import { clipFile, fmtTime, probeDuration, searchTracks, type Track } from "@/lib/audio";
import { useApp } from "./AppProvider";
import AudioClip from "./AudioClip";

type Cand = {
  title: string;
  artist?: string;
  sourceType: "itunes" | "url" | "upload";
  /** https url for itunes / url sources */
  url?: string;
  file?: File;
  /** blob url used only for the local preview of an uploaded file */
  local?: string;
};

/**
 * The member's favourite clip: search the free catalogue, paste a direct link, or upload a file.
 * Nothing leaves the browser until «حفظ المقطع» is pressed, and an uploaded file is cut down to the
 * chosen window and re-encoded small *in the browser* before it is written — the rest of the song is
 * never stored and the value stays inside what the database rules allow.
 */
export default function AudioPicker({ memberId }: { memberId: string }) {
  const { styleOf, member, tr, toast, reportDbError } = useApp();
  const saved = member && member.id === memberId ? styleOf(member).audio : undefined;
  const { data: savedData } = useValue<string>(`memberAudio/${memberId}`);

  const [tab, setTab] = useState<"search" | "url" | "upload">("search");
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<Track[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState(false);
  const [url, setUrl] = useState("");
  const [cand, setCand] = useState<Cand | null>(null);
  const [srcDur, setSrcDur] = useState<number | null>(null);
  const [start, setStart] = useState(0);
  const [len, setLen] = useState<ClipSeconds>(30);
  const [busy, setBusy] = useState(false);
  const [probing, setProbing] = useState(false);

  // free the blob url of an uploaded file when it is replaced or the section goes away
  const blob = useRef<string | null>(null);
  useEffect(() => () => { if (blob.current) URL.revokeObjectURL(blob.current); }, []);
  const chooseCand = (next: Cand | null) => {
    if (blob.current && blob.current !== next?.local) { URL.revokeObjectURL(blob.current); blob.current = null; }
    if (next?.local) blob.current = next.local;
    setCand(next);
    setStart(0);
    setSrcDur(null);
  };

  // how long is the picked source? the start slider needs it
  useEffect(() => {
    const src = cand?.local ?? cand?.url;
    if (!src) return;
    let live = true;
    setProbing(true);
    probeDuration(src)
      .then((d) => { if (live) setSrcDur(d); })
      .catch(() => { if (live) setSrcDur(null); })
      .finally(() => { if (live) setProbing(false); });
    return () => { live = false; };
  }, [cand]);

  const maxStart = Math.max(0, (srcDur ?? len) - len);
  useEffect(() => { setStart((s) => Math.min(s, Math.max(0, (srcDur ?? len) - len))); }, [srcDur, len]);

  const runSearch = async () => {
    if (!term.trim()) return;
    setSearching(true);
    setSearchErr(false);
    try {
      const rows = await searchTracks(term);
      setResults(rows);
      if (!rows.length) setSearchErr(true);
    } catch {
      setSearchErr(true);
      setResults(null);
    }
    setSearching(false);
  };

  const fail = (e: unknown) => {
    reportDbError(e);
    const msg = (e as Error)?.message;
    toast(msg === "too-big"
      ? tr("المقطع كبير. جرّب مدة أقصر أو أغنية أقصر.", "The clip is too big. Try a shorter length or song.")
      : msg === "no-recorder" || msg === "no-codec" || msg === "no-audio-context"
        ? tr("متصفحك ما يدعم قص الصوت. استخدم «رابط صوتي» بدله.", "This browser cannot cut audio. Use a direct link instead.")
        : tr("تعذّر حفظ المقطع. تحقّق من القواعد والاتصال.", "Could not save the clip. Check the rules and the connection."));
  };

  const save = async () => {
    if (!cand) return;
    setBusy(true);
    try {
      // firebase refuses `undefined` children, so the optional keys are only added when they exist
      const audio: MemberAudio = {
        title: cand.title.slice(0, 80),
        sourceType: cand.sourceType,
        startSec: Math.round(start * 10) / 10,
        duration: len,
      };
      if (cand.artist) audio.artist = cand.artist.slice(0, 80);
      if (cand.sourceType !== "upload" && cand.url) audio.urlOrData = cand.url;
      let data: string | null = null;
      // uploading: cut + compress in the browser, so only the chosen window is ever stored
      if (cand.sourceType === "upload" && cand.file) data = await clipFile(cand.file, start, len);
      await update(ref(fbDb(), `memberCustom/${memberId}`), { audio });
      if (data) await set(ref(fbDb(), `memberAudio/${memberId}`), data);
      else await remove(ref(fbDb(), `memberAudio/${memberId}`)).catch(() => {});
      toast(tr("انحفظ المقطع ✓ ظاهر لكل الأعضاء", "Clip saved ✓ everyone can see it"));
      chooseCand(null);
      setResults(null);
      setUrl("");
    } catch (e) { fail(e); }
    setBusy(false);
  };

  const clear = async () => {
    setBusy(true);
    try {
      await update(ref(fbDb(), `memberCustom/${memberId}`), { audio: null });
      await remove(ref(fbDb(), `memberAudio/${memberId}`)).catch(() => {});
      toast(tr("انمسح المقطع", "Clip removed"));
      chooseCand(null);
    } catch (e) { fail(e); }
    setBusy(false);
  };

  const previewSrc = cand ? (cand.sourceType === "upload" ? cand.local ?? null : cand.url ?? null) : null;
  const previewAudio: MemberAudio | null = cand
    ? { title: cand.title, artist: cand.artist, sourceType: cand.sourceType, startSec: start, duration: len }
    : null;

  return (
    <section className="glass panel">
      <h2 className="text-xl font-black">{tr("مقطعي المفضّل", "My favourite clip")}</h2>
      <p className="muted mt-1 text-xs">
        {tr("يشتغل داخل بروفايلك بمشغّل مدمج، ويبدأ من النقطة اللي تختارها ويتوقف بعد المدة اللي تحددها. ما فيه تحميل ولا روابط خارجية.",
            "It plays inside your profile with a built-in player, starting at the point you pick and stopping after the length you choose. No downloads, no links out.")}
      </p>

      {/* what is saved right now */}
      {saved ? (
        <div className="mt-3">
          <AudioClip audio={saved} src={saved.sourceType === "upload" ? savedData ?? null : saved.urlOrData ?? null} compact />
          <button className="lg lg-sm mt-2" disabled={busy} onClick={clear}><Trash2 /> {tr("مسح المقطع", "Remove clip")}</button>
        </div>
      ) : (
        <p className="muted mt-3 text-sm">{tr("ما فيه مقطع محفوظ بعد.", "No clip saved yet.")}</p>
      )}

      <div className="lg-group mt-4">
        <button className="lg lg-sm" aria-pressed={tab === "search"} onClick={() => setTab("search")}><Search /> {tr("بحث", "Search")}</button>
        <button className="lg lg-sm" aria-pressed={tab === "url"} onClick={() => setTab("url")}><Link2 /> {tr("رابط صوتي", "Audio link")}</button>
        <button className="lg lg-sm" aria-pressed={tab === "upload"} onClick={() => setTab("upload")}><Upload /> {tr("رفع ملف", "Upload file")}</button>
      </div>

      {tab === "search" && (
        <div className="mt-3">
          <div className="flex items-center gap-2">
            <input className="field" value={term} onChange={(e) => setTerm(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void runSearch(); } }} placeholder={tr("اسم الأغنية أو الفنان…", "Song or artist…")} />
            <button className="lg lg-sm" disabled={searching || !term.trim()} onClick={() => void runSearch()}><Search /> {tr("ابحث", "Search")}</button>
          </div>
          {searchErr && <p className="muted mt-2 text-xs">{tr("ما لقينا نتائج، أو البحث غير متاح الآن — جرّب «رابط صوتي».", "No results, or search is unavailable right now — try «audio link».")}</p>}
          {results && results.length > 0 && (
            <ul className="mt-2 grid gap-1">
              {results.map((r) => (
                <li key={r.id}>
                  <button className="search-row" onClick={() => chooseCand({ title: r.title, artist: r.artist, sourceType: "itunes", url: r.url })}>
                    {r.art ? <img src={r.art} alt="" width={34} height={34} /> : <Music size={18} />}
                    <span className="flex-1 truncate text-start"><b>{r.title}</b> <span className="muted">· {r.artist}</span></span>
                    <Check size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "url" && (
        <div className="mt-3">
          <div className="flex items-center gap-2">
            <input className="field" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/song.mp3" />
            <button
              className="lg lg-sm"
              disabled={!/^https:\/\/.+/i.test(url.trim())}
              onClick={() => chooseCand({ title: decodeURIComponent(url.split("/").pop() ?? "مقطع").replace(/\.[a-z0-9]+$/i, "").slice(0, 60) || "مقطع", sourceType: "url", url: url.trim() })}
            >
              <Check /> {tr("استخدمه", "Use it")}
            </button>
          </div>
          <p className="muted mt-1 text-xs">{tr("رابط مباشر لملف صوتي (mp3 / m4a / ogg / wav) ينتهي بامتداد الملف.", "A direct link to an audio file (mp3 / m4a / ogg / wav) that ends with the file extension.")}</p>
        </div>
      )}

      {tab === "upload" && (
        <div className="mt-3">
          <label className="lg cursor-pointer">
            <Upload /> {tr("اختر ملف صوتي", "Choose an audio file")}
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (!file) return;
                chooseCand({ title: file.name.replace(/\.[^.]+$/, "").slice(0, 60) || "مقطعي", sourceType: "upload", file, local: URL.createObjectURL(file) });
              }}
            />
          </label>
          <p className="muted mt-1 text-xs">
            {tr("الملف ينقصّ وينضغط في متصفحك على قدر المدة اللي تختارها بس، والباقي ما ينحفظ أبدًا.",
                "The file is cut and compressed in your browser to the chosen length only; the rest is never stored.")}
          </p>
        </div>
      )}

      {/* the window: length + start point + preview */}
      {cand && previewAudio && (
        <div className="mt-4 rounded-2xl border border-[var(--line)] p-3">
          <p className="font-black">{cand.title} {cand.artist && <span className="muted">· {cand.artist}</span>}</p>
          <p className="mt-2 mb-1 text-sm">{tr("مدة المقطع", "Clip length")}</p>
          <div className="lg-group">
            {CLIP_LENGTHS.map((d) => (
              <button key={d} className="lg lg-sm" aria-pressed={len === d} onClick={() => setLen(d)}>{d}s</button>
            ))}
          </div>
          <p className="mt-3 mb-1 text-sm">
            {tr("نقطة البداية", "Start point")} — <b className="tabular-nums">{fmtTime(start)}</b>
            {probing && <span className="muted"> · {tr("جارٍ معرفة طول الأغنية…", "reading the track length…")}</span>}
          </p>
          <input
            type="range"
            className="w-full"
            min={0}
            max={Math.max(0, maxStart)}
            step={0.5}
            value={Math.min(start, maxStart)}
            disabled={!srcDur || maxStart <= 0}
            onChange={(e) => setStart(Number(e.target.value))}
          />
          {srcDur && (
            <p className="muted text-[.66rem]">
              {tr(`طول الأغنية ${fmtTime(srcDur)} — بتشغّل من ${fmtTime(start)} لـ ${fmtTime(start + len)}`,
                  `Track is ${fmtTime(srcDur)} — plays ${fmtTime(start)} to ${fmtTime(start + len)}`)}
            </p>
          )}
          <div className="mt-3"><AudioClip audio={previewAudio} src={previewSrc} compact /></div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="lg lg-primary lg-sm" disabled={busy} data-loading={busy} onClick={() => void save()}>
              <Check /> {busy ? tr("جارٍ القص والحفظ…", "Cutting and saving…") : tr("حفظ المقطع", "Save clip")}
            </button>
            <button className="lg lg-sm" disabled={busy} onClick={() => chooseCand(null)}>{tr("إلغاء", "Cancel")}</button>
            {cand.sourceType === "upload" && (
              <span className="muted self-center text-[.66rem]">{tr("القص يأخذ وقت المدة المختارة تقريبًا.", "Cutting takes about the clip length.")}</span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
