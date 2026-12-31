# /privacy for the funnel's records (APPROVED 2026-12-31)

**Status: APPROVED by the owner 2026-12-31 10:09.** The texts below are the
owner's; they replaced the two this file first proposed, which said neither
that `offer_views` keeps where the offer was shown nor that a signed-in Free
student's sight of the Pro button on /pricing is kept with the account, as an
offer seen at the place `pricing`. They are on `/privacy`, byte for byte: scripts/verify-legal-iap.mjs,
section 7, holds the page and this record to the md5 of the approval.
`/privacy` is English for both locales: no dictionary key, no Arabic.

| Piece | Where it shows | Text |
| --- | --- | --- |
| 1 | "Information We Collect", everywhere: the web and every app | We record with your account whether you made it on the website or in an app, and which app. |
| 2 | Right after it: on the web always; in the app only where the store plugin answers (`AppStoreOnly`, mark `privacy-offers`), because it names Pro | When an offer of KnowFlow Pro is on your screen, we record with your account which offer it was, the day, and whether it was on the website or in an app. On the website, we also count how often the pricing page is opened each day; that count does not say who opened it. We use this only to improve how we offer KnowFlow Pro. It is not sold or used for advertising, and what is kept with your account is deleted with it. |

md5 of the UTF-8 bytes, no newline: 1 is `87d14f3909579e3750bd382b07b051f5`,
2 is `9919567e313d4c05a2c04190414dc080`.

Piece 1 names no system on purpose: an iOS app should not name another
platform (App Review 2.3.10).

What makes each clause true (`supabase/migrations/20261231_funnel_records.sql`,
`src/lib/funnel.ts`):

| Clause | Where |
| --- | --- |
| 1: on the website or in an app, and which app | `signup_platforms.platform`: web, app (iPhone, iPad) or android. An account whose platform is not known has no row, and nothing is guessed |
| 2: an offer on your screen | `onSeen` (`src/lib/funnel-report.ts`): half of the offer's button in the window for a second with nothing over it, or a press on it |
| 2: with your account, which offer | `offer_views.user_id`, `offer_views.place`. A signed-in Free student who sees the Pro button on /pricing is one of these, at the place `pricing` |
| 2: the day | `offer_views.day`, the UTC day. The row also holds `seen_at`, the time of that day's first sight, which the text does not name |
| 2: on the website or in an app | `offer_views.platform`: the same three words |
| 2: how often the pricing page is opened each day | `pricing_views`: one row a day, a number that stops at 20,000; known robots are left out |
| 2: that count does not say who | `pricing_views` has two columns, the day and the number. The route reads no cookie, session or address, and the browser is told to send no cookie |
| 2: only to improve how we offer Pro | read by `scripts/sql/read-funnel.sql` alone; nothing in the app reads any of it back |
| 2: not sold or used for advertising | A promise, and nothing in the code goes against it: no student and no visitor can read the tables, only the server's own role writes them, and no code sends them anywhere |
| 2: deleted with your account | `signup_platforms` and `offer_views`: `on delete cascade`. `pricing_views` holds nothing of an account |

## App Store Connect

No answer changes. The offers shown and the platform are **Usage Data >
Product Interaction**, already declared for App Functionality and Analytics,
linked to the user, not used for tracking (docs/store/ASC_ANSWERS.md, section 1).
Purchase History and Other Diagnostic Data do NOT cover them. The number of
/pricing views is taken on the web alone and names nobody, so it is not the
app's data at all.
