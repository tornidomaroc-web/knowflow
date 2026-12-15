# Arabic copy, public pages v7: the demo card without a currency, and the /app credit line

**Owner-approved scope 2026-12-15; the two values below were written by the agent and await the owner's review before merge.** If the owner changes a value, the correction lands as `ARABIC_STRINGS_public_v7_fix.md` with this file's value in the old column.

Why: a Meta ad for students in Saudi Arabia sends every click to `tryknowflow.com/app`, whose demo card (shared with the landing, `answer.*`) priced the worked answer in Moroccan dirhams. The owner approved an example with no currency at all, on both pages.

What changed and what did not:

- The demo card's body: the two currency words are removed and nothing else. The question, the two file names, the numbers (40, 600, 15) and the reasoning are the owner's real exchange with the product (#108) and stay as they were. The English never named a currency and is unchanged.
- The /app credit line: the conjunction و now joins "App Store" with no space, as Arabic writes و against the word that follows.

English (`src/lib/i18n/locales/en.ts`), unchanged by this batch and pinned here so it stays so:

- `answer.body`: 40 units. Fixed costs of 600 divided by a margin of 15 per unit. At that point there is no profit and no loss.
- `appPage.credit`: iPhone is a trademark and App Store is a service mark of Apple Inc.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `answer.body` | 40 وحدة. نقسم التكاليف الثابتة (600) على هامش المساهمة (15 للوحدة). عند هذا العدد لا ربح ولا خسارة. | 40 وحدة. نقسم التكاليف الثابتة (600 درهم) على هامش المساهمة (15 درهمًا للوحدة). عند هذا العدد لا ربح ولا خسارة. |
| `appPage.credit` | iPhone علامة تجارية وApp Store علامة خدمة لشركة Apple Inc. | iPhone علامة تجارية و App Store علامة خدمة لشركة Apple Inc. |
