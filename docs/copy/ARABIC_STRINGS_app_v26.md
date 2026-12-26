# Arabic copy, app v26: taking a cancellation back, on the web (six strings)

**APPROVED by the owner 2026-12-26** (08:32, with the account-resume study, report sha256 `8975c7eeebd4edf792ff563849b44e86de95a1cbbdfbc5ea3e9f62ba5651bfc6`, strings file sha256 `7e2d20353ce9e864e7ca933f8fdb5c5bbe438aa5bfca6dabd9e736d065d7ec81`; the same approval as app v25). Six new keys, drawn on the web only, never in a shell; no approved string changes. The Arabic was copied into `ar.ts` and into this file by script from the approved file's bytes; no Arabic was typed. `scripts/verify-arabic-copy.mjs` asserts the rows and the English bullets; `scripts/verify-account-page.mjs` asserts the code points and where each string is drawn; `scripts/verify-platform-gate.mjs` that none reaches the app.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.settings.resumeSubscription.openButton`: Resume subscription
- `dashboard.settings.resumeSubscription.confirmPrompt`: Resume your subscription? It will renew on {date}, and you will pay {price} a month until you cancel it.
- `dashboard.settings.resumeSubscription.confirmButton`: Yes, resume it
- `dashboard.settings.resumeSubscription.keepButton`: Not now
- `dashboard.settings.resumeSubscription.working`: Resuming…
- `dashboard.settings.resumeSubscription.done`: Your subscription is back. It will renew automatically.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.settings.resumeSubscription.openButton` | استئناف الاشتراك | (new key) |
| `dashboard.settings.resumeSubscription.confirmPrompt` | هل تستأنف اشتراكك؟ سيتجدد في {date}، وستدفع {price} شهريًا إلى أن تلغيه. | (new key, carries {date} and {price}) |
| `dashboard.settings.resumeSubscription.confirmButton` | نعم، استأنف الاشتراك | (new key) |
| `dashboard.settings.resumeSubscription.keepButton` | ليس الآن | (new key) |
| `dashboard.settings.resumeSubscription.working` | نستأنف اشتراكك… | (new key) |
| `dashboard.settings.resumeSubscription.done` | عاد اشتراكك، وسيتجدد تلقائيًا. | (new key) |
