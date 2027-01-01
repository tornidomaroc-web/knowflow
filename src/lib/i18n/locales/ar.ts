import { en } from './en';

export type Translation = typeof en;

export const ar: Translation = {
  nav: {
    home: "KnowFlow",
    howItWorks: "كيف يعمل",
    pricing: "الأسعار",
    // #107, the owner's wording. `docs` was deleted, not renamed: it read
    // "المستندات" while pointing at /about, naming a page that does not exist.
    about: "عن KnowFlow",
    // The verb phrase already inside `auth.hasAccount`, not a fresh translation.
    signIn: "سجّل الدخول",
    getStarted: "ابدأ مجانًا",
    // Step Wording-1, approved by the owner (docs/copy/ARABIC_STRINGS_app_v1.md).
    createAccount: "أنشئ حسابًا",
    // Screen-reader only: the hamburger's name (#48). Never rendered as text.
    menu: "القائمة",
    appearance: "المظهر",
    themeDark: "داكن",
    themeLight: "فاتح"
  },
  landing: {
    howEyebrow: "كيف يعمل",
    featuresEyebrow: "ماذا ستجد",
    featuresTitle: "كل شيء من ملفاتك أنت.",
    featuresDesc: "لا بحث في الإنترنت ولا تخمين. كل إجابة وكل ملخص وكل اختبار يأتي من ملفاتك.",
    features: [
      { title: "ملخص تقرؤه في الاستراحة", desc: "ملخص واضح لكل ملف، بلغتك." },
      { title: "اختبارات تراجعك", desc: "خمسة أسئلة من الملف، تُصحَّح في الحال." },
      { title: "إجابات مع مصدرها", desc: "اسأل ما تشاء. كل إجابة تذكر الملف الذي جاءت منه." },
      { title: "سلسلة تبقيك مستمرًا", desc: "ذاكر قليلًا كل يوم، وحافظ على شعلتك." },
    ],
    bilingualEyebrow: "العربية أولًا",
    bilingualTitle: "العربية أولًا. والإنجليزية أيضًا.",
    bilingualDesc: "اسأل باللغة التي تفكر بها. ارفع ملاحظاتك بالعربية أو الإنجليزية، وتأتيك الإجابة بلغتك.",
    sampleArQ: "ما هي مرونة الطلب؟",
    sampleArA: "مرونة الطلب تقيس كيف تتغير الكمية المطلوبة عند تغير السعر.",
    sampleEnQ: "What is price elasticity?",
    sampleEnA: "It measures how much quantity demanded changes when the price changes.",
    kitSummary: "الملخص جاهز",
    kitQuiz: "الاختبار جاهز",
  },
  hero: {
    badge: "مصمم للطلاب · بالعربية والإنجليزية",
    title: "ملاحظاتك. أي سؤال. في ثوانٍ.",
    hook: "فكرة صعبة قبل الامتحان بليلة؟",
    // #108. Still generateMetadata's `description` ([locale]/layout.tsx:27),
    // so the key stays although the hero no longer prints it.
    subtitle: "ارفع ملاحظاتك ومحاضراتك وملفات PDF. ثم اسأل، وتأتيك إجابة واضحة بالعربية أو الإنجليزية. لا بحث ولا تقليب صفحات.",
    cta1: "ابدأ مجانًا",
    cta2: "شاهد كيف يعمل",
    disclaimer: "بلا بطاقة بنكية · ابدأ مجانًا"
  },
  /*
    #108, THE ANSWER CARD. NONE OF THIS IS INVENTED. The owner supplied the
    question he actually asked, the answer the product actually gave, and the
    two files it actually read. Do not "improve" the wording: it would stop
    being true. File-level provenance on his ruling — the chips name the file,
    never the page; register #16 stays out of this pass.
    Public v7 (2026-12-15, owner-approved): the currency is gone from the
    body, so the card fits a student in Saudi Arabia, the Gulf or Morocco
    alike. The numbers and the reasoning are unchanged; the English never
    named a currency.
  */
  answer: {
    question: "كم كمّية التعادل في التمرين الثاني؟",
    body: "40 وحدة. نقسم التكاليف الثابتة (600) على هامش المساهمة (15 للوحدة). عند هذا العدد لا ربح ولا خسارة.",
    files: ["مبادئ الاقتصاد الجزئي.pdf", "تمارين محلولة - الفصل 3.pdf"]
  },
  howItWorks: {
    title: "كيف يعمل",
    steps: [
      { step: "الخطوة 1", title: "ارفع موادك", desc: "أضف مادة، ثم ارفع ملفاتها: PDF أو شرائح أو ملاحظات." },
      { step: "الخطوة 2", title: "اسأل بالعربية أو الإنجليزية", desc: "اكتب سؤالك كما تقوله لصديقك. لا حاجة إلى كلمات مفتاحية." },
      { step: "الخطوة 3", title: "احصل على إجابة واضحة", desc: "يقرأ KnowFlow ملفات المادة ويجيبك منها في ثوانٍ." }
    ]
  },
  cta: {
    title: "جاهز لمذاكرة أذكى؟",
    button: "ابدأ مجانًا",
    note: "باقة مجانية · بلا بطاقة بنكية"
  },
  // `/app`, the Meta campaign's destination (public v6, PROPOSED, awaiting the
  // owner's review). The title and the line under it are hero.title and
  // howItWorks.steps[2].desc; only these six are new.
  appPage: {
    eyebrow: "KnowFlow على iPhone",
    button: "حمّله من App Store",
    webTitle: "لا تستخدم iPhone؟",
    webDesc: "KnowFlow يعمل في المتصفح أيضًا، على أندرويد وعلى الكمبيوتر.",
    webCta: "افتحه في المتصفح",
    credit: "iPhone علامة تجارية وApp Store علامة خدمة لشركة Apple Inc."
  },
  landing2: {
    meta: {
      title: "KnowFlow · ملخصات واختبارات وإجابات من دروسك",
      imageAlt: "صفحة درس عن التنفس الخلوي، وبجانبها ملخصها وسؤال اختبار وإجابة تذكر الملف الذي جاءت منه."
    },
    hero: {
      title: "دروسك تجيب عن أسئلتك.",
      text: "أضف ملفاتك، ويحوّل KnowFlow كل ملف إلى ملخص واختبار وإجابات تذكر مصدرها.",
      free: "بلا بطاقة بنكية",
      orWeb: "أو ابدأ مجانًا في المتصفح",
      haveIphone: "لديك iPhone؟ حمّل التطبيق"
    },
    demo: {
      lesson: "التنفس الخلوي والتخمر",
      file: "التنفس الخلوي والتخمر.pdf",
      summary: "ملخص",
      summaryText: "التنفس يعطي طاقة أكثر بكثير.",
      quiz: "اختبار",
      quizQuestion: "كم جزيئة ATP يعطي التخمر؟",
      quizAnswer: "جزيئتان",
      question: "لماذا يحتاج التنفس إلى الأكسجين؟",
      answer: "لأنه المستقبِل النهائي للإلكترونات في السلسلة التنفسية.",
      respiration: "التنفس",
      fermentation: "التخمر",
      oxygen: "الأكسجين",
      oxygenRespiration: "ضروري",
      oxygenFermentation: "غير ضروري",
      glucose: "تفكك الغلوكوز",
      glucoseRespiration: "كلي",
      glucoseFermentation: "جزئي",
      atp: "حصيلة ATP",
      atpRespiration: "أكبر بكثير",
      atpFermentation: "2",
      askQuestion: "أين تحدث دورة كريبس؟",
      askAnswer: "تحدث داخل الميتوكوندريا. يتفكك فيها حمض البيروفيك كليًا، فيتحرر ثنائي أكسيد الكربون."
    },
    scan: {
      title: "صوّر صفحاتك وذاكر منها",
      iphone: "على iPhone، صوّر حتى 10 صفحات من الكتاب أو الدفتر، ونقرأ نصّها.",
      web: "في المتصفح، أضف ملفات PDF أو DOCX أو PPTX أو XLSX أو TXT أو MD، حتى 4 MB للملف."
    },
    summary: {
      title: "ملخص واضح لكل ملف",
      text: "الأفكار الأساسية مرتبة، لتراجعها بسرعة قبل الامتحان."
    },
    ask: {
      title: "اسأل، والإجابة من ملفاتك",
      text: "اكتب سؤالك بالعربية أو الإنجليزية، وترى تحت كل إجابة الملف الذي جاءت منه.",
      voice: "وعلى iPhone يمكنك أن تسأل بصوتك."
    },
    quiz: {
      title: "اختبر نفسك في دروسك",
      text: "خمسة أسئلة من كل ملف. جرّب هذا السؤال الآن.",
      question: "أين يحدث التحلل السكري في الخلية؟",
      options: [
        "في الميتوكوندريا",
        "في السيتوبلازم",
        "في الغشاء الداخلي للميتوكوندريا",
        "في نواة الخلية"
      ],
      idle: "اختر إجابة.",
      right: "إجابة صحيحة.",
      wrong: "الإجابة الصحيحة: في السيتوبلازم. يعيد KnowFlow هذا السؤال إليك غدًا."
    },
    mistakes: {
      title: "ما تخطئ فيه يعود إليك",
      text: "كلما أجبت عن السؤال إجابة صحيحة، طالت المدة قبل عودته.",
      days: [
        "غدًا",
        "3 أيام",
        "7 أيام",
        "14 يومًا"
      ]
    },
    plans: {
      title: "ابدأ مجانًا، وانتقل إلى الاحترافي حين تحتاج إلى أكثر",
      note: "في الخطتين حدّ لاستخدام الذكاء الاصطناعي خلال أي 30 يومًا.",
      link: "قارن الخطتين"
    },
    doors: {
      title: "ابدأ بدرسك القادم",
      iphoneTitle: "على iPhone",
      iphoneText: "كل شيء، مع تصوير الصفحات والسؤال بالصوت.",
      webTitle: "على أندرويد والكمبيوتر",
      webText: "KnowFlow يعمل في المتصفح. لا يوجد تطبيق أندرويد حتى الآن."
    },
    credit: "Apple وشعار Apple وiPhone علامات تجارية لشركة Apple Inc.، مسجلة في الولايات المتحدة ودول أخرى. App Store علامة خدمة لشركة Apple Inc."
  },
  // The minimum age, one line on /terms and one on /privacy: approved by the owner
  // 2026-12-24 (docs/copy/ARABIC_STRINGS_public_v9.md), held byte for byte by
  // scripts/verify-minimum-age.mjs.
  legal: {
    minimumAge: "KnowFlow مخصص للطلاب الذين أتموا 13 سنة فأكثر. إن كان عمرك أقل من 18 سنة، فاستخدمه بإذن وليّ أمرك."
  },
  footer: {
    privacy: "الخصوصية",
    terms: "الشروط",
    refund: "الاسترداد",
    support: "الدعم",
    github: "GitHub",
    copyright: "KnowFlow. جميع الحقوق محفوظة."
  },
  // Big item 8: /pricing in design "C". title, rowSummaries, rowQuizzes, note, both
  // periods, pro.processing and checkout.misconfigured: approved by the owner 2026-12-11
  // (docs/copy/ARABIC_STRINGS_public_v5.md).
  pricing: {
    title: "خطتان بحدود واضحة.",
    rowSummaries: "الملخصات يوميًا",
    rowQuizzes: "الاختبارات يوميًا",
    note: "في الخطتين: ملفات حتى {limit}، بالعربية أو الإنجليزية، مع حد لاستخدام الذكاء الاصطناعي خلال أي 30 يومًا.",
    free: {
      name: "مجاني",
      price: "$0",
      period: "شهريًا",
      button: "ابدأ مجاناً"
    },
    pro: {
      name: "احترافي",
      price: "$9.99",
      period: "شهريًا",
      button: "الترقية للاحترافي",
      processing: "جارٍ بدء الدفع..."
    },
    checkout: {
      unavailable: "تعذّر الوصول إلى مزوّد الدفع. يرجى المحاولة مرة أخرى بعد قليل.",
      misconfigured: "تعذّر بدء الدفع. حاول لاحقًا، وإن تكرر ذلك فراسلنا مع الرقم المرجعي أدناه.",
      failed: "حدث خطأ أثناء بدء عملية الدفع. يرجى المحاولة مرة أخرى.",
      reference: "الرقم المرجعي:"
    }
  },
  auth: {
    loginLabel: "تسجيل الدخول",
    signupLabel: "حساب جديد",
    loginTitle: "مرحبًا بك",
    loginSubtitle: "ادخل إلى حسابك",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    confirmPassword: "تأكيد كلمة المرور",
    showPassword: "إظهار كلمة المرور",
    passwordMismatch: "كلمتا المرور غير متطابقتين.",
    loginButton: "تسجيل الدخول",
    googleLogin: "سجل الدخول باستخدام Google",
    googleSignup: "المتابعة باستخدام Google",
    googleFailed: "لم نستطع فتح الدخول عبر Google. جرّب مرة أخرى.",
    appleLogin: "سجل الدخول باستخدام Apple",
    appleSignup: "المتابعة باستخدام Apple",
    // Sign in with Apple in the app (item 4f): APPROVED 2026-11-20, docs/copy/ARABIC_STRINGS_app_v14.md.
    appleUnfinished: "لم يكتمل تسجيل الدخول باستخدام Apple. حاول مجددًا.",
    orDivider: "أو",
    loggingIn: "نُدخلك إلى حسابك…",
    signupTitle: "أنشئ حسابك",
    signupSubtitle: "انضم إلى KnowFlow اليوم",
    hasAccount: "لديك حساب؟ ادخل إليه",
    name: "الاسم الكامل",
    createBtn: "أنشئ حسابي",
    creating: "ننشئ حسابك…",
    // Above Turnstile's box, on the rare sign-up that needs a tick (components/auth/HumanCheck.tsx).
    checkBox: "ضع علامة في المربع للمتابعة.",
    checkInboxTitle: "تفقد بريدك الإلكتروني",
    checkInboxBody: "أرسلنا رابط تأكيد إلى بريدك الإلكتروني. افتحه لتفعيل حسابك.",
    checkInboxApp: "بعد التأكيد، عد إلى التطبيق وادخل.",
    signupRepeatPassword: "سجّلت من قبل؟ كلمة مرورك القديمة لا تتغير.",
    signupRepeatPasswordLink: "نسيتها؟ اختر كلمة مرور جديدة",
    emailHint: "هل تقصد {domain}؟",
    noticeSigninRequired: "لم يعمل هذا الرابط. سجّل الدخول من الأسفل.",
    noticeLinkExpired: "هذا الرابط لم يعد يعمل. سجّل الدخول، أو أنشئ حسابًا من جديد.",
    noticeRecoveryExpired: "انتهى الرابط. اطلب رابطًا جديدًا.",
    forgotLink: "نسيت كلمة المرور؟",
    // مسودة من الوكيل، تنتظر دفعة نسخ المالك.
    googleAccountHint: "سجّلت بحساب Google؟ استعمل «{forgot}» مرة واحدة لتعيّن كلمة مرور للحساب نفسه، ثم سجّل الدخول هنا.",
    forgotTitle: "استعادة كلمة المرور",
    forgotSubtitle: "اكتب بريدك الإلكتروني، ونرسل لك رابطًا تختار به كلمة مرور جديدة.",
    forgotSubmit: "أرسل الرابط",
    forgotSending: "نرسل الرابط…",
    forgotSent: "إن كان لهذا البريد حساب، فالرابط في طريقه إليك. تفقد بريدك.",
    forgotAnyDevice: "يمكنك فتح الرابط على أي جهاز.",
    forgotRateLimited: "أرسلنا رابطًا للتو. انتظر دقيقة قبل أن تطلب رابطًا آخر.",
    resetTitle: "تعيين كلمة مرور جديدة",
    resetSubtitle: "اختر كلمة مرور جديدة لحسابك.",
    resetSubmit: "حفظ كلمة المرور",
    resetSaving: "نحفظ كلمة المرور…",
    resetNoSession: "افتح هذه الصفحة من الرابط في بريدك. أو اطلب رابطًا جديدًا.",
    resetCancel: "إلغاء وتسجيل الخروج",
    backToLogin: "ارجع إلى تسجيل الدخول",
    errors: {
      invalidCredentials: "البريد أو كلمة المرور غير صحيحة.",
      emailNotConfirmed: "لم يؤكَّد هذا البريد بعد. سجّل من جديد.",
      weakPassword: "كلمة المرور ضعيفة. اختر كلمة أطول.",
      samePassword: "هذه كلمة مرورك الحالية. اختر غيرها.",
      invalidEmail: "هذا البريد غير صالح. تحقق منه.",
      accountExists: "لهذا البريد حساب.",
      emailRateLimit: "تعذّر إرسال الرسالة. حاول بعد دقائق.",
      requestRateLimit: "محاولات كثيرة. حاول بعد دقائق.",
      check: "لم يكتمل فحص الأمان. حاول مرة أخرى.",
      checkBlocked: "تعذّر تحميل فحص الأمان. جرّب شبكة أخرى.",
      network: "تعذّر الاتصال. تحقق من الإنترنت.",
      generic: "حدث خطأ. حاول مرة أخرى."
    }
  },
  about: {
    title: "المذاكرة يجب أن تكون أسهل.",
    subtitle: "يحوّل KnowFlow ملاحظاتك وشرائحك وملفات PDF إلى إجابات واضحة من ملفاتك أنت، بالعربية والإنجليزية.",
    missionLabel: "مهمتنا",
    mission: "نبني مساعد مذاكرة يتقن العربية، ليتعلم الطالب من ملفاته هو، باللغة التي يفكر بها.",
    giants: "مبني على أكتاف العمالقة",
    tools: [
      { title: "MarkItDown من Microsoft", desc: "يحوّل ملفاتك إلى نص نظيف" },
      { title: "Voyage AI", desc: "يفهم معنى ملاحظاتك" },
      { title: "Claude من Anthropic", desc: "يجيب على أسئلتك بوضوح" },
      { title: "Supabase", desc: "يحفظ ملفاتك لك وحدك" }
    ],
    ctaTitle: "جاهز لمذاكرة أذكى؟",
    cta: "ابدأ مجانًا"
  },
  contact: {
    title: "كيف يمكننا مساعدتك؟",
    intro: "راسلنا على هذا العنوان. يقرأ رسالتك شخص حقيقي.",
    emailButton: "افتح تطبيق البريد",
    copyButton: "انسخ العنوان",
    copied: "نُسخ العنوان. ألصقه في أي تطبيق بريد.",
    copyFailed: "لا يسمح هذا الجهاز بالنسخ. حدّد العنوان في الأعلى وانسخه بنفسك.",
    noMailApp: "إن لم يُفتح شيء بعد الضغط على الزر، فانسخ العنوان وراسلنا من Gmail أو من أي تطبيق بريد.",
    tip: "اكتب لنا ماذا كنت تفعل وماذا رأيت. واذكر بريد حسابك في KnowFlow لنجده بسرعة."
  },
  dashboard: {
    nav: {
      dashboard: "الرئيسية",
      knowledge: "المواد",
      agent: "اسأل",
      settings: "الإعدادات",
      signOut: "تسجيل الخروج"
    },
    passwordReplaced: {
      title: "أوقفنا كلمة المرور القديمة",
      body: "لم يؤكَّد هذا البريد من قبل. ملفاتك كما هي.",
      action: "اختر كلمة مرور",
      dismiss: "حسنًا"
    },
    home: {
      welcome: "أهلًا بك.",
      welcomeLine: "من أين نبدأ اليوم؟",
      streakLit: "رائع، حافظ على الشعلة.",
      streakUnlit: "سؤال واحد اليوم يشعل سلسلتك.",
      knowledgeBases: "المواد",
      knowledgeBasesDesc: "موادك الحالية",
      documents: "الملفات",
      documentsDesc: "ملفات جاهزة للأسئلة",
      conversations: "المحادثات",
      conversationsDesc: "أسئلة طرحتها",
      newKbTitle: "مادة جديدة",
      newKbDesc: "أضف مادة وارفع ملفاتها",
      newSubject: "مادة جديدة",
      talkAgentTitle: "اسأل ملفاتك",
      talkAgentDesc: "عندك سؤال؟ ملفاتك عندها الجواب.",
      streakLabel: "سلسلتك",
      // The six CLDR plural categories for يوم. Selected by `Intl.PluralRules('ar')`,
      // never by a suffix rule: `many` (11..99) takes the SINGULAR ACCUSATIVE يومًا,
      // not the plural, and `other` (100, 101, 102, 200...) takes the bare singular
      // يوم. Rendering "1 أيام" — the defect this replaces — was found on preview
      // `3af9dd5`.
      streakUnit: {
        zero: "أيام", // 0 أيام
        one: "يوم", // 1 يوم
        two: "يومان", // 2 يومان
        few: "أيام", // 3..10 أيام
        many: "يومًا", // 11..99 يومًا
        other: "يوم", // 100 يوم
      },
      streakZoneHint: "بتوقيتك المحلّي",
      recentActivity: "آخر ما فعلته",
      noActivity: "لا شيء هنا بعد. اطرح أول سؤال.",
      platformWeb: "المتصفح",
      conversation: "محادثة",
      showLess: "عرض أقل",
      viewAll: "عرض الكل",
      unknownKb: "مادة غير معروفة",
      // ── #85 student home. 23 keys, added to BOTH files in one pass from a
      //    single declaration so they cannot drift. `tsc` proves KEY parity only,
      //    so the STRINGS were counted by hand: 23 here, 23 in the other file.
      //    NO KEY HERE IS A COUNTED NOUN. That is deliberate: every quota renders
      //    as a large numeral with a caption beside it, so nothing has to agree
      //    with a number, and no Arabic plural category is involved.
      planTitle: "رصيدك اليوم",
      planFree: "مجاني",
      planPro: "الاحترافي",
      questionsLeft: "أسئلة باقية",
      uploadsLeft: "رفعات باقية",
      ofWord: "من",
      subjectsUsed: "مواد مستخدمة",
      allSubjects: "كل المواد",
      materialsWord: "ملخّص",
      noSubjects: "لا مواد بعد",
      noSubjectsDesc: "ستظهر موادك هنا حين تضيفها.",
      startTitle: "ثلاث خطوات وتصلك أول إجابة",
      step1Title: "أنشئ مادة",
      step1Desc: "مادة لكل مقرر.",
      step2Title: "ارفع ملفاتك",
      step2Desc: "PDF أو شرائح أو ملاحظات. كلّها تنفع.",
      step3Title: "اسأل ما تريد",
      step3Desc: "الجواب من ملفاتك أنت.",
      // The sample file (audit cause 9), approved by the owner 2026-11-11
      // (docs/copy/ARABIC_STRINGS_app_v10.md): the button under the three
      // steps at zero material, its line, and the names it creates.
      sampleButton: "جرّب بملف جاهز",
      sampleDesc: "ملف قصير عن الخلية وسؤال جاهز. يمكنك حذفه متى شئت.",
      sampleAdding: "نضيف الملف…",
      sampleSubjectName: "مثال",
      sampleFileName: "الخلية",
      sampleExists: "لديك ملف المثال من قبل. افتحه من موادك.",
      sampleFailed: "تعذّرت إضافة الملف. حاول مرة أخرى.",
      whatTitle: "ماذا يفعل KnowFlow لأجلك",
      whatLine1: "يقرأ ملفاتك ويرتّبها لتسأل عنها.",
      whatLine2: "يلخّصها لك ويصنع منها اختبارات.",
      whatLine3: "يجيبك من ملفاتك، لا من الإنترنت.",
      upgradeCta: "الترقية",
    },
    subjects: {
      subtitle: "مادة لكل مقرر. كل بطاقة تريك إلى أين وصلت.",
      summarised: "مُلخّصة",
      quizzed: "لها اختبار",
      processing: "قيد التحضير",
      noMaterials: "لا ملفات بعد. ارفع شرائح المقرر أو ملاحظاتك لنبدأ.",
      lastAsked: "آخر سؤال",
      lastAdded: "آخر إضافة",
      created: "أُنشئت",
      addMaterial: "أضف ملفًا",
      // Design "C", PR 3: in place of the ring's dash (#129 (b)); approved by the
      // owner in the review of #303 (docs/copy/ARABIC_STRINGS_app_v5.md).
      nothingToSummarise: "لا يمكن تلخيص شيء هنا: الملفات لم تنجح أو بلا نص.",
    },
    subjectDetail: {
      askAbout: "اسأل عن هذه المادة",
      stillProcessing: "قيد التحضير",
      statusReady: "جاهز",
      statusProcessing: "قيد التحضير",
      statusError: "لم ينجح",
      statusNoText: "بلا نص",
      noTextLine: "لا نص في هذا الملف. ارفع نسخة فيها نص.",
      // Option C, approved by the owner 2026-11-03 (docs/copy/ARABIC_STRINGS_app_v4.md).
      someNoTextLine: "صفحات بلا نص: {n} من {total}.",
      noTextFix: "لاستخراج النص بهاتفك: صوّر الصفحة وانسخ نصها بأداة Google\u00a0Lens، ثم الصقه في مستند Google\u00a0Docs واحفظه بصيغة وورد، وارفع ذلك الملف.",
      // Approved by the owner 2026-12-28 14:27 (docs/copy/ARABIC_STRINGS_app_v27.md): the card of a material read from photos.
      photographedLine: "قُرئ من صورك. تأكد من الأرقام والمعادلات.",
      checklist: "عدة المذاكرة",
      summaryDone: "الملخص جاهز",
      summaryTodo: "بلا ملخص بعد",
      quizDone: "الاختبار جاهز",
      quizTodo: "بلا اختبار بعد",
      added: "أُضيف",
      // Step Redesign-3, agent drafts (docs/copy-drafts/redesign_v2.md).
      fileTypes: { pdf: "مستند", docx: "وورد", pptx: "عرض", xlsx: "جدول", txt: "نص", md: "نص" },
    },
    suggestions: {
      heading: "جرّب أن تسأل",
      mainIdeas: "ما أهم الأفكار في «{material}»؟",
      hardest: "بسّط لي أصعب فكرة في {subject}.",
      example: "أعطني مثالًا يختبر فهمي لـ«{material}».",
      overview: "لخّص لي {subject} في بضعة أسطر.",
    },
    continueCard: {
      title: "أكمل من حيث توقفت",
      body: "آخر محادثة لك كانت في {subject}.",
      cta: "تابع",
    },
    newKb: {
      title: "مادة جديدة",
      name: "اسم المادة",
      description: "وصف قصير (اختياري)",
      language: "اللغة",
      languageAr: "العربية",
      languageEn: "الإنجليزية",
      languageBoth: "العربية والإنجليزية",
      create: "أنشئ المادة",
      creating: "ننشئ مادتك…",
      errorAuth: "سجّل الدخول أولًا.",
      errorLimitFree: "وصلت إلى حد المواد في الباقة المجانية: {limit}.",
      errorLimitUpgrade: "انتقل إلى الباقة الاحترافية لتضيف المزيد.",
      errorLimitPro: "وصلت إلى حد المواد في باقتك: {limit}.",
      // Step Wording-1, approved by the owner (docs/copy/ARABIC_STRINGS_app_v1.md).
      errorLimitApp: "وصلت إلى الحد الأقصى لعدد المواد في حسابك: {limit}."
    },
    kbDetail: {
      documents: "الملفات",
      noDocuments: "لا ملفات هنا بعد. ارفع أول ملف من الأعلى.",
      deleteMaterial: {
        openButton: "حذف",
        warning: "هل تحذف هذا الملف نهائيًا؟ سيختفي الملف وملخّصه واختباراته. لن تستعمله صفحة اسأل بعد الآن، ولا يمكن استرجاع أي شيء.",
        answersKept: "الإجابات التي حصلت عليها من قبل تبقى في محادثاتك، حتى ما اقتبسته من هذا الملف.",
        confirmButton: "احذف نهائيًا",
        cancelButton: "إلغاء",
        deleting: "نحذفه الآن…",
        errorNotFound: "هذا الملف لم يعد موجودًا.",
        errorFailed: "لم يكتمل الحذف. جرّب مرة أخرى.",
        errorContact: "لا نستطيع حذف هذا الملف من هنا. راسلنا على {email} وسنحذفه لك."
      },
      renameMaterial: {
        openButton: "غيّر الاسم",
        label: "الاسم الجديد",
        hint: "يبقى نوع الملف كما هو.",
        saveButton: "احفظ الاسم",
        cancelButton: "إلغاء",
        saving: "نحفظ الاسم…",
        errorInvalid: "اكتب اسمًا فيه حرف واحد على الأقل، بلا / أو \\، وبحد أقصى 200 حرف.",
        errorNotFound: "هذا الملف لم يعد موجودًا.",
        errorConflict: "تغيّر هذا الملف وأنت تعيد تسميته. حدّث الصفحة وجرّب مرة أخرى.",
        errorContact: "لا نستطيع تغيير اسم هذا الملف من هنا. راسلنا على {email} وسنغيّره لك.",
        errorFailed: "لم يتغير الاسم، وبقي كل شيء كما هو. جرّب مرة أخرى."
      }
    },
    summary: {
      heading: "الملخّص",
      generate: "لخّص هذا الملف",
      generating: "نلخّص ملفك…",
      partialNotice: "هذا الملخّص يغطي الجزء الأول فقط من هذا الملف الطويل.",
      errors: {
        session: "انتهت جلستك. حدّث الصفحة وسجّل الدخول من جديد.",
        notFound: "لم نجد هذا الملف.",
        processing: "ما زلنا نجهّز هذا الملف. انتظر حتى يصبح جاهزًا ثم جرّب مرة أخرى.",
        notEnoughText: "في هذا الملف نص قليل جدًا، فلا يمكن تلخيصه.",
        limit: "استعملت كل ملخصات اليوم.",
        temporary: "لم نستطع كتابة الملخّص الآن. جرّب بعد قليل.",
        notCounted: "لم نستطع كتابة الملخّص هذه المرة، ولم تُحسب هذه المحاولة من ملخّصات اليوم. جرّب مرة أخرى الآن.",
        connection: "انقطع الاتصال. تأكد من الإنترنت وجرّب مرة أخرى."
      }
    },
    quiz: {
      heading: "الاختبار",
      start: "اختبرني في هذا الملف",
      starting: "نجهّز اختبارك…",
      partialNotice: "هذا الاختبار يغطي الجزء الأول فقط من هذا الملف الطويل.",
      submit: "صحّح إجاباتي",
      submitting: "نصحّح إجاباتك…",
      retake: "حاول مجددًا",
      score: "نتيجتك",
      correctAnswer: "الإجابة الصحيحة",
      noAnswer: "تركت هذا السؤال بلا إجابة.",
      errors: {
        session: "انتهت جلستك. حدّث الصفحة وسجّل الدخول من جديد.",
        notFound: "لم نجد هذا الملف.",
        processing: "ما زلنا نجهّز هذا الملف. انتظر حتى يصبح جاهزًا ثم جرّب مرة أخرى.",
        notEnoughText: "في هذا الملف نص قليل جدًا، فلا يمكن صنع اختبار منه.",
        limit: "استعملت كل اختبارات اليوم.",
        badRequest: "حدث خطأ في هذا الطلب. حدّث الصفحة وجرّب مرة أخرى.",
        incomplete: "هذا الاختبار ناقص، فلا يمكن تصحيحه.",
        temporary: "لم نستطع فعل ذلك الآن. جرّب بعد قليل.",
        declined: "لم نستطع صنع اختبار من هذا الملف.",
        connection: "انقطع الاتصال. تأكد من الإنترنت وجرّب مرة أخرى."
      }
    },
    mistakes: {
      title: "مراجعة اليوم",
      description: "أخطاؤك السابقة تعود إليك اليوم.",
      unit: {
        zero: "أسئلة",
        one: "سؤال",
        two: "سؤالان",
        few: "أسئلة",
        many: "سؤالًا",
        other: "سؤال",
      },
      empty: "لا أسئلة للمراجعة اليوم.",
    },
    practice: {
      name: "اختبار تجريبي",
      entry: "أسئلة من ملفاتك.",
      choose: "اختر الملفات",
      fileCount: "الأسئلة: {n}",
      thin: "نص قليل لا يكفي للأسئلة.",
      length: "عدد الأسئلة",
      uses: "يُحسب من اختبارات اليوم: {n}.",
      start: "ابدأ",
      progress: "أجبت عن {n} من {total}",
      blank: "بلا إجابة: {n}.",
      gone: "حُذفت أسئلة الملف المحذوف.",
      byFile: "حسب الملف",
      comeBack: "الأسئلة التي أخطأت فيها تعود إليك غدًا.",
      another: "اختبار آخر"
    },
    subjectSettings: {
      open: "إعدادات المادة",
      title: "إعدادات المادة",
      nameLabel: "اسم المادة",
      nameHint: "حتى 60 حرفًا.",
      nameEmpty: "اكتب اسمًا للمادة.",
      iconLabel: "الأيقونة",
      save: "احفظ",
      saving: "جارٍ الحفظ...",
      cancel: "إلغاء",
      failed: "لم تُحفظ التغييرات. حاول مجددًا.",
      deleteOpen: "حذف المادة",
      deleteTitle: "هل تحذف هذه المادة؟",
      deleteWarning: "ستُحذف المادة وكل ما فيها نهائيًا: ملفاتها وملخّصاتها واختباراتها، ومحادثاتها في صفحة اسأل. لا يمكن استرجاع أي شيء.",
      deleteKept: "تبقى سلسلتك كما هي، ولا يُعاد إليك ما استعملته من حدود اليوم أو هذا الشهر.",
      deleteConfirm: "احذف نهائيًا",
      deleteKeep: "أبقِ المادة",
      deleting: "نحذفها الآن…",
      deleteFailed: "لم تُحذف المادة. جرّب مرة أخرى.",
      icons: {
        book: "كتاب",
        science: "علوم الحياة والأرض",
        maths: "الرياضيات",
        physics: "الفيزياء",
        chemistry: "الكيمياء",
        languages: "اللغات",
        literature: "الأدب",
        social: "الاجتماعيات",
        islamic: "التربية الإسلامية",
        philosophy: "الفلسفة",
        economics: "الاقتصاد",
        computing: "المعلوميات"
      }
    },
    settings: {
      title: "الإعدادات",
      subtitle: "حسابك وباقتك وتفضيلاتك.",
      // Step Wording-1, approved by the owner (docs/copy/ARABIC_STRINGS_app_v1.md).
      subtitleApp: "حسابك وتفضيلاتك.",
      freePlanDesc: "الباقة المجانية. رصيدك اليومي في صفحتك الرئيسية.",
      proPlanDesc: "شكرًا لدعمك KnowFlow.",
      preferences: "التفضيلات",
      language: "اللغة",
      helpLegal: "المساعدة والشروط",
      terms: "شروط الخدمة",
      support: "تواصل معنا",
      supportDesc: "نرد عليك بالبريد الإلكتروني.",
      // In-app rating (item 4h): APPROVED 2026-11-21, docs/copy/ARABIC_STRINGS_app_v15.md.
      rate: "قيّم KnowFlow",
      rateDesc: "قيّم التطبيق أو اكتب مراجعة في App Store.",
      account: "الحساب",
      email: "البريد الإلكتروني",
      plan: "الباقة",
      free: "مجاني",
      pro: "احترافي",
      renews: "يتجدد في",
      upgrade: "انتقل إلى الاحترافي",
      activeSubscription: "اشتراك نشط",
      privacyPolicy: "سياسة الخصوصية",
      cancels: "ينتهي في",
      // The account page (2026-12-23): APPROVED, docs/copy/ARABIC_STRINGS_app_v24.md.
      now: "الآن",
      twoSubscriptions: "لديك اشتراكان في الاحترافي، ويكفيك واحد منهما.",
      // The web alone (2026-12-26): APPROVED, docs/copy/ARABIC_STRINGS_app_v26.md.
      resumeSubscription: {
        openButton: "استئناف الاشتراك",
        confirmPrompt: "هل تستأنف اشتراكك؟ سيتجدد في {date}، وستدفع {price} شهريًا إلى أن تلغيه.",
        confirmButton: "نعم، استأنف الاشتراك",
        keepButton: "ليس الآن",
        working: "نستأنف اشتراكك…",
        done: "عاد اشتراكك، وسيتجدد تلقائيًا."
      },
      cancelSubscription: {
        heading: "الاشتراك",
        description: "أوقف التجديد التلقائي لاشتراكك.",
        keepsAccess: "تحتفظ بالباقة الاحترافية حتى",
        noRefund: "لا تُسترد قيمة الفترة التي دفعت ثمنها بالفعل.",
        canResubscribe: "يمكنك الاشتراك مرة أخرى في أي وقت، ولا يُحذف أي شيء.",
        openButton: "إلغاء الاشتراك",
        confirmPrompt: "هل تلغي اشتراكك؟ حسابك وكل ما فيه يبقى كما هو.",
        confirmButton: "نعم، ألغِ الاشتراك",
        keepButton: "أبقِ اشتراكي",
        working: "نلغي اشتراكك…",
        done: "تم إلغاء اشتراكك. تحتفظ بالباقة الاحترافية حتى",
        errorFailed: "لم تنجح العملية، وبقي كل شيء كما هو. جرّب مرة أخرى.",
        errorPartial: "نجح جزء من العملية فقط. {scheduled} من {total} اشتراكات ستنتهي، لكن {failed} لم يُلغَ وما زال يُحتسب عليك. جرّب مرة أخرى لإلغاء الباقي. وإن فشل مرة أخرى فراسلنا على {email} واذكر الرقم المرجعي أدناه.",
        reference: "الرقم المرجعي:",
        errorElsewhere: "اشتريت جزءًا من اشتراكك خارج هذا التطبيق، فلا يمكن إلغاؤه من هنا. ألغِه من المكان الذي اشتريته منه. أما ما أمكننا إلغاؤه هنا فسينتهي.",
        unknownState: "تعذّر علينا التحقق من اشتراكك الآن. إن كنت قد ألغيته من قبل فهو ما زال ملغى.",
        oneEnding: "ينتهي أحد اشتراكيك في {date}، أما الآخر فما زال يتجدد.",
        errorUnconfirmed: "لم نتمكن من تأكيد التغيير. أعد تحميل الصفحة بعد قليل لترى حالة اشتراكك."
      },
      deleteAccount: {
        heading: "حذف الحساب",
        description: "احذف حسابك وكل ما فيه نهائيًا.",
        permanentWarning: "لا يمكن التراجع عن هذا. لا توجد مهلة، ولا يمكن استرجاع أي شيء بعده.",
        whatIsRemoved: "تُحذف موادك وملفاتك ومحادثاتك واختباراتك وسجل مذاكرتك كله.",
        billingNote: "إن كان لديك اشتراك نشط فسيُلغى فورًا.",
        openButton: "حذف الحساب",
        confirmPrompt: "اكتب بريدك الإلكتروني للتأكيد:",
        confirmPlaceholder: "بريدك الإلكتروني",
        confirmButton: "احذف حسابي نهائيًا",
        cancelButton: "إلغاء",
        deleting: "نحذف حسابك…",
        errorMismatch: "هذا ليس بريدك الإلكتروني. تأكد منه واكتبه مرة أخرى.",
        errorFailed: "لم يكتمل الحذف، وبقي كل شيء كما هو. جرّب مرة أخرى.",
        errorBillingCanceled: "لم تفقد أي شيء. حسابك وكل بياناتك ما زالت هنا. ألغينا اشتراكك، لكن الحذف لم يكتمل. جرّب مرة أخرى، وإن فشل مجددًا فراسلنا على {email} لنكمله لك.",
        errorSubscriptionElsewhere: "لم نحذف حسابك، وبقي كل شيء كما هو. لديك اشتراك اشتريته خارج هذا التطبيق، ولا نستطيع إلغاءه من هنا. ألغِه أولًا من المكان الذي اشتريته منه، ثم احذف حسابك. توقفنا حتى لا نحذف حسابك وما زال شيء يُحتسب عليك.",
        // Sign in with Apple (item 4f): APPROVED 2026-11-20, docs/copy/ARABIC_STRINGS_app_v14.md.
        appleStep: "سجّلت الدخول باستخدام Apple. ستطلب منك Apple تأكيد الحذف. بعده ينتهي وصول KnowFlow إلى حساب Apple.",
        appleUnconfirmed: "تعذّر على Apple التأكد من هويتك. اكتب بريدك الإلكتروني بدلًا من ذلك.",
        appleNotRevoked: "تم حذف حسابك. لإزالة KnowFlow من حساب Apple أيضًا، افتح الإعدادات في iPhone، واضغط على اسمك، ثم تسجيل الدخول والأمان، ثم تسجيل الدخول باستخدام Apple.",
        appleDone: "تم"
      }
    },
    // Apple 5.1.2(i), STORE_PATH.md S4. مسودة من الوكيل، تنتظر دفعة نسخ المالك.
    aiConsent: {
      title: "إذنك قبل أن يقرأ الذكاء الاصطناعي ملفاتك",
      intro: "لنجيب عن أسئلتك ونلخّص ملفاتك ونعدّ لك الاختبارات، نرسل المحتوى إلى شركتين للذكاء الاصطناعي:",
      anthropic: "شركة Anthropic تتلقى نص ملفاتك وأسئلتك، وتكتب الإجابات والملخصات والاختبارات.",
      // مسودة (شاشة الكاميرا، الإذن بإصداره 2): docs/copy-drafts/camera_screen.md.
      photos: "وعندما تصوّر صفحاتك، تتلقى شركة Anthropic الصور أيضًا لتقرأ نصّها.",
      voyage: "شركة Voyage AI تتلقى النص نفسه، وتحوّله إلى الصيغة التي يستعملها بحثنا للعثور على المقطع المناسب.",
      notSent: "لا تتلقى أيّ منهما اسمك ولا بريدك الإلكتروني، ولا تستعمل أيّ منهما محتواك لتدريب نماذجها.",
      withdrawHint: "يمكنك سحب هذا الإذن في أي وقت من الإعدادات.",
      privacyLink: "اقرأ سياسة الخصوصية",
      accept: "أوافق، تابِع",
      notNow: "ليس الآن",
      saving: "نحفظ اختيارك…",
      saveFailed: "تعذّر حفظ اختيارك، ولم نرسل شيئًا. جرّب مرة أخرى.",
      // Approved by the owner 2026-12-20 (docs/copy/ARABIC_STRINGS_app_v22.md): the sheet after "I agree" when the session is gone.
      signedOut: "تم تسجيل خروجك، لذا لم تُحفظ إجابتك ولم يُرسَل شيء. سجّل الدخول من جديد، ثم حاول مرة أخرى.",
      declined: "لم نرسل شيئًا. يحتاج الرفع والأسئلة والملخصات والاختبارات إلى إذنك باستعمال Anthropic وVoyage AI. يمكنك منحه في المرة القادمة أو من الإعدادات.",
      heading: "المعالجة بالذكاء الاصطناعي",
      stateOn: "مسموح. نرسل ملفاتك وأسئلتك إلى Anthropic وVoyage AI عند الرفع أو السؤال أو التلخيص أو إعداد اختبار.",
      stateOff: "غير مسموح. لا نرسل شيئًا، ولا يتاح الرفع ولا الأسئلة ولا الملخصات ولا الاختبارات حتى تسمح بذلك.",
      withdrawButton: "اسحب الإذن",
      allowButton: "اسمح",
      withdrawFailed: "لم ينجح ذلك، وبقي كل شيء كما هو. جرّب مرة أخرى."
    },
    // Approved by the owner 2026-12-29: docs/copy/ARABIC_STRINGS_app_v28.md
    freeDay: {
      web: "بلغت الباقة المجانية حدها اليومي.",
      app: "بلغت الحسابات مثل حسابك حدها اليومي."
    },
    // Approved by the owner 2026-12-31: docs/copy/ARABIC_STRINGS_app_v30.md
    accountDay: "استنفد حسابك حدّ اليوم. حاول غدًا.",
    // DRAFT: docs/copy-drafts/ai_monthly_allowance.md
    aiAllowance: {
      used: "وصلت إلى حد استخدام الذكاء الاصطناعي المتاح لحسابك خلال آخر 30 يومًا. لم يُرسَل شيء. يعود الرفع والأسئلة والملخصات والاختبارات تدريجيًا كلما مضى 30 يومًا على استخدامك السابق."
    },
    // الاشتراك داخل التطبيق (iOS 1.1، البند 4d، نصف التطبيق). اعتمده المالك في
    // 2026-11-18: docs/copy/ARABIC_STRINGS_app_v12.md.
    iap: {
      title: "KnowFlow الاحترافي",
      lead: "حتى {n} ملفًا يوميًا، لكل ملف ملخصه واختباره.",
      givesHeading: "مع الاحترافي",
      rowSubjects: "المواد",
      rowMaterials: "ملفات كل مادة",
      rowQuestions: "الأسئلة يوميًا",
      rowUploads: "رفع الملفات يوميًا",
      upTo: "حتى {n}",
      pricePerMonth: "{price} شهريًا",
      disclosure: "اشتراك شهري بسعر {price}، يُدفع من حساب Apple. يتجدد كل شهر تلقائيًا ما لم تلغه قبل نهاية شهر الاشتراك بـ24 ساعة على الأقل. تلغيه من إعدادات حساب Apple.",
      subscribe: "اشترك",
      restoreAsk: "مشترك من قبل؟",
      restore: "استعادة المشتريات",
      terms: "شروط الاستخدام",
      privacy: "سياسة الخصوصية",
      loading: "جارٍ جلب السعر...",
      unavailable: "الشراء غير متاح الآن. حاول لاحقًا.",
      purchasing: "بانتظار App Store...",
      restoring: "نبحث عن مشترياتك...",
      pending: "الشراء ينتظر الموافقة. يبدأ الاحترافي فور قبوله.",
      success: "تم تفعيل الاحترافي. شكرًا لك.",
      failed: "لم يكتمل الشراء، ولم يُخصم أي مبلغ. حاول مجددًا.",
      // Payment may have gone through (flow.ts, purchaseFlow). Approved by the owner 2026-12-31 (app v29).
      purchaseUnknown: "تعذّر تأكيد هذا الشراء. راجع اشتراكاتك في App Store قبل أن تحاول مرة أخرى.",
      verifyFailed: "دُفع المبلغ، لكن الاحترافي لم يُفعَّل بعد. اضغط «استعادة المشتريات».",
      restoreNone: "لا يوجد اشتراك نشط في حساب Apple هذا.",
      restoreFailed: "تعذّرت استعادة المشتريات. حاول مجددًا.",
      otherAccount: "هذا الاشتراك يخص حساب KnowFlow آخر. سجّل الدخول به.",
      notThisAccount: "هذا الاشتراك يخص حساب KnowFlow آخر. سجّل الدخول به.",
      active: "الاحترافي مفعّل.",
      manage: "الإدارة في App Store",
      manageFailed: "تعذّر فتح App Store. افتح إعدادات iPhone، ثم اسمك، ثم الاشتراكات.",
      offerBody: "أسئلة وملخصات واختبارات أكثر كل يوم.",
      offerButton: "اطّلع على الاحترافي",
      manageHeading: "الاشتراك",
      manageApp: "يُدفع اشتراكك عبر App Store، ومن هناك تديره أو تلغيه.",
      manageWeb: "يُدفع اشتراكك عبر App Store. لإلغائه: إعدادات iPhone، ثم اسمك، ثم الاشتراكات.",
      deleteNote: "حذف حسابك لا يلغي اشتراك App Store. ألغه أولًا، وإلا فستستمر Apple في الخصم."
    },
    // STORE_PATH.md S3(a). مسودة من الوكيل، تنتظر دفعة نسخ المالك.
    studyReminder: {
      heading: "تذكير المذاكرة",
      description: "تنبيه يومي على هذا الهاتف في الوقت الذي تختاره. يبقى على جهازك، ولا يُرسَل إلينا شيء.",
      toggle: "ذكّرني كل يوم",
      timeLabel: "الوقت",
      stateOn: "مفعّل. سنذكّرك كل يوم في الساعة {time}.",
      stateOff: "متوقف.",
      denied: "الإشعارات متوقفة لتطبيق KnowFlow في إعدادات الآيفون. فعّلها هناك ثم حاول مرة أخرى.",
      failed: "لم ينجح ذلك، وبقي كل شيء كما هو. جرّب مرة أخرى.",
      notificationTitle: "حان وقت المذاكرة",
      notificationBody: "افتح KnowFlow وراجِع ملفًا واحدًا اليوم."
    },
    agent: {
      // Step Redesign-2, agent draft for the owner (docs/copy-drafts/redesign_v1.md).
      sources: "المصادر",
      // G2, approved by the owner 2026-11-06 (docs/copy/ARABIC_STRINGS_app_v7.md).
      sourcePage: "ص {n}",
      sourcePages: "ص {from}-{to}",
      sourceSlide: "شريحة {n}",
      sourceSlides: "شرائح {from}-{to}",
      chatWith: "تسأل عن",
      startTyping: "كل جواب يأتي من ملفات هذه المادة.",
      emptyTitle: "ما الذي يحيّرك اليوم؟",
      askPlaceholder: "اكتب سؤالك…",
      sendHintMac: "⌘ + Enter للإرسال",
      sendHintOther: "Ctrl + Enter للإرسال",
      // The sample file: the ready question under the Ask field, in the sample subject only.
      sampleQuestion: "ما دور الميتوكوندريا في الخلية؟",
      send: "أرسل",
      connectionError: "انقطع الاتصال. حاول مرة أخرى.",
      // Big item 7, PR 2b: what the student reads when the model declines
      // the question (/api/agent, stop_reason refusal). Approved by the owner
      // 2026-12-08: docs/copy/ARABIC_STRINGS_app_v19.md.
      refused: "لا أستطيع الإجابة عن هذا السؤال. جرّب أن تسأله بطريقة أخرى.",
      newConversation: "محادثة جديدة",
      noHistory: "لا محادثات بعد.",
      history: "محادثاتك",
      // Voice input in Ask (iOS 1.1, item 4e): the app at shell 2 with the
      // KnowFlowSpeech plugin only. Approved by the owner 2026-11-19:
      // docs/copy/ARABIC_STRINGS_app_v13.md.
      voice: {
        start: "اسأل بصوتك",
        stop: "إيقاف",
        listening: "جارٍ الاستماع. اضغط للإيقاف.",
        seconds: "{n} ث",
        langAr: "العربية",
        langEn: "الإنجليزية",
        check: "راجع النص ثم أرسله.",
        denied: "لا يستطيع KnowFlow سماعك. اسمح له باستخدام الميكروفون والتعرف على الكلام من الإعدادات، ثم حاول مجددًا.",
        openSettings: "افتح الإعدادات",
        noSpeech: "لم يُسمع أي كلام. حاول مجددًا وأنت أقرب إلى الهاتف.",
        unsupported: "لا يدعم هاتفك تحويل الكلام إلى نص بهذه اللغة. يمكنك كتابة سؤالك.",
        failed: "تعذّر تحويل كلامك إلى نص. حاول مجددًا أو اكتب سؤالك.",
        limit: "توقف التسجيل بعد 60 ثانية. راجع النص ثم أرسله."
      }
    },
    upload: {
      uploadFailed: "لم نتأكد من وصول ملفك. حدّث الصفحة لترى إن كان قد وصل، وإن لم يصل فارفعه مرة أخرى.",
      dropHere: "اسحب ملفاتك إلى هنا أو اضغط لرفعها",
      // Step Redesign-2, agent drafts for the owner (docs/copy-drafts/redesign_v1.md).
      uploadButton: "ارفع ملفًا",
      typesLabel: "الأنواع المقبولة",
      sizeLine: "حتى {limit} للملف الواحد",
      dropHereTouch: "اسحب ملفاتك إلى هنا أو اضغط لرفعها",
      // Design "C", PR 3: the upload tile (upload-sheet.dc.html's first choice),
      // both lines approved by the owner (docs/copy/ARABIC_STRINGS_app_v5.md).
      fromDevice: "ملف من جهازك",
      fromDeviceDesc: "كل ملفات الدراسة تنفع.",
      // Activation 5: under a picked file while the AI permission sheet is open,
      // approved by the owner (docs/copy/ARABIC_STRINGS_app_v8.md).
      awaitingConsent: "محفوظ هنا حتى تجيب. لم يُرسَل شيء بعد.",
      supported: "الملفات المقبولة: PDF, DOCX, PPTX, XLSX, TXT, MD (حتى {limit} للملف الواحد)",
      uploading: "نرفع ملفك…",
      reading: "نقرأ ملفك…",
      preparing: "نجهّزه للأسئلة…",
      stillWorking: "ما زلنا نعمل عليه…",
      usuallyAbout: "عادةً نحو {n} ثانية لملف بهذا الحجم.",
      leaveNote: "الملفات الكبيرة قد تأخذ دقيقة أو دقيقتين. يمكنك مغادرة الصفحة، وسيظهر الملف هنا بعد تحديثها.",
      tryAnother: "اختر ملفًا آخر وجرّب مرة أخرى.",
      ready: "جاهز ✓",
      error: "لم ينجح",
      // مسودة (شاشة الكاميرا): docs/copy-drafts/camera_screen.md. `title` و`desc`
      // من لوحة نافذة الرفع المعتمدة؛ وكل سطر غيرهما مسودة.
      camera: {
        addMaterial: "أضف مادة",
        title: "صوّر صفحاتك",
        desc: "صوّر صفحات الكتاب أو الدفتر، ونقرأ نصّها.",
        hint: "صفحة واحدة في كل صورة، حتى {max} صفحات.",
        firstPage: "صوّر الصفحة الأولى",
        addPage: "أضف صفحة",
        count: "{n} من {max}",
        page: "الصفحة {n}",
        removePage: "احذف الصفحة {n}",
        full: "بلغت {max} صفحات. اقرأها أولًا، ثم صوّر الباقي.",
        read: "اقرأ الصفحات",
        preparing: "نجهّز الصورة…",
        uploading: "نرسل الصفحات… {n} من {total}",
        reading: "نقرأ الصفحات…",
        readingNote: "قد يستغرق هذا دقيقة. أبقِ هذه الشاشة مفتوحة.",
        photoUnreadable: "لم نتمكن من فتح هذه الصورة. صوّر الصفحة مرة أخرى.",
        uploadFailed: "لم تصل الصور. تحقّق من اتصالك ثم أعد المحاولة.",
        unconfirmed: "لم نتمكن من التأكد من قراءة الصفحات. حدّث الشاشة لترى إن وصلت المادة، وأعد المحاولة إن لم تصل.",
        noneRead: "لم نتمكن من قراءة أي صفحة، ولم نحفظ شيئًا. صوّر الصفحات في ضوء أوضح ثم أعد المحاولة.",
        someUnread: "حفظنا المادة دون هذه الصفحات:",
        problemOpen: "لم نتمكن من فتح الصورة.",
        problemNoText: "لم نجد فيها نصًا.",
        problemTooLong: "نصّها أطول مما نقرؤه في صورة واحدة.",
        problemNotRead: "لم تكتمل قراءتها. صوّرها مرة أخرى.",
        retry: "أعد المحاولة",
        close: "إغلاق",
        defaultName: "صفحات مصوّرة",
        subjectName: "مادتي"
      }
    }
  }
};
