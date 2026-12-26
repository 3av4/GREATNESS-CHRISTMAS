# العظمة | GREATNESS — Winter Edition: The Frozen Legacy

## One-time Firebase setup (required)
1. **Realtime Database → Rules:** paste `database.rules.json` and publish (or `npx firebase-tools deploy --only database`).
   Only `m_abd1` (SUPER ADMIN) can send notifications.
2. **Authentication → Sign-in method:** keep *Email/Password* on and enable *Anonymous* (guest public chat).
3. **Change the initial passwords.** A member's first password is their ID (for example `m_abd1`), so anyone who
   knows the ID can sign in, including as SUPER ADMIN. Sign in to all eight accounts and change them in *Account*.
4. **Authentication → Settings → Authorized domains:** add the deployed site's domain (e.g. `your-app.vercel.app`).

Member accounts are created on first login as `<id>@greatness-members.app`.

## Deploying from GitHub (Vercel recommended)
Because this app uses Next.js API routes (`/api/push`, `/api/push/send`, `/api/health`) and PostgreSQL (via Drizzle),
it cannot run on static-only **GitHub Pages**. Push this repository to **GitHub**, then deploy it via **Vercel**:

1. Create a new repository on GitHub and push all files in this folder (`.gitignore` excludes `node_modules`, `.next`, and `.env`).
2. Import the repository into [Vercel](https://vercel.com/).
3. Add a PostgreSQL database (e.g. Neon, Supabase, or Vercel Postgres) and set `DATABASE_URL` in Vercel Environment Variables.
   Optionally set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (see `.env.example`).
4. Run `npx drizzle-kit push` once against your production `DATABASE_URL` to create the `push_subscriptions` and `app_secrets` tables.
5. Add your Vercel domain to Firebase **Authentication → Settings → Authorized domains**.

### Troubleshooting a failed Vercel build
- `Error: DATABASE_URL is required` during *Collecting page data*: the build no longer needs `DATABASE_URL`
  (the Postgres client is created lazily by `getDb()` in `src/db/index.ts`), so a fresh build must succeed
  even when no database is configured. If you still see it, make sure you redeployed the latest commit.
- `DATABASE_URL` is only needed at **runtime** for `/api/health`, `/api/push` and `/api/push/send`.
  Without it, `/api/health` answers `503 {"ok":false,"error":"DATABASE_URL is not set"}` and push routes
  answer `503` instead of crashing. Set the variable for the *Production*, *Preview* and *Development*
  environments in Vercel, then redeploy (env changes only apply to new deployments).
- After setting it, `https://<your-app>.vercel.app/api/health` should return `{"ok":true}`.
- Build locally the same way Vercel does: `npm ci && npm run build`.

## Brand assets & member portraits
All official artwork lives in `public/brand/` with a transparent background, and every path the
pages reference exists, so nothing renders as a broken link.

- `star.webp` — the chrome star (also used as a CSS mask for the logo sheen and as the Babylon
  texture of the 3D intro), `wordmark.webp` — «العظمة», `names.webp` — the ring of the eight names,
  `logo.webp` — star + wordmark composite, `background.jpg` — the light/ice backdrop.
- The logo is assembled from those layers in `src/components/Logo.tsx` (the wordmark offset is the
  one measured against the official composite).
- `public/icons/icon-{32,180,192,512}.png` are rendered from that artwork
  (`python scripts/make-brand-assets.py brand`). Nothing is redrawn: the small sizes use the star,
  192/512 use the star + wordmark composite on a navy tile.
- The PNG sources were converted to **lossless WebP** (`python scripts/make-brand-assets.py webp`):
  pixels and alpha stay identical, the files are ~10x smaller, which matters because the intro
  draws the star as 9-12 stacked layers.
- Portraits: all eight members ship in `public/members/` as RGBA PNGs with a transparent
  background (`m_abd1`, `m_abd2`, `m_hassan`, `m_touna`, `m_khrya`, `m_hamdi`, `m_linso`, `m_krar`).
  To replace one, overwrite the file — no code change needed. If a file were missing, the card shows
  a designed monogram (star + initial) instead of a broken image.
- `python scripts/make-brand-assets.py portraits <file>` restores the alpha channel of a portrait
  that was accidentally flattened onto a solid matte (e.g. a PNG renamed from a JPEG).
- Images uploaded from the admin/chat composer keep their transparency (`src/lib/image.ts` encodes
  WebP with alpha, with a PNG fallback).

## Ranking (الترتيب — Streak 2.0)
A competitive social layer: streaks for every conversation (private **and** public), a group tier and
a message leaderboard. The page is `/streak`, labelled **الترتيب** in the navigation.

- **Stage artwork** lives in `public/streak/` as **animated WebP** (`01_spark` → `05_eternal`):
  the owner's legendary GIFs (32 frames, 40 ms each, 1.28 s loop) re-wrapped frame-for-frame into
  animated WebP — same pixels and same loop, ~1/3 of the bytes, and the browser plays them natively.
  Each frame is cropped once to a common 480² square around the artwork (transparent margins only)
  and scaled to 256², so the flame reads big and the five stages keep their relative sizes.
- `src/components/streak/StageArt.tsx` only adds the light around it: a breathing halo and the
  float. No CSS is applied on top of the drawing itself.
- Stages have **no poetic names** — they are `المرحلة 1…5` / `Stage 1…5` (`STAGES` in
  `src/lib/streak.ts`): **0 → 3 → 10 → 30 → 100** days.
- **Day 0, not day 1**: a streak lights up the moment two people have written to each other. A pair
  streak (`streaks/{pairKey}`) starts at `days = 0` on the first day **both** members wrote, then
  grows one day per calendar day (UTC) in which both wrote again; a missed day resets it to 0.
- **Public channels have their own streak** (`channelStreaks/{channelId}`): a day counts as soon as
  **two different members** wrote in that channel that day, counted exactly like a DM streak.
- The group tier (`groupStreak`) counts consecutive active days in the channels, and
  `messageCounts/{memberId}` feeds the **أكثر رسائل / Top Messages** board.
- The page shows: the five stages, **your streaks** (with each partner's full name and photo), the
  **أعلى الستريك / Top Streaks** cards (both members' photos + full names + a lit stage between
  them), channel streaks, the group tier, and an animated leaderboard whose bars grow and whose
  numbers count up (`useCountUp` / `boardIn` / `barShine` in `globals.css`).
- **Podium colours**: the ranking is a real podium — **1st gold, 2nd silver, 3rd bronze**. The top
  three cards in **أعلى الستريك** (`.top-pair[data-rank]`) and the top three rows of the messages
  board (`.board-row[data-top]`) take the matching metal, and each leader carries a
  `RankBadge` (`src/components/streak/RankBadge.tsx`): a metal pill with a crown/medal icon, the
  label of the category and the place number. The same badge is rendered on the member's own
  profile (`/members/[id]`), so a #1 member shows a **gold emblem** for every category he leads;
  0-message members and pairs with `days = 0` never get one. The place itself comes from
  `src/lib/rank.ts` (`useRankings()` → `messagePlace`, `streakPlace`, `podium()`).
- **The mascot** (`src/components/streak/StreakMascot.tsx`) lives inside every chat that has a streak
  (DMs and channels). It is pinned to the **upper corner** of the chat and is *never still*: the same
  float as the reference `index.html` demo — a ±30 px / ±20 px two-wave drift (≈10 s loop, looser
  when hit), a ±3.5° tilt, a 2 % breathing scale, cursor dodging, drag & throw — all driven by
  `requestAnimationFrame`.
  The anchor is offset by the swing amplitude and clamped with a 0.3·size pad instead of the box
  radius, because clamping against the box edge used to flatten the float into a frozen sticker on
  small chat panels. A tap makes it hop (vy = -9) and pulse, and opens its card. It speaks a rotating
  line every ~22 s (`src/lib/mascot.ts`).
- **Tap it once** → its card: stage, days, chat, and a field to **name it**
  (`streaks/{pair}/name`, `channelStreaks/{channelId}/name`, so everyone in that chat sees the name).
  There is **no "shoo" button** any more.
- **Drag it out of the chat** (release outside the chat panel) → it escapes
  (`localStorage.gr_mascot_escaped` = `pair:<key>` or `channel:<id>`) and roams *every* page; tapping
  it there opens the same card with **رجّعه لشاته / Take it home**, which is the only way back. While
  it is out, its chat shows a hint instead of the mascot.
- The mascot card is rendered inside a `pointer-events: none` layer, so `.mascot-modal-back` sets
  `pointer-events: auto` — without it every button in the card is dead.
- **Logout lives only in `/account`** (and on the gate screen); the floating navigation no longer has
  a logout item, which used to spill outside the capsule on narrow phones.
- Rules: `streaks`, `channelStreaks`, `groupStreak` and `messageCounts` are world-readable and
  writable only by members (`memberUids` mapping). **Publish `database.rules.json`.**

## Chat notifications (green dot + phone push)
- **Only the newest 20 messages are loaded per chat**; scrolling to the top fetches the previous
  page (`limit` in `Conversation.tsx`, `limitToLast`) and the scroll position is preserved. Growing
  the limit never blanks the list (`useValue` only clears on a *path* change).
- **Spam limit**: one message per **980 ms** and at most **7 messages per 15 s**, enforced in
  `spamCheck` before anything is written (`SPAM_GAP` / `SPAM_MAX` / `SPAM_WINDOW`). The budget is
  shared by the whole tab and kept in `sessionStorage.gr_spam_log`, so switching rooms or reloading
  the page does not hand out a fresh allowance; the toast says **«اسكت تراك أشغلتنا»** and states
  the limit.
- **Language lives in الإعدادات** (Account → التفضيلات); the floating corner only has the bell.
- Every new message in a channel notifies the other members (in-app bell + Web Push); a direct
  message notifies the recipient. Mentions and replies keep their own, more specific notice.
- The **chat tab shows a green dot** while a chat notification is unread; opening `/chat` clears it
  (`markChatRead` in `AppProvider`, timestamp kept in `localStorage.gr_seen_chat`).
- The bell panel has **مسح الكل / Clear all**: it deletes `notifications/{memberId}` and hides the
  broadcasts the member has already seen (`localStorage.gr_cleared`).
- Push needs the member to press **الحساب → تفعيل إشعارات الدفع** once (and `DATABASE_URL` +
  VAPID keys on the server). `/api/push/send` accepts any member for 1-to-1 targets with a 2.5 s
  per-member rate limit; only the super admin may broadcast (`all`).
- Per-type switches live in Account → الإشعارات (a new **رسائل الشات العام** switch).
- Rules: `notifications/{mid}/{id}` may be created by a member only when `from` equals their own
  member id (and they are not the recipient), so members can ring each other's bell but cannot spam
  the whole roster. **Publish `database.rules.json`**.

## Shared stickers
The sticker button in the chat composer opens a real image-sticker library (it used to be a list of
emoji).

- Any signed-in member can upload one (`+` tile in the panel) — it is stored in
  `stickers/{pushId}` as a small WebP data URL (~320 px, max 120 000 chars) and **everyone** can
  send it, forever.
- The uploader, the owner and the super admin can delete a sticker (the red ✕ on the tile, or
  **Admin → محتوى المجموعة → مكتبة الملصقات**). Deleting removes it from everyone's picker;
  messages already sent keep their own copy of the image.
- Messages store the image inline (`Message.sticker`), so old emoji stickers still render as text.
- Guard: the `stickers` rule allows a create only with `memberId` matching the writer's account and
  a `data:image/…` payload ≤ 120 000 chars; deletes are limited to the uploader, `m_abd1` and
  `m_hassan`. **Publish `database.rules.json`** or uploads/deletes are rejected.

## Member card backgrounds (BETA 3.8)
Every member can put their own picture behind their card.

- Upload / change / remove it from **Account → تخصيص بطاقتي → خلفية البطاقة** (or from your own
  profile page). The image is downscaled to 1200 px and stored as a WebP data URL inside
  `memberCustom/{id}/background`, so it stays saved on the server forever until the member
  removes it (`إزالة الخلفية` + `حفظ`) — no re-upload needed after reloads or updates.
- `memberCustom` is world-readable, so every visitor sees all card backgrounds.
- Size limit is 200 000 characters (`MAX_BACKGROUND_CHARS` in `src/lib/members.ts`); the same limit
  is enforced by the `memberCustom/$mid/background` rule.
- Quality is kept high on purpose: `compressPhoto()` in `src/lib/image.ts` lowers the quality
  (0.94 → 0.6) *before* it ever shrinks the resolution, so the photo keeps its detail.
- **iPhone / iPad**: `src/lib/image.ts` is written for iOS on purpose. `createImageBitmap()` is
  optional (Safari < 15 has none, and the `File` overload is flaky) and falls back to an `<img>`
  with an object URL, which iOS also uses to decode **HEIC** camera-roll photos. Safari **cannot
  encode WebP** — `canvas.toDataURL("image/webp")` quietly returns a PNG — so the encoder is
  feature-detected once (`canEncodeWebp()`) and the pipeline then uses **JPEG** for opaque photos
  and **PNG** only when the picture really has an alpha channel (`hasAlpha()`). Before that fix,
  iPhones ended every upload in `too-large`: they could not send a picture or set a card
  background at all. Each attempt also frees its canvas (`width = height = 0`) so iOS does not
  kill the tab on a 12 MP photo.
- **Publish the updated rules** (`Realtime Database → Rules → paste database.rules.json`) or the
  background write will be rejected — that rule is what allows the new `background` field.
- The image is displayed at full opacity (no fading/blur); `.mcard-scrim` in `globals.css` only
  darkens the top strip and the bottom band behind the info panel, so names stay readable while the
  middle of the photo keeps every detail.

## Notes
- Local testing: run the Auth (9099) and Database (9000) emulators, then build with `NEXT_PUBLIC_FIREBASE_EMULATOR=1`.
- If you replace `star.webp` or the background, bump `CACHE` in `public/sw.js` so installed clients
  pick the new file up.
