# Arabic copy, app v28: the Free daily ceiling's line

**APPROVED by the owner 2026-12-29** (07:33). One new key, `dashboard.freeDay.full`; no approved string changes. The owner did not take the first wording (`71a2cc0`): it read as if the whole app had stopped, while only the Free plan had and Pro still works. English 40 characters, md5 `1a17aeb4364331213534576d85482fe7`; Arabic 32 code points, md5 of its UTF-8 bytes `a07297fc0e997523b990b85a13cd6947`. The Arabic was built by script from the approved code points; no Arabic was typed. `scripts/verify-arabic-copy.mjs` asserts the row and the English bullet.

Where: the refusal of a question, a summary, a quiz, an upload or photographed pages, for a student who is not Pro, on a day the Free ceiling is full (`src/lib/free-ceiling.ts`). The approved reset clause follows it, as after every daily limit: "It resets in about 5 hours." / "يتجدد الحد بعد نحو 5 ساعات."

**OPEN: inside the app the line breaks the app's wording rule** (`scripts/lib/app-wording.mjs`: "plan" and "free"; in Arabic خطة and مجاني). The approval did not settle what the app says. `scripts/verify-free-ceiling.mjs` part 9 fails until it is settled.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.freeDay.full`: The Free plan has reached today's limit.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.freeDay.full` | بلغت الخطة المجانية حدها اليومي. | (new key) |
