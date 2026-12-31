# Copy, app v30: one account's own day, and two /privacy sentences

**All APPROVED by the owner 2026-12-31 06:45.** One new key, `dashboard.accountDay`; no approved string changes. The Arabic was built by script from the approved code points; no Arabic was typed. `scripts/verify-arabic-copy.mjs` asserts the row and the English bullet; `scripts/verify-free-ceiling.mjs` asserts both md5s and that every AI route sends the line alone.

md5 of each text's UTF-8 bytes, no line break at the end:

- `dashboard.accountDay`, English: `59e74dae0acd514cbc2e968611d33237`, 56 characters
- `dashboard.accountDay`, Arabic: `06e6f8cc1efbd44be02236119ec4251e`, 34 code points
- /privacy, Cloudflare item, second sentence: `25cb55a9cf277b77a1f3621f386dced5`
- /privacy, "How Long We Keep It", last paragraph: `5f99e79f361cd4561f579aaaca71d486`

Where: the refusal of a question, a summary, a quiz, an upload or photographed pages, for a student who is not Pro, once their account has spent the day's 0.50 USD (`src/lib/free-ceiling.ts`). One line for the web and the app: it names no plan. No reset clause follows it, since it already says tomorrow.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.accountDay`: Your account has used today's limit. Try again tomorrow.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.accountDay` | استنفد حسابك حدّ اليوم. حاول غدًا. | (new key) |

## Not dictionary keys: /privacy, English for both languages

`src/app/[locale]/(site)/privacy/page.tsx`; `scripts/verify-signup-check.mjs` asserts both, byte for byte.

- In the Cloudflare item, after its first sentence: This starts as soon as you begin the sign-up form, even if you do not finish it.
- In "How Long We Keep It", a new last paragraph: If you sign up by email, we keep a one-way code made from your address, not the address itself, for at most 20 minutes.

**Not an approved text, a correction (2026-12-31), for the owner to confirm or replace:** the first paragraph of "How Long We Keep It" said "Nothing is removed automatically and there is no expiry date." Beside the new paragraph that is untrue, since the code is removed automatically. It now says "Nothing in it is removed automatically and there is no expiry date.", where "it" is the student's account, as the sentence before says.
