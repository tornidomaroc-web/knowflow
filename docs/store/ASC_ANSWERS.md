# App Store Connect answers: KnowFlow (com.knowflow.app, Apple ID 6820418649)

Drafted 2026-10-10 (store path S7a). **Nothing here has been entered in App
Store Connect.** Every answer below was checked against the code, the privacy
manifest and the live site on that date, not against the brief that asked for
it. Where the code and an earlier document disagree, §7 says so.

Each ready-to-paste text sits in its own code block, so it copies without
Markdown. Character counts are Unicode code points, the way App Store Connect
counts them (an Arabic shadda counts as one).

Contents: §1 App Privacy · §2 Age rating · §3 Category and URLs · §4 Listing
text (English, Arabic, What's New) · §5 App Review Information · §6 How the reviewer's
sign-in details reach the form · §7 Mismatches and open risks · §8 EU trader
status (decided) · §9 Sources. Amended 2026-10-10 (S7b): §2 mapped to Apple's
questionnaire item by item, §5 and §6 rewritten for `asc-review-details.yml`,
§7 findings 1, 2, 6, 7 and 8, §8 decided.

## 1. App Privacy (the "nutrition label")

**Updated 2026-12-24 (iOS 1.1.1).** This is the label as it stands on the App
Store, read from the public product page (us and sa) on that date: eight types,
all under "Data Linked to You", nothing under tracking.

**Source of truth:** `ios/App/App/PrivacyInfo.xcprivacy` (eight collected
types, all linked, none for tracking), `package.json` (no analytics,
advertising, crash or attribution SDK), the signup form (`full_name`, email,
password), the tables (`documents`, `chunks`, `messages`, `conversations`,
`quizzes`, `quiz_attempts`, `study_events`, `usage_counters`,
`apple_subscriptions`, `iap_events`, `ai_consent_events`), the AI routes and
the server's `kf-usage` log lines.

**Data used to track you:** No. **Tracking domains:** none. **App Tracking
Transparency prompt:** not needed.

Answer "Yes, we collect data from this app", then select exactly these eight
types. For every one: **Linked to the user's identity: Yes. Used for tracking:
No.**

| ASC category | ASC data type | Purposes to tick | What it is in KnowFlow |
|---|---|---|---|
| Contact Info | **Name** | App Functionality | `full_name` from the signup form |
| Contact Info | **Email Address** | App Functionality | the sign-in identifier; confirmation and reset mail |
| User Content | **Photos or Videos** | App Functionality | photos of the student's pages from the camera screen, read by Anthropic, then deleted |
| User Content | **Other User Content** | App Functionality | uploaded files and their text, questions asked, answers, summaries, quizzes and quiz answers |
| Identifiers | **User ID** | App Functionality, **Analytics** | the account id; it is on every `kf-usage` log line the owner reads for cost |
| Purchases | **Purchase History** | App Functionality, **Analytics** | the App Store's signed record of a KnowFlow Pro subscription (`apple_subscriptions`), and how each try to subscribe or restore ended (`iap_events`), read to find where that screen fails |
| Usage Data | **Product Interaction** | App Functionality, **Analytics** | study events (streak), daily counters (limits), the per-request usage lines, the paywall and AI-permission events, the Pro offers shown (one a day for each place), the platform an account was made on |
| Diagnostics | **Other Diagnostic Data** | App Functionality, **Analytics** | server request and error logs (Vercel), kept up to one day; the error kept with the account when loading the offer, a purchase, a restore or saving the AI permission fails, read to find and fix the fault. For App Functionality (fraud prevention) also the IP address and technical details of the browser that Cloudflare Turnstile reads when someone creates an account with an email address: a web frame, no SDK, no name or e-mail address sent, no tracking. No App Privacy type names this exactly; putting it here is our judgement (2026-12-29), not Apple's ruling |

**Not collected (leave unticked), with the reason:**

- Customer Support: support is an e-mail written outside the app (mail app),
  not a form inside it. This agrees with the manifest and corrects
  `STORE_PATH.md` §3.4, which had ticked it.
- Financial Info: Apple takes the payment for KnowFlow Pro in the app; no card
  or payment detail reaches KnowFlow.
- Location, Contacts, Health, Sensitive Info, Browsing
  History, Search History, Device ID, Advertising Data, Crash Data,
  Performance Data, Audio, Gameplay: none is collected. The
  study reminder is a local notification. Its time stays on the phone and
  nothing is sent.

**Anthropic and Voyage AI.** The label has no field for processors. The rows
above already cover what they receive (Other User Content), and the in-app
sheet asks first (guideline 5.1.2(i), `src/lib/ai-consent.ts`). Apple's form
counts data "you or your third-party partners collect"; both process content
for KnowFlow. Neither receives the name or the e-mail (the sheet says so). The
privacy page says Anthropic's terms exclude training on API content, and that
Voyage AI is set to zero retention on our account since 2026-09-12.

**The manifest says the same eight things** from version 1.1.1 (build 10) on:
`PrivacyInfo.xcprivacy` gained Purchase History and the Analytics purpose on
Other Diagnostic Data, both already on the label. Build 9 (1.1) has neither:
its manifest names seven types. `.github/scripts/ios-privacy-check.py` fails
any built binary whose manifest differs from this table.

## 2. Age rating questionnaire

Apple's questionnaire of 2025-07-24 (ratings 4+, 9+, 13+, 16+, 18+), as the
"Age ratings values and definitions" reference and the API's
`ageRatingDeclaration` attributes list it on 2026-10-10 (sources in §9). The
items are in Apple's order; the API attribute names the form field exactly.
Frequency items take None, Infrequent or Frequent; the others Yes or No.

| # | Item (API attribute) | Answer | Why, from the code |
|---|---|---|---|
| 1 | Parental Controls (`parentalControls`) | No | No parent or guardian tool exists. |
| 2 | Age Assurance (`ageAssurance`) | No | No age check at signup; no Declared Age Range API. |
| 3 | Unrestricted Web Access (`unrestrictedWebAccess`) | **No** | The shell shows tryknowflow.com only; an off-site link opens in Safari, outside the app (ios-smoke proof). Yes would force 16+. |
| 4 | User-Generated Content (`userGeneratedContent`) | **No** | Apple's definition is *broad distribution* of user content. A student's files and questions are private to that account; no other user can see them. |
| 5 | Social Media (`socialMedia`) | No | No feed, likes, comments or shares. |
| 6 | Social Media Disabled for Users Under 13 (`socialMediaAgeRestricted`) | No | Not applicable without item 5. |
| 7 | Messaging and Chat (`messagingAndChat`) | **No** | Apple's definition is users communicating *with one another*. Ask is a question to the AI about the student's own files. |
| 8 | Advertising (`advertising`) | No | No ad SDK, no paid promotion (Phase 9 is not built). |
| 9 | Profanity or Crude Humor (`profanityOrCrudeHumor`) | None | No such app content. |
| 10 | Horror/Fear Themes (`horrorOrFearThemes`) | None | No such app content. |
| 11 | Alcohol, Tobacco, or Drug Use or References (`alcoholTobaccoOrDrugUseOrReferences`) | None | No such app content. |
| 12 | Medical or Treatment Information (`medicalOrTreatmentInformation`) | **None** | The app gives no diagnosis or treatment guidance of its own. A student's biology or pharmacology notes are the student's private material, read back to that student; Apple's item is about content the app provides. Infrequent would force 13+, which the override below reaches anyway. |
| 13 | Health or Wellness Topics (`healthOrWellnessTopics`) | No | No self-care or lifestyle advice; the study reminder is a notification, not wellness guidance. |
| 14 | Mature or Suggestive Themes (`matureOrSuggestiveThemes`) | None | No such app content (same reasoning as 12 for a history or law student's own notes). |
| 15 | Sexual Content or Nudity (`sexualContentOrNudity`) | None | No such app content. |
| 16 | Graphic Sexual Content and Nudity (`sexualContentGraphicAndNudity`) | None | Any other answer makes the app unpublishable. |
| 17 | Cartoon or Fantasy Violence (`violenceCartoonOrFantasy`) | None | No such app content. |
| 18 | Realistic Violence (`violenceRealistic`) | None | No such app content. |
| 19 | Prolonged Graphic or Sadistic Realistic Violence (`violenceRealisticProlongedGraphicOrSadistic`) | None | Any other answer makes the app unpublishable. |
| 20 | Guns or Other Weapons (`gunsOrOtherWeapons`) | None | No such app content. |
| 21 | Gambling (`gambling`) | No | Nothing is wagered. |
| 22 | Simulated Gambling (`gamblingSimulated`) | None | Nothing is wagered. |
| 23 | Contests (`contests`) | **None** | Apple's definition is users competing for rankings or rewards. A quiz is marked for the student alone; the streak has no ranking and no prize. |
| 24 | Loot Boxes (`lootBox`) | No | Nothing is purchasable. |

**AI-generated content.** No item asks about it (checked on the definitions
page, the setup page and the API attributes on 2026-10-10). Apple's news
post of 2025-07-24 says instead that "AI assistants and chatbot
functionality" must be weighed through the existing content items. The
answers above do that: the model writes only from the student's own upload.

**Calculated rating:** 4+ (every item None or No).

**Override to Higher Age Rating (`ageRatingOverrideV2`): THIRTEEN_PLUS.**
Decided, for three reasons: answers, summaries and quizzes are free text
from a generative model that no human reads; an account takes an e-mail
address and a name, and neither the privacy policy nor the terms says
anything about children (checked 2026-10-10), so a 4+ listing would invite
under-13s; the audience is secondary school and university students. The
override applies in every storefront and maps to each region's values.

**Made for Kids:** not applicable. **Age Suitability URL
(`developerAgeRatingInfoUrl`):** leave empty. **Korea (`gracRatingClassificationNumber`):**
leave empty; no GRAC rating exists.

## 3. Category and URLs

| Field | Value | Checked 2026-10-10 |
|---|---|---|
| Primary category | **Education** | |
| Secondary category | **Productivity** | Optional. The other honest fit is Reference; Productivity matches "organise, review, remind". |
| Support URL (en) | `https://tryknowflow.com/en/contact` | 200, has the support mailto |
| Support URL (ar) | `https://tryknowflow.com/ar/contact` | 200, has the support mailto |
| Privacy Policy URL (en) | `https://tryknowflow.com/en/privacy` | 200, names Anthropic and Voyage AI |
| Privacy Policy URL (ar) | `https://tryknowflow.com/ar/privacy` | 200 |
| Marketing URL | **leave empty** | Optional field. The landing page `/en`, `/ar` shows prices, a Pricing link and "Start free" in a normal browser. Pointing App Store metadata at it is a call to action for an outside purchase (3.1.1, 3.1.3(f)). See §7, finding 4. |
| Copyright | `2026 KnowFlow` | |

The `/` root answers 307 to `/ar` (or `/en` by the browser language), so the
language-specific URLs above are the ones to paste, not the bare domain.

## 4. Listing text

Rules applied: no price, plan, upgrade, free or subscription wording; no em
dash or en dash; Modern Standard Arabic; Western numerals; words the app
itself uses (Arabic مادة = subject, ملف = material, as in `ar.ts`). Keywords
leave out words already in the name and subtitle, which Apple indexes anyway.

### 4.1 English (en-US)

**Superseded on 2026-10-15** by `docs/store/ASC_ANSWERS_EN.md` (agent drafts, name
"KnowFlow: Study Your Notes", matched to the approved Arabic listing below). The
text here is kept as it was drafted; it is not sent.

**Name** (8 of 30)

```
KnowFlow
```

**Subtitle** (27 of 30)

```
Answers from your own notes
```

**Keywords** (98 of 100)

```
study,quiz,summary,exam,revision,lecture,pdf,student,homework,tutor,learn,university,school,arabic
```

**Promotional text** (153 of 170)

```
Upload a lecture or your notes, then ask anything. Every answer comes from your own files, with a summary and a quiz one tap away. In Arabic and English.
```

**Description** (1,626 of 4,000)

```
KnowFlow turns your own study files into answers, summaries and quizzes.

Add a subject, upload your lecture notes, slides or readings, and ask questions the way you would ask a classmate. Every answer is written from the files in that subject and names the file it came from, so you can check it.

WHAT YOU CAN DO
• Organise your study by subject, with each subject's files inside it.
• Upload PDF, Word, PowerPoint, Excel, text and Markdown files, up to 4 MB each.
• Ask in Arabic or English and get a clear answer from your own material, with the source file shown.
• Open a summary of any file to review it quickly.
• Test yourself with a five-question quiz made from a file, then check your answers.
• Keep a daily study streak and see your progress on your home screen.
• Turn on a daily study reminder at the time you choose. It stays on your phone.
• Use the app in Arabic or English, in a dark or light appearance.

YOUR PERMISSION COMES FIRST
Answers, summaries and quizzes are written by AI. Before anything is sent, KnowFlow asks your permission and names the two companies involved: Anthropic, which writes the answers, summaries and quizzes, and Voyage AI, which prepares the text so the right passage can be found. Neither receives your name or your email address. You can withdraw the permission at any time in Settings.

YOUR ACCOUNT, YOUR DATA
Rename or delete any file at any time, and delete your account and everything in it from Settings.

AI can make mistakes. Check important answers against your files.

Privacy policy: https://tryknowflow.com/en/privacy
Terms of use: https://tryknowflow.com/en/terms
```

### 4.2 Arabic (ar-SA)

**Approved by the owner on 2026-10-10 as written below, including the name
"KnowFlow: ذاكر من ملفاتك".** Any later change goes through a copy batch.

**Version 1.0.1: subtitle and keywords replaced, approved by the owner on
2026-10-28.** The new subtitle (the one below without its shadda, 22 of 30)
and the new keywords (100 of 100) are live; their text is
`docs/store/ASC_ANSWERS_AR.md` as of commit `04a0c3d`, because that file now
holds the 1.1.1 text. The Subtitle and Keywords blocks below are the 1.0 text, kept as it was
approved; the promotional text stays current.

**Version 1.1.1, approved by the owner on 2026-12-24: name, subtitle and
keywords replaced** in `docs/store/ASC_ANSWERS_AR.md`. The Name block below is
the live one until then. The description below is the 1.1.1 text: the live one,
read from the public product page on 2026-12-24 (it ends with the link to
Apple's standard EULA), plus the camera line after the paragraph about
uploading files. No mode writes the promotional text or the description; the
owner pastes them.

**Name** (24 of 30), live; replaced in 1.1.1

```
KnowFlow: ذاكر من ملفاتك
```

**Subtitle** (23 of 30), version 1.0; replaced in 1.0.1

```
اسأل، لخّص، واختبر نفسك
```

**Keywords** (87 of 100), version 1.0; replaced in 1.0.1

```
مذاكرة,اختبار,ملخص,امتحان,مراجعة,محاضرة,طالب,واجبات,دروس,تعلم,جامعة,ثانوية,بكالوريا,PDF
```

**Promotional text** (132 of 170)

<!-- asc-ar:promotionalText:begin -->
```
ارفع محاضرتك أو ملاحظاتك، ثم اسأل ما تشاء. كل إجابة تأتي من ملفاتك أنت، والملخص والاختبار على بُعد لمسة واحدة. بالعربية والإنجليزية.
```
<!-- asc-ar:promotionalText:end -->

**Description** (1,503 of 4,000)

<!-- asc-ar:description:begin -->
```
يحوّل KnowFlow ملفات مذاكرتك إلى إجابات وملخصات واختبارات.

أضف مادة، وارفع ملاحظات المحاضرات أو الشرائح أو القراءات، ثم اسأل كما تسأل زميلك. تُكتب كل إجابة من ملفات تلك المادة، وتذكر الملف الذي جاءت منه، لتتحقق منها بنفسك.

على iPhone، صوّر حتى 10 صفحات من الكتاب أو الدفتر، ونقرأ نصّها.

ما الذي يمكنك فعله
• نظّم مذاكرتك حسب المادة، وضع ملفات كل مادة داخلها.
• ارفع ملفات PDF وWord وPowerPoint وExcel والنصوص وMarkdown، حتى 4 ميغابايت للملف الواحد.
• اسأل بالعربية أو بالإنجليزية، واحصل على إجابة واضحة من ملفاتك أنت، مع اسم الملف المصدر.
• افتح ملخص أي ملف لتراجعه بسرعة.
• اختبر نفسك باختبار من خمسة أسئلة يُعدّ من الملف، ثم صحّح إجاباتك.
• حافظ على سلسلة مذاكرة يومية، وتابع تقدّمك في صفحتك الرئيسية.
• فعّل تذكيرًا يوميًا بالمذاكرة في الوقت الذي تختاره، ويبقى على هاتفك.
• استخدم التطبيق بالعربية أو بالإنجليزية، بمظهر داكن أو فاتح.

إذنك أولًا
يكتب الذكاء الاصطناعي الإجابات والملخصات والاختبارات. وقبل إرسال أي شيء، يطلب KnowFlow إذنك ويسمّي الشركتين المعنيتين: Anthropic التي تكتب الإجابات والملخصات والاختبارات، وVoyage AI التي تهيّئ النص للعثور على المقطع المناسب. لا تتلقى أيّ منهما اسمك ولا بريدك الإلكتروني. ويمكنك سحب الإذن في أي وقت من الإعدادات.

حسابك وبياناتك
أعد تسمية أي ملف أو احذفه متى شئت، واحذف حسابك وكل ما فيه من الإعدادات.

قد يخطئ الذكاء الاصطناعي، فتحقّق من الإجابات المهمة في ملفاتك.

سياسة الخصوصية: https://tryknowflow.com/ar/privacy
شروط الاستخدام: https://tryknowflow.com/ar/terms
Terms of Use (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```
<!-- asc-ar:description:end -->

**What's New** is not asked for a first version. Version 1.1.1: section 4.3.

### 4.3 What's New, version 1.1.1

**Approved by the owner on 2026-12-24 at 09:52, all four locales.** Paste them
BY HAND in App Store Connect, one block per locale: no script or workflow reads
or writes this field. Each block is four lines, and the line breaks are part of
the text. Apple's limit is 4,000 characters for the whole field. The Arabic was
written by script from the owner's code points.

**en-US** (245 of 4,000)

<!-- whats-new-1.1.1:en-US:begin -->
```
What's improved:
- The keyboard is smoother, and the page no longer stays shifted after you close it.
- A clearer account page shows your plan and what KnowFlow Pro adds.
- Fixes to turning on a KnowFlow Pro subscription bought on the App Store.
```
<!-- whats-new-1.1.1:en-US:end -->

**en-GB** (245 of 4,000)

<!-- whats-new-1.1.1:en-GB:begin -->
```
What's improved:
- The keyboard is smoother, and the page no longer stays shifted after you close it.
- A clearer account page shows your plan and what KnowFlow Pro adds.
- Fixes to turning on a KnowFlow Pro subscription bought on the App Store.
```
<!-- whats-new-1.1.1:en-GB:end -->

**fr-FR** (272 of 4,000)

<!-- whats-new-1.1.1:fr-FR:begin -->
```
Améliorations :
- Le clavier est plus fluide, et la page ne reste plus décalée après sa fermeture.
- Une page de compte plus claire affiche votre forfait et ce qu'ajoute KnowFlow Pro.
- Des corrections pour l'activation de l'abonnement KnowFlow Pro acheté sur l'App Store.
```
<!-- whats-new-1.1.1:fr-FR:end -->

**ar-SA** (193 of 4,000)

<!-- whats-new-1.1.1:ar-SA:begin -->
```
تحسينات هذا الإصدار:
- لوحة المفاتيح أسلس، ولم تعد الصفحة تبقى مزاحة بعد إغلاقها.
- صفحة حساب أوضح تعرض خطتك وما يضيفه KnowFlow Pro.
- إصلاحات في تفعيل اشتراك KnowFlow Pro المشترى من App Store.
```
<!-- whats-new-1.1.1:ar-SA:end -->

## 5. App Review Information

**Sign-in required:** Yes. **User name / Password:** the reviewer account,
written into its two fields by `asc-review-details.yml` (§6), never typed by
hand and never in this file. The password goes only into the password field,
never into the notes; the workflow refuses notes that carry it.

**Contact information:** first name, last name, e-mail and phone of the
person App Review should call. The name and the support address are secrets
of the `reviewer` environment (`REVIEW_CONTACT_FIRST_NAME`,
`REVIEW_CONTACT_LAST_NAME`, `REVIEW_CONTACT_EMAIL`, set 2026-10-10), written
by the same workflow. **The phone is required by Apple when the record is
created** (the first write of 2026-10-10 was refused with 409
`ENTITY_ERROR.ATTRIBUTE.REQUIRED` on `contactPhone`, format `+<country code>
<number>`), so `REVIEW_CONTACT_PHONE` must exist in `reviewer` before the
write; the owner sets it. On a later PATCH the field is sent only if the
secret exists.

**Notes for version 1.1.1: APPROVED by the owner, 2026-12-24 15:37.**
English only; App Review works in English. 3,356 of Apple's 4,000 bytes. Every
sentence was read in the code of main `04a0c3d` or in the signed-in run
51421350923 (2026-12-23). They replace the 1.0 notes, which said the app has no
purchase, no Sign in with Apple and no camera. The two HTML comments around the
block are the markers `asc-review-details.yml` and
`scripts/asc/verify_listing.py` read the notes between; keep them.

**Pasted by hand.** `asc-review-details.yml` is fixed to version 1.0
(`VERSION_STRING`) and cannot write them to 1.1.1.

**Done by hand in App Store Connect on 2026-12-25 (the owner's record), version
1.1.1:** the Arabic name, the Arabic description, What's New in the four
locales, these review notes, and build 10 attached.

**Two things the notes promise and the repository cannot prove:**
1. The demo account's user id is in `APPLE_IAP_SANDBOX_USER_IDS` in Vercel
   (Production). Without it the server refuses the reviewer's test purchase
   and Pro stays off (`src/lib/apple-iap/rules.ts`). **Decided: the production
   value is the demo account's id only, set by the owner on vercel.com on
   2026-12-24 at 17:12.** The value itself is never written in this repository.
2. The demo account's AI permission is off and its plan is Free, as in that
   run. App Review has left the permission on before.

<!-- asc-review-notes:begin -->
```
SIGNING IN
The app opens on the sign-in page. Use the demo account in the Sign-In Information fields (email and password). To make a new account, use "Sign in with Apple" on the same page (ready at once), or "Create account" (open the confirmation link we e-mail, then sign in). The language is changed in Settings > Preferences > Language (Arabic or English).
The demo account is a Free account with one subject, "Biology", and one file, "photosynthesis-notes.txt", which already has a summary and a quiz.

NEW SINCE VERSION 1.1
- Page no longer stays shifted after the keyboard closes.
- An account with no subjects starts with the camera: "Scan pages" on the Dashboard.
- Settings shows the student's plan first.
- "Today's review" on the Dashboard brings back quiz questions answered wrongly; it appears from the day after a mistake.
- A subject can be renamed, given an icon, or deleted.

CAMERA
Demo account: Subjects > Biology > "Add a material" > "Scan pages". New account: "Scan pages" is the first card on the Dashboard. Photograph 1 to 10 pages of a book or notebook, then tap "Read the pages". The text is saved as a study file; a summary or quiz is then made from that file with its own button. The photos are deleted after reading. A new account's first subject is created only once text has been read, so cancelling leaves nothing. Needs a device with a camera.

AI PERMISSION (5.1.2(i))
Before anything is sent to AI, a sheet names Anthropic (writes answers, summaries and quizzes) and Voyage AI (prepares text for search). Before the first scan it also says that Anthropic receives the page photos. "Not now" sends nothing. To see it on the demo account: Subjects > Biology > the file > "Quiz me on this material". If it does not appear, the permission is already on: withdraw it in Settings > "AI processing", then try again.

KNOWFLOW PRO (in-app purchase)
One auto-renewable monthly subscription, com.knowflow.app.pro.monthly. Open it at Settings > "See Pro". It raises these limits: subjects 5 to 50, files per subject 10 to 200, questions a day 10 to 25, uploads a day 5 to 20, and the AI use allowed over 30 days. The page shows the App Store price, the renewal terms, "Restore Purchases", Terms of Use and Privacy Policy.
PLEASE TEST THE PURCHASE WITH THE DEMO ACCOUNT. Test (Sandbox) purchases are enabled for that account only; on a new account our server does not turn Pro on for a Sandbox purchase. Once Pro is on, "See Pro" is replaced by "Pro is active." and "Manage in the App Store".
Students who bought Pro on our website can use it here (3.1.3(b)) and can cancel it in Settings. The app has no link or button to buy outside the App Store.

VOICE
Ask > the microphone button turns speech into text with Apple's speech recognition. We receive only the text, and only when the student sends it.

STUDY REMINDER
Settings > "Study reminder". A local notification, off by default.

DAILY LIMITS (Free)
10 questions, 5 uploads (one scan of up to 10 pages is one upload), 5 new summaries and 5 new quizzes a day.

ACCOUNT DELETION (5.1.1(v))
Settings > "Delete account", the last card. After a confirmation (type the e-mail address, or confirm with Apple) it deletes the account and everything in it at once. It does not cancel an App Store subscription, and the card says so. Please try it on a new account, not the demo account.
```
<!-- asc-review-notes:end -->

**Attachment:** none needed.

## 6. How the reviewer's sign-in details reach the form

**Decided and built (2026-10-10): `.github/workflows/asc-review-details.yml`,
one job, one environment, an App Manager key made for it. Nobody types or
reads the password, nothing usable crosses a job boundary, and the public
log shows statuses and field names only.**

**Why one job.** A GitHub job reads the secrets of exactly one environment.
The reviewer's password lives in `reviewer` and the Admin key in
`testflight`, so a two-job design has to pass something usable between
them, and on a public repository every job output, artifact and log line is
public. Instead the write runs in `reviewer` with its own, smaller key.

**The key: App Manager, not Admin.** Apple describes App Manager as the role
that "manages all aspects of an app, such as pricing, App Store information,
and app development and delivery", and lets App Manager access be limited to
chosen apps. It cannot manage users or certificates and cannot see finance.
That is the least role that edits App Review Information. The Admin key of
T4 stays in `testflight` for the build and is never used here.

**What the owner does, once (no secret in chat):**

1. App Store Connect > Users and Access > Integrations > Team Keys > "+".
   Name `KnowFlow review details`, access **App Manager**; if the dialog
   offers app access, choose **KnowFlow** only. Generate.
2. Download the `.p8` once (Apple allows one download), then from a terminal
   in the repository, with the file path in place of `<path>`:
   `gh secret set ASC_REVIEW_KEY_P8 --env reviewer < <path>`
   `gh secret set ASC_REVIEW_KEY_ID --env reviewer` (paste the Key ID shown
   on the key's row), and
   `gh secret set ASC_REVIEW_ISSUER_ID --env reviewer` (paste the Issuer ID
   shown above the key list). Then delete the `.p8` file.
3. Nothing else. The agent dispatches the workflow (`dry_run: true` first),
   reads its log, and dispatches the write.

**What the workflow does** (`workflow_dispatch` only; `main` only, by the
environment's branch policy and by its own `if`; `ubuntu-24.04`; the only
foreign code is the pinned `actions/checkout`; then openssl, curl, jq and
coreutils from the image):

1. Checks that every secret is present, by name. Checks the key is a PEM
   key openssl can read.
2. Reads the notes from this file between the two marker comments; refuses
   them if they are longer than 4000 characters, carry the reviewer's
   address or the password, or carry a dash.
3. Mints a ten-minute token with openssl alone (ES256; the DER signature's
   two integers laid out as the raw 64 bytes), masks it, keeps it in a file
   that curl reads as a header. A local run of the same lines against a
   throwaway key produced a token node's crypto verified.
4. Reads version 1.0 of app 6820418649 and its review detail, and prints
   the status, the version state and each field as `set` or `empty`.
5. **Dry run (the default and the first run after merge): stops here.**
6. Otherwise builds the body with jq (secrets reach jq as arguments, never a
   shell string), sends one PATCH (or one POST if no detail exists) with
   contact name and e-mail, `demoAccountName`, `demoAccountPassword` in its
   own field, `demoAccountRequired: true`, the notes, and `contactPhone`
   from `REVIEW_CONTACT_PHONE` (required by Apple on the creating POST;
   optional on a PATCH). Prints the status and the fields as `set`/`empty`,
   and a warning if the phone is empty.
7. Shreds the key, the token and the notes, even when a step failed.

**Security design, in five lines.**
1. One environment, one runner, no job output, no artifact: nothing crosses.
2. The key is the lowest role that can do the write and can be limited to
   this app; the Admin key never leaves `testflight`.
3. Every secret is masked by GitHub; the token is masked the moment it is
   minted; bodies go to files, never to the log; no `set -x`.
4. The notes are checked against the address and the password before the
   write, so the one free-text field cannot carry either.
5. The workflow cannot run from a pull request or a branch: dispatch only,
   `main` only, and the environment refuses any other ref.

**Run record (2026-10-10).** The key `KnowFlow review details` (App Manager;
the Generate dialog offers no app-level restriction, so none exists) was
made, downloaded once and stored. Dry run 38070928000: every secret
present, token minted, version 1.0 in PREPARE_FOR_SUBMISSION, no review
detail yet, nothing written; the full log holds no address, password or
token (grep 0, 0, 0). Write run 38071753348: refused 409, `contactPhone`
required on creation; nothing written; the same grep 0, 0, 0. Both logs
show statuses and field names only.

**Residual risks, stated.** A run log is public: it shows that a review
detail exists, which fields are set, and the version state. Anyone with
write access to `main` could change the notes in this file before a run;
the owner merges every change. If Apple refuses the App Manager key for
this endpoint (403), the log says so and the fallback is the same workflow
with the Admin key's three secrets copied into `reviewer` by the owner.

## 7. Mismatches and open risks found while drafting

1. **Manifest says App Functionality only; the code also does Analytics.**
   Every `kf-usage` line (`/api/agent`, quiz, summary routes) carries
   `user_id` with token counts, and the owner reads these lines to measure cost
   per question (cost-measurement plan, 2026-09-23). Vercel keeps them for 1
   hour (Hobby) or 1 day (Pro). Apple counts data kept "longer than what is
   necessary to service the transmitted request in real time" as collected.
   **Fixed 2026-10-10 (S7b):** the label ticks Analytics for User ID and
   Product Interaction (§1), and `PrivacyInfo.xcprivacy` now carries
   `NSPrivacyCollectedDataTypePurposeAnalytics` on those two entries;
   `ios-privacy-check.py` expects exactly that.
2. **Server logs are diagnostics and are not in the manifest.** Request and
   error logs in Vercel are kept up to a day. **Fixed 2026-10-10 (S7b):**
   the label declares Other Diagnostic Data (§1) and the manifest carries
   `NSPrivacyCollectedDataTypeOtherDiagnosticData` (linked, App
   Functionality); build 2 ships it.
3. **`STORE_ASSETS.md` §4** listed the privacy types without Name and
   without the purposes. It is corrected in place in this change to point
   here. **`STORE_PATH.md` §3.4** ticked Customer Support. The manifest
   (2026-10-09) already dropped it, and this file follows the manifest.
4. **The required URLs show prices on the web.** `/en/contact` and
   `/en/privacy` (and the Arabic ones) carry the site's Pricing link when a
   reviewer opens them in a browser. Inside the app they do not: with the
   app's user agent `KnowFlowApp/1` no pricing link is served (checked today).
   Support and privacy URLs are mandatory, and a pricing link in a site
   header is common, so the risk is **low**. The Marketing URL is optional,
   and the landing page is a sales page, so it is left **empty**. If App
   Review cites 3.1.3(f) over the support URL, the fix is a header-less
   contact page for the app marker.
5. **No minimum age anywhere.** The terms and the privacy policy say nothing
   about children. The 13+ override (§2) covers the store listing, not the
   policy. A one-paragraph addition to both pages ("KnowFlow is for students
   aged 13 and over"), in both languages, should go with the owner's next
   copy batch. Not a submission blocker by itself.
6. **The consent sheet's training sentence ("neither uses your content to
   train its models"), verified 2026-10-10.** Anthropic: its commercial terms
   (effective 2025-06-17) say "Anthropic may not train models on Customer
   Content from Services". Voyage AI: its terms (updated 2026-05-27) grant
   Voyage a licence to train on customer content **unless the organisation
   opts out** in the dashboard (a payment method must be on file); after the
   opt-out, content "will be immediately deleted by Voyage AI after it is
   processed", and the opt-out cannot be undone from the dashboard. The
   KnowFlow organisation was switched to "Opted Out" on 2026-09-12, read
   back on screen by the owner (register row #90). The Voyage dashboard asks
   for a login that the agent does not perform, so the toggle was not
   re-read on 2026-10-10; because it is one-way, the 2026-09-12 reading
   stands. The sentence stays as written: every byte the sheet governs is
   sent after both the opt-out and the consent. **Not covered by the
   sentence, and still open in row #90:** content sent before 2026-09-12
   stays inside Voyage's grant. The one action that re-proves the claim: sign
   in to dashboard.voyageai.com, Organization > Terms of Service, and read
   "Opted Out".
7. **The reset time is not proven, so the notes no longer name it.**
   `increment_usage` (three migrations, last `20260708_quizzes.sql`) writes
   `current_date`, which is the connection's time zone: Supabase's default is
   UTC and no migration sets `timezone` on the database, a role or the
   function, but the live setting could not be read on 2026-10-10 (next
   finding). The notes say "once a day".
8. **The production Supabase project is not reachable from the owner's
   signed-in Chrome.** On 2026-10-10 `supabase.com/dashboard/project/wnpqdafdkbuvwecksrjj`
   redirected to the organisation list; the KnowFlow organisation shows no
   project, "Free Plan", and a red "Outstanding invoices" banner whose link
   points at that organisation's billing page, while the three other
   organisations hold unrelated projects. Production itself answers (the
   screenshot run signed in at 14:35Z the same day). Either the project sits
   under another Supabase account, or it was moved. The owner should open
   the KnowFlow organisation's billing page and say which account owns the
   project; until then no dashboard read of production is possible.

## 8. EU Digital Services Act trader status: decided

**Decided by the owner on 2026-10-10: KnowFlow remains declared as a trader
and keeps the 27 EU storefronts.** The owner's contact details are shown on
KnowFlow's EU product pages, as Apple's trader rules require. Nothing to
enter per app unless App Store Connect asks for a per-app confirmation at
submission; the account-level declaration from 2026-10-07 covers it.

The facts the decision rested on (read 2026-10-10):

- Apple requires a declaration either way, "even if you don't distribute
  apps in the EU"; "Apple can't determine whether you're a trader."
- Account level, with a per-app override: Business > Agreements >
  Compliance > Digital Services Act; per app under App Information > App
  Store Regulations and Permits.
- A trader's address (or P.O. box), phone and e-mail are published on the
  product page in the 27 EU countries only, where the app is distributed
  there. Apple verifies e-mail and phone by code and the address by document.
- Apps with no declaration were removed from EU storefronts from 2025-02-18.
- KnowFlow sells a paid tier on the web, which is the ordinary case of a
  trader under the DSA.

## 9. Sources (read 2026-10-10)

- Apple, age ratings values and definitions; set an app age rating:
  developer.apple.com/help/app-store-connect (reference/app-information,
  manage-app-information).
- Apple, manage EU DSA trader requirements:
  developer.apple.com/help/app-store-connect/manage-compliance-information.
- Apple, App privacy details: developer.apple.com/app-store/app-privacy-details.
- Apple, generating tokens for API requests (`scope` claim):
  developer.apple.com/documentation/appstoreconnectapi.
- Press on the 2025-02-18 EU removals: TechCrunch, 9to5Mac (2025-02-18).
- Live site: `curl` of each URL in §3, with and without the app's user agent.
- Apple, App Store Connect API: `ageRatingDeclaration` attributes;
  `POST /v1/appStoreReviewDetails`; `GET /v1/appStoreVersions/{id}/appStoreReviewDetail`;
  Apple news 2025-07-24 (the new age rating system) and 2026-07-09 (the
  social media items). Role descriptions: App Store Connect Help, reference,
  account management, role permissions.
- Voyage AI terms of service (voyageai.com/tos, updated 2026-05-27) and docs
  FAQ (docs.voyageai.com/docs/faq); Anthropic commercial terms
  (anthropic.com/legal/commercial-terms, effective 2025-06-17).
