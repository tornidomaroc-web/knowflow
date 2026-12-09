# Arabic copy, app v19: the answer's own refusal line (big item 7, PR 2b)

**APPROVED by the owner 2026-12-08** (his word in the build prompt of big item 7 PR 2b, approving the line drafted in PR 2 of 4 and not committed there). One new key, `dashboard.agent.refused`: what the student reads when the model declines the question on `/api/agent` (`stop_reason: "refusal"`). It replaces the interim line, the app's generic `dashboard.quiz.errors.temporary`, which said the wrong thing here. The Arabic was written into `ar.ts` and into this file by script from the approved code-point list (59 code points; md5 of the space-separated U+ list, newline included, `ed60bd083d832ce6df349cc2df9adffa`); no Arabic was typed. The key is new, so the "Old Arabic" column says "(new key)". `scripts/verify-arabic-copy.mjs` asserts the row and `scripts/verify-model-price.mjs` asserts that the route sends this line in both locales.

Where it shows: the Ask page, at the end of the answer, on a refusal only. Nothing is stored, so a reopened conversation shows the question with no answer.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.agent.refused`: I can't answer this question. Try asking it in a different way.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.agent.refused` | لا أستطيع الإجابة عن هذا السؤال. جرّب أن تسأله بطريقة أخرى. | (new key) |
