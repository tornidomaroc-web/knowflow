# Arabic copy, public pages v10: the home page's own tab title and the words for its share picture (two strings)

**APPROVED by the owner 2026-12-26** (23:42), both languages, with the two share pictures. Two new keys under `landing2.meta`, used only in the head of `/ar` and `/en`: `title` is the tab, search and share title; `imageAlt` describes the share picture to a reader who cannot see it. `hero.title` is unchanged and stays the headline and title of `/app` and the site's default title.

The Arabic was copied by script from the approved file (sha256 `4dd2cb4994e132f634dd823fc5d2ccac55edb14e9332d19541918aea8ccf41a4`); none was typed. The md5 of each value's "U+XXXX" list, joined by single spaces:

- title: 44 code points, md5 738672397a150feaff036f6437734cbc
- image words: 88 code points, md5 1b7f811a568403033f117a13117e8b0c

Nothing else on the head or on the picture is new: the description is `landing2.hero.text`, the picture's headline is `landing2.hero.title`, and its other words are `landing2.demo.*`, all approved in public v8.

English (`src/lib/i18n/locales/en.ts`):

- `landing2.meta.title`: KnowFlow · Summaries, quizzes and answers from your lessons
- `landing2.meta.imageAlt`: A lesson page on cellular respiration, beside its summary, a quiz question, and an answer that names its file.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `landing2.meta.title` | KnowFlow · ملخصات واختبارات وإجابات من دروسك | (new key) |
| `landing2.meta.imageAlt` | صفحة درس عن التنفس الخلوي، وبجانبها ملخصها وسؤال اختبار وإجابة تذكر الملف الذي جاءت منه. | (new key) |
