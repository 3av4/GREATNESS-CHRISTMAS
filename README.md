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
Everything the pages reference now exists in `public/`, so no image renders as a broken link.

- `public/brand/star.webp` — the chrome frozen star (also used as a CSS mask and as the Babylon
  texture of the 3D intro) and `public/icons/icon-{32,180,192,512}.png` — PWA/favicon icons.
  Both are generated from code: `python scripts/make-brand-assets.py brand` (needs `pip install pillow`).
- `public/brand/background.jpg` — the night-sky background behind the star.
- The **wordmark** (`GREATNESS`) and the **ring of the eight names** are no longer images: they are
  real text in `src/components/Logo.tsx` (chrome gradient + `cqw` sizing), so they stay sharp,
  theme-aware and translatable.
- Portraits: `public/members/m_abd1.png` (Abd I) and `public/members/m_khrya.png` (Khrya / Neiro)
  ship with a **transparent** background. They were previously flattened onto a solid black matte
  (a PNG renamed from a JPEG has no alpha channel); `python scripts/make-brand-assets.py portraits`
  restores the alpha channel from such a flattened file.
- Still to add (drop the files in, no code change needed):
  `public/members/`: `m_hassan.webp`, `m_abd2.webp`, `m_touna.webp`, `m_hamdi.webp`, `m_linso.webp`,
  `m_krar.webp` — transparent PNG/WebP, roughly 512–1024 px square. Until a file exists, the card
  shows a designed monogram placeholder (star + the member's initial) instead of a broken image.
- Images uploaded from the admin/chat composer keep their transparency (`src/lib/image.ts` encodes
  WebP with alpha, with a PNG fallback).

## Notes
- Local testing: run the Auth (9099) and Database (9000) emulators, then build with `NEXT_PUBLIC_FIREBASE_EMULATOR=1`.
- If you replace `star.webp` or the background, bump `CACHE` in `public/sw.js` so installed clients
  pick the new file up.
