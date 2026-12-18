# Summary not counted: strings (APPROVED 2026-12-16, SHIPPED)

**Status: APPROVED by the owner 2026-12-16** (19:10), both lines exactly as
drafted below, shipped in #391 (`1b3b98d`). The approved record is
`docs/copy/ARABIC_STRINGS_app_v21.md`, which `scripts/verify-arabic-copy.mjs`
holds the dictionaries to. No draft remains here; the tables below are kept as
the record of what was proposed and where each line shows.

Rules held: Modern Standard Arabic, short, no Latin word inside an Arabic
sentence, no plan, upgrade, price or free word, no number, no em dash.

## 1. The retry line when a summary try was not saved and was not counted

Where: under the summary button, in red, when `/api/summarize` answers 502
with `code: "summary-not-counted"`. That is any try that was not saved (the
model stopped at the 8,192-token ceiling, refused, returned nothing, or the call
failed) when the server read today's saved summaries, so the try did not use
one of the day's summaries, and the next try is allowed. Code:
`dashboard.summary.errors.notCounted` in `src/lib/i18n/locales/{ar,en}.ts`,
chosen in `src/components/summary/SummarySection.tsx`.

| | old (shown today on this failure) | new |
|---|---|---|
| ar | لم نستطع كتابة الملخّص الآن. جرّب بعد قليل. | لم نستطع كتابة الملخّص هذه المرة، ولم تُحسب هذه المحاولة من ملخّصات اليوم. جرّب مرة أخرى الآن. |
| en | Couldn't create the summary right now. Please try again shortly. | Couldn't create the summary this time, and this try didn't count toward today's summaries. You can try again now. |

The old line (`dashboard.summary.errors.temporary`) is unchanged and still shown
on every other failure, including a 502 without the code: when today's saved
summaries could not be read (the route then falls back to the old rule, every
try counts, so "not counted" would be false) and when the next try would reach
the pause in row 2.

## 2. The pause after many summaries did not finish today

Where: the 429 refusal from `/api/summarize` when the day's summary tries reach
the ceiling (5 summaries + 5 tries that were not saved, Free and Pro alike).
It is reached only when many of today's tries failed, because a failed try no
longer uses one of the day's 5. Code: `SUMMARY_FAILURES_HEAD` in
`src/lib/limit-messages.ts`, followed by the existing, approved reset clause
(`resetClause`). No `code`, so no Pro offer appears under it.

| | old | new |
|---|---|---|
| ar | (none: today the 6th try gets the day's-cap line, `dailyLimitMessage`) | لم يكتمل عدد من ملخّصاتك اليوم، لذا توقف التلخيص مؤقتًا. |
| en | (none, as above) | Many of your summaries did not finish today, so summarizing is paused. |
| then (existing, ar) | | يتجدد الحد بعد نحو {n} ساعات. |
| then (existing, en) | | It resets in about {n} hours. |

Modelled on the approved upload pause (`UPLOAD_FAILURES_HEAD`, app v8).
