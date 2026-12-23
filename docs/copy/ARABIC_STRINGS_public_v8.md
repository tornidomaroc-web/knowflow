# Arabic copy, public pages v8: the new home page (landing PR 1)

**APPROVED by the owner 2026-12-23** (09:58, "yes", on the rows of the landing study's copy table), with two Arabic changes named the same minute and applied here: the plans headline takes the definite article before the Pro word, and the second sentence of the wrong-answer line is the owner's own (sent as code points; its English is "KnowFlow brings this question back tomorrow."). The lesson terms for cytoplasm and mitochondria stay as proposed. 60 new keys under `landing2.*`, the last two approved later the same day (next paragraph); the Arabic was copied by script, none was typed.

**APPROVED by the owner 2026-12-23** (11:44, "approved"), exactly as drafted: `landing2.demo.summaryText` and `landing2.demo.atpRespiration`. The owner took the disputed ATP figure off the page, so these two demo lines were rewritten without it (`docs/copy-drafts/landing_v2.md` keeps what was proposed). The same decision keeps the wrong-answer line of the quiz as it is.

Where it shows: `tryknowflow.com/ar` and `/en`, on the web only (the middleware sends the app's request to the dashboard). Everything else on the page is an approved string that already had a key: `hero.cta1`, `appPage.button`, `dashboard.upload.camera.*` (the drawn camera screen), `pricing.*` and `dashboard.iap.row*` (the plans). `hero.title` is unchanged: it is also the headline of `/app` and the site's default title.

What the claims rest on, each held by `scripts/verify-landing.mjs`: 10 pages (`MAX_PAGE_PHOTOS`), the file types and 4 MB (`MAX_UPLOAD_BYTES`), five questions (`QUIZ_QUESTION_COUNT`), the return after 1, 3, 7 and 14 days (`MISTAKE_INTERVALS`), the plans' figures (`planFigures`).

English (`src/lib/i18n/locales/en.ts`):

- `landing2.hero.title`: Your lessons answer you.
- `landing2.hero.text`: Add your files. KnowFlow turns each one into a summary, a quiz, and answers that name their source.
- `landing2.hero.free`: No credit card
- `landing2.hero.orWeb`: Or start free in the browser
- `landing2.hero.haveIphone`: On iPhone? Get the app
- `landing2.demo.lesson`: Cellular respiration and fermentation
- `landing2.demo.file`: Cellular respiration.pdf
- `landing2.demo.summary`: Summary
- `landing2.demo.summaryText`: Respiration yields far more energy.
- `landing2.demo.quiz`: Quiz
- `landing2.demo.quizQuestion`: How many ATP does fermentation yield?
- `landing2.demo.quizAnswer`: Two
- `landing2.demo.question`: Why does respiration need oxygen?
- `landing2.demo.answer`: It is the final acceptor of electrons in the respiratory chain.
- `landing2.demo.respiration`: Respiration
- `landing2.demo.fermentation`: Fermentation
- `landing2.demo.oxygen`: Oxygen
- `landing2.demo.oxygenRespiration`: Needed
- `landing2.demo.oxygenFermentation`: Not needed
- `landing2.demo.glucose`: Glucose breakdown
- `landing2.demo.glucoseRespiration`: Complete
- `landing2.demo.glucoseFermentation`: Partial
- `landing2.demo.atp`: ATP per glucose
- `landing2.demo.atpRespiration`: Far more
- `landing2.demo.atpFermentation`: 2
- `landing2.demo.askQuestion`: Where does the Krebs cycle happen?
- `landing2.demo.askAnswer`: In the matrix of the mitochondria. Pyruvate is broken down completely, and carbon dioxide is released.
- `landing2.scan.title`: Scan your pages, then study them
- `landing2.scan.iphone`: On iPhone, photograph up to 10 pages of a book or notebook, and we read the text.
- `landing2.scan.web`: In the browser, add PDF, DOCX, PPTX, XLSX, TXT or MD files, up to 4 MB each.
- `landing2.summary.title`: Clear summaries of every file
- `landing2.summary.text`: The main ideas, in order, to go over fast before an exam.
- `landing2.ask.title`: Every answer cites your files
- `landing2.ask.text`: Ask in Arabic or English. Under each answer you see the file it came from.
- `landing2.ask.voice`: On iPhone you can also ask by voice.
- `landing2.quiz.title`: Quiz yourself on your lessons
- `landing2.quiz.text`: Five questions from each file. Try this one now.
- `landing2.quiz.question`: Where in the cell does glycolysis happen?
- `landing2.quiz.options.0`: In the mitochondria
- `landing2.quiz.options.1`: In the cytoplasm
- `landing2.quiz.options.2`: In the inner membrane of the mitochondria
- `landing2.quiz.options.3`: In the nucleus
- `landing2.quiz.idle`: Pick an answer.
- `landing2.quiz.right`: Correct.
- `landing2.quiz.wrong`: The answer: in the cytoplasm. KnowFlow brings this question back tomorrow.
- `landing2.mistakes.title`: What you miss comes back
- `landing2.mistakes.text`: Each time you get it right, the wait before it returns grows longer.
- `landing2.mistakes.days.0`: Tomorrow
- `landing2.mistakes.days.1`: 3 days
- `landing2.mistakes.days.2`: 7 days
- `landing2.mistakes.days.3`: 14 days
- `landing2.plans.title`: Start free, and go Pro when you need more
- `landing2.plans.note`: On both plans: up to 5 summaries and 5 quizzes a day, with a limit on AI use over any 30 days.
- `landing2.plans.link`: Compare the plans
- `landing2.doors.title`: Start with your next lesson
- `landing2.doors.iphoneTitle`: On iPhone
- `landing2.doors.iphoneText`: Everything, plus page scanning and voice questions.
- `landing2.doors.webTitle`: On Android and computers
- `landing2.doors.webText`: KnowFlow works in the browser. There is no Android app yet.
- `landing2.credit`: Apple, the Apple logo and iPhone are trademarks of Apple Inc., registered in the U.S. and other countries. App Store is a service mark of Apple Inc.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `landing2.hero.title` | دروسك تجيب عن أسئلتك. | (new key) |
| `landing2.hero.text` | أضف ملفاتك، ويحوّل KnowFlow كل ملف إلى ملخص واختبار وإجابات تذكر مصدرها. | (new key) |
| `landing2.hero.free` | بلا بطاقة بنكية | (new key) |
| `landing2.hero.orWeb` | أو ابدأ مجانًا في المتصفح | (new key) |
| `landing2.hero.haveIphone` | لديك iPhone؟ حمّل التطبيق | (new key) |
| `landing2.demo.lesson` | التنفس الخلوي والتخمر | (new key) |
| `landing2.demo.file` | التنفس الخلوي والتخمر.pdf | (new key) |
| `landing2.demo.summary` | ملخص | (new key) |
| `landing2.demo.summaryText` | التنفس يعطي طاقة أكثر بكثير. | (new key) |
| `landing2.demo.quiz` | اختبار | (new key) |
| `landing2.demo.quizQuestion` | كم جزيئة ATP يعطي التخمر؟ | (new key) |
| `landing2.demo.quizAnswer` | جزيئتان | (new key) |
| `landing2.demo.question` | لماذا يحتاج التنفس إلى الأكسجين؟ | (new key) |
| `landing2.demo.answer` | لأنه المستقبِل النهائي للإلكترونات في السلسلة التنفسية. | (new key) |
| `landing2.demo.respiration` | التنفس | (new key) |
| `landing2.demo.fermentation` | التخمر | (new key) |
| `landing2.demo.oxygen` | الأكسجين | (new key) |
| `landing2.demo.oxygenRespiration` | ضروري | (new key) |
| `landing2.demo.oxygenFermentation` | غير ضروري | (new key) |
| `landing2.demo.glucose` | تفكك الغلوكوز | (new key) |
| `landing2.demo.glucoseRespiration` | كلي | (new key) |
| `landing2.demo.glucoseFermentation` | جزئي | (new key) |
| `landing2.demo.atp` | حصيلة ATP | (new key) |
| `landing2.demo.atpRespiration` | أكبر بكثير | (new key) |
| `landing2.demo.atpFermentation` | 2 | (new key) |
| `landing2.demo.askQuestion` | أين تحدث دورة كريبس؟ | (new key) |
| `landing2.demo.askAnswer` | تحدث داخل الميتوكوندريا. يتفكك فيها حمض البيروفيك كليًا، فيتحرر ثنائي أكسيد الكربون. | (new key) |
| `landing2.scan.title` | صوّر صفحاتك وذاكر منها | (new key) |
| `landing2.scan.iphone` | على iPhone، صوّر حتى 10 صفحات من الكتاب أو الدفتر، ونقرأ نصّها. | (new key) |
| `landing2.scan.web` | في المتصفح، أضف ملفات PDF أو DOCX أو PPTX أو XLSX أو TXT أو MD، حتى 4 MB للملف. | (new key) |
| `landing2.summary.title` | ملخص واضح لكل ملف | (new key) |
| `landing2.summary.text` | الأفكار الأساسية مرتبة، لتراجعها بسرعة قبل الامتحان. | (new key) |
| `landing2.ask.title` | اسأل، والإجابة من ملفاتك | (new key) |
| `landing2.ask.text` | اكتب سؤالك بالعربية أو الإنجليزية، وترى تحت كل إجابة الملف الذي جاءت منه. | (new key) |
| `landing2.ask.voice` | وعلى iPhone يمكنك أن تسأل بصوتك. | (new key) |
| `landing2.quiz.title` | اختبر نفسك في دروسك | (new key) |
| `landing2.quiz.text` | خمسة أسئلة من كل ملف. جرّب هذا السؤال الآن. | (new key) |
| `landing2.quiz.question` | أين يحدث التحلل السكري في الخلية؟ | (new key) |
| `landing2.quiz.options.0` | في الميتوكوندريا | (new key) |
| `landing2.quiz.options.1` | في السيتوبلازم | (new key) |
| `landing2.quiz.options.2` | في الغشاء الداخلي للميتوكوندريا | (new key) |
| `landing2.quiz.options.3` | في نواة الخلية | (new key) |
| `landing2.quiz.idle` | اختر إجابة. | (new key) |
| `landing2.quiz.right` | إجابة صحيحة. | (new key) |
| `landing2.quiz.wrong` | الإجابة الصحيحة: في السيتوبلازم. يعيد KnowFlow هذا السؤال إليك غدًا. | (new key) |
| `landing2.mistakes.title` | ما تخطئ فيه يعود إليك | (new key) |
| `landing2.mistakes.text` | كلما أجبت عن السؤال إجابة صحيحة، طالت المدة قبل عودته. | (new key) |
| `landing2.mistakes.days.0` | غدًا | (new key) |
| `landing2.mistakes.days.1` | 3 أيام | (new key) |
| `landing2.mistakes.days.2` | 7 أيام | (new key) |
| `landing2.mistakes.days.3` | 14 يومًا | (new key) |
| `landing2.plans.title` | ابدأ مجانًا، وانتقل إلى الاحترافي حين تحتاج إلى أكثر | (new key) |
| `landing2.plans.note` | في الخطتين: حتى 5 ملخصات و5 اختبارات يوميًا، مع حد لاستخدام الذكاء الاصطناعي خلال أي 30 يومًا. | (new key) |
| `landing2.plans.link` | قارن الخطتين | (new key) |
| `landing2.doors.title` | ابدأ بدرسك القادم | (new key) |
| `landing2.doors.iphoneTitle` | على iPhone | (new key) |
| `landing2.doors.iphoneText` | كل شيء، مع تصوير الصفحات والسؤال بالصوت. | (new key) |
| `landing2.doors.webTitle` | على أندرويد والكمبيوتر | (new key) |
| `landing2.doors.webText` | KnowFlow يعمل في المتصفح. لا يوجد تطبيق أندرويد حتى الآن. | (new key) |
| `landing2.credit` | Apple وشعار Apple وiPhone علامات تجارية لشركة Apple Inc.، مسجلة في الولايات المتحدة ودول أخرى. App Store علامة خدمة لشركة Apple Inc. | (new key) |
