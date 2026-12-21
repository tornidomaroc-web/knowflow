# Arabic copy, app v22: the AI permission sheet when the session is gone (#397)

**APPROVED by the owner 2026-12-20** (23:00, both strings of `docs/copy-drafts/ai_consent_events.md` exactly as drafted at `410b45f`, the head of #397 when he approved; that file is now marked approved and is the record). One dictionary key, `dashboard.aiConsent.signedOut`: the line the AI permission sheet shows after "I agree, continue" was pressed and the permission could not be saved because the session is gone (no session in the browser, or the auth server refused the token: 401 or 403). It replaces `dashboard.aiConsent.saveFailed` in that case only, and the "I agree" button gives way to "Sign in" (the approved `nav.signIn`, unchanged). Until the approval the line lived in `src/lib/consent-events.ts` as `SIGNED_OUT_LINE`, out of the dictionaries; it moved into `en.ts` and `ar.ts` by script from the record's table, and into this file by script from `ar.ts` and `en.ts`; no Arabic was typed, and no string changed by a byte. The key is new, so the "Old Arabic" column says "(new key)". `scripts/verify-arabic-copy.mjs` asserts the row and the English bullet; `scripts/verify-consent-events.mjs` asserts that the signed-out sheet draws this line, in both locales, and that both dictionaries hold the record's text.

The same approval covers the /privacy sentence (section 1 of the record). It is not a dictionary key and has no Arabic (`/privacy` is English for both locales): `scripts/verify-legal-iap.mjs` section 6 holds it to the record.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.aiConsent.signedOut`: You are signed out, so your answer was not saved and nothing was sent. Sign in again, then try once more.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.aiConsent.signedOut` | تم تسجيل خروجك، لذا لم تُحفظ إجابتك ولم يُرسَل شيء. سجّل الدخول من جديد، ثم حاول مرة أخرى. | (new key) |
