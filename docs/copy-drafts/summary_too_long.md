# Summary too long: strings (DRAFT, awaiting the owner)

**Status: DRAFT.** Wired in the code for review; the owner approves (or rewrites)
before merge. On approval: one batch file under `docs/copy/` records both rows,
and this file is marked approved.

Rules held: Modern Standard Arabic, short, no Latin word inside an Arabic
sentence, no plan, upgrade, price or free word, no number, no em dash, and no
"try again later": the same file fails the same way again.

## 1. The red line when the summary came out longer than the ceiling

Where: under the summary button, in red, when `/api/summarize` answers 422
with `code: "summary-too-long"` (the model reached the 8,192-token ceiling,
`stop_reason: max_tokens`; nothing is saved). Code:
`dashboard.summary.errors.tooLong` in `src/lib/i18n/locales/{ar,en}.ts`,
chosen in `src/components/summary/SummarySection.tsx`.

| | old (shown today on this failure) | new |
|---|---|---|
| ar | لم نستطع كتابة الملخّص الآن. جرّب بعد قليل. | هذا الملف أطول من أن يُلخَّص دفعة واحدة. ارفعه أجزاءً أصغر، ثم لخّص كل جزء. |
| en | Couldn't create the summary right now. Please try again shortly. | This file is too long to summarize in one go. Upload it in smaller parts, then summarize each part. |

The old line (`dashboard.summary.errors.temporary`) is unchanged and still shown
for every other failure (a failed call, a refusal, an empty reply), where a
retry can work.

Why no "this try was not counted": it is true whenever today's summaries can be
read, but if that read fails the route falls back to the old rule (every try
counts), and the line must never be false.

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

## Not shown to the student

The 422 body's English `error` ("This material is too long to summarize in one
go.") is for logs and API readers; the section ignores it and shows row 1.
