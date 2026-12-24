# App Store listing in English (en-US)

**Version 1.1.1 text, approved by the owner on 2026-12-24** (record:
`docs/copy-drafts/store_listing_1_1_1.md`). Sending it is a separate decision:
while `ASC_ANSWERS_EN.approved` does not hold this file's SHA-256, the
`english` mode refuses to send it.

Changed since version 1.1, the live text:
- the keywords: `homework` out, `scan` and `photo` in;
- the camera line in the description, after the paragraph about uploading files;
- the last line of the description, the link to Apple's standard EULA. It is
  on the live page already; without it here a run would delete it.

The text before that was approved on 2026-10-15. The `english`
mode of `.github/workflows/asc-store-setup.yml` refuses to send anything from
this file unless `docs/store/ASC_ANSWERS_EN.approved` exists and holds the
SHA-256 of this file exactly as approved, so an edit after the approval
blocks the write until it is approved again.

The name is the owner's decision of 2026-10-15: "KnowFlow" alone is taken by
another app's English listing (409 `STATE_ERROR.DUPLICATE_NAME.DIFFERENT_ACCOUNT`,
2026-10-10). The other fields match the approved Arabic listing
(`docs/store/ASC_ANSWERS.md` section 4.2) in meaning, field by field, and
replace the earlier English draft of section 4.1.

Rules (checked by the workflow before any write, and by
`scripts/asc/store_setup.py check-en` locally):
- each field within Apple's limit;
- no em dash or en dash;
- no plan, subscription, upgrade, premium, Pro, price, checkout or "free"
  wording (the app's own rule, `scripts/lib/app-wording.mjs`);
- keywords leave out the words of the name and the subtitle, which Apple
  indexes anyway.

Character counts are Unicode code points, as App Store Connect counts them.

## Name (26 of 30)

Arabic: "KnowFlow: ذاكر من ملفاتك" (study from your files).

<!-- asc-en:name:begin -->
```
KnowFlow: Study Your Notes
```
<!-- asc-en:name:end -->

## Subtitle (29 of 30)

Arabic: "اسأل، لخّص، واختبر نفسك" (ask, summarize, and test yourself).

<!-- asc-en:subtitle:begin -->
```
Ask, summarize, test yourself
```
<!-- asc-en:subtitle:end -->

## Keywords (100 of 100)

Arabic: studying, test, summary, exam, revision, lecture, student, homework,
lessons, learning, university, secondary school, baccalaureate, PDF. "Study"
and "test" are in the name and the subtitle; "lessons" is left out for the
limit. Changed in 1.1.1: "homework" is out, because KnowFlow solves no
exercises; "scan" and "photo" are in, because the iPhone app reads pages the
student photographs, under a button named "Scan pages".

<!-- asc-en:keywords:begin -->
```
quiz,summary,exam,revision,lecture,student,learn,university,high school,baccalaureate,pdf,scan,photo
```
<!-- asc-en:keywords:end -->

## Promotional text (158 of 170)

<!-- asc-en:promotionalText:begin -->
```
Upload your lecture or notes, then ask anything. Every answer comes from your own files, and the summary and the quiz are one tap away. In Arabic and English.
```
<!-- asc-en:promotionalText:end -->

## Description (1,813 of 4,000)

<!-- asc-en:description:begin -->
```
KnowFlow turns your study files into answers, summaries and quizzes.

Add a subject, upload your lecture notes, slides or readings, then ask the way you would ask a classmate. Every answer is written from the files of that subject and names the file it came from, so you can check it yourself.

On iPhone, photograph up to 10 pages of a book or notebook, and we read the text.

WHAT YOU CAN DO
• Organize your study by subject, with each subject's files inside it.
• Upload PDF, Word, PowerPoint, Excel, text and Markdown files, up to 4 MB per file.
• Ask in Arabic or English and get a clear answer from your own files, with the name of the source file.
• Open the summary of any file to review it quickly.
• Test yourself with a five-question quiz made from a file, then check your answers.
• Keep a daily study streak and follow your progress on your home screen.
• Turn on a daily study reminder at the time you choose. It stays on your phone.
• Use the app in Arabic or English, in a dark or light appearance.

YOUR PERMISSION COMES FIRST
Answers, summaries and quizzes are written by AI. Before anything is sent, KnowFlow asks your permission and names the two companies involved: Anthropic, which writes the answers, summaries and quizzes, and Voyage AI, which prepares the text so the right passage can be found. Neither receives your name or your email address. You can withdraw the permission at any time in Settings.

YOUR ACCOUNT AND YOUR DATA
Rename or delete any file whenever you like, and delete your account and everything in it from Settings.

AI can make mistakes. Check important answers against your files.

Privacy policy: https://tryknowflow.com/en/privacy
Terms of use: https://tryknowflow.com/en/terms
Terms of Use (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```
<!-- asc-en:description:end -->

## URLs (from `docs/store/ASC_ANSWERS.md` section 3)

<!-- asc-en:supportUrl:begin -->
```
https://tryknowflow.com/en/contact
```
<!-- asc-en:supportUrl:end -->

<!-- asc-en:privacyPolicyUrl:begin -->
```
https://tryknowflow.com/en/privacy
```
<!-- asc-en:privacyPolicyUrl:end -->

The Marketing URL stays empty (section 3: the landing page shows prices).
