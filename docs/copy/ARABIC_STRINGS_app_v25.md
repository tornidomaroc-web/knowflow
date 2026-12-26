# Arabic copy, app v25: the account page says what Paddle knows (three strings)

**APPROVED by the owner 2026-12-26** (08:32, with the account-resume study, report sha256 `8975c7eeebd4edf792ff563849b44e86de95a1cbbdfbc5ea3e9f62ba5651bfc6`, strings file sha256 `7e2d20353ce9e864e7ca933f8fdb5c5bbe438aa5bfca6dabd9e736d065d7ec81`). Three new keys; no approved string changes. The same approval covers six strings of `resumeSubscription`: they are not in the app yet and are recorded with the change that adds them. The Arabic was copied into `ar.ts` and into this file by script from the approved file's bytes; no Arabic was typed. `scripts/verify-arabic-copy.mjs` asserts the rows and the English bullets; `scripts/verify-account-page.mjs` asserts the code points and where each string is drawn.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.settings.cancelSubscription.unknownState`: We could not check your subscription just now. If you already cancelled it, it stays cancelled.
- `dashboard.settings.cancelSubscription.oneEnding`: One of your two subscriptions ends on {date}. The other one still renews.
- `dashboard.settings.cancelSubscription.errorUnconfirmed`: We could not confirm the change. Reload the page in a moment to see your subscription.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.settings.cancelSubscription.unknownState` | تعذّر علينا التحقق من اشتراكك الآن. إن كنت قد ألغيته من قبل فهو ما زال ملغى. | (new key) |
| `dashboard.settings.cancelSubscription.oneEnding` | ينتهي أحد اشتراكيك في {date}، أما الآخر فما زال يتجدد. | (new key, carries {date}) |
| `dashboard.settings.cancelSubscription.errorUnconfirmed` | لم نتمكن من تأكيد التغيير. أعد تحميل الصفحة بعد قليل لترى حالة اشتراكك. | (new key) |
