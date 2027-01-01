# Arabic copy, app v32: the practice test from saved questions

**APPROVED by the owner 2026-12-31.** Fourteen new keys, `dashboard.practice.*`: strings 1 to 14 of the approved list (its file's sha256 begins `318b0673`). No approved string changes. Both languages were copied by script from that file's code points; no Arabic was typed. `scripts/verify-arabic-copy.mjs` asserts the rows and the English bullets; `scripts/verify-practice-test.mjs` asserts the md5s below.

Where: the card on the subject page and the screen behind it, in the app and on the web. They name no plan and never say "free"; numbers stand after a colon, so no Arabic plural can be wrong.

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.practice.name`: Practice test
- `dashboard.practice.entry`: Questions from your files.
- `dashboard.practice.choose`: Choose files
- `dashboard.practice.fileCount`: Questions: {n}
- `dashboard.practice.thin`: Too little text for questions.
- `dashboard.practice.length`: Number of questions
- `dashboard.practice.uses`: Counts toward today's quizzes: {n}.
- `dashboard.practice.start`: Start
- `dashboard.practice.progress`: Answered: {n} of {total}
- `dashboard.practice.blank`: Not answered: {n}.
- `dashboard.practice.gone`: Questions from a deleted file were removed.
- `dashboard.practice.byFile`: By file
- `dashboard.practice.comeBack`: The questions you got wrong come back tomorrow.
- `dashboard.practice.another`: Another test

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.practice.name` | اختبار تجريبي | (new key) |
| `dashboard.practice.entry` | أسئلة من ملفاتك. | (new key) |
| `dashboard.practice.choose` | اختر الملفات | (new key) |
| `dashboard.practice.fileCount` | الأسئلة: {n} | (new key, carries {n}) |
| `dashboard.practice.thin` | نص قليل لا يكفي للأسئلة. | (new key) |
| `dashboard.practice.length` | عدد الأسئلة | (new key) |
| `dashboard.practice.uses` | يُحسب من اختبارات اليوم: {n}. | (new key, carries {n}) |
| `dashboard.practice.start` | ابدأ | (new key) |
| `dashboard.practice.progress` | أجبت عن {n} من {total} | (new key, carries {n} and {total}) |
| `dashboard.practice.blank` | بلا إجابة: {n}. | (new key, carries {n}) |
| `dashboard.practice.gone` | حُذفت أسئلة الملف المحذوف. | (new key) |
| `dashboard.practice.byFile` | حسب الملف | (new key) |
| `dashboard.practice.comeBack` | الأسئلة التي أخطأت فيها تعود إليك غدًا. | (new key) |
| `dashboard.practice.another` | اختبار آخر | (new key) |

md5 of each text alone, UTF-8 (English, then Arabic):

```
name       a6c9a67df7ae90498702c80c813fe936 915907e66d3f91eb1470e883dfd10d6e
entry      76ae5c4f0804f936ebfa8a9b41b9a25b e46fd31fbfca2156b71257c05270a51d
choose     cdfe673a8db758eb8fa1809f899aa03b 27111482d5d5590d4e711d1029545a7d
fileCount  4758d358047f73655817efabb9d2b370 9c282df5da08b910bb90982648c36d0b
thin       237f31014c89c823dd59b0b68cb4a4ee 24799eb6858bcd1ca1b99e11ea497bba
length     41f480750b7d85340eee17c9c4c86d76 629308086314d2984d2707bf08971050
uses       e5ff757f8299f423527d27a521c6af29 e0960e71a35e45d181d3e794cfd12bd6
start      a6122a65eaa676f700ae68d393054a37 221c54157514669ce8dcd87c2239f863
progress   91f21d7b081d583bb028ad568f1498c6 3924a8d79d85965de1a59da26f8152de
blank      0e8a926dc8a550c59eddb428847c0e8e b6f63b8af61af265fe40fd59ed04f2b9
gone       9dc2e8664fc175a47924785fa3152570 ebb5db766874f64e8078ff70eba50932
byFile     02144fd557be9941bf2bf16cde7ecf99 3f328602a99075546c4ff7d94c2327f8
comeBack   4778041c1679661eeaf87e8ff8312bb4 8395233622a78b45c1b14258194a2c9d
another    a6e1bccefdb1b7cbf38180919ec11f13 696a6d2ec6d16f63d181097fcfffb1e8
```
