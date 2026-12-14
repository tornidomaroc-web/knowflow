# Arabic copy, public pages v6: /app, the Meta campaign's destination

**PROPOSED by the agent 2026-12-14, NOT YET APPROVED.** Six new keys, written by the agent for the owner's review before merge (the owner's instruction of 2026-12-14: "write the Arabic strings you propose, but list each one verbatim in the report so I can review them before merge"). If the owner changes a value, the correction lands as `ARABIC_STRINGS_public_v6_fix.md` with this file's value in the old column.

Where it shows: `tryknowflow.com/app` (Arabic) and `/en/app`, on the web only (the middleware sends the app's request to the dashboard). The page's title and the line under it are `hero.title` and `howItWorks.steps[2].desc`, approved earlier and unchanged; its browser title is the eyebrow followed by `hero.title`, and its description is `hero.subtitle`.

What each claim rests on:

- "على iPhone" / "لا تستخدم iPhone؟": the app is built for iPhone only (`TARGETED_DEVICE_FAMILY = 1` in `ios/App/App.xcodeproj/project.pbxproj`).
- "يعمل في المتصفح أيضًا، على أندرويد وعلى الكمبيوتر": the web app is the same product (`src/app/[locale]/dashboard`), measured on Android Chrome at 360 px (#328) and drawn at 1280 px in design-c.
- The credit line names the two Apple marks the page uses, as Apple's marketing guidelines ask; "App Store" stays in English.

English (`src/lib/i18n/locales/en.ts`):

- `appPage.eyebrow`: KnowFlow for iPhone
- `appPage.button`: Download on the App Store
- `appPage.webTitle`: Not on iPhone?
- `appPage.webDesc`: KnowFlow also works in the browser, on Android and on a computer.
- `appPage.webCta`: Open it in the browser
- `appPage.credit`: iPhone is a trademark and App Store is a service mark of Apple Inc.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `appPage.eyebrow` | KnowFlow على iPhone | (new key) |
| `appPage.button` | حمّله من App Store | (new key) |
| `appPage.webTitle` | لا تستخدم iPhone؟ | (new key) |
| `appPage.webDesc` | KnowFlow يعمل في المتصفح أيضًا، على أندرويد وعلى الكمبيوتر. | (new key) |
| `appPage.webCta` | افتحه في المتصفح | (new key) |
| `appPage.credit` | iPhone علامة تجارية و App Store علامة خدمة لشركة Apple Inc. | (new key) |
