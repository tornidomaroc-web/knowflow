# The AI permission sheet: its events, the scrim, the signed-out line (APPROVED 2026-12-20, SHIPPED with #397)

**Status: APPROVED by the owner 2026-12-20** (23:00), both strings exactly as
drafted below: the /privacy sentence (section 1) and the signed-out line
(section 2, English and Arabic, the button reusing `nav.signIn`). Shipped with
#397. No draft remains here; this file is the approved record of both, as
`pro_entry.md` is for #395. Nothing else on screen is new: every other word
this change shows is an approved string, listed in section 3.

- The /privacy sentence has no dictionary key and no Arabic (`/privacy` is
  English for both locales), so it has no batch under `docs/copy/`.
  `scripts/verify-legal-iap.mjs` (section 6) holds the sentence the page draws,
  web and app, en and ar, to the table below byte for byte, and fails if the
  page's comment calls it a DRAFT again.
- The signed-out line moved into the dictionaries as
  `dashboard.aiConsent.signedOut` (`en.ts` and `ar.ts`, copied there by script
  from the table below, no Arabic typed), with its batch
  `docs/copy/ARABIC_STRINGS_app_v22.md`, which `scripts/verify-arabic-copy.mjs`
  asserts. `scripts/verify-consent-events.mjs` (section I) holds both
  dictionaries to the table below byte for byte.

A change of wording is a new approval: an edit of these tables, of the batch
and of the dictionaries.

Commercial gap, step 3. No wording change to the sheet itself, no consent
version bump (the providers and what they receive are unchanged).

Rules held: Modern Standard Arabic, short, no Latin word inside an Arabic
sentence, no plan, upgrade, price or free word, no Pro, no em dash.

## 1. The /privacy sentence (English only, as the page is)

| Key | Where it shows | Text |
| --- | --- | --- |
| none (hard-coded, `src/app/[locale]/(site)/privacy/page.tsx`, `data-kf-privacy-consent-events`) | `/privacy` and `/en/privacy`, section "Information We Collect", after the paywall events sentence. The web and the app alike (the sheet is the same in both). | When KnowFlow asks your permission to send your content to Anthropic and Voyage AI, it records with your account that it asked and what you were doing when it asked, which answer you gave, and whether saving your answer failed and why. While you have not given that permission, it also records when you tap to add a file. This record never holds what your materials or your questions contain. We use it only to find where that step fails and to improve it. It is not sold, it is not used for advertising, and it is deleted with your account. |

App Privacy: the same rows as the paywall events (Product Interaction, linked
to the user, used for Analytics / App Functionality). No new data type.

## 2. The signed-out line on the sheet

Where: the AI permission sheet, after "I agree, continue" was pressed and the
permission could NOT be saved because the session is gone (no session in the
browser, or the auth server refused the token: 401 or 403). It replaces
`dashboard.aiConsent.saveFailed` ("…Please try again."), which in that case
failed the same way on every press. The "I agree" button is replaced by a
"Sign in" button (approved `nav.signIn`) that opens the locale's login page;
"Not now" stays. Code: `dashboard.aiConsent.signedOut` in the dictionaries (until
the approval, `SIGNED_OUT_LINE` in `src/lib/consent-events.ts`, now removed). Preview: `/<locale>/preview/ai-consent?state=signed-out`.

| | en | ar |
|---|---|---|
| line | You are signed out, so your answer was not saved and nothing was sent. Sign in again, then try once more. | تم تسجيل خروجك، لذا لم تُحفظ إجابتك ولم يُرسَل شيء. سجّل الدخول من جديد، ثم حاول مرة أخرى. |
| button (existing) | Sign in (`nav.signIn`) | سجّل الدخول (`nav.signIn`) |

Any other failure (a server error, no connection) keeps the approved
`saveFailed` line and the "I agree" button, as today.

## 3. Reused, approved strings (no change)

| Where | Key |
| --- | --- |
| The sheet: title, intro, the two (three) boxes, `notSent`, `withdrawHint`, `privacyLink`, `accept`, `notNow`, `saving`, `saveFailed` | `dashboard.aiConsent.*` (unchanged) |
| After "Not now" or Escape | `dashboard.aiConsent.declined` (unchanged) |
| The signed-out sheet's first button | `nav.signIn` |

## 4. What changes without words

- A tap on the dimmed page around the sheet no longer answers it. Only "I
  agree, continue" and "Not now" answer; Escape is still "Not now". Before,
  the scrim counted as "Not now" and released the picked file.
- Events (`public.ai_consent_events`), codes only: `sheet_shown` (+ what opened
  it, `first` or `photos-again`), `agreed`, `not_now` (`button` or `escape`),
  `superseded`, `save_failed` (`no_session`, `network`, `http_<status>`),
  `file_tile_pressed` (`tile`, `add`, `sheet-file`, `sheet-camera`, only while
  the account has no permission).
