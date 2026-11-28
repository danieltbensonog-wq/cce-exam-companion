# Testing plan

Automated unit tests cover PDF line parsing, password hashing, registration-number validation and MFA input handling. Run them with:

```bash
npm test
npm run typecheck
```

The following manual checks are required before calling the product production-ready.

## Student experience

| # | Test | Expected result |
| --- | --- | --- |
| 1 | First open on a fresh device | College branding, welcome message and registration input shown |
| 2 | Enter a valid demo registration number | Published timetable and seating appear |
| 3 | Close and reopen the app | No form; lookup runs automatically |
| 4 | Admin publishes a new timetable | Next open/refresh shows new rows; version increases |
| 5 | Admin publishes new seating | Next open/refresh shows new block/floor/room |
| 6 | Manual Refresh | Fresh data fetched from D1 |
| 7 | Change registration number | Old information cleared; new number validated before being saved |
| 8 | Clear registration number | Confirmation required; returns to first-time screen |
| 9 | Invalid registration number | Clear error; nothing saved |
| 10 | Another student uses same device after clearing | They enter their own number once |
| 11 | Offline open | Shell loads; offline message; no stale exam data shown |
| 12 | Network failure on lookup | Error with Retry button |

## Admin experience

| # | Test | Expected result |
| --- | --- | --- |
| 1 | Sign in with an allowlisted Google account | Dashboard with real D1 counts |
| 2 | Sign in with a Google account not in D1 `admins` | Redirected with “not authorised” message |
| 3 | Enable MFA, sign out, sign in again | TOTP challenge required after Google sign-in |
| 4 | Recovery code sign-in | Works once, then rejected |
| 5 | Expire/revoke session | Redirected to login; CSRF token mismatch rejected |
| 6 | VIEWER account | Read-only pages; write requests rejected by backend |
| 7 | CRUD for courses, semesters, students, subjects, sessions | Records persist and appear in tables |
| 8 | Upload combined timetable PDF | Extracted immediately; upload row and counts created in D1 |
| 9 | Review extraction results | Counts for extracted/matched/unmatched/duplicates/invalid |
| 10 | Upload combined seating PDF | Registration numbers matched against D1 |
| 11 | Unmatched registration numbers | Flagged, not applied |
| 12 | Duplicate assignments | Flagged, not applied |
| 13 | Correct and approve records | Approved records saved as unpublished |
| 14 | Publish | Publication version increments; students see new data |
| 15 | Unpublish | Students no longer receive those records |
| 16 | Audit log | Every action recorded with admin and timestamp |
| 17 | Attempt `/api/admin/auth/login` directly | `PASSWORD_LOGIN_DISABLED`; no password access |
| 18 | Change role in D1 and sign in again | Role-based navigation and backend enforcement update |
| 19 | Open a single course record | Detail query works for every resource, including courses |

## PDF and OCR

- Use a **text-based** PDF first; verify extracted row counts and review flags.
- Use a **scanned** PDF without `OCR_ENDPOINT`; expect `OCR_REQUIRED` and status `failed`, not silent success.
- Configure OCR endpoint; verify scanned PDF returns text and review screen populates.
- Confirm no PDF download endpoint exists and that no PDF bytes appear in D1 or browser storage. Re-upload is required to retry extraction.

## PWA

1. Android installation and standalone launch.
2. Desktop installation and standalone launch.
3. Custom icons (192, 512, maskable).
4. Offline application shell.
5. Offline lookup message and Retry.
6. Service-worker update banner after redeploy.
7. No private API responses in Cache Storage.
8. Mobile and desktop responsive layouts.
9. Lighthouse: aim for fast initial load and no layout shift.

## Security checks

- Confirm the session cookie is `HttpOnly; Secure; SameSite=Strict`; the CSRF cookie is readable by JavaScript but still `Secure; SameSite=Strict`.
- Confirm state-changing admin requests without `X-CSRF-Token` are rejected.
- Confirm an unpublish clears student data on the next automatic version poll, not only after manual refresh.
- Confirm public endpoints cannot list students or return other students' data.
- Confirm rate limits respond with HTTP 429 after the configured threshold.
- Confirm security headers are present on every API response.
- Confirm no secrets are present in frontend bundles (`grep` built JS).
