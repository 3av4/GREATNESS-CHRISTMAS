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

## Notes & Remaining Assets
- `public/members/m_abd1.png` (Abd I) and `public/members/m_khrya.png` (Khrya / Neiro) are included and linked in `src/lib/members.ts`.
- Make sure to add the remaining local assets into `public/` before publishing:
  - `public/brand/`: `background.jpg`, `star.webp`, `wordmark.webp`, `names.webp`
  - `public/members/`: `m_hassan.webp`, `m_abd2.webp`, `m_touna.webp`, `m_hamdi.webp`, `m_linso.webp`, `m_krar.webp`
  - `public/icons/`: `icon-32.png`, `icon-180.png`, `icon-192.png`, `icon-512.png`
- Local testing: run the Auth (9099) and Database (9000) emulators, then build with `NEXT_PUBLIC_FIREBASE_EMULATOR=1`.
