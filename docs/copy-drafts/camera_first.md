# Camera first on the empty home: the subject's name (APPROVED 2026-12-22, SHIPPED)

**Status: APPROVED by the owner 2026-12-22** (07:05), the one string exactly as
drafted below, shipped in #402 (`1fb229a`, head `e835e7d`). The approved record
is `docs/copy/ARABIC_STRINGS_app_v23.md`, which `scripts/verify-arabic-copy.mjs`
holds the dictionaries to. No draft remains here.

In the iOS app a student with no subject can scan pages from the home. The
subject is made when the pages have been read, with this name. The student can
change it in the subject's settings.

| Key | en | bytes | ar | bytes (UTF-8) |
|---|---|---|---|---|
| `dashboard.upload.camera.subjectName` | My subject | 10 | مادتي | 10 |

Reused, approved and unchanged: `dashboard.upload.camera.title` and `desc` (the
button), `dashboard.newKb.errorLimitApp` (the subject limit),
`dashboard.newKb.errorAuth` and `TEMPORARILY_UNAVAILABLE` (the new-subject form
instead of a database message), `dashboard.aiConsent.*` (the permission sheet).
