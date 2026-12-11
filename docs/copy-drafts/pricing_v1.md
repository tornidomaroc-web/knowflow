# /pricing in design "C" (big item 8): copy DRAFTS, wired for review

**SUPERSEDED 2026-12-11: the owner approved the /pricing copy (21:33); the approved strings are in `docs/copy/ARABIC_STRINGS_public_v5.md`, which `scripts/verify-arabic-copy.mjs` holds the dictionaries to.** The note and the Arabic error line approved there differ from the drafts below; this file is kept as the record of what was proposed and why the old lines went.

**Status (before approval): DRAFT for the owner, 2026-12-11.** Every string below is in `en.ts`
and `ar.ts` so the renders show it, and none is in `docs/copy/`: nothing moves
there before the owner's word. One exception is marked: the English of
`pricing.checkout.misconfigured` is the owner's approved text of 2026-11-15;
its Arabic here is the agent's, for the owner to compare with the approved
Arabic.

Web only: the app never reaches /pricing (the middleware sends its request to
the dashboard; there is no native twin).

## What the cards now say, and where each figure comes from

Both cards carry the same six rows, labelled with the app's APPROVED paywall
strings (`dashboard.iap.rowSubjects`, `rowMaterials`, `rowQuestions`,
`rowUploads` and `upTo`, approved 2026-11-18 in app v12, not re-drafted here)
plus the two new rows below. Every figure is read from the code at build time
(`src/lib/plans/plan-figures.ts`), so the page cannot promise more than the
server grants:

| Row | Free | Pro | Source |
|---|---|---|---|
| Subjects | Up to 5 | Up to 50 | `src/lib/limits.ts` knowledge_bases |
| Files per subject | Up to 10 | Up to 200 | `src/lib/limits.ts` documents |
| Questions a day | Up to 10 | Up to 25 | `src/lib/rate-limit.ts` DAILY_CAPS.query |
| Uploads a day | Up to 5 | Up to 20 | DAILY_CAPS.upload |
| Summaries a day | Up to 5 | Up to 5 | DAILY_CAPS.summary |
| Quizzes a day | Up to 5 | Up to 5 | DAILY_CAPS.quiz |

The 4 MB file ceiling (both plans) is filled into the note from
`uploadLimitLabel` (the owner's spelling "ميغابايت", register #111).

## The drafts

| Key | en, new (draft) | en, old | ar, new (draft) | ar, old |
|---|---|---|---|---|
| `pricing.title` | Two plans, clear limits. | Simple, transparent pricing. | خطتان بحدود واضحة. | أسعار شفافة وبسيطة. |
| `pricing.rowSummaries` | Summaries a day | (new) | الملخصات يوميًا | (new) |
| `pricing.rowQuizzes` | Quizzes a day | (new) | الاختبارات يوميًا | (new) |
| `pricing.note` | Both plans: files up to {limit}, in Arabic or English. Every figure is a ceiling, and both plans also have a limit on AI use over any 30 days. | (new; replaces the Free line "Arabic & English") | في الخطتين: ملفات حتى {limit}، بالعربية أو الإنجليزية. كل رقم هو الحد الأقصى، وفي الخطتين أيضًا حد لاستخدام الذكاء الاصطناعي خلال أي 30 يومًا. | (new; replaces "بالعربية والإنجليزية") |
| `pricing.free.period` | a month | /month | شهريًا | /شهرياً |
| `pricing.pro.period` | a month | /month | شهريًا | /شهرياً |
| `pricing.pro.processing` | Starting checkout... | (new; the page typed "Processing..." in English for both languages) | جارٍ بدء الدفع... | (new; Arabic readers saw "Processing...") |
| `pricing.checkout.misconfigured` | Payment could not start. Try again later. If it keeps happening, contact us with the reference below. **(APPROVED, owner 2026-11-15)** | Checkout is not available right now. This is a problem on our side, and our team has been notified. | تعذّر بدء الدفع. حاول لاحقًا. وإن تكرر ذلك، فراسلنا واذكر الرقم المرجعي أدناه. **(agent's Arabic, to compare with the approved Arabic)** | الدفع غير متاح حالياً. المشكلة من جانبنا، وقد تم إبلاغ فريقنا. |

Why the title changed: at phone width the old English title, three words that cannot fit on one line, always left one word alone on a line ("Simple," after this PR, "Simple," and "transparent" on main; design-c run 48812761522). The new one breaks two and two.

## Removed (the old lists, replaced by the rows)

| Key | en, old | ar, old | Why it went |
|---|---|---|---|
| `pricing.free.features[0]` | 5 Subjects | 5 مواد | now the Subjects row, read from the code |
| `pricing.free.features[1]` | 10 materials per subject | 10 ملفات لكل مادة | now the Files per subject row |
| `pricing.free.features[2]` | 100 conversations/month | 100 محادثة/شهر | not shown; see the report, objection 2 |
| `pricing.free.features[3]` | Arabic & English | بالعربية والإنجليزية | now in the note, for both plans |
| `pricing.pro.features[0]` | Many more subjects | مواد أكثر بكثير | vague: now "Up to 50" |
| `pricing.pro.features[1]` | Generous material limits | حدود سخية للملفات | vague: now "Up to 200" |
| `pricing.pro.features[2]` | High daily limits | حدود يومية عالية | vague: now the four daily rows |

## Unchanged

Both names, both prices ($0, $9.99), both buttons,
`pricing.checkout.unavailable`, `failed` and `reference`.

## Not added: a ProfitWell privacy line

Item 4 of big item 8 found that Paddle Retain (ProfitWell) is not set up: the
page passes neither `pwCustomer` nor `pwAuth` to `initializePaddle`, and no
code calls `Paddle.Retain` or `Paddle.Update`. So no privacy line is drafted.

Rules held: no em dash, Western digits, every `{placeholder}` kept, no Latin
word inside an Arabic sentence ("ميغابايت" is filled in), "الذكاء الاصطناعي"
kept on one line by `keepTogether`.
