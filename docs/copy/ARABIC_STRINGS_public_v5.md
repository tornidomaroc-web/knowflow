# Arabic copy, public pages v5: /pricing in design "C" (big item 8, PR #379)

**APPROVED by the owner 2026-12-11 (21:33), the /pricing copy.** Eight keys. Six are the drafts of `docs/copy-drafts/pricing_v1.md` as written (the title, the two new plan rows, both periods, the checkout's "starting" line). `pricing.note` is the owner's own wording, shorter than the draft (no "every figure is a ceiling" sentence). The Arabic of `pricing.checkout.misconfigured` is the owner's approved Arabic of 2026-11-15, not the agent's draft; its English is the approved text of the same day. Every Arabic value below was written by script from the owner's code points and read back from `ar.ts` (md5 of the note 3d5ba74f2e2a97fabea536674d272fec, of the error line 1e2af8580d617dc808e4332fb24562a3); none was retyped.

Where it shows: /pricing on the web (the app never reaches it: the middleware sends its request to the dashboard). The plan rows' other labels are the app's approved paywall strings (app v12) and are not repeated here. The old column is main before #379 (ca5caea).

Line breaks (render time only, no string changed): the note never ends a line on a word of one or two letters (the Arabic "or" and "with" among them), and the error line keeps its "if it is repeated" and "that" on one line, by no-break spaces (`src/lib/keep-together.ts`, design-c check 40).

English (`src/lib/i18n/locales/en.ts`):

- `pricing.title`: Two plans, clear limits.
- `pricing.rowSummaries`: Summaries a day
- `pricing.rowQuizzes`: Quizzes a day
- `pricing.note`: Both plans: files up to {limit}, in Arabic or English, with a limit on AI use over any 30 days.
- `pricing.free.period`: a month
- `pricing.pro.period`: a month
- `pricing.pro.processing`: Starting checkout...
- `pricing.checkout.misconfigured`: Payment could not start. Try again later. If it keeps happening, contact us with the reference below.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `pricing.title` | خطتان بحدود واضحة. | أسعار شفافة وبسيطة. |
| `pricing.rowSummaries` | الملخصات يوميًا | (new key) |
| `pricing.rowQuizzes` | الاختبارات يوميًا | (new key) |
| `pricing.note` | في الخطتين: ملفات حتى {limit}، بالعربية أو الإنجليزية، مع حد لاستخدام الذكاء الاصطناعي خلال أي 30 يومًا. | (new key, carries {limit}) |
| `pricing.free.period` | شهريًا | /شهرياً |
| `pricing.pro.period` | شهريًا | /شهرياً |
| `pricing.pro.processing` | جارٍ بدء الدفع... | (new key) |
| `pricing.checkout.misconfigured` | تعذّر بدء الدفع. حاول لاحقًا، وإن تكرر ذلك فراسلنا مع الرقم المرجعي أدناه. | الدفع غير متاح حالياً. المشكلة من جانبنا، وقد تم إبلاغ فريقنا. |
