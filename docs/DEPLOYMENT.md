# Deployment guide

## Build

```bash
npm install
npm run typecheck
npm test
npm run build
```

`vite build` produces:

- `dist/client/` — React PWA assets, manifest and service worker
- `dist/worker/wrangler.json` — generated snapshot used for deployment

The Cloudflare Vite plugin runs the Worker in the Workers runtime during `npm run dev` and `npm run preview`.

## One-time Cloudflare setup

```bash
npx wrangler login
npx wrangler d1 create cce-exam-companion-db
```

Update `wrangler.jsonc` with the D1 database ID. Apply migrations remotely:

```bash
npm run db:migrate:remote
```

Set secrets (see `docs/SETUP.md`):

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put MFA_ENCRYPTION_KEY
# optional: GOOGLE_ALLOWED_DOMAIN, OCR_ENDPOINT, OCR_API_KEY
```

Create the first admin account as documented in `docs/SETUP.md`.

## Deploy

```bash
npm run deploy
```

This runs the build and then `wrangler deploy -c dist/worker/wrangler.json`, using the generated Worker bundle and the `dist/client/` assets together.

## Custom domain and HTTPS

In the Cloudflare dashboard, add a custom domain to the Worker (for example `exams.cce.edu.in`). Cloudflare provisions HTTPS automatically.

If you set `ALLOWED_ORIGIN`, set it to the full custom origin, e.g. `https://exams.cce.edu.in`.

## PWA checks after deployment

1. Open the app over HTTPS on an Android phone; use browser menu → **Install app**.
2. On desktop Chrome/Edge, use the install icon in the address bar.
3. Confirm the app opens without browser chrome (standalone).
4. Check icons appear on the home screen.
5. Turn off network, reopen the installed app — the shell must load with an offline message.
6. Restore network, press **Retry** — live data must return.
7. In DevTools → Application → Service Workers, verify update flow shows the update banner after a new deploy.
8. In Network/Storage, confirm no `/api/*` responses are in Cache Storage or browser caches.

## Operational notes

- Uploaded PDF bytes are never persisted. Only upload metadata and extracted/reviewed records are stored in D1.
- D1 migrations are additive; do not edit an applied migration. Add a new numbered file for schema changes.
- Back up D1 before major import or migration work.
- Monitor Worker logs for `PDF_UNREADABLE`, `OCR_REQUIRED` and `INTERNAL_ERROR` events. Student registration numbers are not logged.
