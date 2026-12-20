# The way to Pro from the home, and the paywall's events (APPROVED 2026-12-20, SHIPPED)

**Status: APPROVED by the owner 2026-12-20** (02:15, his word "approved"), the
one sentence exactly as drafted below, shipped in #395 (`16fec9d`, head
`5814d34`). No draft remains here. This file is the approved record of that
sentence: it has no dictionary key and no Arabic (`/privacy` is English for
both locales), so it has no batch under `docs/copy/`, whose files are Arabic
batches that `scripts/verify-arabic-copy.mjs` parses.
`scripts/verify-legal-iap.mjs` (section 5) holds the sentence the page draws to
the table below, byte for byte, and fails if the page's comment calls it a
DRAFT again.

Commercial gap, step 2. #395 added NO dictionary key and typed no Arabic: every
word a student sees in the app is a string already approved in app v12
(`dashboard.iap.*`).

## 1. The one string (approved 2026-12-20)

| Key | Where it shows | Text |
| --- | --- | --- |
| none (hard-coded, `src/app/[locale]/(site)/privacy/page.tsx`, the piece marked `privacy-events`) | `/privacy` and `/en/privacy`, section "What we collect", after the quiz sentence. On the web always; in the app only where the store plugin answers (build 9 on), marked `data-kf-iap="privacy-events"`. | When you open the KnowFlow Pro screen in the app, KnowFlow records with your account that you opened it and from which screen, whether the App Store's offer loaded, and whether you pressed Subscribe or Restore Purchases and how that ended: completed, cancelled, or failed, with the error the App Store reported. We use this record only to find where that screen fails and to improve it. It is not sold, it is not used for advertising, and it is deleted with your account. |

`scripts/verify-legal-iap.mjs` holds four clauses of it (`PIECE_CLAUSES`,
`privacy-events`) and, since the approval, the whole sentence (section 5,
read from the table above): a change of wording is a new approval, an edit of
that table and of that list.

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
