export type Frame = "neon" | "gold" | "segmented" | "double" | "corner";
export type Rank = "admin" | "owner" | "member";

/* ---------------------------------------------------------------- *
 * Bio + favourite clip
 * Both live in `memberCustom/$mid` (metadata) — the uploaded audio file
 * itself lives alone in `memberAudio/$mid`, so the card data that every
 * page subscribes to never carries a few hundred kilobytes of sound.
 * ---------------------------------------------------------------- */
export const MAX_BIO = 220;
/** base64 of a ≤60 s opus clip; must match the `memberAudio` rule. */
export const MAX_AUDIO_CHARS = 420000;
export type ClipSeconds = 20 | 30 | 60 | 90 | 120;
/** the ready-made lengths offered in the picker, next to «the whole song» */
export const CLIP_LENGTHS: ClipSeconds[] = [20, 30, 60, 90, 120];
/** anything between these two is a legal clip, so a whole song can be stored as one */
export const MIN_CLIP = 10;
export const MAX_CLIP = 900;
/** how long an uploaded file may be cut down to (it is compressed into the database) */
export const MAX_UPLOAD_CLIP = 120;
/** `audius`/`jamendo`/`openverse` stream whole songs, `itunes` is a 30 s preview, `url`/`upload` speak for themselves */
export type AudioSource = "audius" | "jamendo" | "openverse" | "itunes" | "url" | "upload";
export const isAudioSource = (v: unknown): v is AudioSource =>
  v === "audius" || v === "jamendo" || v === "openverse" || v === "itunes" || v === "url" || v === "upload";
export type MemberAudio = {
  title: string;
  artist?: string;
  sourceType: AudioSource;
  /** https URL for `itunes` / `url`; uploads keep their bytes in `memberAudio/$mid`. */
  urlOrData?: string;
  /** cover art (https, catalogue sources only) shown beside the player */
  art?: string;
  /** where the clip starts inside the track (seconds) */
  startSec: number;
  /** how long it plays before it stops by itself — a preset (20/30/60/90/120) or a whole song */
  duration: number;
};

export const isClipLength = (v: unknown): v is ClipSeconds =>
  v === 20 || v === 30 || v === 60 || v === 90 || v === 120;

export const isClipDuration = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= MIN_CLIP && v <= MAX_CLIP;

export const cleanBio = (v: unknown) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, MAX_BIO) : "";

/** Anything read from the database goes through here before it is used or drawn. */
export function cleanAudio(v: unknown): MemberAudio | undefined {
  if (!v || typeof v !== "object") return undefined;
  const a = v as Partial<MemberAudio>;
  const title = typeof a.title === "string" ? a.title.trim().slice(0, 80) : "";
  const sourceType: AudioSource | null = isAudioSource(a.sourceType) ? a.sourceType : null;
  if (!title || !sourceType || !isClipDuration(a.duration)) return undefined;
  const url = typeof a.urlOrData === "string" ? a.urlOrData.trim().slice(0, 600) : "";
  if (sourceType !== "upload" && !/^https?:\/\//i.test(url)) return undefined;
  const raw = typeof a.startSec === "number" && Number.isFinite(a.startSec) ? a.startSec : 0;
  const art = typeof a.art === "string" && /^https:\/\//i.test(a.art.trim()) ? a.art.trim().slice(0, 300) : undefined;
  return {
    title,
    artist: typeof a.artist === "string" ? a.artist.trim().slice(0, 80) || undefined : undefined,
    sourceType,
    urlOrData: sourceType === "upload" ? undefined : url,
    art,
    startSec: Math.round(Math.min(Math.max(raw, 0), 7200) * 10) / 10,
    duration: Math.round(Math.min(Math.max(a.duration, MIN_CLIP), MAX_CLIP)),
  };
}

export type CardStyle = {
  cardColor: string;
  borderColor: string;
  frameStyle: Frame;
  nameColor: string;
  emblems: string[];
  /** data URL of the member's own card background image (optional). */
  background?: string;
  /** short text about the member, ≤ 220 characters */
  bio?: string;
  /** the clip that plays in his profile */
  audio?: MemberAudio;
};

/**
 * The card background lives inside the same `memberCustom/$mid` node every visitor subscribes to,
 * so it stays a small data URL (~150 KB of image after base64). It is big enough to keep the photo
 * sharp (1200 px, WebP quality >= 0.74 via `compressPhoto`).
 * Must stay in sync with the `background` rule in database.rules.json.
 */
export const MAX_BACKGROUND_CHARS = 200000;
export const BACKGROUND_MAX_PX = 1200;
const BACKGROUND_RE = /^data:image\/(png|jpeg|webp);base64,/;
export const isBackgroundImage = (v?: string | null): v is string =>
  typeof v === "string" && v.length > 64 && v.length <= MAX_BACKGROUND_CHARS && BACKGROUND_RE.test(v);

export type Member = {
  id: string;
  nick: string;
  nickEn: string;
  real: string;
  realEn: string;
  age: number;
  country: string;
  countryEn: string;
  rank: Rank;
  isOwner?: boolean;
  motto: string;
  badges: string[];
  instagram: string;
  instagramHandle: string;
  image: string;
  style: CardStyle;
};

const s = (frameStyle: Frame, borderColor: string, cardColor: string, nameColor: string): CardStyle => ({
  frameStyle, borderColor, cardColor, nameColor, emblems: [],
});

export const MEMBERS: Member[] = [
  { id: "m_abd1", nick: "عبد الأول", nickEn: "Abd I", real: "عبد النور", realEn: "Abdennour", age: 20, country: "الجزائر", countryEn: "Algeria", rank: "admin", isOwner: true, motto: "روح وقلب العظمة", badges: ["👑", "⚡"], instagram: "https://www.instagram.com/i34av_?dmpr=MW15eHJ3NWRwd2o0YQ==", instagramHandle: "@i34av_", image: "/members/m_abd1.png", style: s("neon", "#FF0040", "#2a0608", "#FFD700") },
  { id: "m_hassan", nick: "حسن", nickEn: "Hassan", real: "حسن", realEn: "Hassan", age: 17, country: "لبنان", countryEn: "Lebanon", rank: "owner", motto: "مؤسس العظمة", badges: ["❄️"], instagram: "https://www.instagram.com/xflay_1", instagramHandle: "@xflay_1", image: "/members/m_hassan.png", style: s("gold", "#FFD700", "#2a1f06", "#FFD700") },
  { id: "m_abd2", nick: "عبد الثاني", nickEn: "Abd II", real: "عبد خالق", realEn: "Abdelkhalek", age: 17, country: "الجزائر", countryEn: "Algeria", rank: "member", motto: "عظيم عظمة", badges: [], instagram: "https://www.instagram.com/x_abdoo_19", instagramHandle: "@x_abdoo_19", image: "/members/m_abd2.png", style: s("segmented", "#FF4500", "#2a0f06", "#FF4500") },
  { id: "m_touna", nick: "تونة", nickEn: "Touna", real: "يحيى", realEn: "Yahya", age: 16, country: "الجزائر", countryEn: "Algeria", rank: "member", motto: "ملحد العظمة", badges: [], instagram: "https://www.instagram.com/y7ydr", instagramHandle: "@y7ydr", image: "/members/m_touna.png", style: s("double", "#00FFFF", "#062024", "#00FFFF") },
  { id: "m_khrya", nick: "خريّة / نيرو", nickEn: "Khrya / Neiro", real: "ريان", realEn: "Rayan", age: 18, country: "العراق / المغرب", countryEn: "Iraq / Morocco", rank: "member", motto: "رابر عظمة", badges: [], instagram: "https://www.instagram.com/oldneiro", instagramHandle: "@oldneiro", image: "/members/m_khrya.png", style: s("neon", "#32CD32", "#0a2a10", "#32CD32") },
  { id: "m_hamdi", nick: "حمدية", nickEn: "Hamdiya", real: "تاج دين", realEn: "Tadj Eddine", age: 19, country: "الجزائر", countryEn: "Algeria", rank: "member", motto: "ملك قنشن", badges: [], instagram: "https://www.instagram.com/mezaiane.esp", instagramHandle: "@mezaiane.esp", image: "/members/m_hamdi.png", style: s("corner", "#8A2BE2", "#150825", "#8A2BE2") },
  { id: "m_linso", nick: "لينصو", nickEn: "Linso", real: "الياس", realEn: "Elias", age: 16, country: "فلسطين / الأردن", countryEn: "Palestine / Jordan", rank: "member", motto: "مسلم عظمة", badges: [], instagram: "https://www.instagram.com/same.linso", instagramHandle: "@same.linso", image: "/members/m_linso.png", style: s("corner", "#1E90FF", "#06152a", "#1E90FF") },
  { id: "m_krar", nick: "خيال", nickEn: "Khayal", real: "كرار", realEn: "Karrar", age: 17, country: "العراق (مقيم في تركيا)", countryEn: "Iraq (living in Türkiye)", rank: "member", motto: "مؤسس البوست", badges: [], instagram: "https://www.instagram.com/92lmx?evlk=MWg2aG1tcHhjcXR2aQ==", instagramHandle: "@92lmx", image: "/members/m_krar.png", style: s("corner", "#F2FAFF", "#07172D", "#70E8FF") },
];

export const SUPER_ID = "m_abd1";
export const OWNER_ID = "m_hassan";
export const EMAIL_DOMAIN = "greatness-members.app";
export const memberEmail = (id: string) => `${id}@${EMAIL_DOMAIN}`;
export const memberById = (id?: string | null) => MEMBERS.find((m) => m.id === id) ?? null;
export const memberByEmail = (email?: string | null) => MEMBERS.find((m) => memberEmail(m.id) === email) ?? null;

export const RANKS: Record<Rank, { label: string; labelEn: string; gradient: string }> = {
  admin: { label: "المشرف الأعلى", labelEn: "SUPER ADMIN", gradient: "linear-gradient(135deg,#B1121A,#FF0040,#8B0000)" },
  owner: { label: "المالك", labelEn: "OWNER", gradient: "linear-gradient(135deg,#FFD700,#FFA500,#FF8C00)" },
  member: { label: "عضو", labelEn: "MEMBER", gradient: "linear-gradient(135deg,#8A2BE2,#6A5ACD,#483D8B)" },
};

export const FRAMES: { id: Frame; ar: string; en: string }[] = [
  { id: "neon", ar: "نيون متجمّد", en: "Frozen Neon" },
  { id: "gold", ar: "ذهب مصقع", en: "Frosted Gold" },
  { id: "corner", ar: "زوايا جليدية", en: "Ice Corners" },
  { id: "double", ar: "كريستال مزدوج", en: "Crystal Double" },
  { id: "segmented", ar: "مقاطع متجمّدة", en: "Frozen Segments" },
];

export const EMBLEMS = ["❄️", "🔥", "💎", "⭐", "🌙", "🗡️", "🎤", "🎮", "🕊️", "🐺", "🛡️", "🌌"];

const HEX = /^#[0-9a-fA-F]{6}$/;
export function mergeStyle(base: CardStyle, c?: Partial<CardStyle> | null): CardStyle {
  if (!c) return base;
  return {
    cardColor: HEX.test(c.cardColor ?? "") ? c.cardColor! : base.cardColor,
    borderColor: HEX.test(c.borderColor ?? "") ? c.borderColor! : base.borderColor,
    nameColor: HEX.test(c.nameColor ?? "") ? c.nameColor! : base.nameColor,
    frameStyle: FRAMES.some((f) => f.id === c.frameStyle) ? c.frameStyle! : base.frameStyle,
    emblems: Object.values(c.emblems ?? {}).filter((e) => EMBLEMS.includes(e)).slice(0, 2),
    background: isBackgroundImage(c.background) ? c.background : base.background,
    bio: cleanBio(c.bio) || base.bio,
    audio: c.audio === null ? undefined : cleanAudio(c.audio) ?? base.audio,
  };
}
