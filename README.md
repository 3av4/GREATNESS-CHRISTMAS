# العظمة | GREATNESS — Winter Edition: The Frozen Legacy

## One-time Firebase setup (required)
1. **Realtime Database → Rules:** paste `database.rules.json` and publish (or `npx firebase-tools deploy --only database`).
   One node is new in this round: `roomCounts/<room>` (a `+1`-per-send counter used by the mascot's
   card). It is optional — without it the card simply shows «—» — but publish the rules to get it.
   The rules are the whole access-control layer: streak rows are writable only by the two members of the pair,
   streak days can only grow by one per write, `messageCounts` by forty, notification types are restricted to the
   personal ones, and card/message/sticker images must be real `png|jpeg|webp` data URLs.
2. **Authentication → Sign-in method:** keep *Email/Password* on and enable *Anonymous* (guest public chat).
3. **Accounts and the temporary password.** The admin can create them by hand in
   *Authentication → Users → Add user* (`<id>@greatness-members.app`, …), and the site can also provision a
   missing one on the first sign-in **with the member id as its password** (`m_abd1` → `m_abd1`). The id is public
   in the client bundle, so that password is only *temporary*.
4. **The whole app stays locked until the temporary password is replaced.** The moment a signed-in member is
   still on his id password, `PasswordGate` covers every page with a non-dismissable dialog (its only other
   button is signing out): he types the current password once, picks a new one, and only then can he use the
   site. The gate is enforced per browser record and also re-arms for sessions that predate this update, so
   nobody can keep using the site on an id password.
5. **Authentication → Sign-in method → Email/Password → “Allow users to sign up”** can be disabled **after** every
   member has passed the gate; sign-in for the existing accounts keeps working, and a member who forgets his
   password has to be reset from the console (the site never resets it for him).
6. **Authentication → Settings → Authorized domains:** add the deployed site's domain (e.g. `your-app.vercel.app`).
7. *(Optional, strongest)* turn on **email verification** for the eight addresses and add
   `auth.token.email_verified === true` to the `memberUids` / `mutes` / `dms` rules once every member has verified.

Guest browsing and the public chat still work through **Anonymous** auth; guests can never read DMs, `memberUids`
or the mute list, because those rules now require a real member email.

## Deploying from GitHub (Vercel recommended)
Because this app uses Next.js API routes (`/api/push`, `/api/push/send`, `/api/health`) and PostgreSQL (via Drizzle),
it cannot run on static-only **GitHub Pages**. Push this repository to **GitHub**, then deploy it via **Vercel**:

1. Create a new repository on GitHub and push all files in this folder (`.gitignore` excludes `node_modules`, `.next`, and `.env`).
2. Import the repository into [Vercel](https://vercel.com/).
3. Add a PostgreSQL database (e.g. Neon, Supabase, or Vercel Postgres) and set `DATABASE_URL` in Vercel Environment Variables.
   Optionally set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (see `.env.example`).
4. No migration step: `ensureSchema()` in `src/db/index.ts` creates `push_subscriptions` and `app_secrets`
   with `CREATE TABLE IF NOT EXISTS` on the first push request, so a brand-new database self-heals
   (`npx drizzle-kit push` still works if you prefer it).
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
- **The number shown is the streak *today*, not the last value written**: `liveDays()` in
  `src/lib/streak.ts` returns the stored length only while `lastDay` is today or yesterday, so a
  streak that broke three days ago reads **0** immediately instead of waiting for the next message
  (rows are only rewritten when someone actually writes). Every surface uses it — the cards, the
  chat chip, the mascot and the profile emblems.
- **A day ends at midnight in the group's timezone (+01:00)**, not at UTC midnight: `dayKey()` used
  `toISOString()`, which rolled the day over at 01:00 local time and cut conversations in half.
- **Podium only for a live streak / a non-zero count**: `useRankings()` drops pairs whose
  `liveDays` is 0 and members with 0 messages, so gold/silver/bronze always mean something. Rows
  and cards without a place simply lose their metal colour.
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
  writable only by members (`memberUids` mapping). A pair row is writable **only by one of the two
  members in its key**, `days` may only grow by **one** per write, and a message counter by **forty**
  per write — a single console write can no longer fake a leader. **Publish `database.rules.json`.**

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
- **A message in a public channel rings the bell only** (`notify(..., { push: false })`): fanning a
  phone push out to the other seven members for every single message flooded the devices and cost
  seven Web Push calls per message. Direct messages, mentions, replies and reactions still push.
- **Every message carries the author's circular portrait** next to the name (`.msg-ava` in
  `globals.css`): 26 px, `object-fit: cover`, a ring in the member's own border colour, and an
  initial-letter chip for guests — identical in public channels and in DMs.
- **The list scrolls like an app on iOS**: `.messages` sets `overscroll-behavior: contain` and
  `touch-action: pan-y`, so reaching the top no longer triggers pull-to-refresh or a fake
  “load older” request.
- **Reactions are limited to one per 700 ms** — each reaction notifies the author on their phone, so
  an unlimited tap loop was a free way to harass someone.
- **A failed send refunds the spam budget**: the timestamp is popped from `sessionStorage.gr_spam_log`
  when the write is rejected, so a permission or network error does not eat the allowance.
- **Older messages are only fetched while there are any**: once a bigger page comes back with the
  same number of rows, the “scroll up” hint stops asking the database.
- The **chat tab shows a green dot** while a chat notification is unread; opening `/chat` clears it
  (`markChatRead` in `AppProvider`, timestamp kept in `localStorage.gr_seen_chat`).
- The bell panel has **مسح الكل / Clear all**: it deletes `notifications/{memberId}` and hides the
  broadcasts the member has already seen (`localStorage.gr_cleared`).
- Push needs the member to press **الحساب → تفعيل إشعارات الدفع** once (and `DATABASE_URL` +
  VAPID keys on the server). `/api/push/send` keeps a per-member-per-type throttle, refuses the
  broadcast types (`news` / `event` / `update`) to anyone but the super admin, and only the super
  admin may target `all`.
- **Turning a category off actually silences the phone**: `syncPushPrefs()` re-POSTs the saved
  subscription with the new switches whenever they change (before, only the bell changed while the
  server kept the old copy).
- **Unsubscribing requires a signed-in member**: `DELETE /api/push` verifies the ID token, so an
  endpoint URL alone can no longer kill someone else's notifications.
- **The bell marks notifications as read when it opens**, not only when it closes.
- Per-type switches live in Account → الإشعارات (a new **رسائل الشات العام** switch).
- Rules: `notifications/{mid}/{id}` may be created by a member only when `from` equals their own
  member id, they are not the recipient, **and the type is a personal one** (`chat`, `dm`, `mention`,
  `reply`, `reaction`) — a member can no longer forge an “official” update in another member's bell.
  **Publish `database.rules.json`**.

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

## The mascot: its book, its wall, and how it reacts
- **What it knows.** `src/lib/mascotKnowledge.ts` holds the owner's material verbatim: the 220 quotes
  (11 groups × 20) and the two chapters he uploaded (`ليجند ماينرز` 18 beats, `الهاوية` 45 beats), plus
  `FREE_WILL = «الإرادة الحرة هي وهم»`. About 30% of its bubbles are a quote, 9% a story beat, and its
  card can quote one aloud or **post it into the chat as a real message** (`onPost`).
- **It writes in the public chat by itself** — like a member, not as a banner. `postAsMascot()` pushes a
  normal message with `name: "الستريك"` and `mascot: true` (no `memberId`, so it is never counted as the
  member's own message or read receipt). It is rare on purpose: the first one lands 3–8 minutes after
  someone opens the channel, then at most one every 30 minutes per device, and 40 % of them are still
  «الإرادة الحرة هي وهم». The same call is what the card's «ابعتها للشات» button uses, so a quote the
  owner asks for is always written **by the streak**, never by the member who pressed it, and the chat
  jumps to it. A line it has quoted or posted comes off its list (`freshQuote()`), so it does not repeat
  the same quote until the 220 have all been read out.
- **Touching it.** The first tap makes it complain («خلاص لا عاد تلمسني»). A **second tap inside 6 s**
  makes it lose it: it sprints around at high speed and **drags every live streak** across the page with
  it (a fixed `streak-rush` overlay with each stage art and its day count) for **5 seconds**, then it is
  back to normal. Slamming it fast into a wall makes it shout «احح لك راسي». A **long press** (or the ⓘ
  button) opens its card: streak days, messages in that room, its rank between every live streak, and a
  live countdown to the next streak day (UTC+1 midnight).
- **When it escapes** it spins hysterically (`mascotSpin`) and keeps screaming «طالبك فزعة لا ترجعني» and
  «والله كاره شات داك», leaves a crumb trail behind it, and carries a tag saying which chat it came from.

## Intro, motion and performance
- **The intro can be skipped from the second 2** (`canSkip` in `src/components/intro/Intro.tsx`): the
  Skip button used to wait for 10 s, and it appeared late when the 3D engine was slow because it was
  tied to the animation clock. It now uses a plain 2 s timer.
- **The 3D layer runs at the quality the member picks** — *حسابي → التفضيلات → جودة التشغيل*:
  `max` (every frame, 4× MSAA, bloom + depth of field, 3 500 snow particles, 30 crystals, 12 star
  layers, WebGPU), `normal` (the default: hardware tier detected at boot, 26 fps ambient budget, the
  scaler still adapts to the real frame rate) and `low` (tier 0, 420 snow particles, 8 crystals, no
  post-processing). Babylon is **not even downloaded** for `low`, for “motion effects” off, or on a
  `save-data` connection while `normal` is selected — the CSS backdrop takes over and the page boots
  instantly; `max` is never overridden.
- **The mascot no longer measures the DOM 60 times a second**: `place()` caches the box size and a
  `ResizeObserver` refreshes it, and its chatter pauses while the tab is hidden.
- **`public/sw.js` is `greatness-v15`** and uses *stale-while-revalidate* for artwork: the cached
  portrait/logo shows instantly while the fresh copy is fetched, so replacing an image reaches
  installed clients **without** a version bump (build output under `/_next/static/` stays
  cache-first because its filenames are hashed). `sw.js` itself is served with
  `Cache-Control: max-age=0, must-revalidate`.
- **The medals stay readable on a phone**: under 560 px the leaderboard pill keeps the crown and the
  place number but drops its label, so the member's name is no longer squeezed to an ellipsis.

## Security & sharing hardening
- **A browser-created account is unusable until its password is changed** (see the setup section
  above): provisioning only ever happens with the member id as the password, and `PasswordGate` — not
  the login call — is what decides when the account becomes usable.
- **Database rules were tightened**, not just documented: participants-only streak writes, `+1`
  ceiling on streak days, `+40` ceiling on a message counter, member-email requirement for
  `memberUids`/`mutes`, personal-only notification types for member-authored notices, and
  `data:image/(png|jpeg|webp);base64` required for every stored image (card background, message,
  sticker).
- **`Content-Security-Policy-Report-Only`** plus `Permissions-Policy` and
  `X-Content-Type-Options`/`Referrer-Policy`/`X-Frame-Options` are set in `next.config.ts`;
  `poweredByHeader` is off. The policy is report-only so a mistake can never blank the live site —
  switch it to `Content-Security-Policy` once the console reports are clean.
- **Link previews and crawlers**: `metadataBase`, Open Graph and Twitter tags (using
  `public/brand/logo.webp`), plus `robots.txt` and `sitemap.xml` that keep `/admin`, `/account`,
  `/gate` and `/api/` out of every index. Set `NEXT_PUBLIC_SITE_URL` when a custom domain is used.
- **Admin fixes**: deleting a channel also removes its streak and its messages (one by one, so the
  rules accept it), and editing an event no longer rewrites its `createdAt`.
- **Install button** registers `beforeinstallprompt` inside the component (it used to attach at
  module load and could miss the event), and every dialog (sign-in prompt, mascot card, install
  help) closes with **Escape**.
- **The offline news cache is bounded**: eight posts, images only for the first two, so it cannot
  fill the ~5 MB `localStorage` quota.

## Notes
- Local testing: run the Auth (9099) and Database (9000) emulators, then build with `NEXT_PUBLIC_FIREBASE_EMULATOR=1`.
- If you replace `star.webp` or the background you no longer have to bump `CACHE` in `public/sw.js`
  (artwork is stale-while-revalidate); bumping it is still fine to force every client to drop
  everything.
- `scripts/__pycache__/` is git-ignored now (`*.pyc`), and `npm run lint` passes with **0 errors**
  (the remaining warnings are the React-Compiler rules that do not fit browser-only boot code and are
  documented in `eslint.config.mjs`).
