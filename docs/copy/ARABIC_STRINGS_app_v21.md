# Arabic copy, app v21: the summary try that was not counted, and the summary pause (#391)

**APPROVED by the owner 2026-12-16** (19:10, his word "approved" to both lines exactly as drafted in `docs/copy-drafts/summary_not_counted.md` at `40736b0`, the head of #391, merged as `1b3b98d`; that file is now marked approved). One dictionary key, `dashboard.summary.errors.notCounted`: what the student reads under the summary button when `/api/summarize` answers 502 with `code: "summary-not-counted"`, that is, a try that was not saved and did not use one of the day's summaries, so the next try is allowed. It replaces `dashboard.summary.errors.temporary` on that answer only. The Arabic was copied into this file by script from `ar.ts`, where #391 put it; no Arabic was typed, and no string changed by a byte in the change that added this file. The key was new in #391, so the "Old Arabic" column says "(new key)". `scripts/verify-arabic-copy.mjs` asserts the row and the English bullet; `scripts/verify-summary-not-counted.mjs` asserts where the line is shown.

The same approval covers the summary-pause sentence (row 2 of the drafts file). It is not a dictionary key: like every other limit sentence it lives in `src/lib/limit-messages.ts` (`SUMMARY_FAILURES_HEAD`): en "Many of your summaries did not finish today, so summarizing is paused.", ar "لم يكتمل عدد من ملخّصاتك اليوم، لذا توقف التلخيص مؤقتًا.", followed by the existing reset clause. It is the 429 refusal when the day's summary tries reach the ceiling (5 summaries and 5 tries that were not saved), modelled on the approved upload pause (`UPLOAD_FAILURES_HEAD`, app v8).

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.summary.errors.notCounted`: Couldn't create the summary this time, and this try didn't count toward today's summaries. You can try again now.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.summary.errors.notCounted` | لم نستطع كتابة الملخّص هذه المرة، ولم تُحسب هذه المحاولة من ملخّصات اليوم. جرّب مرة أخرى الآن. | (new key) |
