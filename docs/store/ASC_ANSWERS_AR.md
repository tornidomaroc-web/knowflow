# App Store listing in Arabic (ar-SA), version 1.1.1: name, subtitle and keywords

**Version 1.1.1 text, approved by the owner on 2026-12-24** (record:
`docs/copy-drafts/store_listing_1_1_1.md`). Sending it is a separate decision:
while `ASC_ANSWERS_AR.approved` does not hold this file's SHA-256, the
`arabic` mode refuses to send it.

Changed since version 1.1, the live text:
- the name, the subtitle and the keywords;
- the camera line in the description, which is in `docs/store/ASC_ANSWERS.md`.

**The name is typed by hand.** The `arabic` mode writes the subtitle and the
keywords only; it never writes the name, the promotional text or the
description. After a run of that mode the name is still the old one until the
owner pastes the name below into App Store Connect (App Information, Arabic).

The earlier text was approved by the owner on 2026-10-28 in chat (fields at 19:50, the French
description at 19:52), as `ASO_1.0.1_APPROVED.md`, SHA-256
`c6db0d75a536bbdb598c7bdcb30542f3ce9f2f8b3aec8598db01bebd2d720757`.

The `arabic` mode of `.github/workflows/asc-store-setup.yml` writes the
ar-SA fields of an editable version (1.1.1 in Prepare for Submission) from
this file, and refuses unless `ASC_ANSWERS_AR.approved` holds the SHA-256
of this file with LF line ends. Any edit to this file blocks the write until
it is approved again.

The promotional text and the description are in `docs/store/ASC_ANSWERS.md`
section 4.2: the texts approved on 2026-10-10 and live since, plus the camera
line in the description, with the EULA line the live one ends with. The owner
pastes that description by hand too. App Store Connect copies the description
into a new version, but it left the promotional text empty in 1.0.1, so check
that field before submitting.

Rules (checked by `scripts/asc/store_setup.py check-locales` locally and by
the workflow before the key is read):
- each field within Apple's limit, counted in Unicode code points as App Store
  Connect counts them;
- no em dash or en dash;
- no plan, subscription, upgrade, premium, Pro, price, checkout or "free"
  wording (`scripts/lib/app-wording.mjs`, English and Arabic), and for French
  also gratuit, abonnement, prix, tarif, payant, forfait, offre, essai, achat,
  mise à niveau, par mois and the euro sign (`FR_WORDING` in
  `scripts/asc/store_setup.py`).

`check-locales` does not read the name; `scripts/asc/verify_listing.py` checks
its length only.

## Name (23 of 30)

<!-- asc-ar:name:begin -->
```
KnowFlow: مذاكرة وتلخيص
```
<!-- asc-ar:name:end -->

## Subtitle (26 of 30)

<!-- asc-ar:subtitle:begin -->
```
صوّر صفحاتك واحصل على ملخص
```
<!-- asc-ar:subtitle:end -->

## Keywords (99 of 100)

<!-- asc-ar:keywords:begin -->
```
ذكاء,اصطناعي,اسئلة,كويز,امتحان,مراجعة,دراسة,شرح,دروس,محاضرة,ملازم,جامعة,ثانوي,تصوير,بكالوريا,اختبار
```
<!-- asc-ar:keywords:end -->
