# Arabic copy, app v31: the question before Restore Purchases

**APPROVED by the owner 2026-12-31** (09:22). One new key, `dashboard.iap.restoreAsk`; no approved string changes. English 19 characters, md5 `232b4543a6b0dfe607edc9ce69f77235`; Arabic 13 code points, md5 of its UTF-8 bytes `4922b9b84b41fcaf3dae4a1334aa6f8c`. The Arabic was built by script from the approved code points; no Arabic was typed. `scripts/verify-arabic-copy.mjs` asserts the row and the English bullet; `scripts/verify-iap-app.mjs` asserts both md5s and where the question stands.

Where: at the foot of the paywall in the iPhone app, before the Restore Purchases link. Never in the state `verify-failed`, whose own line (`dashboard.iap.verifyFailed`) names the button: there Restore Purchases is the one large button in the card.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.iap.restoreAsk`: Already subscribed?

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.iap.restoreAsk` | مشترك من قبل؟ | (new key) |
