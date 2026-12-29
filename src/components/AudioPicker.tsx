/* eslint-disable @next/next/no-img-element */
"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ref, remove, set, update } from "firebase/database";
import { Check, Link2, Loader2, Music, Search, Trash2, Upload, X } from "lucide-react";
import { fbDb } from "@/lib/firebase";
import { useValue } from "@/lib/hooks";
import {
  CLIP_LENGTHS, MAX_AUDIO_CHARS, MAX_CLIP, MAX_UPLOAD_CLIP, MIN_CLIP,
  type AudioSource, type MemberAudio,
} from "@/lib/members";
import { estimateChars, fmtTime, probeDuration, waveBars, clipFile } from "@/lib/audio";
import { searchMusic, SOURCE_LABEL, type MusicTrack } from "@/lib/music";
import { useApp } from "./AppProvider";
import AudioClip from "./AudioClip";
import RangeSlider from "./RangeSlider";

type Cand = {
  title: string;
  artist?: string;
  art?: string;
  sourceType: AudioSource;
  /** https url for the catalogue / url sources */
  url?: string;
  file?: File;
  /** blob url used only for the local preview of an uploaded file */
  local?: string;
  /** the length the catalogue already told us — saves a probe */
  dur?: number;
};

/**
 * The member's favourite clip. One search box talks to every catalogue at once (Audius, Jamendo,
 * Openverse, Apple) and the answers come back as a single list. From there the member keeps the
 * whole song or takes 20/30/60/90/120 seconds out of any point of it, hears it, and only then saves.
 */
export default function AudioPicker({ memberId }: { memberId: string }) {
  const { styleOf, member, lang, tr, toast, reportDbError } = useApp();
  const saved = member && member.id === memberId ? styleOf(member).audio : undefined;
  const { data: savedData } = useValue<string>(`memberAudio/${memberId}`);

  const [tab, setTab] = useState<"search" | "url" | "upload">("search");
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<MusicTrack[] | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<"" | "empty" | "failed">("");
  const [url, setUrl] = useState("");
  const [cand, setCand] = useState<Cand | null>(null);
  const [srcDur, setSrcDur] = useState<number | null>(null);
  const [probing, setProbing] = useState(false);
  const [start, setStart] = useState(0);
  const [mode, setMode] = useState<"whole" | number>("whole");
  const [busy, setBusy] = useState(false);
  const [enc, setEnc] = useState(0);
  const windowRef = useRef<HTMLDivElement>(null);

  // free the blob url of an uploaded file when it is replaced or the section goes away
  const blob = useRef<string | null>(null);
  useEffect(() => () => { if (blob.current) URL.revokeObjectURL(blob.current); }, []);
  const chooseCand = (next: Cand | null) => {
    if (blob.current && blob.current !== next?.local) { URL.revokeObjectURL(blob.current); blob.current = null; }
    if (next?.local) blob.current = next.local;
    setCand(next);
    setStart(0);
    setSrcDur(next?.dur ?? null);
    setMode("whole");
    setEnc(0);
  };

  // the window panel can open far below the tap: bring it into view once it is there
  useEffect(() => {
    if (!cand) return;
    const id = setTimeout(() => windowRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    return () => clearTimeout(id);
  }, [cand]);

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

  // «the whole song», capped by what can actually be stored for an upload
  const upload = cand?.sourceType === "upload";
  const cap = upload ? MAX_UPLOAD_CLIP : MAX_CLIP;
  const whole = srcDur ? Math.max(MIN_CLIP, Math.min(cap, Math.round(srcDur))) : 60;
  const len = (() => {
    if (mode === "whole") return whole;
    if (!srcDur) return Math.min(mode, cap);
    return Math.max(MIN_CLIP, Math.min(mode, cap, Math.floor(srcDur)));
  })();
  const maxStart = srcDur ? Math.max(0, Math.round((srcDur - len) * 2) / 2) : 600;
  useEffect(() => { setStart((s) => Math.min(s, maxStart)); }, [maxStart]);

  const presets = useMemo(
    () => CLIP_LENGTHS.filter((d) => d <= cap && (!srcDur || d <= Math.max(MIN_CLIP, srcDur - 2))),
    [srcDur, cap],
  );

  const runSearch = async () => {
    if (!term.trim()) return;
    setSearching(true);
    setSearchErr("");
    setResults(null);
    setFailed([]);
    try {
      const { tracks, failed: bad } = await searchMusic(term);
      setResults(tracks);
      setFailed(bad);
      if (!tracks.length) setSearchErr("empty");
    } catch {
      setSearchErr("failed");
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
      if (upload && cand.file) data = await clipFile(cand.file, start, len, setEnc);
      if (data && data.length > MAX_AUDIO_CHARS) throw new Error("too-big");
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

  const previewSrc = cand ? (upload ? cand.local ?? null : cand.url ?? null) : null;
  const previewAudio: MemberAudio | null = cand
    ? { ...(cand.art ? { art: cand.art } : {}), title: cand.title, artist: cand.artist, sourceType: cand.sourceType, startSec: start, duration: len }
    : null;
  const strip = srcDur && srcDur > 0 ? Math.min(1, len / srcDur) : 1;
  const stripLeft = srcDur && srcDur > 0 ? Math.min(1 - strip, start / srcDur) : 0;

  return (
    <section className="glass panel clip-panel">
      <div className="sec-head">
        <h2 className="text-xl font-black">{tr("مقطعي المفضّل", "My favourite clip")}</h2>
        {saved && <span className="sec-pill">{fmtTime(saved.duration)}</span>}
      </div>
      <p className="muted mt-1 text-xs">
        {tr("دوّر أي أغنية، وخذها كاملة أو منها ٢٠/٣٠/٦٠/٩٠/١٢٠ ثانية من أي مكان — تشتغل داخل بروفايلك وبطاقتك.",
            "Find any song, keep it whole or take 20/30/60/90/120 seconds from anywhere in it — it plays in your profile and on your card.")}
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
        <button className="lg lg-sm" role="tab" aria-selected={tab === "url"} aria-pressed={tab === "url"} onClick={() => setTab("url")}><Link2 size={14} /> {tr("رابط", "Link")}</button>
        <button className="lg lg-sm" role="tab" aria-selected={tab === "upload"} aria-pressed={tab === "upload"} onClick={() => setTab("upload")}><Upload size={14} /> {tr("رفع", "Upload")}</button>
      </div>

      {tab === "search" && (
        <div className="mt-3">
          <div className="form-row">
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
          <p className="muted mt-1 text-[.64rem]">
            {tr("مصادر في نفس الوقت: Audius · Jamendo · Openverse · Apple — وكلها في قائمة واحدة.",
                "Searched together: Audius · Jamendo · Openverse · Apple — all in one list.")}
          </p>
          {searchErr === "empty" && <p className="muted mt-2 text-xs">{tr("ما لقينا نتائج بهذا الاسم.", "No results for that name.")}</p>}
          {searchErr === "failed" && <p className="muted mt-2 text-xs">{tr("المصادر غير متاحة الآن — جرّب «رابط» أو ارفع ملفًا.", "The catalogues are unreachable — try a link or upload a file.")}</p>}
          {results && results.length > 0 && (
            <>
              <p className="muted mt-2 text-[.64rem]">
                {tr(`${results.length} نتيجة`, `${results.length} results`)}
                {failed.length > 0 && ` · ${tr(`تعذّر: ${failed.join(" ")}`, `unreachable: ${failed.join(" ")}`)}`}
              </p>
              <ul className="pick-list">
                {results.map((r) => (
                  <li key={r.id}>
                    <button
                      className={`pick-row${cand?.url === r.url ? " is-on" : ""}`}
                      onClick={() => chooseCand({
                        title: r.title, artist: r.artist, art: r.art,
                        sourceType: r.source, url: r.url, dur: r.duration,
                      })}
                    >
                      {r.art ? <img src={r.art} alt="" width={40} height={40} loading="lazy" /> : <span className="pick-art"><Music size={18} /></span>}
                      <span className="pick-txt">
                        <b>{r.title}</b>
                        <small>{r.artist}{r.duration ? ` · ${fmtTime(r.duration)}` : ""}</small>
                      </span>
                      <span className="pick-src" data-src={r.source}>{SOURCE_LABEL[r.source]?.[lang] ?? r.source}</span>
                      <Check size={15} className="pick-ok" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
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
            {tr("الملف ينقصّ وينضغط في متصفحك — أقصى مدة للرفع دقيقتان حتى يبقى الحجم مقبولًا.",
                "The file is cut and compressed in your browser — an upload is capped at two minutes so it stays small.")}
          </p>
        </div>
      )}

      {/* the window: whole song or a piece of it */}
      {cand && previewAudio && (
        <div className="pick-window" ref={windowRef}>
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
              {probing ? tr("نقرأ طول الأغنية…", "Reading the track length…") : tr("ما قدرنا نقرأ الطول — منزلق البداية تقديري.", "Could not read the length — the start slider is a rough estimate.")}
            </p>
          )}

          <p className="pick-label">{tr("شو تحب تحط؟", "What do you want to keep?")}</p>
          <div className="lg-group tabs tabs-soft tabs-wrap">
            <button className="lg lg-sm" aria-pressed={mode === "whole"} onClick={() => setMode("whole")}>
              {cand.sourceType === "itunes" ? tr("المعاينة كاملة", "Whole preview") : tr("الأغنية كاملة", "Whole song")}
              {srcDur ? ` · ${fmtTime(whole)}` : ""}
            </button>
            {presets.map((d) => (
              <button key={d} className="lg lg-sm" aria-pressed={mode === d} onClick={() => setMode(d)}>{d}s</button>
            ))}
          </div>
          {upload && srcDur && srcDur > MAX_UPLOAD_CLIP && (
            <p className="muted mt-1 text-[.66rem]">
              {tr("الرفع محدود بدقيقتين — للطول الكامل اختر من المكتبة.", "Uploads stop at two minutes — pick from the catalogue for the full length.")}
            </p>
          )}

          {mode !== "whole" && (
            <>
              <p className="pick-label">
                {tr("من وين يبدأ؟", "Where does it start?")} · <b className="tabular-nums" dir="ltr">{fmtTime(start)}</b>
                {srcDur && <span className="muted"> — <span dir="ltr">{fmtTime(start)} → {fmtTime(start + len)}</span></span>}
              </p>
              <RangeSlider
                value={Math.min(start, maxStart)}
                max={maxStart}
                step={0.5}
                label={tr("نقطة البداية", "Start point")}
                onChange={setStart}
                disabled={maxStart <= 0}
                ticks={4}
                hint={maxStart <= 0
                  ? tr("الأغنية أقصر من المدة المختارة.", "The track is shorter than that.")
                  : tr("اسحب بإصبعك لأي جزء من الأغنية.", "Drag with your finger to any part.")}
              />
            </>
          )}

          <AudioClip audio={previewAudio} src={previewSrc} compact />

          <div className="pick-actions">
            <button className="lg lg-primary" disabled={busy} data-loading={busy} onClick={() => void save()}>
              <Check size={15} /> {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("حفظ المقطع", "Save clip")}
            </button>
            <button className="lg" disabled={busy} onClick={() => chooseCand(null)}>{tr("إلغاء", "Cancel")}</button>
          </div>
          {busy && upload && (
            <div className="enc">
              <span className="enc-bar"><i style={{ width: `${Math.round(enc * 100)}%` }} /></span>
              <span className="muted text-[.66rem]">
                {tr(`نقصّ ونضغط: ${Math.round(enc * 100)}% — باقي ${Math.max(1, Math.ceil(len * (1 - enc)))} ثانية`,
                    `Cutting and compressing: ${Math.round(enc * 100)}% — ${Math.max(1, Math.ceil(len * (1 - enc)))}s left`)}
              </span>
            </div>
          )}
          {!busy && upload && (
            <p className="muted mt-1 text-[.64rem]">
              {tr(`الحجم المتوقع ~${Math.round(estimateChars(len) / 1024)} كيلوبايت بعد الضغط.`, `About ${Math.round(estimateChars(len) / 1024)} KB after compression.`)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
