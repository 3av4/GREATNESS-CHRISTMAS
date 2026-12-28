/* eslint-disable @next/next/no-img-element */
"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ref, remove, set, update } from "firebase/database";
import { Check, Link2, Loader2, Music, Search, Trash2, Upload, X } from "lucide-react";
import { fbDb } from "@/lib/firebase";
import { useValue } from "@/lib/hooks";
import { CLIP_LENGTHS, type ClipSeconds, type MemberAudio } from "@/lib/members";
import { clipFile, estimateChars, fmtTime, probeDuration, searchFullTracks, searchTracks, waveBars, type Track } from "@/lib/audio";
import { useApp } from "./AppProvider";
import AudioClip from "./AudioClip";
import RangeSlider from "./RangeSlider";

type Cand = {
  title: string;
  artist?: string;
  art?: string;
  sourceType: "audius" | "itunes" | "url" | "upload";
  /** https url for the catalogue / url sources */
  url?: string;
  file?: File;
  /** blob url used only for the local preview of an uploaded file */
  local?: string;
  /** the length the catalogue already told us — saves a probe */
  dur?: number;
};

/**
 * The member's favourite clip: search the free catalogue, paste a direct link, or upload a file.
 * Nothing is written until «حفظ المقطع» is pressed, and an uploaded file is cut down to the chosen
 * window and re-encoded small *in the browser* — the rest of the song is never stored.
 */
export default function AudioPicker({ memberId }: { memberId: string }) {
  const { styleOf, member, tr, toast, reportDbError } = useApp();
  const saved = member && member.id === memberId ? styleOf(member).audio : undefined;
  const { data: savedData } = useValue<string>(`memberAudio/${memberId}`);

  const [tab, setTab] = useState<"search" | "url" | "upload">("search");
  const [kind, setKind] = useState<"full" | "preview">("full");
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<Track[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<"" | "empty" | "failed">("");
  const [url, setUrl] = useState("");
  const [cand, setCand] = useState<Cand | null>(null);
  const [srcDur, setSrcDur] = useState<number | null>(null);
  const [probing, setProbing] = useState(false);
  const [start, setStart] = useState(0);
  const [wanted, setWanted] = useState<ClipSeconds>(30);
  const [busy, setBusy] = useState(false);
  const [enc, setEnc] = useState(0);

  // free the blob url of an uploaded file when it is replaced or the section goes away
  const blob = useRef<string | null>(null);
  useEffect(() => () => { if (blob.current) URL.revokeObjectURL(blob.current); }, []);
  const chooseCand = (next: Cand | null) => {
    if (blob.current && blob.current !== next?.local) { URL.revokeObjectURL(blob.current); blob.current = null; }
    if (next?.local) blob.current = next.local;
    setCand(next);
    setStart(0);
    setSrcDur(next?.dur ?? null);
    setEnc(0);
  };

  // how long is the picked source? (the catalogue usually tells us; otherwise we ask the file)
  useEffect(() => {
    const src = cand?.local ?? cand?.url;
    if (!src || cand?.dur) return;
    let live = true;
    setProbing(true);
    probeDuration(src)
      .then((d) => { if (live) setSrcDur(d); })
      .catch(() => { if (live) setSrcDur(null); })
      .finally(() => { if (live) setProbing(false); });
    return () => { live = false; };
  }, [cand]);

  // quotes inside the panel: what lengths actually fit this track, with room left to slide
  const options = useMemo<ClipSeconds[]>(() => {
    if (!srcDur) return CLIP_LENGTHS;
    const fit = CLIP_LENGTHS.filter((d) => d <= srcDur);
    // a shorter track still saves a 20 s window; it simply ends with the file
    return fit.length ? fit : [20 as ClipSeconds];
  }, [srcDur]);

  useEffect(() => {
    if (!srcDur) return;
    const head = options.filter((d) => d <= srcDur - 5);
    const pick = head.includes(30) ? 30 : head.length ? head[head.length - 1] : options[0];
    if (pick) setWanted(pick as ClipSeconds);
    setStart(0);
  }, [srcDur, options]);

  const len: ClipSeconds = options.includes(wanted) ? wanted : options[options.length - 1] ?? 30;
  const maxStart = srcDur ? Math.max(0, Math.round((srcDur - len) * 2) / 2) : 600;
  useEffect(() => { setStart((s) => Math.min(s, maxStart)); }, [maxStart]);

  const runSearch = async (mode: "full" | "preview" = kind) => {
    if (!term.trim()) return;
    setSearching(true);
    setSearchErr("");
    setResults(null);
    try {
      const rows = mode === "full" ? await searchFullTracks(term) : await searchTracks(term);
      setResults(rows);
      if (!rows.length) setSearchErr("empty");
    } catch {
      setSearchErr("failed");
      // the whole-song catalogue can be unreachable: fall back to the 30 s previews by itself
      if (mode === "full") {
        try {
          const rows = await searchTracks(term);
          setResults(rows);
          setKind("preview");
          setSearchErr(rows.length ? "" : "empty");
        } catch { setSearchErr("failed"); }
      }
    }
    setSearching(false);
  };

  const fail = (e: unknown) => {
    reportDbError(e);
    const msg = (e as Error)?.message;
    toast(msg === "too-big"
      ? tr("المقطع كبير. جرّب مدة أقصر.", "The clip is too big. Try a shorter length.")
      : msg === "no-recorder" || msg === "no-codec" || msg === "no-audio-context"
        ? tr("متصفحك ما يدعم قص الصوت. استخدم «رابط صوتي» بدله.", "This browser cannot cut audio. Use a direct link instead.")
        : tr("تعذّر حفظ المقطع. تحقّق من القواعد والاتصال.", "Could not save the clip. Check the rules and the connection."));
  };

  const save = async () => {
    if (!cand) return;
    setBusy(true);
    setEnc(0);
    try {
      // firebase refuses `undefined` children, so the optional keys are only added when they exist
      const audio: MemberAudio = {
        title: cand.title.slice(0, 80),
        sourceType: cand.sourceType,
        startSec: Math.round(start * 10) / 10,
        duration: len,
      };
      if (cand.artist) audio.artist = cand.artist.slice(0, 80);
      if (cand.art) audio.art = cand.art;
      if (cand.sourceType !== "upload" && cand.url) audio.urlOrData = cand.url;
      let data: string | null = null;
      // uploading: cut + compress in the browser, so only the chosen window is ever stored
      if (cand.sourceType === "upload" && cand.file) data = await clipFile(cand.file, start, len, setEnc);
      await update(ref(fbDb(), `memberCustom/${memberId}`), { audio });
      if (data) await set(ref(fbDb(), `memberAudio/${memberId}`), data);
      else await remove(ref(fbDb(), `memberAudio/${memberId}`)).catch(() => {});
      toast(tr("انحفظ المقطع ✓ ظاهر لكل الأعضاء", "Clip saved ✓ everyone can see it"));
      chooseCand(null);
      setResults(null);
      setUrl("");
    } catch (e) { fail(e); }
    setBusy(false);
    setEnc(0);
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
    ? { ...(cand.art ? { art: cand.art } : {}), title: cand.title, artist: cand.artist, sourceType: cand.sourceType, startSec: start, duration: len }
    : null;
  const strip = srcDur && srcDur > 0 ? Math.min(1, len / srcDur) : 1;
  const stripLeft = srcDur && srcDur > 0 ? Math.min(1 - strip, start / srcDur) : 0;
  const short = !!srcDur && srcDur < 60;

  return (
    <section className="glass panel clip-panel">
      <div className="sec-head">
        <h2 className="text-xl font-black">{tr("مقطعي المفضّل", "My favourite clip")}</h2>
        {saved && <span className="sec-pill">{saved.duration}s</span>}
      </div>
      <p className="muted mt-1 text-xs">
        {tr("اغنية كاملة تختار منها أي جزء، أو رفع ملف من جهازك — يشتغل داخل بروفايلك وبطاقتك، بدون تحميل ولا روابط خارجية.",
            "A whole song you can cut any part of, or a file from your device — it plays in your profile and on your card, no downloads, no links out.")}
      </p>

      {/* what is saved right now */}
      {saved ? (
        <div className="mt-3">
          <AudioClip audio={saved} src={saved.sourceType === "upload" ? savedData ?? null : saved.urlOrData ?? null} compact />
          <button className="lg lg-sm lg-danger-soft mt-2" disabled={busy} onClick={clear}><Trash2 size={14} /> {tr("مسح المقطع", "Remove clip")}</button>
        </div>
      ) : (
        <p className="muted mt-3 text-sm">{tr("ما فيه مقطع محفوظ بعد.", "No clip saved yet.")}</p>
      )}

      <div className="lg-group tabs mt-4" role="tablist">
        <button className="lg lg-sm" role="tab" aria-selected={tab === "search"} aria-pressed={tab === "search"} onClick={() => setTab("search")}><Search size={14} /> {tr("بحث", "Search")}</button>
        <button className="lg lg-sm" role="tab" aria-selected={tab === "url"} aria-pressed={tab === "url"} onClick={() => setTab("url")}><Link2 size={14} /> {tr("رابط صوتي", "Audio link")}</button>
        <button className="lg lg-sm" role="tab" aria-selected={tab === "upload"} aria-pressed={tab === "upload"} onClick={() => setTab("upload")}><Upload size={14} /> {tr("رفع ملف", "Upload")}</button>
      </div>

      {tab === "search" && (
        <div className="mt-3">
          <div className="lg-group tabs tabs-soft" role="group" aria-label={tr("نوع البحث", "Search type")}>
            <button
              className="lg lg-sm"
              aria-pressed={kind === "full"}
              onClick={() => { setKind("full"); setResults(null); setSearchErr(""); }}
            >
              {tr("أغاني كاملة", "Whole songs")}
            </button>
            <button
              className="lg lg-sm"
              aria-pressed={kind === "preview"}
              onClick={() => { setKind("preview"); setResults(null); setSearchErr(""); }}
            >
              {tr("معاينات ٣٠ ثانية", "30 s previews")}
            </button>
          </div>
          <div className="form-row mt-2">
            <input
              className="field"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void runSearch(); } }}
              placeholder={tr("اسم الأغنية أو الفنان…", "Song or artist…")}
              enterKeyHint="search"
            />
            <button className="lg lg-sm" disabled={searching || !term.trim()} onClick={() => void runSearch()}>
              {searching ? <Loader2 className="spin" size={14} /> : <Search size={14} />} {tr("ابحث", "Search")}
            </button>
          </div>
          <p className="muted mt-1 text-[.68rem]">
            {kind === "full"
              ? tr("أغنية كاملة من مكتبة Audius المجانية — تختار منها أي دقيقة.", "A whole song from the free Audius library — cut any minute of it.")
              : tr("معاينة iTunes طولها ٣٠ ثانية، فالاختيار محدود بأول نصف دقيقة.", "An iTunes preview is 30 s, so the choice is limited to its first half minute.")}
          </p>
          {searchErr === "empty" && <p className="muted mt-2 text-xs">{tr("ما لقينا نتائج بهذا الاسم.", "No results for that name.")}</p>}
          {searchErr === "failed" && <p className="muted mt-2 text-xs">{tr("البحث غير متاح الآن — جرّب «رابط صوتي» أو ارفع ملفًا.", "Search is unavailable right now — try an audio link or upload a file.")}</p>}
          {results && results.length > 0 && (
            <ul className="pick-list">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    className={`pick-row${cand?.url === r.url ? " is-on" : ""}`}
                    onClick={() => chooseCand({ title: r.title, artist: r.artist, art: r.art, sourceType: r.kind === "full" ? "audius" : "itunes", url: r.url, dur: r.duration })}
                  >
                    {r.art ? <img src={r.art} alt="" width={40} height={40} loading="lazy" /> : <span className="pick-art"><Music size={18} /></span>}
                    <span className="pick-txt">
                      <b>{r.title}</b>
                      <small>{r.artist}{r.duration ? ` · ${fmtTime(r.duration)}` : ""}</small>
                    </span>
                    <span className={`pick-kind${r.kind === "full" ? " is-full" : ""}`}>{r.kind === "full" ? tr("كاملة", "Full") : "0:30"}</span>
                    <Check size={15} className="pick-ok" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "url" && (
        <div className="mt-3">
          <div className="form-row">
            <input className="field" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/song.mp3" enterKeyHint="done" />
            <button
              className="lg lg-sm"
              disabled={!/^https:\/\/.+/i.test(url.trim())}
              onClick={() => chooseCand({ title: decodeURIComponent(url.split("/").pop() ?? "مقطع").replace(/\.[a-z0-9]+$/i, "").slice(0, 60) || "مقطع", sourceType: "url", url: url.trim() })}
            >
              <Check size={14} /> {tr("استخدمه", "Use it")}
            </button>
          </div>
          <p className="muted mt-1 text-xs">{tr("رابط مباشر لملف صوتي (mp3 / m4a / ogg / wav) يبدأ بـ https.", "A direct link to an audio file (mp3 / m4a / ogg / wav) over https.")}</p>
        </div>
      )}

      {tab === "upload" && (
        <div className="mt-3">
          <label className="lg cursor-pointer">
            <Upload size={15} /> {tr("اختر ملف صوتي", "Choose an audio file")}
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
            {tr("الملف ينقصّ وينضغط في متصفحك على قدر المدة المختارة بس، والباقي ما ينحفظ أبدًا.",
                "The file is cut and compressed in your browser to the chosen length only; the rest is never stored.")}
          </p>
        </div>
      )}

      {/* the window: length + start point + preview */}
      {cand && previewAudio && (
        <div className="pick-window">
          <div className="pick-head">
            {cand.art ? <img src={cand.art} alt="" width={42} height={42} /> : <span className="pick-art"><Music size={18} /></span>}
            <div className="pick-txt">
              <b>{cand.title}</b>
              <small>{cand.artist ?? tr("من جهازك", "From your device")}{srcDur ? ` · ${fmtTime(srcDur)}` : ""}</small>
            </div>
            <button className="clip-mini" onClick={() => chooseCand(null)} aria-label={tr("إلغاء", "Cancel")}><X size={14} /></button>
          </div>

          {srcDur ? (
            <div className="strip" dir="ltr" aria-hidden="true">
              <span className="strip-wave">
                {waveBars(`${cand.title}${cand.artist ?? ""}`, 64).map((h, i) => (
                  <i key={i} style={{ height: `${Math.round(h * 100)}%` }} className={i / 64 >= stripLeft && i / 64 < stripLeft + strip ? "on" : undefined} />
                ))}
              </span>
              <span className="strip-win" style={{ left: `${stripLeft * 100}%`, width: `${strip * 100}%` }} />
            </div>
          ) : (
            <p className="muted mt-2 text-[.7rem]">
              {probing ? tr("نقرأ طول الأغنية…", "Reading the track length…") : tr("ما قدرنا نقرأ طول الأغنية — منزلق البداية شغّال تقديريًا.", "Could not read the track length — the start slider is a rough estimate.")}
            </p>
          )}

          <p className="pick-label">{tr("مدة المقطع", "Clip length")}</p>
          <div className="lg-group tabs tabs-soft">
            {options.map((d) => (
              <button key={d} className="lg lg-sm" aria-pressed={len === d} onClick={() => setWanted(d)}>{d}s</button>
            ))}
          </div>
          {short && (
            <p className="muted mt-1 text-[.68rem]">
              {tr(`طول المقطع ${fmtTime(srcDur!)}+ — للسماح بمدة أطول اختر «أغاني كاملة» أو ارفع الملف.`,
                  `Source is only ${fmtTime(srcDur!)} — for longer clips pick «whole songs» or upload the file.`)}
            </p>
          )}

          <p className="pick-label">
            {tr("نقطة البداية", "Start point")} · <b className="tabular-nums" dir="ltr">{fmtTime(start)}</b>
            {srcDur && <span className="muted"> — {tr("يشتغل", "plays")} <span dir="ltr">{fmtTime(start)} → {fmtTime(start + len)}</span></span>}
          </p>
          <RangeSlider
            value={Math.min(start, maxStart)}
            max={maxStart}
            step={0.5}
            label={tr("نقطة البداية", "Start point")}
            onChange={setStart}
            disabled={maxStart <= 0}
            ticks={4}
            hint={
              maxStart <= 0
                ? tr("الأغنية أقصر من المدة المختارة، فالمقطع يبدأ من أولها.", "The track is shorter than the clip, so it starts at the top.")
                : srcDur
                  ? tr("اسحب بإصبعك لأي جزء من الأغنية.", "Drag with your finger to any part of the song.")
                  : undefined
            }
          />

          <AudioClip audio={previewAudio} src={previewSrc} compact />

          <div className="pick-actions">
            <button className="lg lg-primary" disabled={busy} data-loading={busy} onClick={() => void save()}>
              <Check size={15} /> {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("حفظ المقطع", "Save clip")}
            </button>
            <button className="lg" disabled={busy} onClick={() => chooseCand(null)}>{tr("إلغاء", "Cancel")}</button>
          </div>
          {busy && cand.sourceType === "upload" && (
            <div className="enc">
              <span className="enc-bar"><i style={{ width: `${Math.round(enc * 100)}%` }} /></span>
              <span className="muted text-[.66rem]">
                {tr(`نقصّ ونضغط: ${Math.round(enc * 100)}% — خلال ${Math.max(1, Math.ceil(len * (1 - enc)))} ثانية`,
                    `Cutting and compressing: ${Math.round(enc * 100)}% — about ${Math.max(1, Math.ceil(len * (1 - enc)))}s left`)}
              </span>
            </div>
          )}
          {!busy && cand.sourceType === "upload" && (
            <p className="muted mt-1 text-[.64rem]">
              {tr(`الحجم المتوقع ~${Math.round(estimateChars(len) / 1024)} كيلوبايت بعد الضغط.`, `About ${Math.round(estimateChars(len) / 1024)} KB after compression.`)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
