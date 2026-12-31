# Arabic copy, app v29: a purchase the app could not confirm

**APPROVED by the owner 2026-12-31** (04:30). One new key, `dashboard.iap.purchaseUnknown`; no approved string changes. English 99 characters, md5 `68ca954344b4a5785649bc2059f5c2e2`; Arabic 74 code points, md5 of its UTF-8 bytes `6f9dd5b0c2ef9919ca7d9375a56d955f`. The Arabic was built by script from the approved code points; no Arabic was typed. `scripts/verify-arabic-copy.mjs` asserts the row and the English bullet; `scripts/verify-iap-app.mjs` asserts both md5s and which outcomes show the line.

Where: on the paywall in the iPhone app, after Subscribe, when the App Store or the app reported a failure that does not prove that no payment was started. `dashboard.iap.failed` ("you were not charged") stays only for the failures that do prove it (`src/lib/iap/flow.ts`, `NEVER_STARTED`).

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.iap.purchaseUnknown`: We could not confirm this purchase. Check your subscriptions in the App Store before you try again.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.iap.purchaseUnknown` | تعذّر تأكيد هذا الشراء. راجع اشتراكاتك في App Store قبل أن تحاول مرة أخرى. | (new key) |
