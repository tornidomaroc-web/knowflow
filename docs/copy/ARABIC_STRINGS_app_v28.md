# Arabic copy, app v28: the Free daily ceiling's line

**PROPOSED 2026-12-29, awaiting the owner's review. No merge before approval.** One new key, `dashboard.freeDay.full`; no approved string changes. English 35 characters, md5 `8870258bcd72a0ee0188b66d9254c2b1`; Arabic 24 code points, md5 of its UTF-8 bytes `fc12de5578b8d24edf36a9923d67c870`. `scripts/verify-arabic-copy.mjs` asserts the row and the English bullet.

Where: the refusal of a question, a summary, a quiz, an upload or photographed pages, for a student who is not Pro, on a day the Free ceiling is full (`src/lib/free-ceiling.ts`). The approved reset clause follows it, as after every daily limit: "It resets in about 5 hours." / "يتجدد الحد بعد نحو 5 ساعات." It does not say "free": the app may not (3.1.1, `scripts/lib/app-wording.mjs`).

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.freeDay.full`: KnowFlow has reached today's limit.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.freeDay.full` | بلغ KnowFlow حده اليومي. | (new key) |
