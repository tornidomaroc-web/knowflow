# Store listing, version 1.1.1: the new Arabic strings (DRAFT, NOT APPROVED)

**Status: DRAFT for the owner, 2026-12-24.** The owner's proposal, written by
script from the owner's hex code points; no Arabic was typed. The strings are in
`docs/store/ASC_ANSWERS_AR.md` and `docs/store/ASC_ANSWERS_GB.md`. They are App
Store Connect fields, not app strings: no key in `ar.ts` holds them.

This file is here and not in `docs/copy/`, because `verify-arabic-copy.mjs`
treats every `.md` there as an approved batch whose rows must be keys of
`ar.ts`, and fails on anything else.

| Field | Text | Length | Code points |
|---|---|---|---|
| ar-SA name | KnowFlow: مذاكرة تلخيص اختبار | 29 of 30 | `4B 6E 6F 77 46 6C 6F 77 3A 20 645 630 627 643 631 629 20 62A 644 62E 64A 635 20 627 62E 62A 628 627 631` |
| ar-SA subtitle | صوّر صفحاتك واحصل على ملخص | 26 of 30 | `635 648 651 631 20 635 641 62D 627 62A 643 20 648 627 62D 635 644 20 639 644 649 20 645 644 62E 635` |
| ar-SA keywords | ذكاء,اصطناعي,اسئلة,كويز,امتحان,مراجعة,دراسة,شرح,دروس,محاضرة,ملازم,جامعة,ثانوي,تصوير,بكالوريا,ملخصات | 99 of 100 | `630 643 627 621 2C 627 635 637 646 627 639 64A 2C 627 633 626 644 629 2C 643 648 64A 632 2C 627 645 62A 62D 627 646 2C 645 631 627 62C 639 629 2C 62F 631 627 633 629 2C 634 631 62D 2C 62F 631 648 633 2C 645 62D 627 636 631 629 2C 645 644 627 632 645 2C 62C 627 645 639 629 2C 62B 627 646 648 64A 2C 62A 635 648 64A 631 2C 628 643 627 644 648 631 64A 627 2C 645 644 62E 635 627 62A` |
| en-GB keywords | exam,revision,study,student,photo,textbook,pdf,test,school,lecture,باك,جهوي,وطني,مذكرة,اختبارات,حفظ | 99 of 100 | `65 78 61 6D 2C 72 65 76 69 73 69 6F 6E 2C 73 74 75 64 79 2C 73 74 75 64 65 6E 74 2C 70 68 6F 74 6F 2C 74 65 78 74 62 6F 6F 6B 2C 70 64 66 2C 74 65 73 74 2C 73 63 68 6F 6F 6C 2C 6C 65 63 74 75 72 65 2C 628 627 643 2C 62C 647 648 64A 2C 648 637 646 64A 2C 645 630 643 631 629 2C 627 62E 62A 628 627 631 627 62A 2C 62D 641 638` |

## Changes the agent proposes instead (also not approved, not in the listing files)

| Field | Text | Length | Code points |
|---|---|---|---|
| ar-SA name | KnowFlow: مذاكرة وتلخيص | 23 of 30 | `4B 6E 6F 77 46 6C 6F 77 3A 20 645 630 627 643 631 629 20 648 62A 644 62E 64A 635` |
| ar-SA keywords | ذكاء,اصطناعي,اسئلة,كويز,امتحان,مراجعة,دراسة,شرح,دروس,محاضرة,ملازم,جامعة,ثانوي,تصوير,بكالوريا,اختبار | 99 of 100 | `630 643 627 621 2C 627 635 637 646 627 639 64A 2C 627 633 626 644 629 2C 643 648 64A 632 2C 627 645 62A 62D 627 646 2C 645 631 627 62C 639 629 2C 62F 631 627 633 629 2C 634 631 62D 2C 62F 631 648 633 2C 645 62D 627 636 631 629 2C 645 644 627 632 645 2C 62C 627 645 639 629 2C 62B 627 646 648 64A 2C 62A 635 648 64A 631 2C 628 643 627 644 648 631 64A 627 2C 627 62E 62A 628 627 631` |
| en-GB keywords | exam,revision,study,student,photo,notebook,textbook,pdf,test,school,lecture,باك,مذكرة,اختبارات,حفظ | 98 of 100 | `65 78 61 6D 2C 72 65 76 69 73 69 6F 6E 2C 73 74 75 64 79 2C 73 74 75 64 65 6E 74 2C 70 68 6F 74 6F 2C 6E 6F 74 65 62 6F 6F 6B 2C 74 65 78 74 62 6F 6F 6B 2C 70 64 66 2C 74 65 73 74 2C 73 63 68 6F 6F 6C 2C 6C 65 63 74 75 72 65 2C 628 627 643 2C 645 630 643 631 629 2C 627 62E 62A 628 627 631 627 62A 2C 62D 641 638` |
| en-GB subtitle | Scan book pages, get summaries | 30 of 30 | `53 63 61 6E 20 62 6F 6F 6B 20 70 61 67 65 73 2C 20 67 65 74 20 73 75 6D 6D 61 72 69 65 73` |

- **Name:** three nouns side by side read as a keyword list, not a name. Apple
  asks for a "simple, memorable name" and forbids packing metadata (guideline
  2.3.7). The proposal is a phrase (study and summarising). The third word,
  "test", moves to the keywords, in place of the plural "summaries", which Apple
  counts as a duplicate of "summary" in the subtitle.
- **en-GB keywords:** the words for "regional" and "national" beside "bac" name
  the Moroccan state exams. KnowFlow holds no exam papers and no curriculum.
  "notebook" takes their place: the camera reads notebook pages.
- **en-GB subtitle:** a scan gives a text file, and the summary is a second tap.
  "get summaries" says two steps, as the Arabic subtitle does.
