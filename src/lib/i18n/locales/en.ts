import type { PluralForms } from '../plural';

export const en = {
  nav: {
    home: "KnowFlow",
    howItWorks: "How it works",
    pricing: "Pricing",
    // #107. `docs` was deleted, not renamed: it read "Docs" in English and
    // "المستندات" in Arabic while pointing at /about, which is a page about the
    // product and holds no documentation. It named a page that does not exist.
    about: "About",
    // Taken from `auth.hasAccount` ("Already have an account? Sign in") rather
    // than written fresh, so the header and the auth pages say one thing.
    signIn: "Sign in",
    getStarted: "Start free",
    // Step Wording-1: the same button inside the app, which may not say "free".
    createAccount: "Create account",
    // Screen-reader only: the hamburger's name (#48). Never rendered as text.
    menu: "Menu",
    // The theme toggle (#46). `appearance` names the control for a screen
    // reader and heads the Settings card; the two are the options.
    appearance: "Appearance",
    themeDark: "Dark",
    themeLight: "Light"
  },
  // Part C (2026-09-25): the landing as the showpiece. Short lines, one idea each.
  landing: {
    howEyebrow: "How it works",
    featuresEyebrow: "What you get",
    featuresTitle: "Everything, from your own files.",
    featuresDesc: "No web search, no guessing. Every answer, summary and quiz comes from what you uploaded.",
    features: [
      { title: "Summaries you can read in a break", desc: "One clear summary per material, in your language." },
      { title: "Quizzes that check you", desc: "Five questions from the material, graded on the spot." },
      { title: "Answers with the source", desc: "Ask anything; every answer names the file it came from." },
      { title: "A streak that keeps you going", desc: "Study a little each day and watch the flame stay lit." },
    ],
    bilingualEyebrow: "Arabic first",
    bilingualTitle: "Arabic first. English too.",
    bilingualDesc: "Ask in the language you think in. Upload notes in either, and the answer comes back in yours.",
    sampleArQ: "ما هي مرونة الطلب؟",
    sampleArA: "مرونة الطلب تقيس كيف تتغير الكمية المطلوبة عند تغير السعر.",
    sampleEnQ: "What is price elasticity?",
    sampleEnA: "It measures how much quantity demanded changes when the price changes.",
    kitSummary: "Summary ready",
    kitQuiz: "Quiz ready",
  },
  hero: {
    badge: "Made for students · Arabic & English",
    title: "Your notes. Any question. In seconds.",
    hook: "Stuck on a concept the night before an exam?",
    // #108. STILL THE PAGE DESCRIPTION, and that is why it survives the hero.
    // `[locale]/layout.tsx:27` reads it as generateMetadata's `description`, so
    // deleting the key would have emptied every <meta name="description"> and
    // every og:description on the site. The hero stops PRINTING it, because the
    // answer card below now shows what this sentence describes.
    subtitle: "Upload your lecture notes, slides, and PDFs. Then ask questions and get clear answers in Arabic or English. No searching. No scrolling. Just ask.",
    cta1: "Start free",
    cta2: "See how it works",
    disclaimer: "No credit card · Free to start"
  },
  /*
    #108, THE ANSWER CARD. NONE OF THIS IS INVENTED. The owner supplied the
    question he actually asked, the answer the product actually gave, and the
    two files it actually read, so the 40 on this page is a measured number and
    not a marketing one. Do not "improve" the wording: it would stop being true.

    File-level provenance, on the owner's ruling: the sentence promises WHICH
    FILE was read, never which page. Register #16 (page-level citations) stays
    out of this pass, so the chips carry filenames and nothing more.
  */
  answer: {
    question: "What is the break-even quantity in exercise two?",
    body: "40 units. Fixed costs of 600 divided by a margin of 15 per unit. At that point there is no profit and no loss.",
    files: ["Microeconomics-Principles.pdf", "Solved-Exercises-Ch3.pdf"]
  },
  howItWorks: {
    title: "How it works",
    steps: [
      { step: "Step 1", title: "Upload your materials", desc: "Add a subject, then upload its files: PDFs, slides or notes." },
      { step: "Step 2", title: "Ask in Arabic or English", desc: "Type your question naturally. No keywords, no searching." },
      { step: "Step 3", title: "Get a clear answer", desc: "KnowFlow reads that subject's materials and answers with the right information, in seconds." }
    ]
  },
  cta: {
    title: "Ready to study smarter?",
    button: "Start free",
    note: "Free plan · No credit card"
  },
  // `/app`, the Meta campaign's destination. The title and the line under it
  // are hero.title and howItWorks.steps[2].desc; only these six are new.
  appPage: {
    eyebrow: "KnowFlow for iPhone",
    button: "Download on the App Store",
    webTitle: "Not on iPhone?",
    webDesc: "KnowFlow also works in the browser, on Android and on a computer.",
    webCta: "Open it in the browser",
    credit: "iPhone is a trademark and App Store is a service mark of Apple Inc."
  },
  // The home page (landing PR 1, 2026-12-23), web only. Keys of its own: hero.title is also /app's
  // headline and the site's default title, so nothing above changed. Every figure below that the code
  // enforces is held to it by scripts/verify-landing.mjs. demo.* is a lesson drawn on the page.
  landing2: {
    meta: {
      title: "KnowFlow · Summaries, quizzes and answers from your lessons",
      imageAlt: "A lesson page on cellular respiration, beside its summary, a quiz question, and an answer that names its file."
    },
    hero: {
      title: "Your lessons answer you.",
      text: "Add your files. KnowFlow turns each one into a summary, a quiz, and answers that name their source.",
      free: "No credit card",
      orWeb: "Or start free in the browser",
      haveIphone: "On iPhone? Get the app"
    },
    demo: {
      lesson: "Cellular respiration and fermentation",
      file: "Cellular respiration.pdf",
      summary: "Summary",
      summaryText: "Respiration yields far more energy.",
      quiz: "Quiz",
      quizQuestion: "How many ATP does fermentation yield?",
      quizAnswer: "Two",
      question: "Why does respiration need oxygen?",
      answer: "It is the final acceptor of electrons in the respiratory chain.",
      respiration: "Respiration",
      fermentation: "Fermentation",
      oxygen: "Oxygen",
      oxygenRespiration: "Needed",
      oxygenFermentation: "Not needed",
      glucose: "Glucose breakdown",
      glucoseRespiration: "Complete",
      glucoseFermentation: "Partial",
      atp: "ATP per glucose",
      atpRespiration: "Far more",
      atpFermentation: "2",
      askQuestion: "Where does the Krebs cycle happen?",
      askAnswer: "In the matrix of the mitochondria. Pyruvate is broken down completely, and carbon dioxide is released."
    },
    scan: {
      title: "Scan your pages, then study them",
      iphone: "On iPhone, photograph up to 10 pages of a book or notebook, and we read the text.",
      web: "In the browser, add PDF, DOCX, PPTX, XLSX, TXT or MD files, up to 4 MB each."
    },
    summary: {
      title: "Clear summaries of every file",
      text: "The main ideas, in order, to go over fast before an exam."
    },
    ask: {
      title: "Every answer cites your files",
      text: "Ask in Arabic or English. Under each answer you see the file it came from.",
      voice: "On iPhone you can also ask by voice."
    },
    quiz: {
      title: "Quiz yourself on your lessons",
      text: "Five questions from each file. Try this one now.",
      question: "Where in the cell does glycolysis happen?",
      options: [
        "In the mitochondria",
        "In the cytoplasm",
        "In the inner membrane of the mitochondria",
        "In the nucleus"
      ],
      idle: "Pick an answer.",
      right: "Correct.",
      wrong: "The answer: in the cytoplasm. KnowFlow brings this question back tomorrow."
    },
    mistakes: {
      title: "What you miss comes back",
      text: "Each time you get it right, the wait before it returns grows longer.",
      days: [
        "Tomorrow",
        "3 days",
        "7 days",
        "14 days"
      ]
    },
    plans: {
      title: "Start free, and go Pro when you need more",
      note: "Both plans have a limit on AI use over any 30 days.",
      link: "Compare the plans"
    },
    doors: {
      title: "Start with your next lesson",
      iphoneTitle: "On iPhone",
      iphoneText: "Everything, plus page scanning and voice questions.",
      webTitle: "On Android and computers",
      webText: "KnowFlow works in the browser. There is no Android app yet."
    },
    credit: "Apple, the Apple logo and iPhone are trademarks of Apple Inc., registered in the U.S. and other countries. App Store is a service mark of Apple Inc."
  },
  // The minimum age, one line on /terms and one on /privacy: approved by the owner
  // 2026-12-24 (docs/copy/ARABIC_STRINGS_public_v9.md), held byte for byte by
  // scripts/verify-minimum-age.mjs.
  legal: {
    minimumAge: "KnowFlow is for students aged 13 and over. If you are under 18, use it with the permission of your parent or guardian."
  },
  footer: {
    privacy: "Privacy",
    terms: "Terms",
    refund: "Refund",
    support: "Support",
    github: "GitHub",
    copyright: "KnowFlow. All rights reserved."
  },
  // Big item 8: /pricing in design "C". The plan rows are planFigures()
  // (src/lib/plans/plan-figures.ts) under the app's approved paywall labels;
  // title, rowSummaries, rowQuizzes, note, both periods and pro.processing: approved
  // by the owner 2026-12-11 (docs/copy/ARABIC_STRINGS_public_v5.md);
  // checkout.misconfigured is the owner's approved English of 2026-11-15.
  pricing: {
    title: "Two plans, clear limits.",
    rowSummaries: "Summaries a day",
    rowQuizzes: "Quizzes a day",
    note: "Both plans: files up to {limit}, in Arabic or English, with a limit on AI use over any 30 days.",
    free: {
      name: "Free",
      price: "$0",
      period: "a month",
      button: "Start free"
    },
    pro: {
      name: "Pro",
      price: "$9.99",
      period: "a month",
      button: "Upgrade to Pro",
      processing: "Starting checkout..."
    },
    checkout: {
      unavailable: "We could not reach the payment provider. Please try again in a moment.",
      misconfigured: "Payment could not start. Try again later. If it keeps happening, contact us with the reference below.",
      failed: "Something went wrong starting checkout. Please try again.",
      reference: "Reference:"
    }
  },
  auth: {
    loginLabel: "Sign In",
    signupLabel: "Sign Up",
    loginTitle: "Welcome",
    loginSubtitle: "Sign in to your account",
    email: "Email",
    password: "Password",
    confirmPassword: "Confirm password",
    showPassword: "Show password",
    passwordMismatch: "The two passwords don't match.",
    loginButton: "Sign In",
    googleLogin: "Sign in with Google",
    googleSignup: "Continue with Google",
    googleFailed: "We could not open Google sign in. Please try again.",
    // Apple guideline 4.8. The two labels are Apple's own required wording.
    appleLogin: "Sign in with Apple",
    appleSignup: "Continue with Apple",
    // Sign in with Apple in the app (item 4f): APPROVED 2026-11-20, docs/copy/ARABIC_STRINGS_app_v14.md.
    appleUnfinished: "Sign in with Apple did not finish. Try again.",
    orDivider: "or",
    loggingIn: "Signing in...",
    signupTitle: "Create Account",
    signupSubtitle: "Join KnowFlow today",
    hasAccount: "Already have an account? Sign in",
    name: "Full Name",
    createBtn: "Create Account",
    creating: "Creating...",
    // Above Turnstile's box, on the rare sign-up that needs a tick (components/auth/HumanCheck.tsx).
    checkBox: "Tick the box to continue.",
    checkInboxTitle: "Check your inbox",
    checkInboxBody: "We sent a confirmation link to your email address. Open it to activate your account.",
    checkInboxApp: "After confirming, come back to the app and sign in.",
    signupRepeatPassword: "Signed up before? Your old password stays the same.",
    signupRepeatPasswordLink: "Forgot it? Reset your password",
    emailHint: "Did you mean {domain}?",
    noticeSigninRequired: "We could not finish that link. Please sign in below.",
    noticeLinkExpired: "This link no longer works. Sign in, or sign up again.",
    noticeRecoveryExpired: "This link has expired. Ask for a new one.",
    forgotLink: "Forgot your password?",
    // Inside the app only (GoogleAccountHint): no Google button there, so an
    // account made with Google sets a password through the forgot link.
    googleAccountHint: "Signed up with Google? Use “{forgot}” once to set a password for the same account, then sign in here.",
    forgotTitle: "Reset your password",
    forgotSubtitle: "Enter your email and we will send you a link to set a new password.",
    forgotSubmit: "Send reset link",
    forgotSending: "Sending...",
    forgotSent: "If that address has an account, a reset link is on its way. Check your inbox.",
    forgotAnyDevice: "You can open the link on any device.",
    forgotRateLimited: "A link was just sent. Wait about a minute before asking for another.",
    resetTitle: "Set a new password",
    resetSubtitle: "Choose a new password for your account.",
    resetSubmit: "Save new password",
    resetSaving: "Saving...",
    resetNoSession: "This page needs a valid reset link. Ask for a new one and open it from your email.",
    resetCancel: "Cancel and sign out",
    backToLogin: "Back to sign in",
    errors: {
      invalidCredentials: "The email or password is incorrect.",
      emailNotConfirmed: "This email is not confirmed yet. Sign up again.",
      weakPassword: "Weak password. Choose a longer one.",
      samePassword: "That is your current password. Choose another.",
      invalidEmail: "This email is not valid. Check it.",
      accountExists: "This email already has an account.",
      emailRateLimit: "Could not send the email. Try again in a few minutes.",
      requestRateLimit: "Too many attempts. Try again in a few minutes.",
      check: "The security check did not finish. Try again.",
      checkBlocked: "The security check could not load. Try another network.",
      network: "Could not connect. Check your internet.",
      generic: "Something went wrong. Try again."
    }
  },
  about: {
    title: "We believe studying should feel simpler.",
    subtitle: "KnowFlow turns your notes, slides, and PDFs into clear answers, grounded in your own material, in Arabic and English.",
    missionLabel: "Our Mission",
    mission: "We're building a study assistant that speaks Arabic natively, so students can learn from their own material, in the language they think in.",
    giants: "Built on the shoulders of giants",
    tools: [
      { title: "MarkItDown by Microsoft", desc: "turns your files into clean text" },
      { title: "Voyage AI", desc: "understands what your notes mean" },
      { title: "Claude by Anthropic", desc: "answers your questions clearly" },
      { title: "Supabase", desc: "keeps your material private to you" }
    ],
    ctaTitle: "Ready to study smarter?",
    cta: "Start free"
  },
  contact: {
    title: "How can we help?",
    intro: "Write to us at this address. A person reads it.",
    emailButton: "Open my mail app",
    copyButton: "Copy the address",
    copied: "Copied. Paste it into any mail app or webmail.",
    copyFailed: "Copying is blocked on this device. Select the address above and copy it.",
    noMailApp: "If nothing opens when you press the button, copy the address and write to it from Gmail or any mail app.",
    tip: "Tell us what you were doing, what you saw, and the email address of your KnowFlow account, so we can find it."
  },
  dashboard: {
    nav: {
      dashboard: "Dashboard",
      knowledge: "Subjects",
      agent: "Ask",
      settings: "Settings",
      signOut: "Sign Out"
    },
    passwordReplaced: {
      title: "We turned off the old password",
      body: "This email was never confirmed. Your files are still here.",
      action: "Set a password",
      dismiss: "Dismiss"
    },
    home: {
      welcome: "Welcome back.",
      // VISUAL_LANGUAGE.md rule 3: one friendly line under the greeting, and one
      // under the flame for each of its states.
      welcomeLine: "Ready to study? Your materials are waiting.",
      streakLit: "Keep it going.",
      streakUnlit: "Start one today: ask one question.",
      knowledgeBases: "Subjects",
      knowledgeBasesDesc: "Active subjects",
      documents: "Materials",
      documentsDesc: "Materials processed",
      conversations: "Conversations",
      conversationsDesc: "Questions asked",
      newKbTitle: "NEW SUBJECT",
      newKbDesc: "Add a subject and upload its materials",
      newSubject: "New subject",
      talkAgentTitle: "Ask your materials",
      talkAgentDesc: "Ask about the materials in one subject",
      streakLabel: "Streak",
      // A COUNTED NOUN, so it carries its plural forms rather than one baked string.
      // `as PluralForms` is load-bearing: `ar.ts` is typed `typeof en`, so without the
      // widening annotation this literal would infer `{ one: string; other: string }`
      // and Arabic could not declare its `zero`/`two`/`few`/`many` forms at all.
      //
      // English declares exactly the two categories its CLDR rules can select. It is
      // NOT forced through an Arabic-shaped API — there is no empty `two` here.
      streakUnit: { one: "day", other: "days" } as PluralForms,
      // Shown beneath the streak number, never beside the ghost placeholder. §5
      // forbids promising what the app does not do: the count is bucketed into days
      // in the STUDENT'S timezone, which is true but invisible, so a student who
      // studies at 00:30 and watches the number tick has no way to know why. This
      // says so in one line.
      streakZoneHint: "in your local time",
      recentActivity: "Recent Activity",
      noActivity: "No activity yet",
      platformWeb: "Browser",
      conversation: "CONVERSATION",
      showLess: "Show less",
      viewAll: "View all",
      unknownKb: "Unknown subject",
      // ── #85 student home. 23 keys, added to BOTH files in one pass from a
      //    single declaration so they cannot drift. `tsc` proves KEY parity only,
      //    so the STRINGS were counted by hand: 23 here, 23 in the other file.
      //    NO KEY HERE IS A COUNTED NOUN. That is deliberate: every quota renders
      //    as a large numeral with a caption beside it, so nothing has to agree
      //    with a number, and no Arabic plural category is involved.
      planTitle: "Today's allowance",
      planFree: "Free",
      planPro: "Pro",
      questionsLeft: "Questions left",
      uploadsLeft: "Uploads left",
      ofWord: "of",
      subjectsUsed: "Subjects used",
      allSubjects: "All subjects",
      materialsWord: "summarised",
      noSubjects: "No subjects yet",
      noSubjectsDesc: "A subject is one course. Add one, then upload its materials.",
      startTitle: "Three steps to your first answer",
      step1Title: "Create a subject",
      step1Desc: "One subject per course.",
      step2Title: "Upload your materials",
      step2Desc: "PDFs, slides and notes.",
      step3Title: "Ask a question",
      step3Desc: "Answers come from your own materials.",
      // The sample file (audit cause 9), approved by the owner 2026-11-11
      // (docs/copy/ARABIC_STRINGS_app_v10.md): the button under the three
      // steps at zero material, its line, and the names it creates.
      sampleButton: "Try with a sample file",
      sampleDesc: "A short file about the cell and a ready question. You can delete it any time.",
      sampleAdding: "Adding the file…",
      sampleSubjectName: "Sample",
      sampleFileName: "The cell",
      sampleExists: "You already have the sample file. Open it from your subjects.",
      sampleFailed: "Could not add the file. Try again.",
      whatTitle: "What KnowFlow does for you",
      whatLine1: "Reads the files you upload and turns them into searchable text.",
      whatLine2: "Writes summaries and builds quizzes from them.",
      whatLine3: "Answers your questions from your materials, not from the web.",
      upgradeCta: "Upgrade",
    },
    // ── #85, SIGNED_IN_FEATURES.md part 2. The subjects screen's cards, the
    //    subject page's header and checklist, the Ask screen's suggested
    //    questions and the home's Continue card. No key names a price.
    subjects: {
      subtitle: "One subject per course. Each card shows how far along it is.",
      summarised: "Summarised",
      quizzed: "Quizzed",
      processing: "still processing",
      noMaterials: "No materials yet. Add the course's PDFs, slides or notes to start.",
      lastAsked: "Last asked",
      lastAdded: "Last added",
      created: "Created",
      addMaterial: "Add material",
      // Design "C", PR 3: in place of the ring's dash (#129 (b)); approved by the
      // owner in the review of #303 (docs/copy/ARABIC_STRINGS_app_v5.md).
      nothingToSummarise: "Nothing here can be summarised: the files failed or have no text.",
    },
    subjectDetail: {
      askAbout: "Ask about this subject",
      stillProcessing: "Still processing",
      statusReady: "Ready",
      statusProcessing: "Processing",
      statusError: "Failed",
      // #128. A ready file the ingestion service read and found no text in.
      statusNoText: "No text",
      noTextLine: "This file has no text. Upload a version with text.",
      // Option C, approved by the owner 2026-11-03 (docs/copy/ARABIC_STRINGS_app_v4.md).
      someNoTextLine: "Pages with no text: {n} of {total}.",
      noTextFix: "To get the text with your phone: photograph the page and copy its text with Google\u00a0Lens, then paste it into a Google\u00a0Docs document, save it as Word, and upload that file.",
      // Approved by the owner 2026-12-28 14:27 (docs/copy/ARABIC_STRINGS_app_v27.md): the card of a material read from photos.
      photographedLine: "Read from your photos. Check numbers and formulas.",
      checklist: "Study kit",
      summaryDone: "Summary ready",
      summaryTodo: "No summary yet",
      quizDone: "Quiz ready",
      quizTodo: "No quiz yet",
      added: "Added",
      // Step Redesign-3: the file-type label on a material's tile and its
      // date line. English keeps the letters; Arabic names the kind of file.
      fileTypes: { pdf: "PDF", docx: "DOCX", pptx: "PPTX", xlsx: "XLSX", txt: "TXT", md: "MD" },
    },
    suggestions: {
      heading: "Try asking",
      // The material is quoted: a summary's first sentence can stand in for a title.
      mainIdeas: "What are the main ideas in “{material}”?",
      hardest: "Explain the hardest concept in {subject} simply.",
      example: "Give me an example that tests “{material}”.",
      overview: "What does {subject} cover, in a few lines?",
    },
    continueCard: {
      title: "Pick up where you left off",
      body: "Your last conversation was in {subject}.",
      cta: "Continue",
    },
    newKb: {
      title: "Create Subject",
      name: "Name",
      description: "Description (Optional)",
      language: "Language",
      languageAr: "Arabic",
      languageEn: "English",
      languageBoth: "Both",
      create: "Create Subject",
      creating: "Creating...",
      errorAuth: "Not authenticated",
      // The upgrade sentence is its own key, appended on the WEB only (Apple
      // 3.1.1(a); src/lib/platform.ts), so the store build never prints it.
      errorLimitFree: "You've reached the free plan's limit of {limit} subjects.",
      errorLimitUpgrade: "Upgrade to Pro for more.",
      errorLimitPro: "You've reached your limit of {limit} subjects.",
      // Step Wording-1: inside the app, for every tier, no plan named.
      errorLimitApp: "You've reached your limit of {limit} subjects."
    },
    kbDetail: {
      documents: "Materials",
      noDocuments: "No materials yet. Upload your first file above.",
      // #47. `answersKept` is ruled, not decoration: deleting a material does NOT
      // remove the answers Ask already gave from it, and the student is told so
      // before they confirm rather than discovering it afterwards.
      deleteMaterial: {
        openButton: "Delete",
        warning: "Delete this material permanently? Its file, its summary and its quizzes are removed, Ask stops using it, and nothing can be restored.",
        answersKept: "Answers you already got in Ask stay in your conversations, including anything they quoted from this material.",
        confirmButton: "Delete permanently",
        cancelButton: "Cancel",
        deleting: "Deleting…",
        errorNotFound: "This material no longer exists.",
        errorFailed: "The deletion did not finish. You can try again.",
        errorContact: "This material could not be deleted from here. Email {email} and we will remove it for you."
      },
      // #47, rename. The extension is shown but not editable: the server keeps
      // it, so the name can never claim a different file type.
      renameMaterial: {
        openButton: "Rename",
        label: "New name",
        hint: "The file type stays the same.",
        saveButton: "Save name",
        cancelButton: "Cancel",
        saving: "Saving…",
        errorInvalid: "Enter a name that is not empty, has no / or \\, and is at most 200 characters long.",
        errorNotFound: "This material no longer exists.",
        errorConflict: "This material changed while you were renaming it. Reload the page and try again.",
        errorContact: "This material cannot be renamed from here. Email {email} and we will rename it for you.",
        errorFailed: "The rename did not finish and nothing was changed. You can try again."
      }
    },
    summary: {
      heading: "Summary",
      generate: "Summarize this material",
      generating: "Summarizing…",
      partialNotice: "This summary covers only the first part of this long material.",
      errors: {
        session: "Your session expired. Please refresh the page and sign in again.",
        notFound: "This material could not be found.",
        processing: "This material is still processing. Wait until it's ready, then try again.",
        notEnoughText: "There isn't enough text in this material to summarize.",
        limit: "You've reached today's summary limit.",
        temporary: "Couldn't create the summary right now. Please try again shortly.",
        notCounted: "Couldn't create the summary this time, and this try didn't count toward today's summaries. You can try again now.",
        connection: "Connection failed. Check your connection and try again."
      }
    },
    quiz: {
      heading: "Quiz",
      start: "Quiz me on this material",
      starting: "Preparing your quiz…",
      partialNotice: "This quiz covers only the first part of this long material.",
      submit: "Check my answers",
      submitting: "Checking…",
      retake: "Try again",
      score: "Your score",
      correctAnswer: "Correct answer",
      noAnswer: "You didn't answer this question.",
      errors: {
        session: "Your session expired. Please refresh the page and sign in again.",
        notFound: "This material could not be found.",
        processing: "This material is still processing. Wait until it's ready, then try again.",
        notEnoughText: "There isn't enough text in this material to make a quiz.",
        limit: "You've reached today's quiz limit.",
        badRequest: "Something went wrong with that request. Please refresh the page and try again.",
        incomplete: "This quiz is incomplete and can't be graded.",
        temporary: "Couldn't do that right now. Please try again shortly.",
        declined: "We couldn't make a quiz from this file.",
        connection: "Connection failed. Check your connection and try again."
      }
    },
    // G3, PR 2: the spaced review of quiz mistakes. "mistakes", never
    // "review" (the App Store rating owns that word in code). The home card
    // and the screen share the title; the unit is a counted noun, so it
    // carries its plural forms like streakUnit. Owner-approved 2026-12-01
    // (docs/copy/ARABIC_STRINGS_app_v16.md).
    mistakes: {
      title: "Today's review",
      description: "Your past mistakes come back today.",
      unit: { one: "question", other: "questions" } as PluralForms,
      empty: "Nothing to review today."
    },
    // The practice test, from saved questions. No plan name and no price here, on any
    // platform. Owner-approved 2026-12-31 (docs/copy/ARABIC_STRINGS_app_v32.md).
    practice: {
      name: "Practice test",
      entry: "Questions from your files.",
      choose: "Choose files",
      fileCount: "Questions: {n}",
      thin: "Too little text for questions.",
      length: "Number of questions",
      uses: "Counts toward today's quizzes: {n}.",
      start: "Start",
      progress: "Answered: {n} of {total}",
      blank: "Not answered: {n}.",
      gone: "Questions from a deleted file were removed.",
      byFile: "By file",
      comeBack: "The questions you got wrong come back tomorrow.",
      another: "Another test"
    },
    subjectSettings: {
      open: "Subject settings",
      title: "Subject settings",
      nameLabel: "Subject name",
      nameHint: "Up to 60 characters.",
      nameEmpty: "Enter a name for the subject.",
      iconLabel: "Icon",
      save: "Save",
      saving: "Saving...",
      cancel: "Cancel",
      failed: "Your changes were not saved. Try again.",
      deleteOpen: "Delete subject",
      deleteTitle: "Delete this subject?",
      deleteWarning: "The subject and everything in it are deleted permanently: its materials and their files, summaries and quizzes, and its Ask conversations. Nothing can be restored.",
      deleteKept: "Your streak stays as it is. Deleting does not give back what you used of today's or this month's limits.",
      deleteConfirm: "Delete permanently",
      deleteKeep: "Keep subject",
      deleting: "Deleting...",
      deleteFailed: "The subject was not deleted. You can try again.",
      icons: {
        book: "Book",
        science: "Life and earth sciences",
        maths: "Mathematics",
        physics: "Physics",
        chemistry: "Chemistry",
        languages: "Languages",
        literature: "Literature",
        social: "History and geography",
        islamic: "Islamic education",
        philosophy: "Philosophy",
        economics: "Economics",
        computing: "Computing"
      }
    },
    settings: {
      title: "Settings",
      // #46. The rebuilt page: a subtitle, a sentence per plan, the
      // Preferences card, and the help-and-legal card Apple 5.1.1(i) wants
      // reachable inside the app. No key here names a price.
      subtitle: "Your account, plan and preferences.",
      // Step Wording-1: inside the app, where no plan is shown or named.
      subtitleApp: "Your account and preferences.",
      freePlanDesc: "The free plan. Your daily allowance is on your home screen.",
      proPlanDesc: "Thank you for supporting KnowFlow.",
      preferences: "Preferences",
      language: "Language",
      helpLegal: "Help & legal",
      terms: "Terms of Service",
      support: "Contact support",
      supportDesc: "We answer by email.",
      // In-app rating (item 4h): APPROVED 2026-11-21, docs/copy/ARABIC_STRINGS_app_v15.md.
      rate: "Rate KnowFlow",
      rateDesc: "Rate the app or write a review on the App Store.",
      account: "Account",
      email: "Email",
      plan: "Plan",
      free: "Free",
      pro: "Pro",
      renews: "Renews",
      upgrade: "Upgrade to Pro",
      activeSubscription: "Active subscription",
      privacyPolicy: "Privacy Policy",
      cancels: "Ends on",
      // The account page (2026-12-23): APPROVED, docs/copy/ARABIC_STRINGS_app_v24.md.
      now: "Now",
      twoSubscriptions: "You have two Pro subscriptions. You only need one.",
      // The web alone (2026-12-26): APPROVED, docs/copy/ARABIC_STRINGS_app_v26.md.
      resumeSubscription: {
        openButton: "Resume subscription",
        confirmPrompt: "Resume your subscription? It will renew on {date}, and you will pay {price} a month until you cancel it.",
        confirmButton: "Yes, resume it",
        keepButton: "Not now",
        working: "Resuming…",
        done: "Your subscription is back. It will renew automatically."
      },
      cancelSubscription: {
        heading: "Subscription",
        description: "Stop your subscription from renewing.",
        keepsAccess: "You keep Pro until",
        noRefund: "The period you have already paid for is not refunded.",
        canResubscribe: "You can subscribe again at any time, and nothing is deleted.",
        openButton: "Cancel subscription",
        confirmPrompt: "Cancel your subscription? Your account and everything in it stays exactly as it is.",
        confirmButton: "Yes, cancel it",
        keepButton: "Keep my subscription",
        working: "Cancelling…",
        done: "Your subscription is cancelled. You keep Pro until",
        errorFailed: "That did not work and nothing was changed. You can try again.",
        errorPartial: "Only part of it worked. {scheduled} of {total} subscriptions are now set to end, but {failed} could not be cancelled and is still billing. Please try again to cancel the rest. If it fails again, email {email} with the reference below.",
        reference: "Reference:",
        errorElsewhere: "Part of your subscription was purchased outside this app, so it cannot be cancelled here. Please cancel it where you bought it. Anything we could cancel here has already been set to end.",
        unknownState: "We could not check your subscription just now. If you already cancelled it, it stays cancelled.",
        oneEnding: "One of your two subscriptions ends on {date}. The other one still renews.",
        errorUnconfirmed: "We could not confirm the change. Reload the page in a moment to see your subscription."
      },
      deleteAccount: {
        heading: "Delete account",
        description: "Permanently delete your account and everything in it.",
        permanentWarning: "This cannot be undone. There is no grace period, and nothing can be restored afterwards.",
        whatIsRemoved: "Your subjects, materials, conversations, quizzes and study history are deleted, along with every file you have uploaded.",
        billingNote: "If you have an active subscription, it is cancelled immediately.",
        openButton: "Delete account",
        confirmPrompt: "Type your email address to confirm:",
        confirmPlaceholder: "your email address",
        confirmButton: "Delete my account permanently",
        cancelButton: "Cancel",
        deleting: "Deleting\u2026",
        errorMismatch: "That does not match your email address.",
        errorFailed: "Deletion failed and nothing was changed. You can try again.",
        errorBillingCanceled: "Nothing was lost. Your account and everything in it is still here. Your subscription was cancelled, but the deletion did not finish. Please try again. If it fails again, email {email} and we will finish it for you.",
        errorSubscriptionElsewhere: "Your account was not deleted, and nothing was changed. You still have a subscription that was purchased outside this app, and we cannot cancel it for you from here. Cancel it where you bought it first, then delete your account. We stopped rather than delete your account while something was still charging you.",
        // Sign in with Apple (item 4f): APPROVED 2026-11-20, docs/copy/ARABIC_STRINGS_app_v14.md.
        appleStep: "You signed in with Apple. Apple will ask you to confirm the deletion. After that, KnowFlow can no longer access your Apple Account.",
        appleUnconfirmed: "Apple could not confirm it is you. Type your email address instead.",
        appleNotRevoked: "Your account is deleted. To remove KnowFlow from your Apple Account too, open Settings on your iPhone, tap your name, then Sign-In & Security, then Sign in with Apple.",
        appleDone: "Done"
      }
    },
    // Apple 5.1.2(i), STORE_PATH.md S4 (src/lib/ai-consent.ts). The sheet
    // shown once, before the first upload, question, summary or quiz, and the
    // Settings card that withdraws or gives the permission. Both providers are
    // named, with what each receives.
    aiConsent: {
      title: "Your permission before AI reads your material",
      intro: "To answer your questions, summarise your materials and make quizzes, we send content to two AI companies:",
      anthropic: "Anthropic receives the text of your materials and your questions, and writes the answers, summaries and quizzes.",
      // DRAFT (the camera screen, consent version 2): docs/copy-drafts/camera_screen.md.
      photos: "When you photograph your pages, Anthropic also receives the photos, to read their text.",
      voyage: "Voyage AI receives the same text and turns it into the form our search uses to find the right passage.",
      notSent: "Neither receives your name or your email address, and neither uses your content to train its models.",
      withdrawHint: "You can withdraw this permission at any time in Settings.",
      privacyLink: "Read the privacy policy",
      accept: "I agree, continue",
      notNow: "Not now",
      saving: "Saving…",
      saveFailed: "Your choice could not be saved, and nothing was sent. Please try again.",
      // Approved by the owner 2026-12-20 (docs/copy/ARABIC_STRINGS_app_v22.md): the sheet after "I agree" when the session is gone.
      signedOut: "You are signed out, so your answer was not saved and nothing was sent. Sign in again, then try once more.",
      declined: "Nothing was sent. Uploading, asking, summaries and quizzes need your permission to use Anthropic and Voyage AI. You can give it next time, or in Settings.",
      heading: "AI processing",
      stateOn: "Allowed. Your materials and questions are sent to Anthropic and Voyage AI when you upload, ask, summarise or make a quiz.",
      stateOff: "Not allowed. Nothing is sent, and uploading, asking, summaries and quizzes are unavailable until you allow it.",
      withdrawButton: "Withdraw permission",
      allowButton: "Allow",
      withdrawFailed: "That did not work and nothing was changed. You can try again."
    },
    // The daily ceiling of every Free account together (src/lib/free-ceiling.ts).
    // The approved reset clause follows it ("It resets in about 5 hours.").
    // `web` names the plan and is never sent to the app, which gets `app` (Apple
    // 3.1.3(f)). Approved by the owner 2026-12-29: docs/copy/ARABIC_STRINGS_app_v28.md.
    freeDay: {
      web: "The Free plan has reached today's limit.",
      app: "Accounts like yours have reached today's limit."
    },
    // One Free account's own day (src/lib/free-ceiling.ts), on the web and in the
    // app: it names no plan, and no reset clause follows it. Approved by the owner
    // 2026-12-31: docs/copy/ARABIC_STRINGS_app_v30.md.
    accountDay: "Your account has used today's limit. Try again tomorrow.",
    // The AI allowance (src/lib/ai-allowance.ts): the refusal every AI route
    // sends once the account's spend in the last 30 days reaches its ceiling.
    // DRAFT until the owner approves docs/copy-drafts/ai_monthly_allowance.md.
    aiAllowance: {
      used: "You have reached the AI use available to your account in the last 30 days. Nothing was sent. Uploading, asking, summaries and quizzes come back gradually as your earlier use passes 30 days."
    },
    // In-app Pro (iOS 1.1, item 4d, app half): the paywall, its entry points,
    // the App Store management lines (R1, R2). App shell 2 only, every string
    // inside an element marked data-kf-iap (scripts/lib/app-wording.mjs).
    // Approved by the owner 2026-11-18: docs/copy/ARABIC_STRINGS_app_v12.md.
    iap: {
      title: "KnowFlow Pro",
      lead: "Up to {n} files a day, each with its summary and its quiz.",
      givesHeading: "With Pro",
      rowSubjects: "Subjects",
      rowMaterials: "Files per subject",
      rowQuestions: "Questions a day",
      rowUploads: "Uploads a day",
      upTo: "Up to {n}",
      pricePerMonth: "{price} a month",
      disclosure: "A monthly subscription at {price}, paid through your Apple Account. It renews every month automatically unless you cancel at least 24 hours before the end of the subscription month. Cancel it in your Apple Account settings.",
      subscribe: "Subscribe",
      restoreAsk: "Already subscribed?",
      restore: "Restore Purchases",
      terms: "Terms of Use",
      privacy: "Privacy Policy",
      loading: "Getting the price...",
      unavailable: "Buying is not available right now. Try again later.",
      purchasing: "Waiting for the App Store...",
      restoring: "Looking for your purchases...",
      pending: "Your purchase is waiting for approval. Pro starts as soon as it is approved.",
      success: "Pro is on. Thank you.",
      failed: "The purchase did not finish, and you were not charged. Try again.",
      // Payment may have gone through (flow.ts, purchaseFlow). Approved by the owner 2026-12-31 (app v29).
      purchaseUnknown: "We could not confirm this purchase. Check your subscriptions in the App Store before you try again.",
      verifyFailed: "Payment received, but Pro is not on yet. Tap Restore Purchases.",
      restoreNone: "No active subscription on this Apple Account.",
      restoreFailed: "Could not restore your purchases. Try again.",
      otherAccount: "This subscription belongs to another KnowFlow account. Sign in with that account.",
      notThisAccount: "This subscription belongs to another KnowFlow account. Sign in with that account.",
      active: "Pro is active.",
      manage: "Manage in the App Store",
      manageFailed: "The App Store could not be opened. Open iPhone Settings, then your name, then Subscriptions.",
      offerBody: "More questions, summaries and quizzes every day.",
      offerButton: "See Pro",
      manageHeading: "Subscription",
      manageApp: "Your subscription is billed by the App Store. Manage or cancel it there.",
      manageWeb: "Your subscription is billed by the App Store. To cancel: iPhone Settings, then your name, then Subscriptions.",
      deleteNote: "Deleting your account does not cancel an App Store subscription. Cancel it first, or Apple will keep charging you."
    },
    // STORE_PATH.md S3(a), Apple 4.2 (src/lib/study-reminder.ts). Settings,
    // inside the app only. No price, plan or offer word (3.1.3(f)).
    studyReminder: {
      heading: "Study reminder",
      description: "A daily nudge on this phone at the time you choose. It stays on this device; nothing is sent to us.",
      toggle: "Remind me every day",
      timeLabel: "Time",
      stateOn: "On. We will remind you every day at {time}.",
      stateOff: "Off.",
      denied: "Notifications for KnowFlow are turned off in your iPhone's Settings. Turn them on there, then try again.",
      failed: "That did not work and nothing was changed. You can try again.",
      notificationTitle: "Time to study",
      notificationBody: "Open KnowFlow and review one material today."
    },
    agent: {
      // Step Redesign-2: over the source pills under an answer.
      sources: "Sources",
      // G2, approved by the owner 2026-11-06 (docs/copy/ARABIC_STRINGS_app_v7.md):
      // the page or slide on a source pill. {n} {from} {to} are Western digits.
      sourcePage: "p. {n}",
      sourcePages: "pp. {from}-{to}",
      sourceSlide: "slide {n}",
      sourceSlides: "slides {from}-{to}",
      chatWith: "Asking about",
      startTyping: "Every answer comes from this subject's own materials.",
      emptyTitle: "What do you want to understand?",
      // No shortcut in the placeholder (review #122, defect 5): a phone has no
      // Cmd. The hint lives beside the composer, md and up, per platform.
      askPlaceholder: "Ask a question…",
      sendHintMac: "⌘ + Enter to send",
      sendHintOther: "Ctrl + Enter to send",
      // The sample file: the ready question under the Ask field, in the sample subject only.
      sampleQuestion: "What do mitochondria do in the cell?",
      send: "Send",
      connectionError: "Connection error.",
      // Big item 7, PR 2b: what the student reads when the model declines
      // the question (/api/agent, stop_reason refusal). Approved by the owner
      // 2026-12-08: docs/copy/ARABIC_STRINGS_app_v19.md.
      refused: "I can't answer this question. Try asking it in a different way.",
      newConversation: "New Conversation",
      noHistory: "No history yet.",
      history: "History",
      // Voice input in Ask (iOS 1.1, item 4e): the app at shell 2 with the
      // KnowFlowSpeech plugin only. Approved by the owner 2026-11-19:
      // docs/copy/ARABIC_STRINGS_app_v13.md.
      voice: {
        start: "Ask with your voice",
        stop: "Stop",
        listening: "Listening. Tap to stop.",
        seconds: "{n} s",
        langAr: "Arabic",
        langEn: "English",
        check: "Check the text, then send it.",
        denied: "KnowFlow cannot hear you. Allow it to use the microphone and speech recognition in Settings, then try again.",
        openSettings: "Open Settings",
        noSpeech: "No words were heard. Try again a little closer to the phone.",
        unsupported: "Your phone cannot turn speech into text in this language. You can type your question.",
        failed: "Your words could not be turned into text. Try again, or type your question.",
        limit: "Stopped after 60 seconds. Check the text, then send it."
      }
    },
    upload: {
      uploadFailed: "We could not confirm that your file was uploaded. Refresh the page to see whether it arrived, and upload it again if it did not.",
      dropHere: "Drop files here or click to upload",
      // Step Redesign-2: the app shows one button; the types and the size are two
      // lines with the Latin list isolated; "tap" on a touch screen.
      uploadButton: "Upload a file",
      typesLabel: "Accepted types",
      sizeLine: "Up to {limit} per file",
      dropHereTouch: "Drop files here or tap to upload",
      // Design "C", PR 3: the upload tile, both lines approved by the owner
      // (docs/copy/ARABIC_STRINGS_app_v5.md).
      fromDevice: "A file from your device",
      fromDeviceDesc: "Any study file works.",
      // Activation 5: under a picked file while the AI permission sheet is open,
      // approved by the owner (docs/copy/ARABIC_STRINGS_app_v8.md).
      awaitingConsent: "Kept here until you answer. Nothing is sent yet.",
      supported: "Supported: PDF, DOCX, PPTX, XLSX, TXT, MD (up to {limit} per file)",
      uploading: "Uploading…",
      // #113. What the student reads during the synchronous wait, in order:
      // the first moments, the expected span, and past the estimate. The
      // estimate is measured (`src/lib/upload-progress.ts`) and said as
      // "usually", never promised. `leaveNote` is true: the service owns the
      // final status, so the material appears after a refresh once it finishes.
      reading: "Reading your file…",
      preparing: "Preparing it for questions…",
      stillWorking: "Still working on it…",
      usuallyAbout: "Usually about {n} seconds for a file this size.",
      leaveNote: "Large files can take a minute or two. You can leave this page; the material appears after a refresh once it finishes.",
      tryAnother: "Choose another file to try again.",
      ready: "Ready ✓",
      error: "Error",
      // DRAFT (the camera screen): docs/copy-drafts/camera_screen.md. `title`
      // and `desc` are the Arabic of the approved upload-sheet artboard; the
      // English twins and every other line are drafts.
      camera: {
        addMaterial: "Add a material",
        title: "Scan pages",
        desc: "Snap a book or notebook and we read the text.",
        hint: "One page per photo, up to {max} pages.",
        firstPage: "Photograph the first page",
        addPage: "Add a page",
        count: "{n} of {max}",
        page: "Page {n}",
        removePage: "Remove page {n}",
        full: "That is {max} pages. Read these first, then photograph the rest.",
        read: "Read the pages",
        preparing: "Preparing the photo…",
        uploading: "Sending the pages… {n} of {total}",
        reading: "Reading the pages…",
        readingNote: "This can take a minute. Keep this screen open.",
        photoUnreadable: "We could not open this photo. Photograph the page again.",
        uploadFailed: "The photos did not arrive. Check your connection and try again.",
        unconfirmed: "We could not confirm that the pages were read. Refresh the screen to see whether the material arrived, and try again if it did not.",
        noneRead: "We could not read any page, so nothing was saved. Photograph the pages in better light and try again.",
        someUnread: "Saved without these pages:",
        problemOpen: "The photo could not be opened.",
        problemNoText: "No text was found on it.",
        problemTooLong: "Its text is too long to read in one photo.",
        problemNotRead: "Not read. Take it again.",
        retry: "Try again",
        close: "Close",
        defaultName: "Photographed pages",
        // The subject a scan from the empty home makes (approved 2026-12-22, app v23).
        subjectName: "My subject"
      }
    }
  }
};
