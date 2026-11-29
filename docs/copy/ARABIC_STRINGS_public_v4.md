# Arabic copy, public pages v4: the login title for new students (after #360, login first)

**APPROVED by the owner 2026-11-29 (the login-title task).** One key, `auth.loginTitle`. Since #360 every signed-out entry, a first-time student's included, lands on sign-in, so "Welcome back" greeted people who had never been here. The new title is neutral. The Arabic was written by script from its code points (U+0645 U+0631 U+062D U+0628 U+064B U+0627 U+0020 U+0628 U+0643), not retyped; its tanween sits on the letter before the alef, as in the title it replaces (U+0644 U+064B U+0627). The subtitle (`auth.loginSubtitle`) and every other string are unchanged.

Where it shows: the heading of /login, on the web and in the app.

English (`src/lib/i18n/locales/en.ts`):

- `auth.loginTitle`: Welcome

| Key | New Arabic | Old Arabic |
|---|---|---|
| `auth.loginTitle` | مرحبًا بك | أهلًا بعودتك |
