# Arabic copy, app v28: the Free daily ceiling's two lines

**Both APPROVED by the owner 2026-12-29 08:13.** Two new keys; no approved string changes. As for the subject limit, the web's line names the plan and the app's does not: inside the app no text may name a plan or say "free" (Apple 3.1.3(f), `scripts/lib/app-wording.mjs`).

md5 of each line's UTF-8 bytes:

- web, English: `1a17aeb4364331213534576d85482fe7`, 40 characters
- web, Arabic: `d331859ac269922a35e842803541714c`, 33 code points
- app, English: `53f786c30ec6b7a561f10d505578bebe`, 47 characters
- app, Arabic: `b0c1682ed70a1de0f7403a2e48ae1a46`, 36 code points

The Arabic was built by script from the approved code points; no Arabic was typed. `scripts/verify-arabic-copy.mjs` asserts the rows and the English bullets.

Superseded, neither ever on production:

- "KnowFlow has reached today's limit." (`71a2cc0`): it read as if the whole app had stopped.
- The one line approved 07:33 for both places (`200f216`, key `dashboard.freeDay.full`): the same English as the web's line now, and an Arabic (md5 `a07297fc0e997523b990b85a13cd6947`) with another word for the plan than the rest of the site.

Where: the refusal of a question, a summary, a quiz, an upload or photographed pages, for a student who is not Pro, on a day the Free ceiling is full (`src/lib/free-ceiling.ts`). The request's own marker picks the line (`platformFromRequest`, `src/lib/platform.ts`). The approved reset clause follows both, as after every daily limit: "It resets in about 5 hours." / "يتجدد الحد بعد نحو 5 ساعات."

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.freeDay.web`: The Free plan has reached today's limit.
- `dashboard.freeDay.app`: Accounts like yours have reached today's limit.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.freeDay.web` | بلغت الباقة المجانية حدها اليومي. | (new key) |
| `dashboard.freeDay.app` | بلغت الحسابات مثل حسابك حدها اليومي. | (new key) |
