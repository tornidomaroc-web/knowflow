# /privacy for the funnel's records (DRAFT, not on the page)

**Status: DRAFT 2026-12-31. The owner has approved no word of this.** The page
says nothing yet about the three records of
`supabase/migrations/20261231_funnel_records.sql`, so these two sentences must
be approved, and on `/privacy`, before the code that writes the records is
merged. `/privacy` is English for both locales: no dictionary key, no Arabic.

| Piece | Where it shows | Text |
| --- | --- | --- |
| 1 | "Information We Collect", everywhere: the web and every app | KnowFlow records with your account whether you made it on the website or in an app, and in which app. |
| 2 | Right after it: on the web always; in the app only where the store plugin answers (`AppStoreOnly`, mark `privacy-offers`), because it names Pro | When an offer of KnowFlow Pro is on your screen, KnowFlow records with your account which offer it was and the day. On the website, it also counts how often the pricing page is opened each day, without recording who opened it. We use these records only to improve how KnowFlow Pro is offered. They are not sold, they are not used for advertising, and what is kept with your account is deleted with it. |

Piece 1 names no system on purpose: an iOS app should not name another
platform (App Review 2.3.10).

What makes each clause true:

| Clause | Where |
| --- | --- |
| which app | `signup_platforms.platform`: app, web, android |
| which offer, the day | `offer_views`: one row per account, place and UTC day |
| /pricing without who | `pricing_views` has two columns, the day and a number; the browser sends no cookie (`src/lib/funnel-report.ts`) |
| deleted with the account | both tables: `on delete cascade` |

## App Store Connect

No answer changes. The offers shown and the platform are **Usage Data >
Product Interaction**, already declared for App Functionality and Analytics,
linked to the user, not used for tracking (docs/store/ASC_ANSWERS.md, section 1).
Purchase History and Other Diagnostic Data do NOT cover them. The number of
/pricing views is taken on the web alone and names nobody, so it is not the
app's data at all.
