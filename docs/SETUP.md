# Setup guide

## 1. Google Sign-In for staff

The admin portal has **no admin passwords**. Staff sign in with Google, and access is granted only when the Google email matches a row in the D1 `admins` table.

1. Open Google Cloud Console.
2. Create or select a project.
3. Configure the OAuth consent screen. Use **Internal** if your college uses Google Workspace.
4. Create credentials → **OAuth client ID** → **Web application**.
5. Add the authorised redirect URI after your Worker URL is known:

```text
https://<your-worker-url>/api/admin/auth/google/callback
```

6. Copy the **Client ID** and **Client secret**.

If you already deployed and know the URL, add the redirect URI before sign-in. If not, create the client first, deploy, then edit the OAuth client and add the exact URI.

## 2. Cloudflare resources

```bash
npx wrangler login
npx wrangler d1 create cce-exam-companion-db
```

Copy the D1 `database_id` from the CLI output into `wrangler.jsonc`:

```jsonc
"d1_databases": [{ "binding": "DB", "database_name": "cce-exam-companion-db", "database_id": "<paste-id-here>" }]
```

No R2 bucket is required. PDF bytes are processed in memory and discarded at the end of the request; D1 stores only upload metadata and extracted/reviewed records.

## 3. Environment variables and secrets

Local values go in `.dev.vars` (copy from `.dev.vars.example`). Production values go into Wrangler secrets:

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put MFA_ENCRYPTION_KEY       # 32 random bytes, base64: openssl rand -base64 32
```

Optional domain restriction:

```bash
npx wrangler secret put GOOGLE_ALLOWED_DOMAIN    # e.g. cce.edu.in
```

Optional OCR secrets for scanned PDFs:

```bash
npx wrangler secret put OCR_ENDPOINT
npx wrangler secret put OCR_API_KEY
```

Non-secret defaults in `wrangler.jsonc` (`SESSION_TTL_SECONDS`, `PUBLIC_STUDENT_NAME`, `MAX_UPLOAD_BYTES`) can be changed there. `PUBLIC_STUDENT_NAME=false` means student names are never returned publicly unless a student is individually flagged `name_public` and this flag is enabled.

### OCR contract

If `OCR_ENDPOINT` is set, the Worker posts:

```json
{ "fileName": "timetable.pdf", "pdfBase64": "..." }
```

with `Authorization: Bearer <OCR_API_KEY>` when configured. The service must return either:

```json
{ "text": "all pages joined" }
```

or:

```json
{ "pages": [{ "text": "page 1" }, { "text": "page 2" }] }
```

If no OCR endpoint is configured and a scanned PDF is uploaded, extraction fails honestly with `OCR_REQUIRED`. Re-upload the PDF after configuring OCR.

## 4. Database

Apply the schema remotely:

```bash
npm run db:migrate:remote
```

For local development only:

```bash
npm run db:migrate:local
npm run db:seed:local      # optional, fictional records only
npm run dev
```

The seed file uses `DEMO-*` registration numbers and is for development only. Do not use it as a production data source.

## 5. First administrator account

Create `admin.sql` in the project root:

```sql
INSERT INTO admins (name, email, password_hash, role)
VALUES ('Exam Cell Admin', 'admin@cce.edu.in', 'google-only', 'SUPER_ADMIN');
```

`password_hash` is a required legacy field but is never used because password login is disabled. `google-only` is a safe placeholder.

Run it remotely:

```bash
npx wrangler d1 execute DB --remote --file=./admin.sql
```

Delete `admin.sql` afterwards.

Deploy:

```bash
npm run deploy
```

Open:

```text
https://<your-worker-url>/admin
```

Click **Continue with Google** and sign in using the exact email in the `admins` row. Open **Security** if you want to add an extra authenticator-code step. Store recovery codes offline.

Additional staff are added by inserting more `admins` rows with their Google email and role. Roles are enforced by the backend on every admin endpoint:

| Role | Access |
| --- | --- |
| SUPER_ADMIN | Everything, including admin account management |
| EXAM_ADMIN | Academic data, uploads, review, approval, publication, audit |
| VIEWER | Read-only dashboards and tables |

## 6. Importing real student data

There is deliberately no public or bulk student import endpoint. Use `wrangler d1 execute` with a locally prepared SQL file, or build an internal import script against D1. Only structured, approved data belongs in D1. Never put real student data in `db/seed/`.

## 7. Exam Cell workflow

1. Create the academic year, course, semester and exam session in the admin portal.
2. Create subjects so PDF rows can be matched.
3. Upload the **combined timetable PDF**; it is extracted immediately.
4. Review flagged records, correct the JSON, set them to `approved`.
5. Choose **Apply approved records** — records are saved as *unpublished*.
6. Upload the **combined seating PDF**; it is extracted immediately, then review and apply.
7. Open **Publication**, choose the session, publish.
8. Students receive the update on next open/refresh; publication version increments automatically.
