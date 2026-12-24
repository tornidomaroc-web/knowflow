# Store listing, version 1.1.1: the approved texts

**Status: APPROVED by the owner, 2026-12-24.** Every Arabic string was written
by script from code points; no Arabic was typed. The strings are in
`docs/store/ASC_ANSWERS_AR.md`, `ASC_ANSWERS_GB.md`, `ASC_ANSWERS_EN.md`,
`ASC_ANSWERS_FR.md` and, for the Arabic description, `ASC_ANSWERS.md` section
4.2. They are App Store Connect fields, not app strings: no key in `ar.ts` holds
them. This record sends nothing: whether `asc-store-setup` may send a file is
said by that file's `.approved` flag alone.

What's New, approved the same day, is in `ASC_ANSWERS.md` section 4.3.

**Not approved:** the review notes (`ASC_ANSWERS.md` section 5) are a draft.

This file is here and not in `docs/copy/`, because `verify-arabic-copy.mjs`
treats every `.md` there as an approved batch whose rows must be keys of
`ar.ts`, and fails on anything else.

## Approved

| Field | Text | Length | Code points |
|---|---|---|---|
| ar-SA name | KnowFlow: مذاكرة وتلخيص | 23 of 30 | `4B 6E 6F 77 46 6C 6F 77 3A 20 645 630 627 643 631 629 20 648 62A 644 62E 64A 635` |
| ar-SA subtitle | صوّر صفحاتك واحصل على ملخص | 26 of 30 | `635 648 651 631 20 635 641 62D 627 62A 643 20 648 627 62D 635 644 20 639 644 649 20 645 644 62E 635` |
| ar-SA keywords | ذكاء,اصطناعي,اسئلة,كويز,امتحان,مراجعة,دراسة,شرح,دروس,محاضرة,ملازم,جامعة,ثانوي,تصوير,بكالوريا,اختبار | 99 of 100 | `630 643 627 621 2C 627 635 637 646 627 639 64A 2C 627 633 626 644 629 2C 643 648 64A 632 2C 627 645 62A 62D 627 646 2C 645 631 627 62C 639 629 2C 62F 631 627 633 629 2C 634 631 62D 2C 62F 631 648 633 2C 645 62D 627 636 631 629 2C 645 644 627 632 645 2C 62C 627 645 639 629 2C 62B 627 646 648 64A 2C 62A 635 648 64A 631 2C 628 643 627 644 648 631 64A 627 2C 627 62E 62A 628 627 631` |
| en-GB subtitle | Scan book pages, get summaries | 30 of 30 | `53 63 61 6E 20 62 6F 6F 6B 20 70 61 67 65 73 2C 20 67 65 74 20 73 75 6D 6D 61 72 69 65 73` |
| en-GB keywords | exam,revision,study,student,photo,notebook,textbook,pdf,test,school,lecture,باك,مذكرة,اختبارات,حفظ | 98 of 100 | `65 78 61 6D 2C 72 65 76 69 73 69 6F 6E 2C 73 74 75 64 79 2C 73 74 75 64 65 6E 74 2C 70 68 6F 74 6F 2C 6E 6F 74 65 62 6F 6F 6B 2C 74 65 78 74 62 6F 6F 6B 2C 70 64 66 2C 74 65 73 74 2C 73 63 68 6F 6F 6C 2C 6C 65 63 74 75 72 65 2C 628 627 643 2C 645 630 643 631 629 2C 627 62E 62A 628 627 631 627 62A 2C 62D 641 638` |
| en-US keywords | quiz,summary,exam,revision,lecture,student,learn,university,high school,baccalaureate,pdf,scan,photo | 100 of 100 | `71 75 69 7A 2C 73 75 6D 6D 61 72 79 2C 65 78 61 6D 2C 72 65 76 69 73 69 6F 6E 2C 6C 65 63 74 75 72 65 2C 73 74 75 64 65 6E 74 2C 6C 65 61 72 6E 2C 75 6E 69 76 65 72 73 69 74 79 2C 68 69 67 68 20 73 63 68 6F 6F 6C 2C 62 61 63 63 61 6C 61 75 72 65 61 74 65 2C 70 64 66 2C 73 63 61 6E 2C 70 68 6F 74 6F` |
| fr-FR keywords | étude,révision,examen,bac,fiche,résumé,étudiant,université,fac,questions,pdf,notes,lycée,photo,scan | 99 of 100 | `E9 74 75 64 65 2C 72 E9 76 69 73 69 6F 6E 2C 65 78 61 6D 65 6E 2C 62 61 63 2C 66 69 63 68 65 2C 72 E9 73 75 6D E9 2C E9 74 75 64 69 61 6E 74 2C 75 6E 69 76 65 72 73 69 74 E9 2C 66 61 63 2C 71 75 65 73 74 69 6F 6E 73 2C 70 64 66 2C 6E 6F 74 65 73 2C 6C 79 63 E9 65 2C 70 68 6F 74 6F 2C 73 63 61 6E` |

**The camera line**, one line of each description, in its own paragraph after
the paragraph about uploading files. The English and the Arabic are the site's
own sentence (`landing2.scan.iphone`).

| Description | Text | Length | Code points |
|---|---|---|---|
| en-US, en-GB | On iPhone, photograph up to 10 pages of a book or notebook, and we read the text. | 81 | `4F 6E 20 69 50 68 6F 6E 65 2C 20 70 68 6F 74 6F 67 72 61 70 68 20 75 70 20 74 6F 20 31 30 20 70 61 67 65 73 20 6F 66 20 61 20 62 6F 6F 6B 20 6F 72 20 6E 6F 74 65 62 6F 6F 6B 2C 20 61 6E 64 20 77 65 20 72 65 61 64 20 74 68 65 20 74 65 78 74 2E` |
| fr-FR | Sur iPhone, photographie jusqu'à 10 pages d'un livre ou d'un cahier, et nous en lisons le texte. | 96 | `53 75 72 20 69 50 68 6F 6E 65 2C 20 70 68 6F 74 6F 67 72 61 70 68 69 65 20 6A 75 73 71 75 27 E0 20 31 30 20 70 61 67 65 73 20 64 27 75 6E 20 6C 69 76 72 65 20 6F 75 20 64 27 75 6E 20 63 61 68 69 65 72 2C 20 65 74 20 6E 6F 75 73 20 65 6E 20 6C 69 73 6F 6E 73 20 6C 65 20 74 65 78 74 65 2E` |
| ar-SA | على iPhone، صوّر حتى 10 صفحات من الكتاب أو الدفتر، ونقرأ نصّها. | 63 | `639 644 649 20 69 50 68 6F 6E 65 60C 20 635 648 651 631 20 62D 62A 649 20 31 30 20 635 641 62D 627 62A 20 645 646 20 627 644 643 62A 627 628 20 623 648 20 627 644 62F 641 62A 631 60C 20 648 646 642 631 623 20 646 635 651 647 627 2E` |

## History: the owner's first proposal, replaced the same day (not used)

| Field | Text | Length | Code points |
|---|---|---|---|
| ar-SA name | KnowFlow: مذاكرة تلخيص اختبار | 29 of 30 | `4B 6E 6F 77 46 6C 6F 77 3A 20 645 630 627 643 631 629 20 62A 644 62E 64A 635 20 627 62E 62A 628 627 631` |
| ar-SA keywords | ذكاء,اصطناعي,اسئلة,كويز,امتحان,مراجعة,دراسة,شرح,دروس,محاضرة,ملازم,جامعة,ثانوي,تصوير,بكالوريا,ملخصات | 99 of 100 | `630 643 627 621 2C 627 635 637 646 627 639 64A 2C 627 633 626 644 629 2C 643 648 64A 632 2C 627 645 62A 62D 627 646 2C 645 631 627 62C 639 629 2C 62F 631 627 633 629 2C 634 631 62D 2C 62F 631 648 633 2C 645 62D 627 636 631 629 2C 645 644 627 632 645 2C 62C 627 645 639 629 2C 62B 627 646 648 64A 2C 62A 635 648 64A 631 2C 628 643 627 644 648 631 64A 627 2C 645 644 62E 635 627 62A` |
| en-GB keywords | exam,revision,study,student,photo,textbook,pdf,test,school,lecture,باك,جهوي,وطني,مذكرة,اختبارات,حفظ | 99 of 100 | `65 78 61 6D 2C 72 65 76 69 73 69 6F 6E 2C 73 74 75 64 79 2C 73 74 75 64 65 6E 74 2C 70 68 6F 74 6F 2C 74 65 78 74 62 6F 6F 6B 2C 70 64 66 2C 74 65 73 74 2C 73 63 68 6F 6F 6C 2C 6C 65 63 74 75 72 65 2C 628 627 643 2C 62C 647 648 64A 2C 648 637 646 64A 2C 645 630 643 631 629 2C 627 62E 62A 628 627 631 627 62A 2C 62D 641 638` |
| en-GB subtitle | Scan book pages into summaries | 30 of 30 | `53 63 61 6E 20 62 6F 6F 6B 20 70 61 67 65 73 20 69 6E 74 6F 20 73 75 6D 6D 61 72 69 65 73` |

Why each was replaced:

- **Name:** three nouns side by side read as a keyword list, not a name. Apple
  asks for a "simple, memorable name" and forbids packing metadata (guideline
  2.3.7). The approved name is a phrase (study and summarising). The third word,
  "test", moves to the keywords, in place of the plural "summaries", which Apple
  counts as a duplicate of "summary" in the subtitle.
- **en-GB keywords:** the words for "regional" and "national" beside "bac" name
  the Moroccan state exams. KnowFlow holds no exam papers and no curriculum.
  "notebook" takes their place: the camera reads notebook pages.
- **en-GB subtitle:** a scan gives a text file, and the summary is a second tap.
  "get summaries" says two steps, as the Arabic subtitle does.
