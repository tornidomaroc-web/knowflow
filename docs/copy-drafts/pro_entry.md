# The way to Pro from the home, and the paywall's events (ONE DRAFT, NOT APPROVED, WIRED FOR REVIEW)

**Status: DRAFT for the owner, 2026-12-20.** Commercial gap, step 2. This PR
adds NO dictionary key and types no Arabic: every word a student sees in the
app is a string already approved in app v12 (`dashboard.iap.*`). The one new
sentence is on `/privacy`, which is English for both locales.

## 1. The one DRAFT string

| Key | Where it shows | Text |
| --- | --- | --- |
| none (hard-coded, `src/app/[locale]/(site)/privacy/page.tsx`, the piece marked `privacy-events`) | `/privacy` and `/en/privacy`, section "What we collect", after the quiz sentence. On the web always; in the app only where the store plugin answers (build 9 on), marked `data-kf-iap="privacy-events"`. | When you open the KnowFlow Pro screen in the app, KnowFlow records with your account that you opened it and from which screen, whether the App Store's offer loaded, and whether you pressed Subscribe or Restore Purchases and how that ended: completed, cancelled, or failed, with the error the App Store reported. We use this record only to find where that screen fails and to improve it. It is not sold, it is not used for advertising, and it is deleted with your account. |

`scripts/verify-legal-iap.mjs` holds four clauses of it (`PIECE_CLAUSES`,
`privacy-events`): a change of wording there is a change in that list.

## 2. Approved strings reused (no change to any of them)

| Where | Keys (app v12 unless said) |
| --- | --- |
| The home, the last row of the allowance card (free student, iOS app, store plugin answering) | `dashboard.iap.title`, `dashboard.iap.offerBody`, `dashboard.iap.offerButton`: the Settings offer card's three strings |
| Under the subject limit (new subject) | `dashboard.newKb.errorLimitApp` (the refusal, unchanged), then `dashboard.iap.givesHeading`, `dashboard.iap.rowSubjects`, `dashboard.iap.upTo` with 50, `dashboard.iap.offerButton` |
| Under the files-in-a-subject limit (upload tile, camera screen) | the route's sentence (`subjectMaterialsMessage`, unchanged), then `dashboard.iap.givesHeading`, `dashboard.iap.rowMaterials`, `dashboard.iap.upTo` with 200, `dashboard.iap.offerButton` |

The figures 50 and 200 are read from `PRO_LIMITS` (`src/lib/limits.ts`), the
code that enforces them.

## 3. Removed from the screen

The "See Pro" button no longer shows under the DAILY-limit refusal of a
summary or a quiz (5 a day on both plans). It still shows there under the
30-day AI allowance refusal, which Pro raises.
