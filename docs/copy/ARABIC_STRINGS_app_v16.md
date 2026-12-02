# Arabic copy, app v16: the spaced review of quiz mistakes (G3, PR 2)

**APPROVED by the owner 2026-12-01** (the build prompt of G3 PR 2, "Strings (owner APPROVED)"). Nine keys of the new `dashboard.mistakes`: the title (the home card's and the review screen's), the card's description, the six CLDR forms of the counted noun in the card's pill, and the review screen's empty state. Written into `ar.ts` and this file by script from the code points in the prompt; no Arabic was typed. All nine are new, so the "Old Arabic" column says "(new key)"; `scripts/verify-arabic-copy.mjs` asserts every row and `scripts/verify-mistakes-ui.mjs` holds the plural choice (0, 1, 2, 3, 11, 100, 111).

Where they show: the "Today's review" card on the home, only when at least one mistake is due today (its pill is the count and this noun, chosen by `pluralize`), and the review screen `/[locale]/dashboard/mistakes` (its title, and the empty state when nothing is due). Every other label on the screen reuses an existing key (`dashboard.quiz.*`, `dashboard.nav.dashboard`).

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.mistakes.title`: Today's review
- `dashboard.mistakes.description`: Your past mistakes come back today.
- `dashboard.mistakes.unit.one`: question
- `dashboard.mistakes.unit.other`: questions
- `dashboard.mistakes.empty`: Nothing to review today.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.mistakes.title` | مراجعة اليوم | (new key) |
| `dashboard.mistakes.description` | أخطاؤك السابقة تعود إليك اليوم. | (new key) |
| `dashboard.mistakes.unit.zero` | أسئلة | (new key) |
| `dashboard.mistakes.unit.one` | سؤال | (new key) |
| `dashboard.mistakes.unit.two` | سؤالان | (new key) |
| `dashboard.mistakes.unit.few` | أسئلة | (new key) |
| `dashboard.mistakes.unit.many` | سؤالًا | (new key) |
| `dashboard.mistakes.unit.other` | سؤال | (new key) |
| `dashboard.mistakes.empty` | لا أسئلة للمراجعة اليوم. | (new key) |
