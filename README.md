# College Exam Companion

A production-oriented Progressive Web App for **Christ College of Engineering (Autonomous), Irinjalakuda**.

Students enter their registration number **once per device**. From then on, every app open automatically fetches the latest published examination timetable and seating arrangement from Cloudflare D1. The Exam Cell manages everything through a separate, protected admin portal: courses, semesters, students, subjects, exam sessions, combined PDF uploads, review/correction, approval, publication and audit history.

## Architecture

```
src/                     React + Vite + Tailwind frontend
  student/               One-time setup and automatic examination dashboard
  admin/                 Secure Exam Cell portal
  components/            Shared design-system components
  lib/                   API client, IndexedDB preference store, formatting
worker/                  Cloudflare Worker REST API
  routes/student.ts      Single-student public lookup (no bulk endpoints)
  routes/admin/          Auth, resources, uploads, imports, publication, audit
  lib/                   Crypto, sessions/CSRF, rate limits, PDF/OCR, parsing
db/migrations/           D1 schema
db/seed/                 Fictional development-only data
public/icons/            Custom 192/512 and maskable PWA icons
public/branding/         Drop your official logo here as college-logo.png
```

### Key design decisions

- **D1 is the only source of truth** for structured data. The PWA never caches student lookup responses, exam results or admin responses. It stores only the registration number in IndexedDB as a convenience preference.
- **PDFs are never stored.** Uploads are extracted immediately in Worker memory; D1 stores only metadata and the extracted/reviewed records. No R2 bucket is required.
- **Text extraction** uses `pdfjs-serverless`, the Cloudflare-Workers-compatible distribution of PDF.js with the same `getDocument` API as `pdfjs-dist`. Plain `pdfjs-dist` is not reliably bundleable for Workers. Scanned PDFs require a configured OCR endpoint; the system reports `OCR_REQUIRED` instead of pretending extraction succeeded.
- **Registration numbers follow the KTU format.** Values are trimmed and uppercased, then checked against `^[A-Z]{3}L?\d{2}[A-Z]{2}[A-Z]{2}?(?!000)\d{3}$`; lateral-entry `L` numbers and 4-letter specialization codes such as `CSBS` are accepted, and roll `000` is rejected.
- **Seating PDFs are parsed against the exact 4-column layout.** Text-based PDFs preserve text coordinates so `Batch | Reg. No | Hall | Course Code` are read per row, including repeated headers on continuation pages, comma-separated register numbers, multi-line hall cells and blank cells inheriting the previous batch/hall. Halls such as `401B - Fouth Floor - St. Chavara Block` are split into room, floor and block (including the document's `Fouth` spelling). Registration numbers with a specialization code such as `CCE25CSBS042` are accepted.
- **Students are created from the seating PDF.** Course codes come from the registration number (`CE`, `CS`, `EC`, `EE`, `ME`). Department specializations are stored as `batch_code` on the semester row, so `CS`, `CSD-DS` and `CSD-BS` share `course_code = CS` but match different timetables. Timetable upload uses the same course + batch + academic-year matching.
- **Admin access is Google-only.** Staff sign in through Google OAuth; the D1 `admins` email allowlist decides who may enter and which role they receive. Password login and password reset are disabled.
- **No auto-publishing.** Extracted records are pending, must be reviewed/corrected, explicitly approved, applied as *unpublished*, and then explicitly published.
- **Publication versions** increment on publish/unpublish so the student app can cheaply check for changes while open.

## Prerequisites

1. A Cloudflare account (free tier is sufficient to start).
2. Node.js 24 LTS and npm on your machine (required by `pdfjs-serverless` 2.x).
3. Wrangler CLI (installed via `npm install`).

> **Current workspace note:** this environment had no Node.js installed and no Cloudflare account at build time. The source, schema, assets and documentation are complete, but `npm install`, `npm run build`, tests, migrations and deployment must be run by you on a machine with Node.js and your Cloudflare credentials.

## Quick start

```bash
npm install
cp .dev.vars.example .dev.vars
# Edit .dev.vars and set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and MFA_ENCRYPTION_KEY
# Generate MFA key with: openssl rand -base64 32

npx wrangler login
npx wrangler d1 create cce-exam-companion-db
# Copy the returned database_id into wrangler.jsonc

npm run db:migrate:local
npm run db:seed:local        # optional; fictional data only

npm run dev
```

Open `http://localhost:5173` for the student app and `http://localhost:5173/admin` for the admin portal.

See [docs/SETUP.md](docs/SETUP.md) for the first admin account, secrets and OCR setup.

## Production deployment

```bash
npm run build
npm run db:migrate:remote
npm run deploy
```

Set all secrets with `wrangler secret put NAME`, especially `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `MFA_ENCRYPTION_KEY`. Full steps are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Testing

```bash
npm test                 # unit tests for parsers, hashing, validation
npm run typecheck        # TypeScript checks across app, worker and config
```

Manual student, admin, PDF, PWA and security checklists are in [docs/TESTING.md](docs/TESTING.md).

## Security summary

- Admin sign-in: Google OAuth 2.0 with PKCE and a one-time state cookie; only emails listed in D1 `admins` may enter.
- No admin passwords: password login, password change and password reset endpoints are disabled.
- Sessions: random tokens stored only as SHA-256 hashes in D1; HttpOnly/Secure/SameSite cookies; expiry and revocation.
- CSRF: double-submit token plus Origin validation on all cookie-authenticated state changes.
- Optional MFA: TOTP with encrypted secrets, one-time recovery codes, per-IP attempt limits.
- Roles: `SUPER_ADMIN`, `EXAM_ADMIN`, `VIEWER`; enforced on the backend for every admin endpoint.
- Public lookup: exact registration number only, rate-limited per IP and per number, no lists or bulk endpoints.
- Input validation, parameterised SQL, no PDF persistence, security headers and no sensitive data in logs.

## Branding

The official name and location are configured in `src/config/branding.ts`. Place your logo at `public/branding/college-logo.png`; until then a clean `CCE` monogram is shown. PWA icons in `public/icons/` were generated from the same academic identity (`scripts/generate-icons.ps1`).
