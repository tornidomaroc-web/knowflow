# Arabic copy, app v24: the account page (four strings)

**APPROVED by the owner 2026-12-23** (14:30, "approved", from section 7 of the account page study, report sha256 `1338c53e2bd5816bf2c03bcf4d0a37b3dca6bc3e156ba029b8c2b3e421f4002a`). Two keys are new and two change one language each: `dashboard.settings.renews` changes in Arabic only (the subscription is masculine, as `cancels` beside it already is) and `dashboard.settings.cancels` in English only, so its Arabic row has the same text in both columns. The Arabic was written into `ar.ts` and into this file by script from the approved code points; no Arabic was typed. A new key says "(new key)". `scripts/verify-arabic-copy.mjs` asserts the rows and the English bullets; `scripts/verify-account-page.mjs` asserts the code points and where each string is drawn.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.settings.now`: Now
- `dashboard.settings.twoSubscriptions`: You have two Pro subscriptions. You only need one.
- `dashboard.settings.cancels`: Ends on
- `dashboard.settings.renews`: Renews

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.settings.now` | الآن | (new key) |
| `dashboard.settings.twoSubscriptions` | لديك اشتراكان في الاحترافي، ويكفيك واحد منهما. | (new key) |
| `dashboard.settings.cancels` | ينتهي في | ينتهي في |
| `dashboard.settings.renews` | يتجدد في | تتجدد في |
