# Arabic copy, public pages v11: Pro at 20 summaries and 20 quizzes a day (three strings)

**APPROVED by the owner 2026-12-27** (05:32), both languages, with the limits themselves: Pro 20 summaries and 20 quizzes a day, Free 5 and 5. Three approved strings change and no key is new. One is on the home page; two are on the iPhone paywall, the account page and the app's home. All three stand in this one file because the change is one decision; the public files are read after the app files, so it supersedes app v12 for the two `dashboard.iap` keys and public v8 for the note.

- The note had to change: it said both plans give 5 summaries and 5 quizzes, which stopped being true.
- `{n}` in the lead is computed, never typed: the smallest of Pro's uploads, summaries and quizzes a day (`src/lib/daily-caps.ts`, `proFullFilesADay`). The Arabic is grammatical only for 11 to 99; `scripts/verify-pro-summary-quiz-caps.mjs` fails outside that range.
- Nothing else is new. The two row names (`pricing.rowSummaries`, `pricing.rowQuizzes`), the offer card's words and the web refusal's "Pro has higher limits." were already approved.

The Arabic was written by script from the approved code points; none was typed. The md5 of each value's UTF-8 bytes:

- `landing2.plans.note`: 58 code points, md5 c924bb70324f25cb0da4bbc49c27385c
- `dashboard.iap.lead`: 45 code points, md5 02d5ed06003951d199caaf86ca6895b0
- `dashboard.iap.offerBody`: 36 code points, md5 4be73c3b17928d92f7f1c9fe34996a3b

English (`src/lib/i18n/locales/en.ts`):

- `landing2.plans.note`: Both plans have a limit on AI use over any 30 days.
- `dashboard.iap.lead`: Up to {n} files a day, each with its summary and its quiz.
- `dashboard.iap.offerBody`: More questions, summaries and quizzes every day.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `landing2.plans.note` | في الخطتين حدّ لاستخدام الذكاء الاصطناعي خلال أي 30 يومًا. | في الخطتين: حتى 5 ملخصات و5 اختبارات يوميًا، مع حد لاستخدام الذكاء الاصطناعي خلال أي 30 يومًا. |
| `dashboard.iap.lead` | حتى {n} ملفًا يوميًا، لكل ملف ملخصه واختباره. | مساحة أكبر لدراستك. |
| `dashboard.iap.offerBody` | أسئلة وملخصات واختبارات أكثر كل يوم. | مواد وملفات وأسئلة أكثر كل يوم. |
