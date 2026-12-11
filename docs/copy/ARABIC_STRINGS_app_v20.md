# Arabic copy, app v20: the quiz's own decline line (big item 7, PR 4b)

**APPROVED by the owner 2026-12-11** (his word in the build prompt of big item 7 PR 4b, approving the line drafted in the PR 4 report, quiz-55-ff43be7/report.md, and not committed there). One new key, `dashboard.quiz.errors.declined`: what the student reads when the model declines to make a quiz on `/api/quiz/generate` (`stop_reason: "refusal"`, or a reply that is not one JSON array, usually prose). It replaces `dashboard.quiz.errors.temporary` on those two paths only, which invited a retry the same material would likely decline again. The Arabic was written into `ar.ts` and into this file by script from the approved code-point list (33 code points; md5 of the space-separated U+ list, no newline, `d5e20c99688211ae468a88376cda59b9`); no Arabic was typed. The key is new, so the "Old Arabic" column says "(new key)". `scripts/verify-arabic-copy.mjs` asserts the row and `scripts/verify-quiz-model.mjs` asserts that the route sends this line in both locales.

Where it shows: the quiz card on a material's page, under the start button, after a declined quiz. Nothing is stored; the daily quiz is used, as after every failed generation.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.quiz.errors.declined`: We couldn't make a quiz from this file.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.quiz.errors.declined` | لم نستطع صنع اختبار من هذا الملف. | (new key) |
