# Arabic copy, app v27: the photographed material's line (#427)

**APPROVED by the owner 2026-12-28** (14:27). One new key, `dashboard.subjectDetail.photographedLine`; no approved string changes. The owner did not take the first wording (`816b37f`) and asked for a shorter, simpler line; these are the approved words. English 50 characters, md5 `88aa44203070330e6a818571a8788c14`; Arabic 41 code points, md5 of its UTF-8 bytes `cab05b84b7f7af2bcaf589f9d80ea692`. The Arabic was built by script from the approved code points; no Arabic was typed. `scripts/verify-arabic-copy.mjs` asserts the row and the English bullet; `scripts/verify-photographed.mjs` asserts them too, and which materials have the line and where it is drawn; design-c check 74 asserts how it is drawn.

Where: on the card of a material read from photos, on the subject page, directly above "Summarize this material" and "Quiz me on this material". In the app and on the web, for every scan, the ones already made included (`src/lib/photographed.ts`).

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.subjectDetail.photographedLine`: Read from your photos. Check numbers and formulas.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.subjectDetail.photographedLine` | قُرئ من صورك. تأكد من الأرقام والمعادلات. | (new key) |
