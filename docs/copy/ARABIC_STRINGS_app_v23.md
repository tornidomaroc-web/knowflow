# Arabic copy, app v23: the name of the subject a scan makes (#402)

**APPROVED by the owner 2026-12-22** (07:05, the string exactly as drafted in `docs/copy-drafts/camera_first.md` at `e835e7d`, the head of #402, merged as `1fb229a`; that file is now marked approved). One dictionary key, `dashboard.upload.camera.subjectName`: the name `POST /api/page-read` gives the subject it makes when a student with no subject scans pages from the home of the iOS app (`src/lib/camera-subject.ts`). The student can change it in the subject's settings. English 10 bytes, Arabic 10 bytes (UTF-8). The Arabic was copied into this file by script from `ar.ts`, where #402 put it; no Arabic was typed, and no string changed by a byte in the change that added this file. The key was new in #402, so the "Old Arabic" column says "(new key)". `scripts/verify-arabic-copy.mjs` asserts the row and the English bullet; `scripts/verify-camera-path.mjs` asserts that the subject made carries it.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.upload.camera.subjectName`: My subject

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.upload.camera.subjectName` | مادتي | (new key) |
