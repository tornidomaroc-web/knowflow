# /privacy for the funnel's records (APPROVED 2026-12-31)

**Status: APPROVED by the owner 2026-12-31, 10:09 (1 and 2 web) and 10:22 (2 app).** The texts below are the
owner's. The first two replaced the two this file first proposed, which said neither
that `offer_views` keeps where the offer was shown nor that a signed-in Free
student's sight of the Pro button on /pricing is kept with the account, as an
offer seen at the place `pricing`. The
third is the app's own version of the second: it names neither the website nor
the pricing page, so every App Store piece the app draws passes the rule
on other ways to pay (3.1.1) with no exception. All are on `/privacy`, byte for byte: scripts/verify-legal-iap.mjs,
section 7, holds the page and this record to the md5 of the approval.
`/privacy` is English for both locales: no dictionary key, no Arabic.

| Piece | Where it shows | Text |
| --- | --- | --- |
| 1 | "Information We Collect", everywhere: the web and every app | We record with your account whether you made it on the website or in an app, and which app. |
| 2 web | Right after it, on the web, always (`AppStoreOnly`, mark `privacy-offers`) | When an offer of KnowFlow Pro is on your screen, we record with your account which offer it was, the day, and whether it was on the website or in an app. On the website, we also count how often the pricing page is opened each day; that count does not say who opened it. We use this only to improve how we offer KnowFlow Pro. It is not sold or used for advertising, and what is kept with your account is deleted with it. |
| 2 app | The same place and mark, in the app only where the store plugin answers, because it names Pro | When an offer of KnowFlow Pro is on your screen, we record with your account which offer it was, the day, and where you saw it. We use this only to improve how we offer KnowFlow Pro. It is not sold or used for advertising, and what is kept with your account is deleted with it. |

md5 of the UTF-8 bytes, no newline: 1 is `87d14f3909579e3750bd382b07b051f5`,
2 web is `9919567e313d4c05a2c04190414dc080`, 2 app is `fe074fc9dd38ba59df3db351e90bfc81`.

Neither side is sent the other's words of 2, drawn or not: the page picks on the
server, told by the app's twin (`src/app/[locale]/native/(site)/privacy/page.tsx`).

Piece 1 names no system on purpose: an iOS app should not name another
platform (App Review 2.3.10).

What makes each clause true (`supabase/migrations/20261231_funnel_records.sql`,
`src/lib/funnel.ts`):

| Clause | Where |
| --- | --- |
| 1: on the website or in an app, and which app | `signup_platforms.platform`: web, app (iPhone, iPad) or android. An account whose platform is not known has no row, and nothing is guessed |
| 2: an offer on your screen | `onSeen` (`src/lib/funnel-report.ts`): half of the offer's button in the window for a second with nothing over it, or a press on it |
| 2: with your account, which offer | `offer_views.user_id`, `offer_views.place`. A signed-in Free student who sees the Pro button on /pricing is one of these, at the place `pricing` |
| 2: the day | `offer_views.day`, the UTC day. No time of day is kept |
| 2 web: on the website or in an app | `offer_views.platform`: the same three words |
| 2 app: where you saw it | `offer_views.place`, the screen, and `offer_views.platform` |
| 2 web: how often the pricing page is opened each day | `pricing_views`: one row a day, a number that stops at 20,000; known robots are left out. The app has no pricing page, so its text does not speak of it |
| 2 web: that count does not say who | `pricing_views` has two columns, the day and the number. The route reads no cookie, session or address, and the browser is told to send no cookie |
| 2: only to improve how we offer Pro | read by `scripts/sql/read-funnel.sql` alone; nothing in the app reads any of it back |
| 2: not sold or used for advertising | A promise, and nothing in the code goes against it: no student and no visitor can read the tables, only the server's own role writes them, and no code sends them anywhere |
| 2: deleted with your account | `signup_platforms` and `offer_views`: `on delete cascade`. `pricing_views` holds nothing of an account |

And the other way round, everything that is kept (the migration's VERIFY and
scripts/verify-funnel-records-db.mjs hold the three tables' columns):

| Column | Clause |
| --- | --- |
| `signup_platforms.user_id` | 1: with your account |
| `signup_platforms.platform` | 1: on the website or in an app, and which app |
| the account's own sign-up data (`auth.users`), key `signup_platform` | 1: the word the sign-up page left, which `signup_platforms` is written from; it goes with the account |
| `offer_views.user_id` | 2: with your account |
| `offer_views.place` | 2: which offer it was; 2 app: where you saw it |
| `offer_views.day` | 2: the day |
| `offer_views.platform` | 2 web: on the website or in an app; 2 app: where you saw it |
| `pricing_views.day`, `pricing_views.views` | 2 web: how often the pricing page is opened each day |

Two columns were dropped before the migration was ever applied, because no text
named them and nothing read them: `offer_views.seen_at` and
`signup_platforms.recorded_at`, each an exact time.

## App Store Connect

No answer changes. The offers shown and the platform are **Usage Data >
Product Interaction**, already declared for App Functionality and Analytics,
linked to the user, not used for tracking (docs/store/ASC_ANSWERS.md, section 1).
Purchase History and Other Diagnostic Data do NOT cover them. The number of
/pricing views is taken on the web alone and names nobody, so it is not the
app's data at all.
