/**
 * DESIGN "C": THE BEFORE AND AFTER, IN ONE RUN (.github/workflows/design-c.yml).
 * PR 1 was the tokens, the home and the tab bar; PR 2 (the owner-approved
 * artboards Landing.dc.html, Login.dc.html, Prefs.dc.html) is the landing,
 * sign-in and sign-up, Settings' two choices and the subject header.
 *
 * Two builds serve side by side on the runner: BEFORE is the PR's base
 * (main), AFTER is this commit. Both are `next start` of a `next build` with
 * placeholder Supabase values, and every signed-in screen is a design preview
 * route (the real components in the real shell, fixture data, no auth, a 404
 * on production). Nothing is deployed and no production data is read.
 *
 * SAME FONTS, ASSERTED. Both sides render with the SAME static per-weight
 * Rubik files (@fontsource/rubik 5.2.5, weights 400 to 800, installed outside
 * the app): a stylesheet added to each page points `--font-rubik`, the
 * variable the app's type reads, at them, every weight is loaded before the
 * shot, and the run fails unless each page shows the same ten-or-more loaded
 * faces and the body's computed font is the static family. The app itself
 * keeps its next/font Rubik; this pins the renders so a before/after
 * difference can only be the change.
 *
 * ANIMATIONS ENDED. Reduced motion is emulated (the base state is the final
 * state, VISUAL_LANGUAGE.md rule 5), any finite animation still present is
 * finished, and the run fails if one is still running at the shot.
 *
 * WHAT IS SHOT (PR 2), 390 x 844 pt at 2x unless named, the whole page,
 * Arabic and English, light and dark:
 *   - the landing on the web at 390 and at 1280 x 800 (1x, a desk), and the
 *     app's request for it, which the middleware answers with the sign-in
 *     page (the landing has no app twin: Apple 3.1.1(a));
 *   - sign-in and sign-up, on the web and in the app;
 *   - Settings in the app and on the web; a subject in the app;
 *   - the full home in the app (PR 1's screen, as a regression, with its
 *     homeChecks) and the web's About page (it shares the site header and
 *     footer this PR restyles);
 *   - the DEFAULT (no theme asked, no cookie) of the landing, the app's
 *     sign-in and the app's Settings, which must be light on both sides.
 * Each AFTER render is audited in the page (scripts/redesign-built/audit.mjs:
 * text contrast, control edges, 44 pt targets on every phone-width screen,
 * Arabic shaping, the shadow budget, no filter or backdrop-filter); every
 * page's text blocks by lineChecks() (no line of one word, no line that
 * starts with a separator); every page, the home included, by tileChecks()
 * (in a row of tiles the descriptions' first lines at one y within 2 px, no
 * parenthesised group split across lines, the hero title one line per
 * sentence); every app render by appChecks() (no Apple and no
 * Google button) and the app's wording rule (no plan, price, upgrade or free
 * word); the home by homeChecks(). A finding on AFTER fails the run; BEFORE
 * is reported.
 *
 * PR 3 (the subjects, the subject page with its upload tile and material
 * cards, Settings' other sections and About) adds, 390 x 844 at 2x unless
 * named, both languages, both themes, FULL data and EMPTY data where the
 * screen has data:
 *   - the subjects list in the app and on the web, full and empty, and on
 *     the web at 1280 x 800 (a desk), full and empty;
 *   - the subject page in the app and on the web, full and empty: the upload
 *     tile is its idle upload control (the owner's ruling of 2026-11-05: no
 *     one-choice sheet in 1.0, so "the sheet open" is the tile on the page);
 *   - About in the app (its native twin) and on the web, and at 1280;
 *   - Settings as before (the full page, in the app and on the web).
 * Each of them is also read by pr3Checks(): the study buttons ("Summarize
 * this material", "Quiz me on this material", the Arabic pair) one line
 * each; the upload tile there, at least 44 x 44, its title and line one line
 * each, and ONE tap on it opening the file picker once (pickerCheck(), after
 * the shot); no dashed border; no hairline inside a card but the controls'
 * own edges (fields, segmented tracks, the reminder clock) and the delete
 * card's red one, which must be there; no outline (lucide) icon in the parts
 * PR 3 redrew; every Settings section title starts with a clay picture.
 * The PR 2 exception for "Summarize" alone on its line is gone: that button
 * now has a row of its own on a phone and must pass.
 *
 * PR 3, the owner's review of #303, on EVERY page by reviewChecks(): a stat
 * tile's icon is never narrower than 12 px (it was squeezed to 2 px beside
 * "Summarised"); a study kit (label and two chips) is one row that does not
 * wrap or overflow; in a material card's action group the Delete control
 * sits at the row's inline start (left in English, right in Arabic), read on
 * EVERY material card that has one, alone in its row or paired; the web
 * sidebar has no outline icon anywhere (its entries AND its footer: language,
 * appearance, sign out), and its active entry is the gold clay pill
 * (`kf-tab-active`, the gold fill) as on the tab bar. The selectors also
 * match main's markup, so BEFORE shows the defects the checks catch (a
 * witness that they are not blind). The Delete check has its own forced
 * wrong case, deletePlant(), run after the shot on every subject screen:
 * Delete pushed to the row's end must be flagged on every card, or the run
 * fails as blind.
 *
 * PR 4 (Ask, the quiz and the summary; scripts/design-c/pr4.mjs) adds, 390 x
 * 844 at 2x, both languages, both themes, in the app and on the web: Ask
 * empty, Ask with a long conversation typed into the real ChatBox (the page
 * grown so the whole thread shows), Ask's history (the phone's drawer; on a
 * desk at 1280 the history column beside the opened conversation), Ask's two
 * empty states (no subject; no subject Ask can answer from), the AI
 * permission sheet, and on the material card: the study buttons idle, the
 * summary loading, its error, a stored partial summary, the quiz taken with
 * one option picked and its result (right, wrong, blank). The routes those
 * controls call are answered IN THE BROWSER with fixtures (no request
 * reaches a server route), the same on both sides. A card state is shot as
 * that card alone. Each is read by pr4Checks() (no bubble, choice or source
 * text clipped; no outline icon, dashed edge or hairline in the parts PR 4
 * redrew; the quiz's four states by four marker shapes and TRAP 1's right
 * answer on option 0; what ios-signed-in.yml reads still there). Text the
 * page does not choose (an answer, a question, a quiz item, a summary) is
 * not read by lineChecks() or tileChecks(), as a student's own name is not.
 *
 * ACTIVATION FIX 1 (the 2026-11-09 audit) adds the first-run screens the
 * audit could not render, in the app at 390 and on the web at 1280: the home
 * with no subject and with one subject and no file, the new-subject form, and
 * the page a just-created subject opens on. On the app's no-file subject
 * pages firstViewCheck() asserts the upload tile lies wholly in the first
 * 390 x 844 viewport, above the tab bar; firstViewPlant() pushes the tile
 * 900 px down and the check must flag it, or the run fails.
 *
 * ACTIVATION FIX 2 puts the three steps first on a home with no material. On
 * the app's homes with no subject and with one subject and no file,
 * stepsViewCheck() asserts the steps card's title and the next step (step 1,
 * then step 2) lie wholly in the first 390 x 844 viewport above the tab bar;
 * it reads main by structure too, so BEFORE reports where they were.
 * stepsViewPlant() pushes the card 900 px down and must be flagged. The
 * full-data home is also shot on the web at 1280 (home-full-desk).
 *
 * LOGIN FIRST (after activation fix 3): the app's first request, on a fresh
 * device, must land on login (landing-app); BEFORE (main, the sign-up-first
 * rule) lands it on sign-up and reports that. The kf-seen mark is gone, so
 * the old landing-app-seen screen is too. crossLinkRead() reports where each
 * page's link to the other sits in the first view: on login, the full-width
 * "Create account" button. Login and sign-up are also shot on the web at
 * 1280 (login-desk, signup-desk).
 *
 * ACTIVATION FIX 5 adds the screens the audit never rendered (Ask in a
 * subject with no file, the upload's processing, failed, consent-holding and
 * declined states, sign-up's check-inbox notice) and check 13: on the 390 x
 * 844 zero-material Ask screens the way to the subject's upload tile lies in
 * the first view above the tab bar, with its forced case (activation5.mjs).
 * The owner's review of #315 adds check 14: every app render of a drop zone
 * error state has a visible 44 x 44 control in the first view that opens the
 * picker, with its forced case; upload-refused-* renders main's own error
 * state through a real refused pick, so the check is measured on main too.
 * Latin groups (after activation 5) add check 15 on EVERY screen: in right-
 * to-left text, a Latin run of 30 characters or fewer lies on one line and
 * is drawn in its logical order; a finding fails AFTER only inside a drop
 * zone or the AI permission sheet, any other is reported (latin-runs.mjs).
 * The owner's review of fc60340 (design-c 42870265441, "..zip") adds check
 * 15's doubled-dot rule: no two "." drawn in a row where the text has one,
 * with its forced case (fc60340's ".zip" isolate rebuilt in the page); the
 * run fails if no AFTER render exercised that forced case. It also adds
 * upload-mime-app / -desk: the route's real mime refusal "(.pdf)." drawn in
 * the drop zone (activation5.mjs).
 * Audit causes #8 and #3 add the auth-<form>-<id> screens (sign-up and
 * sign-in in the app at 390, the new-password page in Safari at 390, each at
 * 1280): every GoTrue refusal the mapper knows, answered in the page, and
 * CHECK 16 on every sign-up, sign-in, new-password and forgot-password
 * render: an Arabic page's auth error holds an Arabic letter and no Latin
 * sentence of 3+ words, with its forced cases; the run fails if no Arabic
 * AFTER render forced them (auth-errors.mjs).
 *
 * ANDROID AT 360 (android360.mjs) adds the touched screens at 360 x 800, DPR
 * 3, an Android Chrome user agent, on the web (Android has no app), and
 * CHECK 19 (every render: a row of stat tiles keeps its numbers on one
 * bottom) and CHECK 20 (sign-up: the note never ends on one word alone,
 * never splits "كلمة مرور", never overflows, its kept piece fits), each
 * with a forced case the run must catch (check 20 two: a word alone, and on
 * Arabic the term split); check 17 allows the ready
 * question two balanced lines, and its new forced case is main's cut line.
 *
 * THE CAMERA SCREEN (camera.mjs, feat/camera-screen) adds the app at shell 2
 * (KnowFlowApp/2: the upload button, the two-tile sheet, the camera screen
 * empty, with ten pages and after a 422, a material saved without pages, the
 * photos permission sheet; at 390 and at 360) beside shell 1 (build 8) and
 * the web (390 and 1280), which must show today's tile and no camera. CHECK
 * 21 reads the gate, the two equal tiles, the camera title on one line and
 * the pages grid, with a forced case (the title let wrap); CHECK 22 holds
 * every existing drop-zone screen drawn with shell 1 or the web to the SAME
 * picture before and after (3/255 per channel; since 2026-12-18 at most 4
 * stray pixels, none over 6/255: one screen's two raster states, camera.mjs).
 *
 * VOICE INPUT IN ASK (voice.mjs, feat/voice-input) adds the Ask screen at
 * shell 2 with the KnowFlowSpeech plugin stubbed in the page: the mic idle,
 * listening with a partial line, the transcript in the field, each error,
 * the 60 s end and a transcript refused by the route's 413, at 390 and 360;
 * and the gate (shell 2 without the stub, shell 1 and the web with it: no
 * mic). CHECK 27 reads the gate, the composer row (field, mic and Send in one
 * row, no overlap, 44 pt, the field 16 px), the state and the line per view,
 * and that no take called /api/agent, with two forced cases (the mic removed,
 * a mic planted). CHECK 22 now also holds every shell-2 screen that existed
 * before (no stub) and the stubbed shell 1 and web to main's picture.
 *
 * IN-APP RATING (review.mjs, feat/rating-web) adds Settings at shell 2 with
 * the KnowFlowReview plugin stubbed (390 and 360, light and dark) and CHECK 31
 * on its "Rate KnowFlow" row (one, last of Help and legal, Apple's
 * write-review link with no target, one line, 56 px, no 3.1.3(f) word, the
 * Latin names isolated, contrast as the Support row) and on the stub's calls
 * (never `request`), with a forced case per rule; and check 22 on Settings and
 * the quiz result at shell 2 without the stub, shell 1 and the web with it,
 * plus the quiz result at shell 2 with the stub (the trigger runs, reads
 * `storage` on a fresh browser and draws nothing).
 *
 * SIGN IN WITH APPLE (apple.mjs, feat/siwa-web) adds /login and /signup at
 * shell 2 with the KnowFlowApple plugin stubbed (390 and 360), the gate
 * (shell 2 without the stub, shell 1 and the web with it: no button, the same
 * picture as main), and the delete card of an Apple account (the Apple step,
 * the typed email on the web, Apple's refusal, the not-revoked line). CHECK 30
 * reads the button (first, Apple's logo and 39 x 44 frame, the HIG black or
 * white fill per theme, title and page contrast, one-line label), the card's
 * state and the KEEP_TOGETHER_APPLE phrases, with forced cases (contrast,
 * removed, planted, each phrase broken) that must all be flagged. The
 * owner's render review (2026-11-20) added: the Apple step and refusal as
 * blocks of their own (gap, body size), the notice after the deletion alone
 * on the page in a normal card (alone, red), no Apple line ending on "then",
 * "or" or their Arabic twins (a forced break after each word), and main's
 * confirm row: the card of an account without Apple opened by a click on both
 * sides, held to main's picture by check 22.
 *
 * TAP FEEDBACK (tap.mjs, item 4j) adds the five loading screens
 * (/preview/skeleton: the home, the subjects list, a subject, Ask, Settings)
 * in the app at 390, on the web at 360 (Android) and at 1280, and CHECK 32 on
 * each: no text, no spinner, aria-busy, the tab bar or sidebar where the real
 * screen draws it, the first card within 24 px of the real screen's (the
 * real preview loaded in the same tab), with two forced cases (a planted
 * word, the first card pushed 40 px). CHECK 33 presses Summarize, Quiz me,
 * Delete, Rename and Ask's send twice in one task on the existing study and
 * Ask screens after their shot, holds the routes in the page and counts what
 * left it: one each on AFTER, main reported; a planted unguarded button must
 * count two. Every screen that existed before stays held by check 22.
 *
 * THE APP STORE TERMS (terms.mjs, item 4j, store step 1) add /terms opened at
 * the paywall's fragment (#app-store-subscriptions): the web at 390, 360 and
 * 1280 (the section, plain), shell 2 with the KnowFlowStore stub at 390 and
 * 360 (the section inside data-kf-iap="terms"), shell 2 without it and shell
 * 1 at 390 (no section). CHECK 34 on each: the section where expected and
 * nowhere else, its mark, the heading reached in the first half of the view,
 * Apple's EULA linked, no price figure; four forced cases. /terms is the
 * screen this change is about; every other screen stays held by check 22.
 *
 * /pricing IN DESIGN "C" (pricing.mjs, big item 8) adds /pricing on the web
 * at 390, 360 and 1280, the Pro button's checkout error at the same sizes
 * (/preview/pricing?checkout=misconfigured, a 404 on production), and the
 * app's request for /pricing, which must land on /login. CHECK 40 on each web
 * render: Free then Pro with the same six rows and the code's figures, one
 * structure (name, price, rows and button at one offset in each card, one y
 * side by side), every name, price, row and button on one line, no dash and
 * no vague word, the approved error sentence above the button; five forced
 * cases. Every pricing screen is new (same: false); Paddle's script is
 * refused in the page.
 *
 * /privacy AND /refund FROM BUILD 9 (legal.mjs, item 4j, store step 2) add
 * both pages: the web at 390, 360 and 1280 (the App Store pieces, plain),
 * shell 2 with the KnowFlowStore stub at 390 and 360 (each piece marked
 * data-kf-iap with its own name), shell 2 without it at 390 and shell 1 at
 * 390 and 360 (no piece). CHECK 35 on each: the pieces where expected and
 * nowhere else, their marks, no purchase word where build 8 and Android read
 * the page (the forced build-8 rule) and none outside the marks in build 9,
 * no other way to pay and no figure in a piece, Apple's refund address on
 * /refund; five forced cases. The two pages are the screens this change is
 * about; every other screen stays held by check 22.
 *
 * THE PRACTICE TEST (practice.mjs) adds preview/practice: choosing, the test,
 * the result, the day full, a deleted file, a test opened again and no
 * connection. CHECK 77 on every one: no plan named, no key before grading,
 * only ids and choices on the device; seven forced cases.
 *
 * TODAY'S REVIEW OF PAST MISTAKES (mistakes.mjs, G3 PR 2) adds the home
 * with mistakes due (3 at 390 in the app, 360 and 1280 on the web; 111 at
 * 360) and the review screen (questions, result, empty; 390, 360, 1280).
 * CHECK 36 on every home and every review screen: the card iff due, once,
 * outside the two-up row (which keeps the streak and New subject), its pill
 * on one line and its title row one row; the review's states, languages and
 * marks; the app's own lines in a card of the other language in the page's
 * lang, direction and reading start, no line led by a full stop, the quoted
 * answer in an isolate (#364 fix); eight forced cases. Check 31 also reads the review screen at shell 2
 * with the rating stub: no data-kf-review, no KnowFlowReview call. These
 * screens are registered last and held to nothing; every screen that
 * existed (every 0-due home, every quiz screen) stays held by check 22.
 *
 * SUBJECT SETTINGS (subjectsettings.mjs, big item 6 PR 2) adds the settings
 * sheet in four states (a tile chosen, the blank-name sentence, saving,
 * failed; 390, 360, 1280), chosen icons on the subject header, the home, the
 * subjects list (390, 360, 1280) and the Ask header (390, 1280), and the
 * new-subject form after a blank name (390, 1280). CHECK 37: the sheet's
 * dialog, field, one fieldset of 12 named radios (book first), one checked,
 * its caption, tiles of one size >= 44 in 4 or 6 columns, the checked edge
 * >= 3:1, Save and Cancel on one row, each state's line, no word alone; every
 * tile's glyph and fixed tint (the book on its position's); the blank name's
 * sentence; eight forced cases. Every preview/subject screen leaves check 22
 * on purpose (the header's tile now shows at every width); every other
 * screen with null icons (home, list, Ask, the form) stays held.
 *
 * THE SHEET FROM THE PAGE (sheetportal.mjs, CHECK 38) is not a screen of the
 * list: after every render, with motion ON (the only place in design-c), it
 * taps the subject header's tile on preview/subject at 390 and 360, in the
 * app and on the web, ar and en, and asserts the sheet is drawn under <body>
 * (no ancestor its position: fixed is measured from), fills the screen's
 * width inside the screen, its title and name field uncovered, the page held
 * still while it is open and given back on Escape, focus back on the tile.
 * AFTER is judged; BEFORE is the witness; two forced cases on every AFTER
 * case. Its pictures are in sheet-portal/, its rows in report.json.
 *
 * THE SUBJECT DELETE BUTTON AND ITS CONFIRM VIEW (subjectdelete.mjs, CHECK
 * 39; big item 6b, PR 2) is not a screen of the list either: like check 38,
 * motion ON, it taps the tile on preview/subject, ar and en, light and dark,
 * 390 and 360, app and web, and drives the real flow with DELETE answered
 * in the browser: the button inside the portal sheet and >= 44 px, the
 * confirm view replacing the form with focus on its title, Keep giving focus
 * back, Escape and the backdrop closing with zero requests, one press one
 * request, the sheet held open while it runs, each button on one line, the
 * kept phrases glued, nothing clipped; ten forced cases. Its pictures (the
 * form and the confirm view) are in subject-delete/, its rows in
 * report.json. The confirm view's three demo states are also screens of the
 * list (sd-confirm-*, new), for every generic check.
 *
 * ASK STAYS STILL, AND THE BREATH UNDER THE INSET (askscroll.mjs, CHECKS 42
 * AND 43; big item 10, Ask follow-up 2) draws Ask in the app with the
 * iPhone's safe areas emulated (top 59, bottom 34) on both sides, shell 1
 * and 2, at 360, 390, 393 and 430: the page never taller than the viewport
 * and with no scroll range, the conversation's and the page's
 * overscroll-behavior, synthetic touch drags cancelled everywhere but the
 * conversation mid-scroll and the field (check 42); the first line of Ask,
 * Settings, Subjects and the home 8 px under the inset (check 43); four
 * forced cases on every AFTER render. CHECK 22 then holds every other native
 * screen below md to main's picture with the change applied as CSS
 * (SHIFT22_CSS): the breath moved and nothing else.
 *
 * BIG ITEM 10, ASK FOLLOW-UP 3 (askpills.mjs, CHECK 44): the owner's iPhone
 * (393 pt) drew three of eight same-file source pills as "[n]" over "Book 3".
 * A pill never shrinks now and its name is one line ("[n] " and the name, the
 * name cut with an ellipsis where it ends when too long). Check 44, on every
 * Ask screen: the number and the name's first letter on one line, the letter
 * not cut off; one height per line of pills; no pill out of its row. New
 * screens askp-8-360/390/393/430 (eight "Book 3" sources, no page); three
 * forced cases, one of them main's rules with WebKit's half-pixel shortfall,
 * the owner's picture. CHECK 22 then holds every Ask screen it still held (the
 * desk) to main's picture with the pill rules applied as CSS (PILL22_CSS).
 *
 * BIG ITEM 10, ASK FOLLOW-UP 4 (askcited.mjs, CHECK 45): one source pill per
 * file the answer cites, carrying the answer's own markers ("[1] [3] [5] Book
 * 3"); no pill for a file never cited, none under a declined answer, no
 * "Sources" line over an answer that cites nothing. Check 45 types five
 * answers into the real ChatBox (answered in the page) and reads the reopened
 * c7; every fixture must fail on main. The preview's answers now cite their
 * sources, so every Ask screen with an answer changes; askp-8-* move to c8
 * (eight files); #382's pill-rules hold is retired (main has the rules) and
 * ask-history-desk leaves check 22 on purpose.
 *
 * D3, THE WAY TO PRO (homeshift.mjs, CHECKS 49 AND 50; screens in iap.mjs,
 * released from check 22 by PRO_ENTRY_KEYS). CHECK 49: on the home at shell 2
 * with `?iap=live`, a recorder injected before the page loads samples every
 * frame from the first one with the home in it; no card may move, the Pro
 * row is drawn from the first frame where the stubbed KnowFlowStore plugin
 * answers and never where none does; a 103 px push planted after the shot
 * must be flagged. CHECK 50: the sample file refused at the subject limit
 * (`?sample=limit`) has the subjects offer as the refusal's next sibling at
 * shell 2 free, and no offer at shell 1, on the web or for Pro; the offer
 * removed, or planted where none may be, must be flagged.
 *
 * THE SIGN-IN PAGES UNDER THE STATUS BAR (authinset.mjs, CHECK 52, a pass):
 * login, signup, forgot and reset in the iOS app, ar and en, at every
 * iPhone's top inset, keyboard down and up: icon, title and scroller at or
 * under the inset; the web and Android where they were.
 *
 * CAMERA FIRST ON THE EMPTY HOME (camerafirst.mjs, CHECK 53, a pass): the
 * scan card first under the greeting in the iOS app with no subject, one tap
 * to the camera; every other home the same as BEFORE.
 *
 * THE HOME PAGE (landing2.mjs, CHECKS 54 TO 69, a pass): the door of each
 * device, Apple's badge and link, the plans' figures, the phone's bar, no
 * disputed figure, line ends, the file chips and the live question.
 *
 * THE ACCOUNT PAGE (accountpage.mjs, CHECKS 62 AND 63, a pass): Settings in
 * every plan state, on the web, in shell 2, in build 8 and in the Android
 * shell: the plan first under the email, its figures, dates and words, no text
 * cut; and the iPhone's plan card there from the first frame.
 *
 * THE MOMENTS ON THE WAY TO PRO (moments.mjs, CHECKS 70 TO 73, a pass): the
 * limit offer, Pro becoming active and the quiz's marks, driven with motion
 * on: at rest the still picture, nothing with reduced motion, no jump and no
 * layout shift below the offer, each once.
 *
 * SIGN-UP WITH "CONFIRM EMAIL" ON AND OFF (signupconfirm.mjs, CHECK 75).
 * THE PHOTOGRAPHED MATERIAL (photographed.mjs, CHECK 74): the subject page with
 * a scan beside an uploaded file, in the app and on the web, 393 and 360: the
 * line that says what to check, on the scan's card alone, above its actions.
 *
 * Usage: node scripts/design-c/render.mjs --out DIR
 * Env: BEFORE (default http://127.0.0.1:3001), AFTER (default
 *      http://127.0.0.1:3000), CHROME, PUPPETEER_DIR, FONT_DIR (the
 *      @fontsource/rubik package folder). KF_DESIGN_C_ONLY: a regular
 *      expression on the job name (e.g. "a360|subject"): a LOCAL partial run;
 *      the run-wide "was it ever forced" assertions are then reported, not
 *      failed, since the screens that force them may be left out. The run
 *      FAILS at start if it is set while CI or GITHUB_ACTIONS is "true", so a
 *      partial run can never pass a forced case in CI.
 * SHARDS (scripts/design-c/shards.mjs; design-c.yml runs nine at once):
 *      KF_DESIGN_C_SHARD=render-<i>-of-8 renders one slice of the jobs (the
 *      whole list is built first, then sliced), KF_DESIGN_C_SHARD=passes runs
 *      checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73 and no job; either writes <out>/shards/<spec>.json and
 *      judges no run-wide check. `--merge DIR` (the gate) renders nothing: it
 *      refuses a missing, extra or foreign shard state in DIR, proves the
 *      slices are the job list, adds the counters up and runs the run-wide
 *      tail over the sums. `--list FILE` writes the list and its split as JSON
 *      (no browser) and exits. With neither, one process runs everything, as
 *      before. KF_DESIGN_C_ONLY cannot be combined with a shard or the merge.
 */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { kfWording, KF_WORDING_SRC, KF_PURCHASE_SRC } from '../lib/app-wording.mjs';
import { iapScreens, iapCheck, iapPlant, webOfferPlant, WEB_OFFER_KINDS, shellOf, refusalMock, refusalAct, splitButtons, splitPlant, priceCheck, pricePlant, priceExpect, adjacentIsolates, adjacentPlant, keepPaywallList, keepPlant, PAYWALL_SCOPE, PRO_ENTRY_KEYS } from './iap.mjs';
import { audit } from '../redesign-built/audit.mjs';
import { pr4Screens, pr4Mock, pr4Act, pr4Checks, phraseChecks, keepTogetherList, keyRing, pageLabelPlant, g2Rules, latinRules, latinPlant, markerLines, markerPlant, orphanLines, orphanPlant } from './pr4.mjs';
import { activation5Screens, a5Prepare, a5Act, askPathCheck, askPathPlant, dropZoneErrorCheck, dropZoneErrorPlant } from './activation5.mjs';
import { latinRunsCheck, latinRunsPlant } from './latin-runs.mjs';
import { authErrorScreens, authPrepare, authAct, authErrorCheck, authErrorPlant, isAuthPage } from './auth-errors.mjs';
import { sampleScreens, sampleMode, sampleCheck, samplePlant, sampleWholeMode, sampleWholeCheck, sampleWholePlant, sampleWholeRevert } from './sample.mjs';
import { ANDROID as ANDROID_UA, A360 as A360_VIEW } from './android360.mjs';
import { sheetPortalRun, SP_KINDS } from './sheetportal.mjs';
import { subjectDeleteRun, SD_KINDS, SD_WITNESSES, keepSubjectDeleteList } from './subjectdelete.mjs';
import { consentScreens, consentStrings, consentScrimRun, CS_KINDS } from './consentscrim.mjs';
import { authInsetRun, AI_KINDS } from './authinset.mjs';
import { cameraFirstRun, CF_KINDS } from './camerafirst.mjs';
import { accountPageRun, AP_KINDS } from './accountpage.mjs';
import { proMomentsRun, PM_KINDS } from './moments.mjs';
import { landingTwoRun, landingData, L2_KINDS } from './landing2.mjs';
import { android360Screens, statRowCheck, statRowPlant, signupNoteCheck, signupNotePlant, signupTermPlant, chipCutPlant } from './android360.mjs';
import { cameraScreens, cameraCheck, cameraPlant, sameCheck, STRAY, NO_STRAY } from './camera.mjs';
import { voiceScreens, voiceExpect, voiceStubSrc, voiceMock, voiceAct, voiceCheck, voicePlant, voiceStackCheck, voiceStackPlant, keepVoiceList, voicePhraseCheck, voicePhrasePlant } from './voice.mjs';
import { appleScreens, appleExpect, appleStubSrc, appleCheck, applePlant, keepAppleList, appleEndList, appleOpenAct } from './apple.mjs';
import { termsScreens, termsStubSrc, termsExpect, termsCheck, termsPlant, TERMS_KINDS } from './terms.mjs';
import { shiftRecorderSrc, shiftLateSrc, shiftStop, shiftRowRead, shiftJudge, shiftPlant, offerCheck, offerPlant, PLANT_PX as SHIFT49_PX, OFFER50_KINDS } from './homeshift.mjs';
import { legalScreens, legalExpect, legalCheck, legalPlant, LEGAL_KINDS } from './legal.mjs';
import { pricingScreens, pricingData, pricingBlock, pricingExpect, pricingCheck, pricingPlant, PRICING_KINDS } from './pricing.mjs';
import { askWidthScreens, askWidthMeasure, askWidthPlant, askWidthLine, SHARE as ASKW_SHARE } from './askwidth.mjs';
import { askScrollScreens, askScrollMeasure, askScrollPlant, askScrollLine, setInsets, SHIFT22_CSS, BREATH as ASKS_BREATH } from './askscroll.mjs';
import { askPillsScreens, askPillsMeasure, askPillsPlant, askPillsLine, PILL22_CSS, MAIN_PILL_CSS } from './askpills.mjs';
import { askCitedScreens, askCitedMock, askCitedAct, askCitedMeasure, askCitedLine, refusalLines, FIXTURES as ASKC_FIXTURES, REOPEN as ASKC_REOPEN } from './askcited.mjs';
import { rateScreens, rateExpect, rateStubSrc, rateCheck, ratePlant, rateHref, rateDesc, rateLineRules, rateBreakAt, RATE_LINE_KINDS, RATE_KINDS } from './review.mjs';
import { tapScreens, realUrl, skelRead, realRead, skelVerdict, skelPlant, skelPlantCaught, tapHold, tapAct, tapVerdict } from './tap.mjs';
import { mistakesScreens, mistakesExpect, mistakesMock, mistakesAct, mistakesCheck, mistakesPlant, MISTAKES_KINDS } from './mistakes.mjs';
import { practiceScreens, practiceExpect, practiceMock, practiceAct, practiceCheck, practicePlant, PRACTICE_KINDS } from './practice.mjs';
import { signupConfirmScreens, signupConfirmWords, suPrepare, suAct, suTakeHint, signupConfirmCheck, signupConfirmPlant, SU_KINDS } from './signupconfirm.mjs';
import { signupCheckScreens, signupCheckWords, turnstileMock, hcPrepare, hcAct, signupCheckCheck, signupCheckPlant, HC_KINDS, CF_UNREACHABLE } from './signupcheck.mjs';
import { photographedScreens, photographedWords, photographedCheck, photographedPlant, PHOTO_KINDS } from './photographed.mjs';
import { subjectSettingsScreens, subjectSettingsData, subjectSettingsExpect, subjectSettingsAct, subjectSettingsCheck, subjectSettingsPlant, SS_KINDS } from './subjectsettings.mjs';
import { RENDER_SHARDS, allSpecs, parseShard, sliceNames, namesDigest, assertUnique, addInto, loadStates, declaredCounters, STATE_VERSION } from './shards.mjs';

const args = process.argv.slice(2);
const out = resolve(args[args.indexOf('--out') + 1] || 'design-c-renders');
const SIDES = { before: process.env.BEFORE || 'http://127.0.0.1:3001', after: process.env.AFTER || 'http://127.0.0.1:3000' };
const require = createRequire(join(resolve(process.env.PUPPETEER_DIR || '.'), 'noop.js'));
const puppeteer = require('puppeteer-core');
const FONT_DIR = resolve(process.env.FONT_DIR || '.');

// ── The static fonts: the package's own @font-face rules, renamed and re-pointed.
const FAMILY = 'KF Rubik Static';
const FONT_HOST = 'https://kf-fonts.invalid/';
const WEIGHTS = [400, 500, 600, 700, 800];
const fontFiles = new Map();
let fontCss = '';
for (const w of WEIGHTS) {
  const css = readFileSync(join(FONT_DIR, `${w}.css`), 'utf8');
  fontCss += css
    .replace(/font-family:\s*'Rubik'/g, `font-family: '${FAMILY}'`)
    .replace(/url\(\.\/files\/([^)]+)\)/g, (_, f) => { fontFiles.set(f, null); return `url(${FONT_HOST}${f})`; })
    .replace(/,\s*url\([^)]*\.woff\)\s*format\('woff'\)/g, '');
}
for (const f of fontFiles.keys()) {
  const p = join(FONT_DIR, 'files', f);
  if (existsSync(p)) fontFiles.set(f, readFileSync(p));
}
const fontHashes = Object.fromEntries([...fontFiles].filter(([, b]) => b).map(([f, b]) => [f, createHash('sha256').update(b).digest('hex').slice(0, 16)]));
const PIN = `${fontCss}\nhtml { --font-rubik: '${FAMILY}' !important; }`;

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const APP = `${SAFARI} KnowFlowApp/1`;
const DESK = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, hasTouch: false };

// `native`: the app's user agent, so the app's gates apply (appChecks and the
// wording rule). `targets`: the 44 pt rule applies (every phone-width page).
const SCREENS = [];
const add = (key, path, q, ua, opts = {}) => SCREENS.push({ key, path, q, ua, view: PHONE, targets: true, native: ua === APP, ...opts });
add('landing', '', {}, SAFARI);
add('landing-desk', '', {}, DESK, { view: DESKTOP, targets: false });
// Login first: the app's first screen on a FRESH device is login (main sends
// it to sign-up, so BEFORE reports that). `crossLink` reads where the page's
// link to the other page sits in the first 390 x 844 view.
add('landing-app', '', {}, APP, { lands: 'login', crossLink: '/signup' });
add('login-web', 'login', {}, SAFARI);
add('login-app', 'login', {}, APP);
add('signup-web', 'signup', {}, SAFARI);
add('signup-app', 'signup', {}, APP, { crossLink: '/login' });
add('login-desk', 'login', {}, DESK, { view: DESKTOP, targets: false });
add('signup-desk', 'signup', {}, DESK, { view: DESKTOP, targets: false });
add('settings-app', 'preview/settings', { platform: 'native' }, APP);
add('settings-web', 'preview/settings', { platform: 'web' }, SAFARI);
add('subject-app', 'preview/subject', { platform: 'native' }, APP);
add('home-full', 'preview/student-home', { platform: 'native', state: 'full' }, APP);
// PR 3: About's body is now in "C", so every line of it is read.
add('about-web', 'about', {}, SAFARI, { pr3: true });
add('about-app', 'about', {}, APP, { pr3: true });
add('about-desk', 'about', {}, DESK, { view: DESKTOP, targets: false, pr3: true });
// PR 3: the subjects list and the subject page, full and empty, app and web.
add('subjects-app', 'preview/subjects', { platform: 'native' }, APP, { pr3: true });
add('subjects-app-empty', 'preview/subjects', { platform: 'native', state: 'zero' }, APP, { pr3: true });
add('subjects-web', 'preview/subjects', { platform: 'web' }, SAFARI, { pr3: true });
add('subjects-web-empty', 'preview/subjects', { platform: 'web', state: 'zero' }, SAFARI, { pr3: true });
add('subjects-desk', 'preview/subjects', { platform: 'web' }, DESK, { view: DESKTOP, targets: false, pr3: true });
add('subjects-desk-empty', 'preview/subjects', { platform: 'web', state: 'zero' }, DESK, { view: DESKTOP, targets: false, pr3: true });
add('subject-app-empty', 'preview/subject', { platform: 'native', view: 'empty' }, APP, { pr3: true });
add('subject-web', 'preview/subject', { platform: 'web' }, SAFARI, { pr3: true });
add('subject-web-empty', 'preview/subject', { platform: 'web', view: 'empty' }, SAFARI, { pr3: true });
for (const k of ['settings-app', 'settings-web', 'subject-app']) byKeyEarly(k).pr3 = true;
// Activation fix 1 (the 2026-11-09 audit): the first-run screens the audit
// could not render, in the app at 390 and on the web at 1280. The home with
// no subject and with one subject and no file (step 2 then opens that
// subject), the new-subject form, and the page a just-created subject opens
// on. `firstView`: the upload tile fully inside the first 390 x 844 viewport,
// above the tab bar (firstViewCheck), with its forced case (firstViewPlant).
add('home-empty', 'preview/student-home', { platform: 'native' }, APP);
add('home-empty-desk', 'preview/student-home', { platform: 'web' }, DESK, { view: DESKTOP, targets: false });
add('home-one', 'preview/student-home', { platform: 'native', state: 'one' }, APP);
add('home-one-desk', 'preview/student-home', { platform: 'web', state: 'one' }, DESK, { view: DESKTOP, targets: false });
add('new-subject-app', 'preview/new-subject', { platform: 'native' }, APP);
add('new-subject-desk', 'preview/new-subject', { platform: 'web' }, DESK, { view: DESKTOP, targets: false });
add('subject-new-app', 'preview/subject', { platform: 'native', view: 'new' }, APP, { pr3: true, firstView: true });
add('subject-new-desk', 'preview/subject', { platform: 'web', view: 'new' }, DESK, { view: DESKTOP, targets: false, pr3: true });
byKeyEarly('subject-app-empty').firstView = true;
// Activation fix 2: the full-data home on the web too, and on the app's homes
// with no material the steps title and the next step in the first view
// (`stepsView` is the next step's index: 0 with no subject, 1 with one).
add('home-full-desk', 'preview/student-home', { platform: 'web', state: 'full' }, DESK, { view: DESKTOP, targets: false });
byKeyEarly('home-empty').stepsView = 0;
byKeyEarly('home-one').stepsView = 1;
const LONG = pr4Screens(add, { APP, SAFARI, DESK, DESKTOP, PHONE }, resolve('.'));
activation5Screens(add, { APP, SAFARI, DESK, DESKTOP }, byKeyEarly);
authErrorScreens(add, { APP, SAFARI, DESK, DESKTOP });
// The sample file (audit cause 9): its screens and check 17 (sample.mjs).
sampleScreens(add, { APP, DESK, DESKTOP }, byKeyEarly);
// Android at 360 (android360.mjs): the touched screens on the web at 360 x 800.
android360Screens(add);
// The camera screen (camera.mjs): shell 2, shell 1 and the web; check 22 marks the drop-zone screens above.
cameraScreens(add, { APP, SAFARI, DESK, DESKTOP }, SCREENS);
// In-app Pro (iap.mjs): the paywall and its entry points at shell 2; check 22 widened to every build-8 and web screen above.
iapScreens(add, { APP, SAFARI, DESK, DESKTOP }, SCREENS);
// Voice input in Ask (voice.mjs): the stubbed plugin at shell 2, the gate; check 22 widened to every shell-2 screen above.
voiceScreens(add, { APP, SAFARI, DESK, DESKTOP }, SCREENS);
// Commercial gap, step 2 (iap.mjs): the way to Pro on the home and the two limit offers are new
// pictures (main draws no entry and its previews have no `plan=pro` and no `state=limit`), so the
// hold voiceScreens just put on every shell-2 screen is taken off these, by key, and said so.
const ENTRY_RELEASED = [];
for (const s of SCREENS) if (PRO_ENTRY_KEYS.test(s.key)) { s.same = false; ENTRY_RELEASED.push(s.key); }
console.log(`check 22, released on purpose (commercial gap 2, new pictures): ${ENTRY_RELEASED.length} screen(s): ${ENTRY_RELEASED.join(', ') || 'none'}`);
// Big item 10 (V3): the camera screen refused by a limit no longer draws "Try again" beside the way to Pro
// (check 24 reads it). A new picture on purpose, by key, and said so; every other camera screen stays held.
const CAMERA_LIMIT_RELEASED = [];
for (const s of SCREENS) if (/^refusal-camera-/.test(s.key)) { s.same = false; CAMERA_LIMIT_RELEASED.push(s.key); }
console.log(`check 22, released on purpose (big item 10, no "Try again" under a limit): ${CAMERA_LIMIT_RELEASED.length} screen(s): ${CAMERA_LIMIT_RELEASED.join(', ') || 'none'}`);
// Sign in with Apple (apple.mjs): the stubbed plugin at shell 2 on /login, /signup and the delete card; the gate; check 30.
appleScreens(add, { APP, SAFARI });
// In-app rating (review.mjs): the Settings row at shell 2 with the KnowFlowReview stub, the gate on Settings and the quiz result; check 31.
rateScreens(add, { APP, SAFARI });
// Item 4j, tap feedback (tap.mjs): the five loading screens (check 32), after check 22's marking, so they are new
// screens; check 33's double presses ride on the existing study and Ask screens after their shot.
tapScreens(add, { APP, DESK, DESKTOP }, byKeyEarly);
// Item 4j, store step 1 (terms.mjs): /terms with the App Store section, opened at the paywall's fragment; check 34.
// Registered after every module that marks check 22, so /terms (the screen this change is about) is not held to main.
termsScreens(add, { APP, SAFARI, DESK, DESKTOP });
// Item 4j, store step 2 (legal.mjs): /privacy and /refund with their App Store pieces; check 35. Also after check 22's marking.
legalScreens(add, { APP, SAFARI, DESK, DESKTOP });
// Login first (PR #360): /login is the screen this change is about (the full-width Create account button),
// so every /login screen (the Apple gate ones included), and landing-app that now lands there, leaves
// check 22. Registered after every module that adds screens; every other screen stays held.
for (const s of SCREENS) if (s.path === 'login' || s.lands === 'login') s.same = false;
// G3 PR 1 (server half): /privacy gains one sentence ("When you answer a quiz, ...") and its
// "Last updated" date, so every /privacy screen leaves check 22 on purpose. Per screen, and AFTER
// every screen module, so nothing else is released; check 35 still runs on them. On main no /privacy
// screen was held (legal.mjs registers after check 22's marking): this states the exception
// rather than relying on that order.
for (const s of SCREENS) if (s.path === 'privacy') s.same = false;
// G3 PR 2 (mistakes.mjs): the home with mistakes due and the review screen, check 36. Registered LAST,
// after every marking of check 22, and each marked same: false: main draws no card and has no review
// screen. Every screen above (the 0-due homes and every quiz screen) stays held to main's picture.
mistakesScreens(add, { APP, SAFARI, DESK, DESKTOP });
// The practice test (practice.mjs): new screens, check 77. The subject page's card is drawn on its own screens only
// (`?practice=entry`), so every other subject, quiz, summary and review screen stays held to main's picture.
practiceScreens(add, { APP, SAFARI, DESK, DESKTOP });
// Subject settings PR 2 (subjectsettings.mjs): every preview/subject screen leaves check 22 on purpose
// (the header now shows the subject's tile at every width, where main drew the spark book from sm only);
// then the sheet, the chosen icons and the blank-name form, check 37, each new (same: false). Every
// other screen (the home, the list, Ask and the new-subject form, all with null icons) stays held.
for (const s of SCREENS) if (s.path === 'preview/subject') s.same = false;
subjectSettingsScreens(add, { APP, SAFARI, DESK, DESKTOP });
// Item 6b PR 2: the confirm view's demo states (?sheet=delete|deleting|deleteFailed), new screens (same: false; on
// preview/subject, which already leaves check 22), for every generic check. Check 39 (subjectdelete.mjs) drives the real flow.
for (const state of ['delete', 'deleting', 'deleteFailed']) {
  const q = (pf) => ({ platform: pf, view: 'empty', sheet: state });
  add(`sd-confirm-${state}-app`, 'preview/subject', q('native'), APP, { same: false });
  add(`sd-confirm-${state}-web-360`, 'preview/subject', q('web'), SAFARI, { view: A360_VIEW, same: false });
}
// Big item 8 (pricing.mjs): /pricing and its checkout error on the web, the app's request for it; check 40.
// Registered after every marking of check 22, each screen same: false (main's /pricing is the old page).
pricingScreens(add, { APP, SAFARI, DESK, DESKTOP });
// /app, the Meta campaign's destination (2026-12-14): new screens (same: false; main has no such page), for
// every generic check (contrast, 44 pt targets, line breaks, Arabic shaping, Latin runs), at 390, at the owner's
// 393 x 852, at 360 and at a desk; and the app's request for it, which must land on /login (the dashboard's
// bounce), as the landing's and /pricing's do. Its own rules (the response per user agent, the exact link, no
// redirect, WebKit) are scripts/app-page/check.mjs, in app-page.yml.
add('apppage-web', 'app', {}, SAFARI, { same: false });
add('apppage-web-393', 'app', {}, SAFARI, { view: { ...PHONE, width: 393, height: 852, deviceScaleFactor: 3 }, same: false });
add('apppage-web-360', 'app', {}, SAFARI, { view: A360_VIEW, same: false });
add('apppage-desk', 'app', {}, DESK, { view: DESKTOP, targets: false, same: false });
add('apppage-app', 'app', {}, APP, { lands: 'login', same: false });
// Big item 10 (askwidth.mjs): below md the answer card takes the conversation's width, the subject line folds
// away once there is an answer, the composer's bottom padding is 12 px. So every Ask screen below 768 px that
// check 22 held leaves it on purpose (named in the log); every Ask screen at 1280 stays held to main's picture.
// Then check 41's screens, each new (same: false). Registered after every marking of check 22.
const ASKW_RELEASED = [];
for (const s of SCREENS) if (s.path === 'preview/ask' && s.view.width < 768 && s.same) { s.same = false; ASKW_RELEASED.push(s.key); }
console.log(`check 22, released on purpose (big item 10, Ask below md): ${ASKW_RELEASED.length} screen(s): ${ASKW_RELEASED.join(', ') || 'none'}`);
askWidthScreens(add, { APP, SAFARI, DESK, DESKTOP, PHONE, ANDROID: ANDROID_UA, A360: A360_VIEW });
// Big item 10, Ask follow-up 2 (askscroll.mjs): inside the app the breath under the top inset is 8 px on every
// screen (was 20), so every native screen below md that check 22 still holds moves up 12 px. Each leaves the plain
// comparison and is held instead to main's picture WITH the change applied as CSS (SHIFT22_CSS, `shift22`): the
// breath moved and nothing else. Named in the log. Every other web and desk screen stays held to main's picture as it is.
const SHIFT22 = [];
// Chosen by the query AND by the app's user agent: preview/pro draws the native shell whatever its query says. On a
// page without the native shell SHIFT22_CSS matches nothing, so the comparison is check 22's own.
// RETIRED by big item 10, Ask follow-up 3: #381 is on main (c5ac554), so main's own picture has the 8 px breath and
// "main plus the breath" is main as it is. The hold could no longer move one screen, its rule below ("want at least
// one moved") failed every later PR (49067720165), and these screens are held to main's picture as it is again.
// The SHIFT22_CSS path stays, unused, for the next change that moves the native shell.
console.log(`check 22, held to main plus the breath (big item 10, Ask follow-up 2): ${SHIFT22.length} screen(s): ${SHIFT22.join(', ') || 'none'}`);
// Then checks 42 and 43's screens, each new (same: false), with the iPhone's safe areas emulated on both sides.
askScrollScreens(add, { APP, PHONE });
// Big item 10, Ask follow-up 3 (askpills.mjs): a source pill never shrinks and its name is one line. Every Ask screen
// check 22 still holds (the desk) leaves the plain comparison and is held instead to main's picture WITH the pill
// rules applied as CSS (PILL22_CSS, `pill22`): before an Arabic name "[n]" is now shaped as Latin, 0.34 px narrower.
// Named in the log. Then check 44's screens, each new (same: false).
// RETIRED by big item 10, Ask follow-up 4: #382 is on main (37aa8ec), so main's own picture has the pill rules and
// "main plus the pill rules" is main as it is. Its five desk screens are held to main's picture as it is again, but
// one (below). The PILL22_CSS path stays, unused, for the next change that moves the pills.
const PILL22 = [];
console.log(`check 22, held to main plus the pill rules (big item 10, Ask follow-up 3): ${PILL22.length} screen(s): ${PILL22.join(', ') || 'none'}`);
// Big item 10, Ask follow-up 4 (askcited.mjs): a pill is drawn only for a file the answer cites, so the preview's
// answers now cite their sources (long.json, page.tsx). Of the desk Ask screens check 22 holds, ask-history-desk
// opens c2, whose two answers gained their markers: it leaves check 22 on purpose (named in the log). ask-latin-desk
// already cited each of its two files once, so its pills are main's; the other three show no answer.
const ASKC_RELEASED = [];
for (const s of SCREENS) if (s.same && s.key === 'ask-history-desk') { s.same = false; ASKC_RELEASED.push(s.key); }
console.log(`check 22, released on purpose (big item 10, Ask follow-up 4): ${ASKC_RELEASED.length} screen(s): ${ASKC_RELEASED.join(', ') || 'none'}`);
// The home page (landing2.mjs) is held to main by check 22 again: its new look is main's own picture since #408, and
// its motion (landing PR B) must end at exactly that picture. A PR that changes the landing on purpose releases it here
// by name. The same page is also drawn for Android and at 360, for every generic check (contrast, 44 pt targets, line
// breaks), light and dark.
add('landing-360', '', {}, SAFARI, { view: A360_VIEW, same: true });
add('landing-android', '', {}, ANDROID_UA, { same: true });
add('landing-android-360', '', {}, ANDROID_UA, { view: A360_VIEW, same: true });
askPillsScreens(add, { APP, PHONE, ANDROID: ANDROID_UA, A360: A360_VIEW });
// Then check 45's screens, each new (same: false): five answers typed into the real ChatBox and answered in the page,
// and the reopened conversation c7 (the owner's case).
askCitedScreens(add, { APP });
// The consent PR (consentscrim.mjs, check 48): the AI permission sheet's new signed-out state, in the app and in
// Safari, new screens released by key (same: false; main has no such state). Registered after every marking of
// check 22. consent-app and consent-web are not released: the scrim now leaves the sheet open, which no picture
// shows, so they stay held to main's picture; check 48 drives the scrim on them after the screens.
const CONSENT48_RELEASED = consentScreens(add, { APP, SAFARI }, SCREENS);
console.log(`check 22, released on purpose (the consent PR, new screens): ${CONSENT48_RELEASED.length} screen(s): ${CONSENT48_RELEASED.join(', ') || 'none'}`);
// The account page (accountpage.mjs, checks 62 and 63): the states no screen drew before, for every generic check
// (contrast, 44 pt targets, line ends). Its release of the Settings screens from check 22 is gone: main draws the new
// page now. These states are held to main's picture, and so is every app-shell Settings screen (below).
{
  const APP2 = `${SAFARI} KnowFlowApp/2`;
  const S = 'preview/settings';
  add('settings-web-360', S, { platform: 'web' }, SAFARI, { view: A360_VIEW, same: true });
  add('settings-web-desk', S, { platform: 'web' }, DESK, { view: DESKTOP, targets: false, same: true });
  add('settings-pro-web', S, { platform: 'web', plan: 'pro' }, SAFARI, { same: true });
  add('settings-pro-desk', S, { platform: 'web', plan: 'pro' }, DESK, { view: DESKTOP, targets: false, same: true });
  // The way back from a cancellation (#420): main draws the cancelled card now, so that screen is held to main's picture
  // again. Its second step stays out of check 22: on 2026-12-26 one of 28 local pairs of settings-resume-web-360, from the
  // same code on both sides, differed (366 px, worst 18/255; cause not found), and a hold that flakes is worse than none.
  add('settings-cancelling-web-360', S, { platform: 'web', plan: 'cancelling' }, SAFARI, { view: A360_VIEW, same: true });
  add('settings-resume-web-360', S, { platform: 'web', plan: 'confirm' }, SAFARI, { view: A360_VIEW });
  add('settings-resume-web-desk', S, { platform: 'web', plan: 'confirm' }, DESK, { view: DESKTOP, targets: false });
  console.log('check 22, not held (the second step of the way back from a cancellation): 2 screen(s): settings-resume-web-360, settings-resume-web-desk');
  add('settings-both-web', S, { platform: 'web', plan: 'both' }, SAFARI, { same: true });
  add('settings-pro-app2', S, { platform: 'native', plan: 'pro' }, APP2, { native: true, same: true, iap: { shell: 2 } });
  add('settings-both-app2-360', S, { platform: 'native', plan: 'both' }, APP2, { native: true, view: A360_VIEW, same: true, iap: { shell: 2, manage: true, deleteNote: true } });
}
// THE WEB LIMIT OFFER: EVERY APP-SHELL SCREEN IS HELD TO MAIN'S PICTURE AGAIN (check 22), registered LAST, after every
// marking and release above. Each release above let go of a picture its own change made new; those changes are on main
// now, so main's own picture is the new one, and only 80 of the app's screens were still held. The offer this change
// adds is for the web alone, so nothing in a shell may move: not one screen here is released, and a later change that
// moves one names its key below this line. (Check 22 compares pixels: within 3/255 a channel, and at most a few stray
// pixels under 7/255; samePicture.)
const SHELL_HELD = SCREENS.filter((s) => /KnowFlowApp\//.test(s.ua));
for (const s of SHELL_HELD) s.same = true;
console.log(`check 22, every app-shell screen held to main's picture (the web limit offer): ${SHELL_HELD.length} screen(s)`);
// The human check on sign-up (2026-12-29): the app's /privacy names Cloudflare, one new line, so its held screens leave
// check 22, by name; /terms, released once for the minimum age, is on main and held again. The sign-up screens stay held:
// Cloudflare is unreachable in this run, and they must be main's. That line is on main now; the same screens are released
// for the line on where an account was made (2026-12-31, docs/copy-drafts/funnel_records.md). Once it is on main, this
// release can go.
const CF_RELEASED = ['privacy-app2', 'privacy-app2-360', 'privacy-app2-nostub', 'privacy-app1', 'privacy-app1-360'];
{
  const drawn = SHELL_HELD.filter((s) => s.path === 'privacy').map((s) => s.key);
  if (drawn.join() !== CF_RELEASED.join()) throw new Error(`the line on /privacy releases ${CF_RELEASED.join(', ')} from check 22, but the app's /privacy screens are ${drawn.join(', ')}`);
}
for (const s of SHELL_HELD) if (CF_RELEASED.includes(s.key)) s.same = false;
console.log(`check 22, released on purpose (where an account was made, on /privacy): ${CF_RELEASED.length} screen(s): ${CF_RELEASED.join(', ')}`);
// PRO AT 20 SUMMARIES AND 20 QUIZZES (2026-12-27): new pictures on purpose, by key, found by comparing every one of them
// with main's. Two more plan rows and the new lead on the paywall and the account page; the two rows and the note on the
// home page's plans; the new line on the free home's Pro row; the Pro card under a day's summaries or quizzes. Every
// other screen stays held, build 8's (app1) refusals among them. Once this is on main, this release can go.
const CAPS_RELEASED = [
  'settings-web', 'settings-web-360', 'settings-web-desk', 'settings-pro-web', 'settings-pro-desk', 'settings-pro-app2', 'settings-both-web', 'settings-both-app2-360',
  'settings-cancelling-web-360', 'settings-iap-app2', 'settings-iap-app2-360', 'settings-apple-app2', 'settings-apple-app2-360',
  'rate-settings-app2', 'rate-settings-app2-360', 'rate-settings-gate-app2-nostub', 'rate-settings-gate-web-stub', 'asks-title-settings-393', 'asks-title-home-393',
  'apple-delete-step-app2', 'apple-delete-step-app2-360', 'apple-delete-fallback-app2', 'apple-delete-confirm-main-web', 'apple-delete-confirm-main-web-360', 'apple-delete-confirm-main-app2',
  'home-entry-first-app2', 'home-entry-first-app2-360', 'home-entry-free-app2', 'home-entry-free-app2-360', 'home-entry-live-first-app2', 'home-entry-live-free-app2', 'home-entry-live-free-app2-360',
  'home-entry-sample-limit-app2', 'home-entry-sample-limit-app2-360',
  'refusal-summary-daily-app2', 'refusal-summary-daily-app2-360', 'refusal-quiz-daily-app2', 'refusal-quiz-daily-app2-360',
  'landing', 'landing-360', 'landing-desk', 'landing-android', 'landing-android-360',
];
{
  const gone = CAPS_RELEASED.filter((k) => !SCREENS.some((s) => s.key === k && s.same));
  if (gone.length) throw new Error(`the Pro caps release ${gone.join(', ')} from check 22, but no such screen is held`);
}
for (const s of SCREENS) if (CAPS_RELEASED.includes(s.key)) s.same = false;
console.log(`check 22, released on purpose (Pro at 20 summaries and 20 quizzes): ${CAPS_RELEASED.length} screen(s): ${CAPS_RELEASED.join(', ')}`);
// RESTORE PURCHASES AT THE FOOT OF THE PAYWALL (2026-12-31): new pictures on purpose. Every paywall state that can restore
// moved its button; the states that cannot (loading, purchasing, restoring, success, both Pro ones) are held to main's
// picture, 'purchase-unknown' with the moved ones. The release that state had when it was new is gone: main draws it now.
// Once this is on main, this release can go.
const RESTORE_STATES = ['unavailable', 'ready', 'pending', 'failed', 'purchase-unknown', 'verify-failed', 'restore-none', 'restore-failed', 'other-account', 'not-this-account'];
{
  const paywall = SCREENS.filter((s) => /^pro-[a-z-]+-app2(-360|-price-[a-z-]+)?$/.test(s.key) && s.same);
  const moved = paywall.filter((s) => RESTORE_STATES.some((x) => new RegExp(`^pro-${x}-app2`).test(s.key)));
  for (const x of RESTORE_STATES) if (!moved.some((s) => s.key === `pro-${x}-app2`)) throw new Error(`Restore moved in ${x}, but no such screen is held`);
  for (const s of moved) s.same = false;
  console.log(`check 22, released on purpose (Restore Purchases at the foot): ${moved.length} screen(s): ${moved.map((s) => s.key).join(', ')}`);
  console.log(`check 22, the other paywall screens held to main's picture: ${paywall.length - moved.length}: ${paywall.filter((s) => s.same).map((s) => s.key).join(', ')}`);
}
// The photographed material's line (photographed.mjs, check 74): new screens (main has no `view=scanned`). No existing
// screen shows a scan's card, so not one is released: check 22 holding them all is the proof that nothing else moved.
photographedScreens(add, { SAFARI, PHONE, A360: A360_VIEW });
const WORDS74 = photographedWords(resolve('.'));
// The human check's own screens (signupcheck.mjs, check 76), then the confirm-email ones (signupconfirm.mjs, check 75).
signupCheckScreens(add, { SAFARI, PHONE, A360: A360_VIEW });
const WORDS76 = signupCheckWords(resolve('.'));
signupConfirmScreens(add, { SAFARI, PHONE, A360: A360_VIEW });
// One account's own day: main does not know the code `account-day-full`, so it draws the sentence with no way to Pro. The
// shell-2 screens of that one refusal are new pictures, and an upload's has no "try again" in any shell; in build 8
// (app1) the other surfaces stay held to main's picture. The refusal of every Free account together (`ceiling`), which
// main has had since 2026-12-29, is held again.
const CEILING_RELEASED = SCREENS.filter((s) => s.same && /^refusal-([a-z]+-account-app2|upload-account-)/.test(s.key));
for (const s of CEILING_RELEASED) s.same = false;
console.log(`check 22, released on purpose (the refusal of one account's own day, new): ${CEILING_RELEASED.length} screen(s): ${CEILING_RELEASED.map((s) => s.key).join(', ') || 'none'}`);
// THE PRACTICE TEST (2026-12-31): its screens are new, so they leave check 22 with the rest of the app's.
for (const s of SCREENS) if (s.practice) s.same = false;
const WORDS75 = signupConfirmWords(resolve('.'));
// Check 45's refusal line, both locales, read from the dictionaries (askcited.mjs).
const REFUSED45 = refusalLines(resolve('.'), readFileSync, join);
// Check 45 (askcited.mjs): per fixture, the BEFORE renders it ran on and those where main failed it (it must, every one).
const askcMain = {};
const PRICING40 = pricingData(resolve('.'));
// Check 37's expectations: the approved strings and the fixed tints, read from the app's own files.
const SS37 = subjectSettingsData(resolve('.'));
// Check 31: the one write-review URL, read from src/lib/review/bridge.ts.
const HREF31 = rateHref(resolve('.'));
// Check 31's line rules (fix 2 of #345): the approved description, read from en.ts and ar.ts.
const DESC31 = rateDesc(resolve('.'));
const KEEP = keepTogetherList(resolve('.'));
// Check 26 (iap.mjs): the paywall's own protected phrases, read inside [data-kf-iap="paywall"] only.
const KEEP26 = keepPaywallList(resolve('.'));
if (!KEEP26.length) throw new Error('check 26: no KEEP_TOGETHER_PAYWALL list in src/lib/keep-together.ts');
const KEEP29 = keepVoiceList(resolve('.'));
if (!KEEP29.length) throw new Error('check 29: no KEEP_TOGETHER_VOICE list in src/lib/keep-together.ts');
// Check 30 (apple.mjs): the Apple lines' own kept phrases.
const KEEP30 = keepAppleList(resolve('.'));
if (!KEEP30.length) throw new Error('check 30: no KEEP_TOGETHER_APPLE list in src/lib/keep-together.ts');
// Check 30: the words no Apple line may end on.
const ENDS30 = appleEndList(resolve('.'));
if (ENDS30.length !== 4) throw new Error('check 30: APPLE_NO_LINE_END in src/lib/keep-together.ts is not four words');
// Check 18's protected units: the keep-together phrases, the kept names (KEEP_WHOLE) and "Anthropic".
const KEEP18 = [...KEEP, ...[...(/KEEP_WHOLE = \[([^\]]*)\]/.exec(readFileSync(resolve('src/lib/keep-together.ts'), 'utf8'))?.[1] || '').matchAll(/'([^']+)'/g)].map((x) => x[1]), 'Anthropic'];
const byKey = (k) => SCREENS.find((x) => x.key === k);
function byKeyEarly(k) { return SCREENS.find((x) => x.key === k); }

// KNOWN, NAMED AND REPORTED, NOT FAILED: a finding in a part of a screen this
// PR may not touch. Each is printed and written to the report under `known`,
// with its reason; nothing else is let through.
// PR 3: the one PR 2 exception (the Summary section's "Summarize" alone on
// its line at 390 pt) is fixed and removed; nothing is let through.
// Activation fix 5: the check-inbox notice's one-word Arabic line was known
// at 6ad142e; the owner's review of #315 balanced the notice, so it is held
// by check 1 like every other line and nothing is let through.
const KNOWN = [
  // #400's keyboard-up layout paints the ground around the button that finishes a form (globals.css, data-kf-kb-stick):
  // a flat ring over its three clay layers. Main draws the same; these are the only renders here with that layout up.
  { screen: /-su-typing-app2-/, finding: /^4 shadow layers on button\.pressable/, why: "the keyboard-up layout's flat ring around the sticky button (#400), the same on main" },
  // In-app Pro (iap.mjs): an account that bought Pro in build 9 and opens build 8.
  // The Pro plan card's status (owner ruling, Step Wording-1: Pro-only management
  // wording stays in the app) and the App Store lines (R1; R2 is Apple 5.1.1(v))
  // name the subscription. Build 8 cannot buy, so only such an account sees this.
  { screen: /-settings-apple-app1$/, finding: /^wording \[/, why: 'build 8, Pro bought in build 9: Pro-only management wording (owner ruling) and the 5.1.1(v) line' },
  // #338 review renders (design-c 44380662481): the Ask bubble breaks "الذكاء / الاصطناعي" in the Arabic AI-allowance
  // refusal on EVERY shell, main included (BEFORE shows it). ChatBox does not keep-together a refusal; fixing it changes
  // the web and build 8 picture, which this PR must keep byte-identical, so it is the owner's call (report, follow-up).
  { screen: /^ar-(light|dark)-refusal-ask-allowance-(app1|app2|app2-360|web|web-360|web-desk)$/, finding: /^pr4: the phrase "الذكاء الاصطناعي" splits across/, why: 'pre-existing on main: ChatBox does not keep-together the refusal sentence; fix proposed, owner decides (shell 1 and the web stay byte-identical here)' },
];

const JOBS = [];
// `only` (apple.mjs's gate screens): a screen drawn in some of the four combinations only.
for (const locale of ['ar', 'en']) for (const theme of ['light', 'dark']) for (const s of SCREENS) if (!s.only || s.only(locale, theme)) JOBS.push({ locale, theme, s, name: `${locale}-${theme}-${s.key}` });
// The default: no ?theme=, no cookie (a fresh browser context per job). Light
// on both sides since PR 1 (main has had it since #299).
for (const locale of ['ar', 'en']) for (const k of ['landing', 'login-app', 'settings-app']) JOBS.push({ locale, theme: null, s: byKey(k), name: `${locale}-default-${k}` });
// A partial run downgrades the run-wide forced-case assertions, so it is refused in CI (owner's review of #328).
if (process.env.KF_DESIGN_C_ONLY && (process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true')) {
  console.log(`FAIL KF_DESIGN_C_ONLY is set (${JSON.stringify(process.env.KF_DESIGN_C_ONLY)}) while CI=${process.env.CI ?? ''} GITHUB_ACTIONS=${process.env.GITHUB_ACTIONS ?? ''}: a partial run is local only; unset it`);
  process.exit(1);
}
const ONLY = process.env.KF_DESIGN_C_ONLY ? new RegExp(process.env.KF_DESIGN_C_ONLY) : null;
if (ONLY) JOBS.splice(0, JOBS.length, ...JOBS.filter((j) => ONLY.test(j.name)));
if (ONLY) console.log(`KF_DESIGN_C_ONLY=${ONLY.source}: a partial local run of ${JOBS.length} job(s); the run-wide forced-case assertions are reported, not failed`);

// SHARDS (scripts/design-c/shards.mjs, design-c.yml). The whole list above is
// built on every machine; only now does a shard keep its slice. A shard
// (KF_DESIGN_C_SHARD=render-<i>-of-<n> or passes) writes its counters to
// <out>/shards/<spec>.json instead of judging the run-wide tail; the gate
// (--merge DIR) renders nothing, checks the shards' states and runs the tail
// over their sums. --list prints the split (no browser) and exits.
const ALL_NAMES = JOBS.map((j) => j.name);
assertUnique(ALL_NAMES);
const JOB_INDEX = new Map(ALL_NAMES.map((x, k) => [x, k]));
const SHARD = parseShard(process.env.KF_DESIGN_C_SHARD);
const MERGE_DIR = args.includes('--merge') ? resolve(args[args.indexOf('--merge') + 1]) : null;
if ((SHARD || MERGE_DIR) && ONLY) { console.log('FAIL KF_DESIGN_C_ONLY is a local partial run: it cannot be combined with a shard or the merge'); process.exit(1); }
if (SHARD && MERGE_DIR) { console.log('FAIL a shard renders, the merge does not: KF_DESIGN_C_SHARD and --merge together'); process.exit(1); }
if (SHARD?.kind === 'render' && SHARD.n !== RENDER_SHARDS) { console.log(`FAIL ${SHARD.spec}: this split has ${RENDER_SHARDS} render shards (shards.mjs RENDER_SHARDS)`); process.exit(1); }
// The registry of the run-wide counters the merge adds up. Every counter
// declared in the block before shoot() must be here (declaredCounters reads
// the source), or no run starts: an unregistered counter would read zero in
// the gate.
const COUNTER_NAMES = ['results', 'failures', 'fontSets', 'dottedForced', 'authForced', 'sampleForced', 'wholeForced', 'a360Forced', 'askwForced', 'asksForced', 'shift22Seen', 'askpForced', 'pill22Seen', 'same22Forced', 'cameraForced', 'iapForced', 'webOfferForced', 'priceForced', 'splitForced', 'adjacentForced', 'keepForced', 'sameSeen', 'voiceForced', 'stackForced', 'phraseForced', 'appleForced', 'rateForced', 'termsForced', 'photoForced', 'suForced', 'hcForced', 'shiftForced', 'offerForced', 'legalForced', 'pricingForced', 'mistakesForced', 'practiceForced', 'ssForced', 'skelForced', 'tapSeen'];
{
  const declared = declaredCounters(readFileSync(new URL(import.meta.url), 'utf8'));
  const unregistered = declared.filter((x) => !COUNTER_NAMES.includes(x));
  const gone = COUNTER_NAMES.filter((x) => !declared.includes(x));
  if (unregistered.length || gone.length) { console.log(`FAIL the shard merge's counter registry is out of date: declared but not registered ${JSON.stringify(unregistered)}, registered but not declared ${JSON.stringify(gone)} (render.mjs COUNTER_NAMES)`); process.exit(1); }
}
if (args.includes('--list')) {
  const shards = allSpecs().map((spec) => { const p = parseShard(spec); const names = p.kind === 'render' ? sliceNames(ALL_NAMES, p.i, p.n) : []; return { spec, count: names.length, names }; });
  // --list FILE: the split as JSON, written to FILE (the screen registration above prints to stdout).
  const listFile = resolve(args[args.indexOf('--list') + 1] || 'design-c-list.json');
  writeFileSync(listFile, JSON.stringify({ total: ALL_NAMES.length, digest: namesDigest(ALL_NAMES), names: ALL_NAMES, passes: ['sheet-portal', 'subject-delete', 'consent-scrim'], fontHashes, shards }, null, 2) + '\n');
  console.log(`list: ${ALL_NAMES.length} job(s) in ${allSpecs().length} shard(s), sha256 of the names ${namesDigest(ALL_NAMES)}, written to ${listFile}`);
  process.exit(0);
}
if (SHARD) {
  const keep = SHARD.kind === 'render' ? new Set(sliceNames(ALL_NAMES, SHARD.i, SHARD.n)) : new Set();
  JOBS.splice(0, JOBS.length, ...JOBS.filter((j) => keep.has(j.name)));
  console.log(`shard ${SHARD.spec}: ${JOBS.length} of ${ALL_NAMES.length} job(s)${SHARD.kind === 'passes' ? ', and the passes of checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73' : ''}; the run-wide checks are judged by the gate (--merge)`);
}
// The six browser passes (shards.mjs PASS_NAMES) run unsharded, or on the passes shard; never on a render shard or in the gate.
const RUN_PASSES = !MERGE_DIR && (!SHARD || SHARD.kind === 'passes');

/**
 * THE HOME'S LAYOUT, ASSERTED (the owner's review of PR #299, 2026-11-04).
 * Run in the page on every home render; a finding on AFTER fails the run.
 *   1. the allowance: three meters in ONE row of equal columns, each caption
 *      one line and inside its column;
 *   2. the ask card: no line of one word in its title or its description;
 *   3. the two-up row: the icon boxes, the titles and the lines at the same
 *      height and size in both cards, each card one description;
 *   4. no outline (lucide) icon left on the home but the plan pill's spark;
 *   5. the recent-activity list without a border or a divider;
 *   6. the greeting's button: a 44 pt avatar with one letter, named;
 *   7. (round 3) in EVERY text block of the home, full and empty: no line of
 *      one word, no line starting with a separator; no outline illustration;
 *      the empty recent-activity well a clay inset without a border.
 */
function homeChecks() {
  const out = [];
  // BEFORE (main) has no markers: the checks then read main's home root by its
  // class, so the before report shows what the line checks catch there (a
  // witness that they are not vacuous). Only AFTER is gated.
  const marked = document.querySelector('[data-kf-home]');
  const home = marked || document.querySelector('main div.max-w-6xl');
  if (!home) return ['no home root'];
  if (!marked) out.push('no [data-kf-home] (main): read by class');
  const r = (el) => el.getBoundingClientRect();
  const near = (a, b) => Math.abs(a - b) <= 1;
  // 1
  const meters = [...home.querySelectorAll('[data-kf-meter]')];
  if (meters.length !== 3) out.push(`allowance: ${meters.length} meters, want 3`);
  else {
    const rs = meters.map(r);
    if (!rs.every((x) => near(x.top, rs[0].top))) out.push(`allowance: meters not in one row (tops ${rs.map((x) => x.top.toFixed(0)).join(', ')})`);
    if (!rs.every((x) => near(x.width, rs[0].width))) out.push(`allowance: columns not equal (${rs.map((x) => x.width.toFixed(0)).join(', ')})`);
    for (const m of meters) {
      const c = m.querySelector('[data-kf-caption]');
      const lh = parseFloat(getComputedStyle(c).lineHeight);
      if (r(c).height > lh * 1.5) out.push(`allowance: caption "${c.textContent}" on more than one line`);
      if (c.scrollWidth > m.clientWidth + 0.5 || r(c).width > r(m).width + 0.5) out.push(`allowance: caption "${c.textContent}" wider than its column (${c.scrollWidth} > ${m.clientWidth})`);
    }
  }
  // 2
  for (const sel of ['[data-kf-ask-title]', '[data-kf-ask-desc]']) {
    const el = home.querySelector(sel);
    if (!el) { out.push(`ask: no ${sel}`); continue; }
    const lines = new Map();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const re = /\S+/g;
      for (let m = re.exec(n.data); m; m = re.exec(n.data)) {
        const range = document.createRange();
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        const top = Math.round(range.getClientRects()[0]?.top ?? -1);
        const key = [...lines.keys()].find((k) => Math.abs(k - top) <= 3) ?? top;
        lines.set(key, [...(lines.get(key) || []), m[0]]);
      }
    }
    const ls = [...lines.values()];
    if (ls.length > 1 && ls.some((l) => l.length === 1)) out.push(`ask: a line of one word in ${sel}: ${ls.map((l) => l.join(' ')).join(' / ')}`);
  }
  // 3
  const cards = [...home.querySelectorAll('[data-kf-twoup]')];
  if (cards.length !== 2) out.push(`two-up: ${cards.length} cards, want 2`);
  else {
    for (const part of ['icon', 'title', 'line']) {
      const [a, b] = cards.map((c) => c.querySelector(`[data-kf-twoup-${part}]`));
      if (!a || !b) { out.push(`two-up: no ${part} in a card`); continue; }
      if (!near(r(a).top, r(b).top)) out.push(`two-up: ${part} tops differ (${r(a).top.toFixed(1)} vs ${r(b).top.toFixed(1)})`);
      if (part !== 'title' && !near(r(a).height, r(b).height)) out.push(`two-up: ${part} heights differ (${r(a).height.toFixed(1)} vs ${r(b).height.toFixed(1)})`);
    }
    const pads = cards.map((c) => getComputedStyle(c).paddingTop);
    if (pads[0] !== pads[1]) out.push(`two-up: top padding ${pads.join(' vs ')}`);
    for (const c of cards) if (c.querySelectorAll('p').length !== 2) out.push(`two-up: a card has ${c.querySelectorAll('p').length} paragraphs (a title and one line wanted)`);
  }
  // 4
  const outline = [...home.querySelectorAll('svg.lucide')].filter((s) => !s.classList.contains('lucide-sparkles'));
  if (outline.length) out.push(`icons: ${outline.length} outline icon(s): ${[...new Set(outline.map((s) => [...s.classList].find((c) => c.startsWith('lucide-')) || 'lucide'))].join(', ')}`);
  // 5
  const list = home.querySelector('[data-kf-activity]');
  if (list) {
    for (const el of [list, ...list.children]) {
      const cs = getComputedStyle(el);
      const bw = ['Top', 'Right', 'Bottom', 'Left'].map((s) => parseFloat(cs[`border${s}Width`]) || 0);
      if (bw.some((w) => w > 0)) out.push(`recent activity: a border on ${el.tagName.toLowerCase()} (${bw.join('/')})`);
    }
  }
  const well = home.querySelector('[data-kf-activity-empty]');
  if (well) {
    const cs = getComputedStyle(well);
    const bw = ['Top', 'Right', 'Bottom', 'Left'].map((s) => parseFloat(cs[`border${s}Width`]) || 0);
    if (bw.some((w) => w > 0)) out.push(`recent activity: the empty well has a border (${bw.join('/')})`);
    if (!/inset/.test(cs.boxShadow)) out.push('recent activity: the empty well is not a clay inset');
  }
  // 4b. no outline spot illustration (illustrations/index.tsx) left on the home
  const drawn = [...home.querySelectorAll('[data-illustration]')].map((e) => e.getAttribute('data-illustration'));
  if (drawn.length) out.push(`icons: outline illustration(s) ${drawn.join(', ')}`);
  // 7. EVERY text block of the home (round 3, 2026-11-04): no line of one word
  //    when the block wraps, and no line that starts with a separator, judged
  //    by the logical first word and by the visual leading word (RTL aware).
  const SEP = /^[·•]/;
  // Each text node belongs to its NEAREST block (the first ancestor whose
  // display is not inline-something), so a block's lines hold only its own
  // words, never those of a block nested inside it.
  const blocks = new Map();
  const tw = document.createTreeWalker(home, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!n.data.trim()) continue;
    const el = n.parentElement;
    if (el.closest('svg, .sr-only, [aria-hidden="true"]')) continue;
    let b = el;
    while (b !== home && getComputedStyle(b).display.startsWith('inline')) b = b.parentElement;
    blocks.set(b, [...(blocks.get(b) || []), n]);
  }
  for (const [b, nodes] of blocks) {
    const words = [];
    for (const n of nodes) {
      const re = /\S+/g;
      for (let m = re.exec(n.data); m; m = re.exec(n.data)) {
        const range = document.createRange();
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        const rc = range.getClientRects()[0];
        if (rc && rc.width > 0) words.push({ w: m[0], top: rc.top, bottom: rc.bottom, left: rc.left, right: rc.right, mid: (rc.top + rc.bottom) / 2 });
      }
    }
    // Lines by vertical overlap (a 19 pt number and its 12 pt "of 10" share a line).
    const lines = [];
    for (const w of words) {
      const line = lines.find((l) => w.mid >= l.top && w.mid <= l.bottom);
      if (line) { line.words.push(w); line.top = Math.min(line.top, w.top); line.bottom = Math.max(line.bottom, w.bottom); }
      else lines.push({ top: w.top, bottom: w.bottom, words: [w] });
    }
    const rtl = getComputedStyle(b).direction === 'rtl';
    const name = `${b.tagName.toLowerCase()} "${b.textContent.trim().slice(0, 40)}"`;
    if (lines.length > 1) {
      for (const l of lines) if (l.words.length === 1) out.push(`lines: one word alone ("${l.words[0].w}") in ${name}`);
    }
    for (const l of lines) {
      const visual = [...l.words].sort((a, c) => (rtl ? c.right - a.right : a.left - c.left))[0];
      if (SEP.test(l.words[0].w) || SEP.test(visual.w)) out.push(`lines: a line starts with a separator in ${name}`);
    }
  }
  // 6
  const av = home.querySelector('header a[href$="/dashboard/settings"]');
  if (!av) out.push('avatar: no Settings link in the greeting');
  else {
    const b = r(av);
    if (!(near(b.width, 44) && near(b.height, 44))) out.push(`avatar: ${b.width.toFixed(0)} x ${b.height.toFixed(0)}, want 44 x 44`);
    if (!/^\S$/u.test(av.textContent.trim())) out.push(`avatar: text "${av.textContent.trim()}", want one letter`);
    if (!av.getAttribute('aria-label')) out.push('avatar: no aria-label');
    if (av.querySelector('svg')) out.push('avatar: still draws an icon');
  }
  return out;
}

/**
 * EVERY TEXT BLOCK OF THE PAGE (PR 2, the owner's rule of 2026-11-04 for the
 * home, now on every screen): no line of one word when the block wraps, and
 * no line that starts with a separator, judged by the logical first word and
 * by the visual leading word (RTL aware). The same rule as homeChecks() 7.
 * A student's own text (a subject or file name, `[data-username]`) is not
 * read: three words of a name at the large title's size cannot always avoid
 * a word alone, and the page does not choose them. Self-contained: it runs
 * in the page; `scope` limits it to the elements a selector names.
 */
function lineChecks(scope) {
  const out = [];
  for (const root of scope ? [...document.querySelectorAll(scope)] : [document.body]) out.push(...linesIn(root));
  return out;
  function linesIn(root) {
  const out = [];
  const SEP = /^[·•]/;
  const blocks = new Map();
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!n.data.trim()) continue;
    const el = n.parentElement;
    if (!el || el.closest('svg, script, style, noscript, .sr-only, [aria-hidden="true"], [hidden], [data-kf-generated], [data-kf-bubble], [data-kf-summary] > p[dir="auto"]')) continue;
    let b = el;
    while (b !== root && getComputedStyle(b).display.startsWith('inline')) b = b.parentElement;
    // PR 4: a student's name is read for its PLACE, never judged itself: its
    // words count toward the line they sit on, so "Microeconomics simply."
    // is a line of two words, not "simply." alone (scratch run 42103571385
    // flagged exactly that), and a name's own word is never a finding.
    n.kfName = !!el.closest('[data-username]');
    blocks.set(b, [...(blocks.get(b) || []), n]);
  }
  for (const [b, nodes] of blocks) {
    const words = [];
    for (const n of nodes) {
      const re = /\S+/g;
      for (let m = re.exec(n.data); m; m = re.exec(n.data)) {
        const range = document.createRange();
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        const rc = range.getClientRects()[0];
        if (rc && rc.width > 0) words.push({ w: m[0], name: n.kfName, top: rc.top, bottom: rc.bottom, left: rc.left, right: rc.right, mid: (rc.top + rc.bottom) / 2 });
      }
    }
    const lines = [];
    for (const w of words) {
      const line = lines.find((l) => w.mid >= l.top && w.mid <= l.bottom);
      if (line) { line.words.push(w); line.top = Math.min(line.top, w.top); line.bottom = Math.max(line.bottom, w.bottom); }
      else lines.push({ top: w.top, bottom: w.bottom, words: [w] });
    }
    const rtl = getComputedStyle(b).direction === 'rtl';
    const name = `${b.tagName.toLowerCase()} "${b.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
    if (lines.length > 1) for (const l of lines) if (l.words.length === 1 && !l.words[0].name) out.push(`one word alone ("${l.words[0].w}") in ${name}`);
    for (const l of lines) {
      const visual = [...l.words].sort((a, c) => (rtl ? c.right - a.right : a.left - c.left))[0];
      if (SEP.test(l.words[0].w) || SEP.test(visual.w)) out.push(`a line starts with a separator in ${name}`);
    }
  }
  return out;
  }
}

/**
 * ROWS, GROUPS AND THE HERO (the owner's review of PR 2, 2026-11-05), on
 * EVERY page of the run, the home included. Self-contained: it runs in the
 * page and returns { findings, measured } so the report states what it read
 * even when nothing fails.
 *   1. ROWS: a tile or card is a child of a grid or a row flexbox that holds
 *      a heading (h1 to h6) and, after it, a paragraph (its description).
 *      Children are grouped into rows by their top (2 px); in each row of two
 *      or more tiles, the description's FIRST LINE starts at the same y in
 *      every tile, within 2 px.
 *   2. GROUPS: in every text block (the blocks lineChecks() reads, the same
 *      exclusions), a parenthesised group "( ... )" never splits across two
 *      lines.
 *   3. THE HERO TITLE (where the page has one, `[data-kf-hero-title]`): one
 *      line per sentence, each sentence on its own line.
 */
function tileChecks() {
  const findings = [];
  const measured = { rows: 0, tiles: 0, groups: 0, heroLines: null };
  const SKIP = 'svg, script, style, noscript, .sr-only, [aria-hidden="true"], [hidden], [data-username], [data-kf-generated], [data-kf-bubble], [data-kf-summary] > p[dir="auto"]';
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const firstLineTop = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    return rects.length ? Math.min(...rects.map((r) => r.top)) : null;
  };
  // The distinct lines a range covers: rects grouped by their vertical middle.
  const linesOf = (range) => {
    const lines = [];
    for (const r of range.getClientRects()) {
      if (!(r.width > 0 && r.height > 0)) continue;
      const mid = (r.top + r.bottom) / 2;
      const l = lines.find((x) => mid >= x.top && mid <= x.bottom);
      if (l) { l.top = Math.min(l.top, r.top); l.bottom = Math.max(l.bottom, r.bottom); } else lines.push({ top: r.top, bottom: r.bottom });
    }
    return lines.length;
  };
  const label = (el) => `${el.tagName.toLowerCase()} "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)}"`;

  // 1. Rows of tiles.
  for (const box of document.body.querySelectorAll('*')) {
    if (box.closest(SKIP)) continue;
    const cs = getComputedStyle(box);
    const isRowBox = cs.display.endsWith('grid') || (cs.display.endsWith('flex') && cs.flexDirection.startsWith('row'));
    if (!isRowBox) continue;
    const tiles = [];
    for (const child of box.children) {
      if (!visible(child)) continue;
      const heading = child.querySelector('h1, h2, h3, h4, h5, h6');
      if (!heading || !visible(heading)) continue;
      const desc = [...child.querySelectorAll('p')].find((p) => visible(p) && !p.closest(SKIP) && p.textContent.trim() && (heading.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING) && !heading.contains(p));
      if (!desc) continue;
      tiles.push({ top: child.getBoundingClientRect().top, desc, y: firstLineTop(desc) });
    }
    const rows = [];
    for (const t of tiles) {
      const row = rows.find((r) => Math.abs(r[0].top - t.top) <= 2);
      if (row) row.push(t); else rows.push([t]);
    }
    for (const row of rows) {
      if (row.length < 2) continue;
      measured.rows++;
      measured.tiles += row.length;
      const ys = row.map((t) => t.y).filter((y) => y !== null);
      const spread = Math.max(...ys) - Math.min(...ys);
      if (spread > 2) findings.push(`a row of ${row.length} in ${label(box)}: the descriptions' first lines start ${spread.toFixed(1)} px apart (${row.map((t) => `${label(t.desc)} at ${t.y.toFixed(1)}`).join('; ')})`);
    }
  }

  // 2. Parenthesised groups, per text block.
  const blocks = new Map();
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!n.data.trim()) continue;
    const el = n.parentElement;
    if (!el || el.closest(SKIP)) continue;
    let b = el;
    while (b !== document.body && getComputedStyle(b).display.startsWith('inline')) b = b.parentElement;
    blocks.set(b, [...(blocks.get(b) || []), n]);
  }
  for (const [b, nodes] of blocks) {
    let text = '';
    const at = [];
    for (const n of nodes) { at.push({ n, start: text.length }); text += n.data; }
    const locate = (i) => { let k = at.length - 1; while (k > 0 && at[k].start > i) k--; return [at[k].n, i - at[k].start]; };
    const re = /\([^()]*\)/g;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const range = document.createRange();
      range.setStart(...locate(m.index));
      range.setEnd(...locate(m.index + m[0].length - 1));
      range.setEnd(range.endContainer, range.endOffset + 1);
      measured.groups++;
      const n = linesOf(range);
      if (n > 1) findings.push(`the group "${m[0]}" splits across ${n} lines in ${label(b)}`);
    }
  }

  // 3. The hero title, one line per sentence.
  const hero = document.querySelector('[data-kf-hero-title]');
  if (hero) {
    const spans = [...hero.children];
    const range = document.createRange();
    range.selectNodeContents(hero);
    measured.heroLines = linesOf(range);
    for (const s of spans) {
      const r = document.createRange();
      r.selectNodeContents(s);
      if (linesOf(r) !== 1) findings.push(`hero title: the sentence "${s.textContent.trim()}" takes ${linesOf(r)} lines`);
    }
    if (measured.heroLines !== spans.length) findings.push(`hero title: ${measured.heroLines} lines for ${spans.length} sentences`);
  }
  return { findings, measured };
}

/**
 * PR 3, IN THE PAGE (every PR 3 screen; a finding on AFTER fails the run).
 * Self-contained; returns { findings, measured }.
 *   1. the study buttons: each one line, nothing clipped;
 *   2. the upload tile (subject screens): present, >= 44 x 44, its title and
 *      its line one line each;
 *   3. no dashed border on any visible element;
 *   4. no hairline inside a card or the About body: a visible border (any
 *      width, a colour that is not transparent) is a finding unless it is a
 *      control's own edge (input, select, textarea, a segmented track or
 *      option, the reminder clock, a switch track) or the delete card's red;
 *   5. no outline (lucide) icon in the parts PR 3 redrew: the subject cards,
 *      the empty subjects card, a material card's head and study kit, the
 *      upload tile, every Settings section title, the About body;
 *   6. Settings: every section title carries a clay picture (.section-icon
 *      with an svg), and the delete card keeps a solid red border.
 */
function pr3Checks() {
  const findings = [];
  const measured = { studyButtons: 0, uploadTile: false, sectionTitles: 0, deleteCardEdge: null };
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const label = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/).slice(0, 3).join('.') : ''} "${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`;
  const linesOf = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const ls = [];
    for (const r of range.getClientRects()) {
      if (!(r.width > 0 && r.height > 0)) continue;
      const mid = (r.top + r.bottom) / 2;
      const l = ls.find((x) => mid >= x.top && mid <= x.bottom);
      if (l) { l.top = Math.min(l.top, r.top); l.bottom = Math.max(l.bottom, r.bottom); } else ls.push({ top: r.top, bottom: r.bottom });
    }
    return ls.length;
  };
  const transparent = (c) => /rgba\([^)]*,\s*0\)$/.test(c) || c === 'transparent';
  // 1
  for (const b of document.querySelectorAll('[data-kf-study] > button')) {
    if (!vis(b)) continue;
    measured.studyButtons++;
    const n = linesOf(b);
    if (n !== 1) findings.push(`study button "${b.textContent.trim()}" takes ${n} lines`);
    if (b.scrollWidth > b.clientWidth + 1) findings.push(`study button "${b.textContent.trim()}" is clipped (${b.scrollWidth} > ${b.clientWidth})`);
  }
  // 2
  if (/\/preview\/subject(\?|$)/.test(location.pathname + location.search) || location.pathname.endsWith('/preview/subject')) {
    const tile = document.querySelector('[data-kf-upload="tile"]');
    if (!tile || !vis(tile)) findings.push('no upload tile');
    else {
      measured.uploadTile = true;
      const r = tile.getBoundingClientRect();
      if (r.width < 44 || r.height < 44) findings.push(`upload tile ${r.width.toFixed(0)} x ${r.height.toFixed(0)} < 44 x 44`);
      for (const sel of ['[data-kf-upload-title]', '[data-kf-upload-desc]']) {
        const e = tile.querySelector(sel);
        if (!e) findings.push(`upload tile: no ${sel}`);
        else if (linesOf(e) !== 1) findings.push(`upload tile: ${sel} "${e.textContent.trim()}" takes ${linesOf(e)} lines`);
      }
    }
  }
  // 3 and 4
  const ALLOWED = 'input, select, textarea, .kf-seg, .kf-seg-opt, .kf-reminder-clock, .kf-switch-track, .kf-field, [data-kf-delete-card]';
  const scopes = [...document.querySelectorAll('main .kf-card, [data-kf-about]')];
  let dashed = 0, hair = 0;
  for (const el of document.body.querySelectorAll('*')) {
    if (!vis(el)) continue;
    const cs = getComputedStyle(el);
    const sides = ['Top', 'Right', 'Bottom', 'Left'].filter((x) => parseFloat(cs[`border${x}Width`]) > 0 && cs[`border${x}Style`] !== 'none' && !transparent(cs[`border${x}Color`]));
    if (!sides.length) continue;
    if (sides.some((x) => cs[`border${x}Style`] === 'dashed') && dashed++ < 6) findings.push(`dashed border on ${label(el)}`);
    if (scopes.some((sc) => sc === el || sc.contains(el)) && !el.matches(ALLOWED) && hair++ < 6) findings.push(`hairline (${sides.map((x) => cs[`border${x}Width`]).join('/')}) on ${label(el)}`);
  }
  // 5
  const REDRAWN = '[data-kf-subject-card], [data-kf-subjects-empty], [data-kf-material] > div:first-child, [data-kf-material] .kf-well, [data-kf-upload="tile"], main h2:has(> .section-icon), [data-kf-about], [data-kf-files-empty]';
  const outline = [...document.querySelectorAll(REDRAWN)].flatMap((r) => [...r.querySelectorAll('svg.lucide')]);
  const names = [...new Set(outline.map((x) => [...x.classList].find((c) => c.startsWith('lucide-') && c !== 'lucide') || 'lucide'))];
  if (outline.length) findings.push(`outline icon(s) in redrawn parts: ${names.join(', ')}`);
  // 6
  if (/\/settings/.test(location.pathname)) {
    for (const h of document.querySelectorAll('main h2')) {
      if (!vis(h)) continue;
      measured.sectionTitles++;
      const ic = h.querySelector('.section-icon');
      if (!ic || !ic.querySelector('svg') || ic.querySelector('svg.lucide')) findings.push(`Settings section "${h.textContent.trim().slice(0, 30)}" has no clay picture`);
    }
    const del = document.querySelector('[data-kf-delete-card]');
    if (!del) findings.push('no delete card');
    else {
      const cs = getComputedStyle(del);
      measured.deleteCardEdge = `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`;
      if (!(parseFloat(cs.borderTopWidth) >= 1 && cs.borderTopStyle === 'solid')) findings.push(`the delete card lost its red border (${measured.deleteCardEdge})`);
    }
  }
  return { findings, measured };
}

function reviewChecks() {
  const findings = [];
  const measured = { statIcons: 0, narrowestStatIcon: null, kits: 0, deletes: 0, navIcons: 0 };
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const txt = (el) => (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  // 1. Stat icons (this head marks them; main's subjects and header tiles are read by structure).
  const icons = new Set([...document.querySelectorAll('[data-kf-stat-icon] svg, .kf-tile dt > svg')]);
  for (const svg of icons) {
    // A hidden icon measures 0 x 0; a squeezed one keeps its height, so it is read.
    const rr = svg.getBoundingClientRect();
    if (rr.height === 0) continue;
    const w = rr.width;
    measured.statIcons++;
    measured.narrowestStatIcon = measured.narrowestStatIcon === null ? w : Math.min(measured.narrowestStatIcon, w);
    if (w < 12) findings.push(`a stat icon is ${w.toFixed(1)} px wide (< 12) beside "${txt(svg.closest('dt, div') || svg.parentElement)}"`);
  }
  // 2. Study kits: one row, no overflow.
  const kits = new Set([...document.querySelectorAll('[data-kf-kit], article .kf-well.flex-wrap')]);
  for (const k of kits) {
    if (!vis(k)) continue;
    measured.kits++;
    const kids = [...k.children].filter(vis).map((c) => c.getBoundingClientRect());
    // One row = every child's vertical middle within 2 px (the label line and
    // the 28 pt chips are centred on one row, so their tops differ).
    const mids = kids.map((r) => (r.top + r.bottom) / 2);
    if (mids.length && Math.max(...mids) - Math.min(...mids) > 2) findings.push(`a study kit wraps: its label and chips sit at ${mids.map((t) => t.toFixed(0)).join(', ')} ("${txt(k)}")`);
    if (k.scrollWidth > k.clientWidth + 1) findings.push(`a study kit overflows its well (${k.scrollWidth} > ${k.clientWidth}): "${txt(k)}"`);
  }
  // 3. Delete at the start of its row, on EVERY material card that has one.
  measured.materialCards = 0;
  for (const card of document.querySelectorAll('[data-kf-material]')) {
    if (!vis(card)) continue;
    measured.materialCards++;
    const d = card.querySelector('[data-kf-action="delete"]');
    if (!d || !vis(d)) continue;
    measured.deletes++;
    const off = deleteOffset(d);
    if (Math.abs(off.px) > 2) findings.push(`Delete is not at the start of its row on "${txt(card)}" (${off.rtl ? 'right' : 'left'} edge off by ${off.px.toFixed(1)} px)`);
  }
  // 4. The web sidebar, entries and footer: clay glyphs only; the active entry gold.
  for (const a of document.querySelectorAll('aside nav a')) {
    if (!vis(a)) continue;
    measured.navIcons++;
    if (a.getAttribute('aria-current') === 'page') {
      measured.activeEntry = `${txt(a)}: ${getComputedStyle(a).backgroundColor}`;
      if (!a.classList.contains('kf-tab-active') || getComputedStyle(a).backgroundColor !== 'rgb(235, 174, 53)') findings.push(`the active sidebar entry "${txt(a)}" is not the gold clay pill (${getComputedStyle(a).backgroundColor})`);
    }
  }
  for (const svg of document.querySelectorAll('aside svg')) {
    if (svg.getBoundingClientRect().height === 0) continue;
    measured.sidebarIcons = (measured.sidebarIcons || 0) + 1;
    if (svg.classList.contains('lucide')) findings.push(`the sidebar still draws an outline icon beside "${txt(svg.closest('a, button, div') || svg.parentElement)}"`);
  }
  return { findings, measured };
}

/** Where a material's Delete sits against its action group's inline start. Self-contained (it is serialised into the page with its callers). */
function deleteOffset(d) {
  const grid = d.closest('[data-kf-actions]') || d.parentElement;
  const box = grid.getBoundingClientRect();
  const cs = getComputedStyle(grid);
  const r = d.getBoundingClientRect();
  const rtl = cs.direction === 'rtl';
  return { rtl, px: rtl ? (box.right - parseFloat(cs.paddingRight)) - r.right : r.left - (box.left + parseFloat(cs.paddingLeft)) };
}

/**
 * THE DELETE CHECK'S FORCED WRONG CASE (run AFTER the shot). Pushes every
 * Delete to the last column of its row with a style tag, measures it with
 * the same rule as reviewChecks() 3, and removes the tag. Every card must be
 * flagged; one that is not makes the check blind, which fails the run.
 */
function deletePlant() {
  const tag = document.createElement('style');
  tag.textContent = '[data-kf-action="delete"] { grid-column: -2 / -1 !important; }';
  document.head.appendChild(tag);
  let cards = 0, caught = 0;
  try {
    for (const card of document.querySelectorAll('[data-kf-material]')) {
      const d = card.querySelector('[data-kf-action="delete"]');
      if (!d || d.getBoundingClientRect().height === 0) continue;
      cards++;
      if (Math.abs(deleteOffset(d).px) > 2) caught++;
    }
  } finally { tag.remove(); }
  return { cards, caught, finding: cards > 0 && caught === cards ? null : `the Delete check is blind: Delete forced to the row's end on ${cards} card(s), flagged on ${caught}` };
}

/**
 * ONE TAP OPENS THE PICKER (PR 3, run AFTER the shot so it cannot change
 * it): the file input's click() is counted while the upload tile is clicked
 * once; the picker itself is the browser's, so the count is the proof.
 */
function pickerCheck() {
  const tile = document.querySelector('[data-kf-upload="tile"]');
  const input = document.querySelector('input[type="file"]');
  if (!tile || !input) return { opened: null, finding: 'no upload tile or no file input' };
  let n = 0;
  const own = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () { if (this === input) n++; };
  try { tile.click(); } finally { HTMLInputElement.prototype.click = own; }
  return { opened: n, finding: n === 1 ? null : `one tap on the upload tile opened the picker ${n} times` };
}

/**
 * ACTIVATION FIX 1: THE UPLOAD TILE IN THE FIRST VIEWPORT (run at the
 * screen's own size, scrolled to the top, BEFORE the page is grown for the
 * shot). The tile must lie wholly inside the viewport and above every fixed
 * bar at the bottom (the app's tab bar), so a student who lands on a new
 * subject sees it without scrolling. Self-contained: serialised into the page.
 */
function firstViewCheck() {
  window.scrollTo(0, 0);
  const tile = document.querySelector('[data-kf-upload="tile"]');
  if (!tile) return { tile: null, finding: 'first view: no upload tile' };
  const r = tile.getBoundingClientRect();
  const H = window.innerHeight, W = window.innerWidth;
  // The lowest edge the content can use: the top of any visible fixed element
  // that sits in the lower half of the screen (the floating tab bar). The
  // decorative fade over the bar (`kf-tabfade`, pointer-events none) is not a
  // bar: what is under it is still seen and tapped.
  let limit = H;
  for (const el of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' || cs.pointerEvents === 'none') continue;
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.height < 1 || b.top < H / 2 || b.top >= H) continue;
    limit = Math.min(limit, b.top);
  }
  const box = { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), limit: Math.round(limit), viewport: `${W} x ${H}` };
  const inside = r.top >= 0 && r.bottom <= limit + 0.5 && r.left >= -0.5 && r.right <= W + 0.5 && r.height > 0;
  return { tile: box, finding: inside ? null : `first view: the upload tile is not fully inside the first ${W} x ${H} viewport above the tab bar (top ${box.top}, bottom ${box.bottom}, usable bottom ${box.limit})` };
}

/**
 * ITS FORCED WRONG CASE: the tile pushed down by a style tag (a margin as
 * tall as the screen), measured with the same function, then the tag removed.
 * The check must flag it; if it does not, it is blind, which fails the run.
 */
function firstViewPlant() {
  const tag = document.createElement('style');
  tag.textContent = '[data-kf-upload="tile"] { margin-top: 900px !important; }';
  document.head.appendChild(tag);
  let forced;
  try { forced = firstViewCheck(); } finally { tag.remove(); }
  window.scrollTo(0, 0);
  return { forced: forced.tile, caught: !!forced.finding, finding: forced.finding ? null : `the first-view check is blind: the tile pushed down 900 px was not flagged (${JSON.stringify(forced.tile)})` };
}

/**
 * ACTIVATION FIX 2: THE THREE STEPS IN THE FIRST VIEWPORT (the app's home with
 * no material, run at 390 x 844, scrolled to the top, before the page is
 * grown). The steps card's title and the step that is next (`next`: 0 = step
 * 1 with no subject, 1 = step 2 with a subject) must lie wholly inside the
 * viewport and above the tab bar. Found by structure, not by a marker, so the
 * same reading runs on main: the home's section that holds the steps list.
 * Self-contained: serialised into the page.
 */
function stepsViewCheck(next) {
  window.scrollTo(0, 0);
  const home = document.querySelector('[data-kf-home]') || document.querySelector('main div.max-w-6xl');
  const card = home && [...home.querySelectorAll('section')].find((s) => s.querySelector(':scope > ol'));
  const title = card?.querySelector('h2');
  const step = card?.querySelectorAll(':scope > ol > li')[next];
  if (!card || !title || !step) return { title: null, step: null, finding: `steps view: no steps card, title or step ${next + 1}` };
  const H = window.innerHeight, W = window.innerWidth;
  let limit = H;
  for (const el of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' || cs.pointerEvents === 'none') continue;
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.height < 1 || b.top < H / 2 || b.top >= H) continue;
    limit = Math.min(limit, b.top);
  }
  const box = (el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), inside: r.top >= 0 && r.bottom <= limit + 0.5 && r.left >= -0.5 && r.right <= W + 0.5 && r.height > 0 }; };
  const t = box(title), s = box(step);
  const out = { title: { top: t.top, bottom: t.bottom }, step: { n: next + 1, top: s.top, bottom: s.bottom }, limit: Math.round(limit), viewport: `${W} x ${H}` };
  const bad = [...(t.inside ? [] : [`the steps title (top ${t.top}, bottom ${t.bottom})`]), ...(s.inside ? [] : [`step ${next + 1} (top ${s.top}, bottom ${s.bottom})`])];
  return { ...out, finding: bad.length ? `steps view: ${bad.join(' and ')} not fully inside the first ${W} x ${H} viewport above the tab bar (usable bottom ${out.limit})` : null };
}

/**
 * ITS FORCED WRONG CASE: the steps card pushed 900 px down by a style tag,
 * measured with the same function, then the tag removed. It must be flagged,
 * or the check is blind and the run fails.
 */
function stepsViewPlant(next) {
  const home = document.querySelector('[data-kf-home]') || document.querySelector('main div.max-w-6xl');
  const card = home && [...home.querySelectorAll('section')].find((s) => s.querySelector(':scope > ol'));
  if (!card) return { caught: false, forced: null, finding: 'the steps-view check is blind: no steps card to push' };
  card.setAttribute('data-kf-plant-steps', '');
  const tag = document.createElement('style');
  tag.textContent = '[data-kf-plant-steps] { margin-top: 900px !important; }';
  document.head.appendChild(tag);
  let forced;
  try { forced = stepsViewCheck(next); } finally { tag.remove(); card.removeAttribute('data-kf-plant-steps'); }
  window.scrollTo(0, 0);
  return { caught: !!forced.finding, forced: { title: forced.title, step: forced.step }, finding: forced.finding ? null : `the steps-view check is blind: the card pushed down 900 px was not flagged (${JSON.stringify(forced)})` };
}

/**
 * ACTIVATION FIX 3: WHERE THE WAY TO THE OTHER AUTH PAGE SITS (reported, not
 * failed). `to` is '/login' on sign-up and '/signup' on login: the page's own
 * link to `/<locale><to>`, its text, its box at the top of the page, and
 * whether it is wholly inside the first viewport (no tab bar on these pages).
 * Self-contained: serialised into the page.
 */
function crossLinkRead(to) {
  window.scrollTo(0, 0);
  const loc = location.pathname.split('/')[1];
  const a = [...document.querySelectorAll('a[href]')].find((x) => x.getAttribute('href') === `/${loc}${to}`);
  if (!a) return { to, found: false };
  const r = a.getBoundingClientRect();
  const H = window.innerHeight;
  return { to, found: true, text: (a.innerText || '').replace(/\s+/g, ' ').trim(), top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), viewport: `${window.innerWidth} x ${H}`, inFirstView: r.top >= 0 && r.bottom <= H + 0.5 && r.height > 0 };
}

/**
 * THE APP'S GATES, IN THE PAGE (every render with the app's user agent): no
 * Sign in with Apple button (it ships natively in 1.1) and no Google button
 * (Google refuses OAuth in an embedded web view; the platform gate hides it).
 * A control is any visible button or link; its name is its text or label.
 * The wording rule (no plan, price, upgrade or free word) is kfWording() over
 * the page's visible text, applied by the caller.
 */
function appChecks() {
  const out = { apple: [], google: [] };
  for (const el of document.querySelectorAll('button, a[href], [role="button"]')) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden') continue;
    const name = `${el.textContent || ''} ${el.getAttribute('aria-label') || ''}`.trim();
    if (/\bapple\b/i.test(name)) out.apple.push(name.slice(0, 60));
    if (/\bgoogle\b/i.test(name)) out.google.push(name.slice(0, 60));
  }
  return out;
}

// The gate renders nothing: no browser.
const browser = MERGE_DIR ? null : await puppeteer.launch({ executablePath: process.env.CHROME || 'google-chrome', args: ['--no-sandbox', '--hide-scrollbars', '--font-render-hinting=none', CF_UNREACHABLE] });
mkdirSync(join(out, 'before'), { recursive: true });
mkdirSync(join(out, 'after'), { recursive: true });
const results = [];
let failures = 0;
const fontSets = new Set();
// Check 15's doubled-dot forced case: how many AFTER renders rebuilt fc60340's isolate.
let dottedForced = 0;
// Check 16's forced cases: how many Arabic AFTER renders forced them.
let authForced = 0;
// Check 17 (sample.mjs): per mode, the AFTER renders whose forced wrong case was caught.
const sampleForced = {};
// Check 18 (sample.mjs): per mode, the AFTER renders whose forced wrong case was caught.
const wholeForced = {};
// Checks 19, 20 and check 17's cut case (android360.mjs): the AFTER renders whose forced case was caught.
const a360Forced = { stats: 0, note: 0, term: 0, chipCut: 0 };
// Check 41 (askwidth.mjs): the AFTER phone renders whose forced narrow answer card was caught; check 22's real change
// on ask-sample-desk (the ready question moved 1 px) caught, and the old order's drift measured.
let askwForced = 0;
// Checks 42 and 43 (askscroll.mjs): per forced kind, the AFTER renders it ran on and those that caught it; check 22's
// native-breath comparison: screens compared, held, and moved against main as it is.
const asksForced = {};
const shift22Seen = { compared: 0, same: 0, moved: 0 };
// Check 44 (askpills.mjs): per forced kind, the AFTER renders it ran on and those that caught it; check 22's pill-rules
// comparison: screens compared, held, and moved against main as it is.
const askpForced = {};
const pill22Seen = { compared: 0, same: 0, moved: 0, movedNames: [] };
const same22Forced = { ran: 0, caught: 0, oldOrderWorst: [], statesSame: 0, states: [] };
// Check 21 (camera.mjs): the AFTER renders whose forced case was caught; check 22: the screens compared.
let cameraForced = 0;
// Check 24's forced case (iap.mjs): the shell-2 AFTER renders where a planted purchase word was caught.
let iapForced = 0;
// Check 24's forced cases for the web's offer (iap.mjs): per kind (WEB_OFFER_KINDS), the AFTER renders it ran on and those flagged.
const webOfferForced = {};
// #338 review: check 25's forced case (a price drawn with no isolate) and the split-button rule's.
let priceForced = 0;
let splitForced = 0;
let adjacentForced = 0;
// Check 26's forced cases: per phrase, the AFTER paywall renders where the phrase forced onto two lines was flagged.
const keepForced = {};
const sameSeen = { compared: 0, same: 0, stray: [] };
// Check 27's forced cases: AFTER renders where the removed mic, and the planted mic, were flagged.
const voiceForced = { removed: 0, planted: 0 };
// Check 28's forced case: AFTER renders where the line put back side by side (0960b1a) was flagged, and the renders it ran on.
const stackForced = { ran: 0, caught: 0 };
// Check 29's forced cases: per KEEP_TOGETHER_VOICE phrase, the AFTER renders it was broken on, and those flagged on both rules.
const phraseForced = {};
// Check 30's forced cases (apple.mjs): per kind (contrast, removed, planted, phrase:<p>), the AFTER renders it ran on and those flagged.
const appleForced = {};
// Check 31's forced cases (review.mjs): per kind (RATE_KINDS), the AFTER renders it ran on and those flagged.
const rateForced = {};
// Check 34's forced cases (terms.mjs): per kind (TERMS_KINDS), the AFTER renders it ran on and those flagged.
const termsForced = {};
// Check 75's forced cases (signupconfirm.mjs): per kind (SU_KINDS), the AFTER renders it ran on and those flagged.
const suForced = {};
// Check 76's forced cases (signupcheck.mjs): the same, per kind of HC_KINDS.
const hcForced = {};
// Check 74's forced cases (photographed.mjs): per kind (PHOTO_KINDS), the AFTER renders it ran on and those flagged.
const photoForced = {};
// Check 49's forced case (homeshift.mjs): the AFTER home renders where a 103 px push was planted, and those it flagged.
const shiftForced = { ran: 0, caught: 0, lateRan: 0, lateCaught: 0 };
// Check 50's forced cases (homeshift.mjs): per kind (OFFER50_KINDS), the AFTER renders it ran on and those flagged.
const offerForced = {};
// Check 35's forced cases (legal.mjs): per kind (LEGAL_KINDS), the AFTER renders it ran on and those flagged.
const legalForced = {};
// Check 40's forced cases (pricing.mjs): per kind (PRICING_KINDS), the AFTER renders it ran on and those flagged.
const pricingForced = {};
// Check 36's forced cases (mistakes.mjs): per kind (MISTAKES_KINDS), the AFTER renders it ran on and those flagged.
const mistakesForced = {};
// Check 77's forced cases (practice.mjs): per kind (PRACTICE_KINDS), the AFTER renders it ran on and those flagged.
const practiceForced = {};
// Check 37's forced cases (subjectsettings.mjs): per kind (SS_KINDS), the AFTER renders it ran on and those flagged.
const ssForced = {};
// Check 32's forced cases (tap.mjs): AFTER skeleton renders that ran them, and those where both were flagged.
const skelForced = { ran: 0, caught: 0 };
// Check 33 (tap.mjs): AFTER renders pressed, those whose planted double counted two, those where every control sent once.
const tapSeen = { ran: 0, planted: 0, single: 0 };

async function shoot(side, job) {
  const ctx = await browser.createBrowserContext();
  const tab = await ctx.newPage();
  await tab.setUserAgent(job.s.ua);
  await tab.setViewport(job.s.view);
  await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await tab.setRequestInterception(true);
  const held = [];
  // Check 33 (tap.mjs): while on, the routes the guarded buttons call are held and counted.
  const tapState = { on: false, seen: [] };
  tab.on('request', (r) => {
    const u = r.url();
    if (tapHold(r, tapState, held)) return;
    // Check 76 (signupcheck.mjs): Cloudflare's script, answered here on its screens; nowhere else can Chrome reach it.
    if (turnstileMock(job, r)) return;
    // #338 review: a refusal Pro lifts, the route's 429 answered in the page (iap.mjs).
    if (job.s.refusal && refusalMock(job, r)) return;
    // Voice input: the 413 of the toolong view, answered in the page (voice.mjs).
    if (job.s.voice && voiceMock(job, r)) return;
    // G3 PR 2: the review screen's grading route, answered in the page (mistakes.mjs).
    if (job.s.mistakes && mistakesMock(job, r)) return;
    // The practice test's three routes, answered in the page (practice.mjs).
    if (job.s.practice && practiceMock(job, r)) return;
    // Check 45 (askcited.mjs): its fixtures' questions answered in the page, both sides, before PR 4's answers.
    if (job.s.askc && askCitedMock(job, r, REFUSED45)) return;
    if (job.s.pr4 && pr4Mock(job, LONG, r, held)) return;
    // Big item 8: Paddle's script refused on the pricing screens (pricing.mjs), both sides.
    if (pricingBlock(job, r)) return;
    if (u.startsWith(FONT_HOST)) {
      const body = fontFiles.get(u.slice(FONT_HOST.length));
      return body ? r.respond({ status: 200, contentType: 'font/woff2', body, headers: { 'access-control-allow-origin': '*' } }) : r.respond({ status: 404, body: '' });
    }
    r.continue();
  });
  // A page reached through a redirect (the app's request for the landing)
  // loses its query on the way, so its theme is asked with the cookie the
  // ?theme= link would have written.
  if (job.theme && job.s.lands) await tab.setCookie({ name: 'kf-theme', value: job.theme, url: SIDES[side] });
  for (const c of job.s.cookies || []) await tab.setCookie({ ...c, url: SIDES[side] });
  // Activation fix 5: sign-up's GoTrue call answered in the page (check-inbox).
  await a5Prepare(tab, job);
  // Audit cause #8: GoTrue's refusal answered in the page (auth-errors.mjs).
  await authPrepare(tab, job, SIDES[side]);
  // Check 75 (signupconfirm.mjs): the auth server's sign-up answer with confirm-email ON, given in the page.
  await suPrepare(tab, job);
  await hcPrepare(tab, job);
  // Voice input: the KnowFlowSpeech plugin stubbed before the page loads (voice.mjs), on both sides.
  if (job.s.voice?.stub) await tab.evaluateOnNewDocument(voiceStubSrc(job));
  // Sign in with Apple: the KnowFlowApple plugin stubbed before the page loads (apple.mjs), on both sides.
  if (job.s.apple?.stub) await tab.evaluateOnNewDocument(appleStubSrc());
  // In-app rating: the KnowFlowReview plugin stubbed before the page loads (review.mjs), on both sides.
  if (job.s.rate?.stub) await tab.evaluateOnNewDocument(rateStubSrc());
  // App Store terms: the KnowFlowStore plugin stubbed before the page loads (terms.mjs), on both sides.
  if (job.s.terms?.stub) await tab.evaluateOnNewDocument(termsStubSrc());
  // /privacy and /refund: the same KnowFlowStore stub (legal.mjs), on both sides.
  if (job.s.legal?.stub) await tab.evaluateOnNewDocument(termsStubSrc());
  // D3 item 1 (homeshift.mjs): the KnowFlowStore stub on the home (`store`, not `terms`: no check 34), then check 49's
  // recorder, both before the page loads, on both sides.
  if (job.s.store?.stub) await tab.evaluateOnNewDocument(termsStubSrc());
  if (job.s.shift) await tab.evaluateOnNewDocument(shiftRecorderSrc());
  // Checks 42 and 43 (askscroll.mjs): the iPhone's safe areas, emulated before the page loads, on both sides.
  const insetCdp = job.s.insets ? await tab.createCDPSession() : null;
  if (insetCdp) await setInsets(insetCdp, job.s.insets);
  const q = new URLSearchParams({ ...(side === 'before' && job.s.beforeQ ? job.s.beforeQ : job.s.q), ...(job.theme && !job.s.lands ? { theme: job.theme } : {}) }).toString();
  const url = `${SIDES[side]}/${job.locale}${job.s.path ? '/' + job.s.path : ''}${q ? '?' + q : ''}${job.s.hash ? '#' + job.s.hash : ''}`;
  const res = await tab.goto(url, { waitUntil: 'networkidle0', timeout: 90000 });
  // Check 49 (homeshift.mjs): the recorder stopped once the load has settled, BEFORE the static fonts are pinned (the
  // pin reflows every card; that is design-c's doing, not the page's).
  const shift49Rec = job.s.shift ? await tab.evaluate(shiftStop) : null;
  await tab.addStyleTag({ content: PIN });
  const pinned = () => tab.evaluate(async (family, weights) => {
    await Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, 'اب ab')));
    await document.fonts.ready;
    const loaded = [...document.fonts].filter((f) => f.family.replace(/"/g, '') === family && f.status === 'loaded').map((f) => `${f.weight}/${f.unicodeRange.slice(0, 18)}`).sort();
    return { loaded, body: getComputedStyle(document.body).fontFamily, weightsLoaded: [...new Set([...document.fonts].filter((f) => f.family.replace(/"/g, '') === family && f.status === 'loaded').map((f) => Number(f.weight)))].sort() };
  }, FAMILY, WEIGHTS);
  const fonts = await pinned();
  // PR 4: the interaction through the real controls, before the animations
  // are ended (a new bubble rises in, the drawer slides).
  const acted = job.s.askc && job.s.askc !== 'reopen' ? await askCitedAct(tab, job).catch((e) => ({ act: `askc-${job.s.askc}`, error: String(e).slice(0, 200) }))
    : job.s.act ? await pr4Act(tab, job, LONG).catch((e) => ({ act: job.s.act, error: String(e).slice(0, 200) }))
    : job.s.su ? await suAct(tab, job, side).catch((e) => ({ act: `su-${job.s.su}`, error: String(e).slice(0, 200) }))
    : job.s.hc ? await hcAct(tab, job).catch((e) => ({ act: `hc-${job.s.hc}`, error: String(e).slice(0, 200) }))
    : job.s.a5 ? await a5Act(tab, job).catch((e) => ({ act: job.s.a5, error: String(e).slice(0, 200) }))
    : job.s.authErr ? await authAct(tab, job).catch((e) => ({ act: `auth-${job.s.authErr.form}-${job.s.authErr.id}`, error: String(e).slice(0, 200) }))
    : job.s.refusal ? await refusalAct(tab, job, side).catch((e) => ({ act: `refusal-${job.s.refusal.surface}`, error: String(e).slice(0, 200) }))
    : job.s.voice ? await voiceAct(tab, job, side).catch((e) => ({ act: `voice-${job.s.voice.view}`, error: String(e).slice(0, 200) }))
    : job.s.apple?.open ? await appleOpenAct(tab).catch((e) => ({ act: 'delete-open', error: String(e).slice(0, 200) }))
    : job.s.mistakes?.act ? await mistakesAct(tab, job).catch((e) => ({ act: `mistakes-${job.s.mistakes.act}`, error: String(e).slice(0, 200) }))
    : job.s.practice && side === 'after' ? await practiceAct(tab, job, async () => { await tab.addStyleTag({ content: PIN }); await pinned(); }).catch((e) => ({ act: `practice-${job.s.practice.view}`, error: String(e).slice(0, 200) }))
    : job.s.ss?.kind === 'blank' ? await subjectSettingsAct(tab).catch((e) => ({ act: 'blank-name', error: String(e).slice(0, 200) })) : null;
  // Finite animations are finished. An INFINITE one (a processing spinner,
  // Tailwind's `animate-spin`, which reduced motion does not stop: it is the
  // state itself) is paused at its first frame, the same on both sides, and
  // named in the report. Anything still running after that fails the run.
  const anim = await tab.evaluate(async () => {
    const paused = [];
    for (const a of document.getAnimations()) {
      try {
        if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish();
        else { a.pause(); a.currentTime = 0; paused.push(a.animationName || a.id || 'anonymous'); }
      } catch {}
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { running: document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || a.id || 'anonymous'), paused };
  });
  const theme = await tab.evaluate(() => document.documentElement.getAttribute('data-theme'));
  const landed = new URL(tab.url()).pathname;
  const a = await tab.evaluate(audit);
  const home = job.s.key.startsWith('home') ? await tab.evaluate(homeChecks) : [];
  const lines = job.s.key.startsWith('home') ? [] : await tab.evaluate(lineChecks, job.s.lineScope || null);
  const gate = job.s.native ? await tab.evaluate(appChecks) : null;
  const tiles = await tab.evaluate(tileChecks);
  const pr3 = job.s.pr3 ? await tab.evaluate(pr3Checks) : null;
  // reviewChecks() and deletePlant() call deleteOffset() in the page, so it is defined there first.
  await tab.evaluate(`window.deleteOffset = ${deleteOffset.toString()}`);
  // pr4Checks() and pageLabelPlant() call g2Rules() (check 9 (a)-(c)) in the page.
  await tab.evaluate(`window.g2Rules = ${g2Rules.toString()}`);
  // Check 10 (finding (b)): pr4Checks() and latinPlant() call latinRules() in the page.
  await tab.evaluate(`window.latinRules = ${latinRules.toString()}`);
  // Check 11 (the review of PR #310): pr4Checks() and markerPlant() call markerLines() in the page.
  await tab.evaluate(`window.markerLines = ${markerLines.toString()}`);
  // Check 12 (the deferred "ATP [1]." case): pr4Checks() and orphanPlant() call orphanLines() in the page.
  await tab.evaluate(`window.orphanLines = ${orphanLines.toString()}`);
  const review = await tab.evaluate(reviewChecks);
  const pr4 = job.s.pr4 ? await tab.evaluate(pr4Checks, job.s.pr4, job.s.act || (job.s.askc ? `askc-${job.s.askc}` : null)) : null;
  const phrases = await tab.evaluate(phraseChecks, KEEP);
  // Activation fix 1: measured at the screen's own size, before it is grown.
  const firstView = job.s.firstView ? await tab.evaluate(firstViewCheck) : null;
  // firstViewPlant() calls firstViewCheck() in the page, so it is defined there first.
  if (job.s.firstView) await tab.evaluate(`window.firstViewCheck = ${firstViewCheck.toString()}`);
  const firstPlant = job.s.firstView ? await tab.evaluate(firstViewPlant) : null;
  // Activation fix 2: the steps in the first view, and its forced case.
  const hasSteps = typeof job.s.stepsView === 'number';
  if (hasSteps) await tab.evaluate(`window.stepsViewCheck = ${stepsViewCheck.toString()}`);
  const stepsView = hasSteps ? await tab.evaluate(stepsViewCheck, job.s.stepsView) : null;
  const stepsPlant = hasSteps ? await tab.evaluate(stepsViewPlant, job.s.stepsView) : null;
  // Activation fix 5, check 13: the way to the upload tile in the first view, and its forced case.
  if (job.s.askPath) await tab.evaluate(`window.askPathCheck = ${askPathCheck.toString()}`);
  const askPath = job.s.askPath ? await tab.evaluate(askPathCheck) : null;
  const askPlant = job.s.askPath ? await tab.evaluate(askPathPlant) : null;
  // Check 15, on every screen, measured before check 14's taps: Latin runs whole and in order.
  await tab.evaluate(`window.latinRunsCheck = ${latinRunsCheck.toString()}`);
  const runs15 = await tab.evaluate(latinRunsCheck);
  const runs15Plant = side === 'after' ? await tab.evaluate(latinRunsPlant) : null;
  // Check 16 on the auth pages: an Arabic page's auth error is Arabic; its forced cases on AFTER.
  const authPage = isAuthPage(job.s.path);
  if (authPage) await tab.evaluate(`window.authErrorCheck = ${authErrorCheck.toString()}`);
  const auth16 = authPage ? await tab.evaluate(authErrorCheck, job.locale, !!job.s.authErr) : null;
  const auth16Plant = authPage && side === 'after' ? await tab.evaluate(authErrorPlant, job.locale) : null;
  // The sample file, check 17 (sample.mjs): the button at zero material only,
  // the ready question in the sample subject only; and its forced cases on AFTER.
  const mode17 = sampleMode(job);
  if (mode17) await tab.evaluate(`window.sampleCheck = ${sampleCheck.toString()}`);
  const sample17 = mode17 ? await tab.evaluate(sampleCheck, mode17, job.locale) : null;
  // Its forced cases (AFTER) now run after the shot: see check 22 below the screenshot.
  let sample17Plant = null;
  // Check 18 (sample.mjs): protected phrases and short Latin runs whole in the sample block, the declined
  // sentence matching the description; the suggestions well fitting its cards. Its forced cases on AFTER.
  const mode18 = sampleWholeMode(job);
  if (mode18) await tab.evaluate(`window.sampleWholeCheck = ${sampleWholeCheck.toString()}`);
  const whole18 = mode18 ? await tab.evaluate(sampleWholeCheck, mode18, KEEP18) : null;
  let whole18Plant = null, whole18Revert = null;
  // Check 19 on every render, check 20 on sign-up, and check 17's cut case on the sample's Ask (android360.mjs).
  await tab.evaluate(`window.statRowCheck = ${statRowCheck.toString()}`);
  const stats19 = await tab.evaluate(statRowCheck);
  const stats19Plant = side === 'after' ? await tab.evaluate(statRowPlant) : null;
  const signup = job.s.path === 'signup';
  if (signup) await tab.evaluate(`window.signupNoteCheck = ${signupNoteCheck.toString()}`);
  const note20 = signup ? await tab.evaluate(signupNoteCheck) : null;
  const note20Plant = signup && side === 'after' ? await tab.evaluate(signupNotePlant) : null;
  const term20Plant = signup && side === 'after' && job.locale === 'ar' ? await tab.evaluate(signupTermPlant) : null;
  const chipCut = mode17 === 'ask' && side === 'after' ? await tab.evaluate(chipCutPlant, job.locale) : null;
  // The owner's review of #315, check 14: a drop zone error state has a way to pick another file.
  if (job.s.dzError) await tab.evaluate(`window.dropZoneErrorCheck = ${dropZoneErrorCheck.toString()}`);
  const dzError = job.s.dzError ? await tab.evaluate(dropZoneErrorCheck) : null;
  const dzPlant = job.s.dzError ? await tab.evaluate(dropZoneErrorPlant) : null;
  // Activation fix 3: the link to the other auth page, in the first view.
  const crossLink = job.s.crossLink ? await tab.evaluate(crossLinkRead, job.s.crossLink) : null;
  // Check 21 (camera.mjs): who sees the camera, the sheet's two tiles, the title on one line, the pages.
  if (job.s.camera) await tab.evaluate(`window.cameraCheck = ${cameraCheck.toString()}`);
  const camera21 = job.s.camera ? await tab.evaluate(cameraCheck, job.s.camera) : null;
  // Check 24 (iap.mjs), on EVERY render: the shell's wording rule run in the page (KF_PURCHASE_SRC):
  // no data-kf-iap for build 8 and the web; shell 2: purchase words only inside data-kf-iap.
  await tab.evaluate(`window.kfWording = (${KF_WORDING_SRC}); window.kfPurchase = (${KF_PURCHASE_SRC});`);
  const iapExpect = job.s.iap || { shell: shellOf(job.s.ua) };
  await tab.evaluate(`window.kfSplitButtons = ${splitButtons.toString()}; window.kfPriceCheck = ${priceCheck.toString()}; window.kfAdjacentIsolates = ${adjacentIsolates.toString()};`);
  const iap24 = await tab.evaluate(iapCheck, iapExpect);
  // Check 25 (iap.mjs): StoreKit's price one isolate, in reading order, on one line, wherever the paywall draws it.
  const want25 = priceExpect(job.s.iap);
  const price25 = want25 ? await tab.evaluate(priceCheck, want25, false) : null;
  // Check 26 (iap.mjs): no paywall phrase (KEEP_TOGETHER_PAYWALL) spans two lines inside the paywall.
  const paywall26 = job.s.iap?.state ? await tab.evaluate(phraseChecks, KEEP26, PAYWALL_SCOPE) : null;
  // Check 27 (voice.mjs): the mic only at shell 2 with the plugin; the row, the line, the field per view. AFTER only (main has no mic).
  if (job.s.voice) await tab.evaluate(`window.voiceCheck = ${voiceCheck.toString()}; window.voiceStackCheck = ${voiceStackCheck.toString()};`);
  const voice27 = job.s.voice && side === 'after' ? await tab.evaluate(voiceCheck, voiceExpect(job)) : null;
  // Check 28 (voice.mjs): a state with a control has the message full width and the control on its own row below it. AFTER only.
  const voice28 = job.s.voice && side === 'after' ? await tab.evaluate(voiceStackCheck, voiceExpect(job)) : null;
  // Check 29 (voice.mjs): no voice message line ends on "try" or "or" (and twins) and no KEEP_TOGETHER_VOICE phrase splits. AFTER only.
  if (job.s.voice && side === 'after') await tab.evaluate(`window.kfPhraseChecks = ${phraseChecks.toString()}; window.voicePhraseCheck = ${voicePhraseCheck.toString()};`);
  const voice29 = job.s.voice && side === 'after' ? await tab.evaluate(voicePhraseCheck, voiceExpect(job), KEEP29) : null;
  // Check 30 (apple.mjs): the Apple button only at shell 2 with the plugin, first, Apple's logo and fill, contrast; the delete card's Apple states; kept phrases. AFTER only.
  if (job.s.apple && side === 'after') await tab.evaluate(`window.appleCheck = ${appleCheck.toString()};`);
  const apple30 = job.s.apple && side === 'after' ? await tab.evaluate(appleCheck, appleExpect(job, KEEP30, ENDS30)) : null;
  // Check 31 (review.mjs): the rating row only at shell 2 with the plugin, last in Help and legal, Apple's link, one line, 56 px, no 3.1.3(f) word, isolates, contrast; no request call; the quiz reading. AFTER only.
  if (job.s.rate && side === 'after') await tab.evaluate(`window.rateCheck = ${rateCheck.toString()}; window.rateLineRules = ${rateLineRules.toString()}; window.rateBreakAt = ${rateBreakAt.toString()}; window.RATE_LINE_KINDS = ${JSON.stringify(RATE_LINE_KINDS)};`);
  const rate31 = job.s.rate && side === 'after' ? await tab.evaluate(rateCheck, rateExpect(job, HREF31, DESC31)) : null;
  // Check 34 (terms.mjs): the App Store section where expected, marked in the app, reached by the paywall's fragment; and its forced cases, at the screen's own size. AFTER only.
  if (job.s.terms && side === 'after') await tab.evaluate(`window.termsCheck = ${termsCheck.toString()};`);
  const terms34 = job.s.terms && side === 'after' ? await tab.evaluate(termsCheck, termsExpect(job)) : null;
  const terms34Plant = job.s.terms && side === 'after' ? await tab.evaluate(termsPlant, termsExpect(job)) : null;
  // Check 75 (signupconfirm.mjs) and its forced cases, AFTER only.
  if (job.s.su && side === 'after') await tab.evaluate(`window.signupConfirmCheck = ${signupConfirmCheck.toString()};`);
  const su75 = job.s.su && side === 'after' ? await tab.evaluate(signupConfirmCheck, job.s.su, WORDS75[job.locale]) : null;
  const su75Plant = job.s.su && side === 'after' ? await tab.evaluate(signupConfirmPlant, job.s.su, WORDS75[job.locale]) : null;
  // Check 76 (signupcheck.mjs) and its forced cases, AFTER only.
  if (job.s.hc && side === 'after') await tab.evaluate(`window.signupCheckCheck = ${signupCheckCheck.toString()};`);
  const hc76Args = [job.s.hc, WORDS76[job.locale], job.locale, job.theme || 'light'];
  const hc76 = job.s.hc && side === 'after' ? await tab.evaluate(signupCheckCheck, ...hc76Args) : null;
  const hc76Plant = job.s.hc && side === 'after' ? await tab.evaluate(signupCheckPlant, ...hc76Args) : null;
  // Check 74 (photographed.mjs) and its forced cases, AFTER only.
  if (job.s.photographed && side === 'after') await tab.evaluate(`window.photographedCheck = ${photographedCheck.toString()};`);
  const photo74 = job.s.photographed && side === 'after' ? await tab.evaluate(photographedCheck, WORDS74[job.locale]) : null;
  const photo74Plant = photo74 ? await tab.evaluate(photographedPlant, WORDS74[job.locale]) : null;
  // Check 49 (homeshift.mjs): the recorder's verdict (judged on AFTER), and the row as drawn now, at the screen's own
  // size with the static fonts (reported on both sides: what the old code pushed the cards by).
  const shift49 = job.s.shift ? { rec: shift49Rec, row: await tab.evaluate(shiftRowRead), ...shiftJudge(shift49Rec, { home: job.s.iap.home }) } : null;
  // Check 50 (homeshift.mjs): the sample card's subject refusal and the offer as its next sibling where due. AFTER only
  // (main has no `?sample=limit`).
  if (job.s.offer50 && side === 'after') await tab.evaluate(`window.offerCheck = ${offerCheck.toString()};`);
  const offer50 = job.s.offer50 && side === 'after' ? await tab.evaluate(offerCheck, job.s.offer50) : null;
  // Check 35 (legal.mjs): the App Store pieces of /privacy and /refund where expected and marked, no purchase word for build 8 and Android; and its forced cases. AFTER only.
  if (job.s.legal && side === 'after') await tab.evaluate(`window.legalCheck = ${legalCheck.toString()};`);
  const legal35 = job.s.legal && side === 'after' ? await tab.evaluate(legalCheck, legalExpect(job)) : null;
  const legal35Plant = job.s.legal && side === 'after' ? await tab.evaluate(legalPlant, legalExpect(job)) : null;
  // Check 40 (pricing.mjs): the two plan cards of one structure, the code's figures, the approved error; and its forced cases. AFTER only.
  if (job.s.pricing && side === 'after') await tab.evaluate(`window.pricingCheck = ${pricingCheck.toString()};`);
  const pricing40 = job.s.pricing && side === 'after' ? await tab.evaluate(pricingCheck, pricingExpect(job, PRICING40)) : null;
  const pricing40Plant = job.s.pricing && side === 'after' ? await tab.evaluate(pricingPlant, pricingExpect(job, PRICING40)) : null;
  // Check 36 (mistakes.mjs): the "Today's review" card on every home (present iff due), the two-up row kept,
  // the pill on one line; the review screen's states. AFTER only (main has neither); forced cases after the shot.
  const want36 = mistakesExpect(job);
  if (want36 && side === 'after') await tab.evaluate(`window.mistakesCheck = ${mistakesCheck.toString()};`);
  const mistakes36 = want36 && side === 'after' ? await tab.evaluate(mistakesCheck, want36) : null;
  // Check 77 (practice.mjs): the practice test's states. AFTER only (main has no such screen); forced cases after the shot.
  const want77 = job.s.practice && side === 'after' ? practiceExpect(job) : null;
  if (want77) await tab.evaluate(`window.practiceCheck = ${practiceCheck.toString()};`);
  const practice77 = want77 ? await tab.evaluate(practiceCheck, want77) : null;
  // Check 37 (subjectsettings.mjs): the sheet, the chosen icons, the blank name. AFTER only (main has none of them),
  // at the screen's own size; forced cases after the shot.
  const want37 = side === 'after' ? subjectSettingsExpect(job, SS37) : null;
  if (want37) await tab.evaluate(`window.subjectSettingsCheck = ${subjectSettingsCheck.toString()};`);
  const ss37 = want37 ? await tab.evaluate(subjectSettingsCheck, want37) : null;
  // Check 32 (tap.mjs): the skeleton read at the screen's own size, before the page is made one tall viewport.
  if (job.s.skel) await tab.evaluate(`window.skelRead = ${skelRead.toString()}`);
  const skelSk = job.s.skel ? await tab.evaluate(skelRead, job.s.skel) : null;
  // Check 41 (askwidth.mjs), both sides, at the screen's own size: 'long' leaves the conversation at the reading
  // position (the long answer's first line at its top) for the shot. Judged on AFTER only.
  if (job.s.askw) await tab.evaluate(`window.askWidthMeasure = ${askWidthMeasure.toString()}`);
  const askw41 = job.s.askw ? await tab.evaluate(askWidthMeasure, job.s.askw, side === 'after' ? ASKW_SHARE : 0) : null;
  // Checks 42 and 43 (askscroll.mjs), both sides, at the screen's own size with the insets on. Judged on AFTER only.
  const asksWant = job.s.asks && side === 'after' ? { breath: ASKS_BREATH, insetTop: job.s.insets.top } : null;
  if (job.s.asks) await tab.evaluate(`window.askScrollMeasure = ${askScrollMeasure.toString()}`);
  const asks42 = job.s.asks ? await tab.evaluate(askScrollMeasure, job.s.asks, asksWant) : null;
  // The whole page as ONE tall viewport, not a stitched fullPage capture: a
  // stitched capture paints the fixed tab bar where the first viewport ended,
  // over the content (the first run of this step). With the viewport as tall
  // as the document, fixed bars sit at the page's real bottom.
  const file = join(out, side, `${job.name}.png`);
  const tall = await tab.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
  // PR 4, `grow`: the conversation scrolls inside a column of the screen's
  // height, so the page is made taller by what the thread hides, and the
  // whole thread shows, the composer still at the bottom.
  const hidden = job.s.grow ? await tab.evaluate(() => { const t = document.querySelector('[data-kf-thread]') || document.querySelector('[data-kf-composer]')?.previousElementSibling; return t ? Math.max(0, t.scrollHeight - t.clientHeight) : 0; }) : 0;
  await tab.setViewport({ ...job.s.view, height: Math.max(job.s.view.height + hidden, tall) });
  if (insetCdp) await setInsets(insetCdp, job.s.insets);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const card = job.s.shot ? await tab.$(`[data-kf-shot="${job.s.shot}"]`) : null;
  if (card) await card.screenshot({ path: file });
  else await tab.screenshot({ path: file });
  // CHECK 22, NATIVE BREATH (askscroll.mjs): BEFORE shot again with the change applied as CSS, the same way AFTER was
  // sized (the tall viewport measured at the screen's own size), into check22/. Right after the shot, before any
  // forced case of any check touches the page.
  let shift22 = null;
  if (side === 'before' && job.s.shift22) {
    mkdirSync(join(out, 'check22'), { recursive: true });
    await tab.setViewport(job.s.view);
    const tag = await tab.addStyleTag({ content: SHIFT22_CSS });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const tall2 = await tab.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
    const hidden2 = job.s.grow ? await tab.evaluate(() => { const t = document.querySelector('[data-kf-thread]') || document.querySelector('[data-kf-composer]')?.previousElementSibling; return t ? Math.max(0, t.scrollHeight - t.clientHeight) : 0; }) : 0;
    await tab.setViewport({ ...job.s.view, height: Math.max(job.s.view.height + hidden2, tall2) });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    shift22 = join(out, 'check22', `${job.name}-main-plus-breath.png`);
    if (card) await card.screenshot({ path: shift22 });
    else await tab.screenshot({ path: shift22 });
    await tag.evaluate((t) => t.remove());
    await tab.setViewport({ ...job.s.view, height: Math.max(job.s.view.height + hidden, tall) });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  // CHECK 22, PILL RULES (askpills.mjs): BEFORE shot again with the pill rules applied as CSS, sized the way AFTER
  // was, into check22/. Right after the shot, before any forced case touches the page.
  let pill22 = null;
  if (side === 'before' && job.s.pill22) {
    mkdirSync(join(out, 'check22'), { recursive: true });
    await tab.setViewport(job.s.view);
    const tag = await tab.addStyleTag({ content: PILL22_CSS });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const tall3 = await tab.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
    const hidden3 = job.s.grow ? await tab.evaluate(() => { const t = document.querySelector('[data-kf-thread]') || document.querySelector('[data-kf-composer]')?.previousElementSibling; return t ? Math.max(0, t.scrollHeight - t.clientHeight) : 0; }) : 0;
    await tab.setViewport({ ...job.s.view, height: Math.max(job.s.view.height + hidden3, tall3) });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    pill22 = join(out, 'check22', `${job.name}-main-plus-pills.png`);
    if (card) await card.screenshot({ path: pill22 });
    else await tab.screenshot({ path: pill22 });
    await tag.evaluate((t) => t.remove());
    await tab.setViewport({ ...job.s.view, height: Math.max(job.s.view.height + hidden, tall) });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  // Check 44 (askpills.mjs), both sides, every Ask screen, right after the shot (the pills' layout depends on the
  // width only). Judged on AFTER only.
  const askp44 = job.s.path === 'preview/ask' ? await tab.evaluate(`window.askPillsMeasure = ${askPillsMeasure.toString()}; window.askPillsMeasure()`) : null;
  // Check 45 (askcited.mjs), both sides: the last answer's pills against its fixture's `want`.
  const askc45Want = job.s.askc ? (job.s.askc === 'reopen' ? ASKC_REOPEN : ASKC_FIXTURES.find((x) => x.key === job.s.askc)).want : null;
  const askc45 = askc45Want ? await tab.evaluate(askCitedMeasure, askc45Want) : null;
  // CHECK 22, made deterministic (big item 10): checks 17 and 18's forced cases ran on AFTER alone BEFORE the
  // shot. On a desk they hid the ready question (display: none) and stretched the well, then put both back, so
  // AFTER's composer was laid out and painted again where BEFORE's never was. Of the 658 screens check 22 held in
  // design-c 48422109951, only the four ask-sample-desk renders differed at all (worst 4/255, inside the composer
  // and the ready question). Now they run after the shot, at the screen's own size, and the grown size comes back.
  if (side === 'after' && (mode17 || mode18)) {
    const grown = tab.viewport();
    await tab.setViewport(job.s.view);
    sample17Plant = mode17 ? await tab.evaluate(samplePlant, mode17, job.locale) : null;
    whole18Plant = mode18 ? await tab.evaluate(sampleWholePlant, mode18, KEEP18) : null;
    whole18Revert = mode18 ? await tab.evaluate(sampleWholeRevert, mode18, KEEP18) : null;
    await tab.setViewport(grown);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  // Check 22's evidence and forced case on ask-sample-desk, AFTER: the old order (the forced cases, then a shot)
  // drawn into check22/ and compared with the shot above at tolerance 0; then a real change of the screen (the
  // ready question moved 1 px, no transition) drawn and held to BEFORE: check 22 must fail it.
  // 2026-12-18: the old order and the shot are this screen's TWO RASTER STATES (camera.mjs, STRAY PIXELS): the
  // failed attempt of design-c 49681171120 had BEFORE in the old-order state, byte for byte. Under check 22's own
  // rule (3/255 and the stray bound) the two states must be the SAME picture, or the flake is still there.
  let same22 = null;
  if (side === 'after' && job.s.key === 'ask-sample-desk') {
    mkdirSync(join(out, 'check22'), { recursive: true });
    const oldOrder = join(out, 'check22', `${job.name}-old-order.png`);
    await tab.screenshot({ path: oldOrder });
    const moved = join(out, 'check22', `${job.name}-moved.png`);
    const tag = await tab.addStyleTag({ content: '[data-kf-sample-question] { transform: translateX(1px) !important; transition: none !important; }' });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await tab.screenshot({ path: moved });
    await tag.evaluate((t) => t.remove());
    const drift = await sameCheck(browser, file, oldOrder, 0, NO_STRAY);
    const states = await sameCheck(browser, file, oldOrder);
    const real = await sameCheck(browser, join(out, 'before', `${job.name}.png`), moved);
    same22 = { oldOrder: { same: drift.same, off: drift.off, worst: drift.worst }, states: { same: states.same, off: states.off, worst: states.worst, why: states.why }, moved: { same: real.same, off: real.off, worst: real.worst, why: real.why } };
  }
  // Check 41's forced case, after the shot, on an AFTER phone render: the answer card back to 85%.
  const askw41Plant = job.s.askw === 'long' && side === 'after' && job.s.view.width < 768 ? await tab.evaluate(askWidthPlant, ASKW_SHARE) : null;
  const picker = job.s.pr3 && /preview\/subject$/.test(job.s.path) ? await tab.evaluate(pickerCheck) : null;
  // A subject with no file (`empty`, and `new`, activation fix 1) has no Delete to force.
  const plant = /preview\/subject$/.test(job.s.path) && !['empty', 'new'].includes(job.s.q.view) ? await tab.evaluate(deletePlant) : null;
  const ring = job.s.pr4 === 'consent' ? await keyRing(tab) : null;
  // Check 21's forced case, after the shot, on AFTER (camera.mjs, cameraPlant).
  const camera21Plant = job.s.camera && job.s.camera.shell >= 2 && side === 'after' ? await tab.evaluate(cameraPlant) : null;
  // Check 24's forced case, after the shot, on a shell-2 AFTER render (iap.mjs, iapPlant).
  const iap24Plant = iapExpect.shell >= 2 && side === 'after' ? await tab.evaluate(iapPlant) : null;
  // The split-button rule's forced case (the manage button as 69f160f drew it), then check 25's (the price with no isolate, Arabic, no letter in it).
  const split24Plant = iapExpect.shell >= 2 && side === 'after' ? await tab.evaluate(splitPlant) : null;
  // Check 24's forced cases for the web's offer, after the shot (iap.mjs, webOfferPlant): in a shell, and on the web where one is due.
  const webOffer24Plant = side === 'after' && job.s.iap && (iapExpect.shell >= 1 || iapExpect.webOffer) ? await (async () => { await tab.evaluate(`window.iapCheck = ${iapCheck.toString()};`); return tab.evaluate(webOfferPlant, iapExpect); })() : null;
  // Check 49's forced case, after the shot, on AFTER: the recorder restarted, a 103 px block appended to the allowance
  // card two frames later; it must be flagged as a move.
  const shift49Rec2 = job.s.shift && side === 'after' ? await tab.evaluate(shiftPlant, SHIFT49_PX) : null;
  const shift49Plant = shift49Rec2 ? { rec: shift49Rec2, caught: shiftJudge(shift49Rec2, { home: job.s.iap.home }).pushed } : null;
  // Check 50's forced cases, after the shot, on AFTER: the offer removed where due, planted where not.
  const offer50Plant = job.s.offer50 && side === 'after' ? await tab.evaluate(offerPlant, job.s.offer50) : null;
  // The adjacent-isolate rule's forced case (3e40b56's "من Store App"), where an Arabic delete note is drawn.
  const adjacent24Plant = side === 'after' && job.locale === 'ar' && /settings-apple/.test(job.s.key) ? await tab.evaluate(adjacentPlant) : null;
  const price25Plant = want25 && side === 'after' && job.locale === 'ar' && !/[A-Za-z\u0600-\u06FF]/.test(want25.price) ? await tab.evaluate(pricePlant, want25) : null;
  // Check 26's forced cases, after the shot, on every AFTER paywall render: each phrase present forced onto two lines.
  if (job.s.iap?.state && side === 'after') await tab.evaluate(`window.kfPhraseChecks = ${phraseChecks.toString()}`);
  const keep26Plant = job.s.iap?.state && side === 'after' ? await tab.evaluate(keepPlant, KEEP26, PAYWALL_SCOPE) : null;
  // Check 27's forced cases, after the shot, on AFTER (voice.mjs, voicePlant).
  const voice27Plant = job.s.voice && side === 'after' ? await tab.evaluate(voicePlant, voiceExpect(job)) : null;
  // Check 28's forced case, after the shot, on AFTER: the line put back side by side (voice.mjs, voiceStackPlant).
  const voice28Plant = job.s.voice && side === 'after' ? await tab.evaluate(voiceStackPlant, voiceExpect(job)) : null;
  // Check 29's forced cases, after the shot, on AFTER: each phrase present broken after its first word.
  const voice29Plant = job.s.voice && side === 'after' ? await tab.evaluate(voicePhrasePlant, voiceExpect(job), KEEP29) : null;
  // Check 30's forced cases, after the shot, on AFTER (apple.mjs, applePlant).
  const apple30Plant = job.s.apple && side === 'after' ? await tab.evaluate(applePlant, appleExpect(job, KEEP30, ENDS30)) : null;
  // Check 31's forced cases, after the shot, on AFTER (review.mjs, ratePlant).
  const rate31Plant = job.s.rate && side === 'after' ? await tab.evaluate(ratePlant, rateExpect(job, HREF31, DESC31)) : null;
  // Check 36's forced cases, after the shot, on AFTER (mistakes.mjs, mistakesPlant).
  const mistakes36Plant = want36 && side === 'after' ? await tab.evaluate(mistakesPlant, want36) : null;
  // Check 77's forced cases, after the shot, on AFTER (practice.mjs, practicePlant).
  const practice77Plant = want77 ? await tab.evaluate(practicePlant, want77) : null;
  // Check 37's forced cases, after the shot, on AFTER (subjectsettings.mjs, subjectSettingsPlant). The shot made the
  // viewport as tall as the page; the sheet's geometry checks hold at any height, so they read the same.
  const ss37Plant = want37 ? await tab.evaluate(subjectSettingsPlant, want37) : null;
  // G2: check 9's forced wrong cases, after the shot (pr4.mjs, pageLabelPlant).
  const labelPlant = job.s.pr4 === 'ask' ? await tab.evaluate(pageLabelPlant) : null;
  // Finding (b): check 10's forced wrong cases, after the shot (pr4.mjs, latinPlant).
  const latin = job.s.pr4 === 'ask' ? await tab.evaluate(latinPlant) : null;
  // The review of PR #310: check 11's forced cases, after the shot (pr4.mjs, markerPlant).
  const markers = job.s.pr4 === 'ask' ? await tab.evaluate(markerPlant) : null;
  // Check 12's forced cases, after the shot (pr4.mjs, orphanPlant).
  const orphans = job.s.pr4 === 'ask' ? await tab.evaluate(orphanPlant) : null;
  // Check 44's forced cases (askpills.mjs), after the shot, on AFTER: 'owner' and 'height' on its own screens, 'side'
  // wherever a name is cut with an ellipsis.
  const askp44Plant = askp44 && side === 'after' && askp44.pills ? await tab.evaluate(askPillsPlant, MAIN_PILL_CSS, job.s.askp ? ['owner', 'height', 'side'] : ['side']) : null;
  // Checks 42 and 43's forced cases (askscroll.mjs), after the shot, on AFTER, back at the screen's own size with the
  // insets set again; nothing is shot after them.
  let asks42Plant = null;
  if (job.s.asks && side === 'after') {
    await tab.setViewport(job.s.view);
    await setInsets(insetCdp, job.s.insets);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await tab.evaluate(`window.askScrollMeasure = ${askScrollMeasure.toString()}`);
    asks42Plant = await tab.evaluate(askScrollPlant, job.s.asks, asksWant);
  }
  // Check 32's forced cases (AFTER), then check 33's presses: last, since they change the page.
  const skel32Plant = job.s.skel && side === 'after' ? await tab.evaluate(skelPlant, job.s.skel) : null;
  const tap33 = job.s.tap ? await tapAct(tab, job, tapState).catch((e) => ({ error: String(e).slice(0, 200) })) : null;
  // Check 32 (c): the real screen in the same tab at the same size, the same static fonts.
  // BEFORE (main) has no skeleton page: nothing to compare, the 404 is reported.
  let skel32 = job.s.skel && !skelSk.region ? { ...skelVerdict(skelSk, { chrome: null, cards: [] }), skeleton: skelSk, real: null } : null;
  if (job.s.skel && skelSk.region) {
    await tab.setViewport(job.s.view);
    await tab.goto(realUrl(SIDES[side], job), { waitUntil: 'networkidle0', timeout: 90000 });
    await tab.addStyleTag({ content: PIN });
    await tab.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    const real = await tab.evaluate(realRead);
    skel32 = { ...skelVerdict(skelSk, real), skeleton: skelSk, real, ...(skel32Plant ? { forced: skelPlantCaught(skel32Plant, real), moved: skel32Plant.moved } : {}) };
  }
  // Check 49's second forced case, THE OLD TIMING (homeshift.mjs, shiftLateSrc), last, since it reloads the page: on
  // AFTER, where the plugin answers, the row hidden until React has hydrated the home and shown one task later, as
  // the old useStore() effect drew it. The recorder (still installed) must flag it.
  let shift49Late = null;
  if (job.s.shift && side === 'after' && job.s.store?.stub && job.s.iap.home === 1) {
    await tab.evaluateOnNewDocument(shiftLateSrc());
    await tab.setViewport(job.s.view);
    await tab.goto(url, { waitUntil: 'networkidle0', timeout: 90000 });
    const rec = await tab.evaluate(shiftStop);
    const late = await tab.evaluate(() => window.__kfLate49 ?? null);
    const verdict = shiftJudge(rec, { home: 1 });
    shift49Late = { rec, late, caught: !!verdict.finding, finding: verdict.finding };
  }
  // Check 75: the hint taken, after the picture and every reading of it.
  const su75Take = job.s.su === 'hint' && side === 'after' ? await suTakeHint(tab) : null;
  for (const h of held) h.abort().catch(() => {});
  await ctx.close();
  return { url, su75: su75 || su75Take, su75Plant, hc76, hc76Plant, landed, webOffer24Plant, status: res.status(), fonts, anim, theme, a, home, lines, gate, tiles, pr3, picker, review, plant, acted, pr4, hidden, shotCard: job.s.shot ? !!card : undefined, phrases, ring, labelPlant, latin, markers, orphans, firstView, firstPlant, stepsView, stepsPlant, crossLink, askPath, askPlant, dzError, dzPlant, runs15, runs15Plant, auth16, auth16Plant, sample17, sample17Plant, whole18, whole18Plant, whole18Revert, stats19, stats19Plant, note20, note20Plant, term20Plant, chipCut, camera21, camera21Plant, iap24, iap24Plant, price25, price25Plant, split24Plant, adjacent24Plant, paywall26, keep26Plant, voice27, voice27Plant, voice28, voice28Plant, voice29, voice29Plant, apple30, apple30Plant, rate31, rate31Plant, terms34, terms34Plant, photo74, photo74Plant, legal35, legal35Plant, pricing40, pricing40Plant, mistakes36, mistakes36Plant, practice77, practice77Plant, ss37, ss37Plant, skel32, tap33, askw41, askw41Plant, same22, asks42, asks42Plant, shift22, pill22, askp44, askp44Plant, askc45, shift49, shift49Plant, shift49Late, offer50, offer50Plant };
}

// THE GATE (--merge): every shard's state checked (shards.mjs loadStates), then
// its counters added into this process's, so the tail below judges the sums.
let MERGED_PASSES = null;
if (MERGE_DIR) {
  const states = loadStates(MERGE_DIR, { names: ALL_NAMES, fontHashes });
  const counters = { sampleForced, wholeForced, a360Forced, asksForced, shift22Seen, askpForced, pill22Seen, same22Forced, keepForced, sameSeen, webOfferForced, voiceForced, stackForced, phraseForced, appleForced, rateForced, termsForced, photoForced, suForced, hcForced, shiftForced, offerForced, legalForced, pricingForced, mistakesForced, practiceForced, ssForced, skelForced, tapSeen, askcMain };
  for (const st of states) {
    addInto(counters, st.counters, `${st.shard}.counters`);
    failures += st.scalars.failures; dottedForced += st.scalars.dottedForced; authForced += st.scalars.authForced; askwForced += st.scalars.askwForced;
    cameraForced += st.scalars.cameraForced; iapForced += st.scalars.iapForced; priceForced += st.scalars.priceForced; splitForced += st.scalars.splitForced; adjacentForced += st.scalars.adjacentForced;
    for (const f of st.fontSets) fontSets.add(f);
    results.push(...st.results);
    if (st.passes) MERGED_PASSES = st.passes;
    console.log(`merge: shard ${st.shard}: ${st.done.length} job(s), ${st.scalars.failures} failure(s)${st.passes ? ', checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73' : ''}`);
  }
  results.sort((a, b) => JOB_INDEX.get(a.name) - JOB_INDEX.get(b.name));
  console.log(`merge: ${states.length} shard(s); the slices are the job list exactly: ${results.length} of ${ALL_NAMES.length} jobs, each once (sha256 of the names ${namesDigest(ALL_NAMES)}); every shard built BEFORE ${states[0].commits.before} and AFTER ${states[0].commits.after}`);
}
for (const job of MERGE_DIR ? [] : JOBS) {
  const row = { name: job.name, sides: {} };
  for (const side of ['before', 'after']) {
    const r = await shoot(side, job);
    const words = kfWording(r.a.visibleText);
    const bad = [
      ...(r.status === 200 ? [] : [`HTTP ${r.status}`]),
      ...(r.fonts.weightsLoaded.join(',') === WEIGHTS.join(',') ? [] : [`static Rubik weights loaded ${r.fonts.weightsLoaded.join(',')}`]),
      ...(r.fonts.body.includes(FAMILY) ? [] : [`body font is ${r.fonts.body}`]),
      ...(r.anim.running.length ? [`animations still running: ${r.anim.running.join(', ')}`] : []),
      ...(job.theme === null ? (r.theme === 'light' ? [] : [`default theme is ${r.theme} on ${side}`]) : (r.theme === job.theme ? [] : [`theme is ${r.theme}, asked ${job.theme}`])),
      ...(job.s.lands && r.landed !== `/${job.locale}/${job.s.lands}` ? [`the app's request landed on ${r.landed}, want /${job.locale}/${job.s.lands}`] : []),
      ...r.a.text.filter((t) => !t.ok).map((t) => `text ${t.got}:1 < ${t.need}:1 ${t.el}`),
      ...r.a.controls.filter((c) => !c.ok).map((c) => `control ${c.got}:1 < 3:1 ${c.el}`),
      ...(job.s.targets ? r.a.targets.filter((t) => !t.ok).map((t) => `target ${t.w} x ${t.h} < 44 x 44 ${t.el}`) : []),
      ...(job.locale === 'ar' ? r.a.shaping.filter((s) => !s.ok).map((s) => `shaping not joined ${s.el}`) : []),
      ...(r.a.cost.maxLayers > 3 ? [`${r.a.cost.maxLayers} shadow layers on ${r.a.cost.heaviest}`] : []),
      ...r.a.cost.filters.map((f) => `filter or backdrop-filter on ${f}`),
      // Shell 2 reads the wording rule through check 24 (purchase words allowed inside data-kf-iap only).
      ...(job.s.native && shellOf(job.s.ua) < 2 && words.length ? [`wording ${JSON.stringify(words)}`] : []),
      // Sign in with Apple is native from shell 2 with the plugin: where check 30 expects the button, the app gate leaves it to check 30.
      ...(r.gate ? [...(job.s.apple?.button || job.s.shell === 'ios' ? [] : r.gate.apple.map((n) => `app: an Apple button "${n}"`)), ...r.gate.google.map((n) => `app: a Google button "${n}"`)] : []),
      ...r.home.map((h) => `home layout: ${h}`),
      ...r.lines.map((l) => `lines: ${l}`),
      ...r.tiles.findings.map((f) => `rows: ${f}`),
      ...(r.pr3 ? r.pr3.findings.map((f) => `pr3: ${f}`) : []),
      ...(r.picker?.finding ? [`pr3: ${r.picker.finding}`] : []),
      ...r.review.findings.map((f) => `review: ${f}`),
      ...(side === 'after' && r.plant?.finding ? [`review: ${r.plant.finding}`] : []),
      ...(r.acted?.error ? [`pr4: the interaction failed: ${r.acted.error}`] : []),
      ...(job.s.shot && !r.shotCard ? [`pr4: no card to shoot (${job.s.shot})`] : []),
      ...(r.pr4 ? r.pr4.findings.map((f) => `pr4: ${f}`) : []),
      ...r.phrases.findings.map((f) => `pr4: ${f}`),
      ...(r.ring && !r.ring.ok ? [`pr4: Tab on the open sheet draws no focus ring (${JSON.stringify(r.ring)})`] : []),
      ...(side === 'after' && r.labelPlant?.finding ? [`g2: ${r.labelPlant.finding}`] : []),
      ...(side === 'after' && r.latin?.finding ? [`latin: ${r.latin.finding}`] : []),
      ...(side === 'after' && r.markers?.finding ? [`markers: ${r.markers.finding}`] : []),
      ...(side === 'after' && r.orphans?.finding ? [`orphans: ${r.orphans.finding}`] : []),
      // Activation fix 1: the tile in the first viewport, and its forced case on AFTER.
      ...(r.firstView?.finding ? [`activation: ${r.firstView.finding}`] : []),
      ...(side === 'after' && r.firstPlant?.finding ? [`activation: ${r.firstPlant.finding}`] : []),
      // Activation fix 2: the steps in the first view, and its forced case on AFTER.
      ...(r.stepsView?.finding ? [`activation: ${r.stepsView.finding}`] : []),
      ...(side === 'after' && r.stepsPlant?.finding ? [`activation: ${r.stepsPlant.finding}`] : []),
      // Activation fix 5: check 13, and its forced case on AFTER.
      ...(r.askPath?.finding ? [`activation: ${r.askPath.finding}`] : []),
      ...(side === 'after' && r.askPlant?.finding ? [`activation: ${r.askPlant.finding}`] : []),
      // The owner's review of #315: check 14, and its forced case on AFTER.
      ...(r.dzError?.finding ? [`activation: ${r.dzError.finding}`] : []),
      ...(side === 'after' && r.dzPlant?.finding ? [`activation: ${r.dzPlant.finding}`] : []),
      // Check 15: a Latin run split or out of order, inside a drop zone or the AI sheet; and its forced cases.
      ...r.runs15.findings.filter((f) => f.scope).map((f) => `latin runs (${f.scope}): ${f.text}`),
      ...(r.runs15Plant?.finding ? [`latin runs: ${r.runs15Plant.finding}`] : []),
      // Check 16: an auth error on an Arabic page is Arabic; and its forced cases.
      ...(r.auth16 ? r.auth16.findings : []),
      ...(r.auth16Plant?.finding ? [`auth error: ${r.auth16Plant.finding}`] : []),
      // Check 17: the sample button and the ready question; and its forced cases on AFTER.
      ...(r.sample17?.finding ? [`sample: ${r.sample17.finding}`] : []),
      ...(r.sample17Plant?.finding ? [`sample: ${r.sample17Plant.finding}`] : []),
      // Check 18: kept phrases and runs whole, the well fitting its cards; and its forced cases on AFTER.
      ...(r.whole18?.finding ? [`sample: ${r.whole18.finding}`] : []),
      ...(r.whole18Plant?.finding ? [`sample: ${r.whole18Plant.finding}`] : []),
      // Checks 19 and 20 and check 17's cut case (android360.mjs); the forced cases on AFTER.
      ...(r.stats19.finding ? [`stats: ${r.stats19.finding}`] : []),
      ...(r.stats19Plant?.finding ? [`stats: ${r.stats19Plant.finding}`] : []),
      ...(r.note20?.finding ? [`signup note: ${r.note20.finding}`] : []),
      ...(r.note20Plant?.finding ? [`signup note: ${r.note20Plant.finding}`] : []),
      ...(r.term20Plant?.finding ? [`signup note: ${r.term20Plant.finding}`] : []),
      ...(r.chipCut?.finding ? [`sample: ${r.chipCut.finding}`] : []),
      // Check 21 (camera.mjs), and its forced case on AFTER.
      ...(r.camera21?.finding ? [`camera: ${r.camera21.finding}`] : []),
      ...(r.camera21Plant?.finding ? [`camera: ${r.camera21Plant.finding}`] : []),
      // Check 24 (iap.mjs), and its forced case on a shell-2 AFTER render.
      ...(r.iap24?.finding ? [`iap: ${r.iap24.finding}`] : []),
      ...(r.webOffer24Plant || []).filter((x) => !x.caught).map((x) => `iap: check 24 is blind: the forced case "${x.kind}" was not flagged`),
      ...(r.iap24Plant?.finding ? [`iap: ${r.iap24Plant.finding}`] : []),
      ...(r.price25?.finding ? [`price: ${r.price25.finding}`] : []),
      ...(r.price25Plant?.finding ? [`price: ${r.price25Plant.finding}`] : []),
      ...(r.split24Plant?.finding ? [`iap: ${r.split24Plant.finding}`] : []),
      ...(r.adjacent24Plant?.finding ? [`iap: ${r.adjacent24Plant.finding}`] : []),
      ...(r.paywall26 ? r.paywall26.findings.map((f) => `keep26: ${f}`) : []),
      ...(r.keep26Plant || []).filter((x) => !x.caught).map((x) => `keep26: check 26 is blind: "${x.phrase}" forced onto two lines was not flagged`),
      // Check 27 (voice.mjs), and its forced cases on AFTER.
      ...(r.voice27?.finding ? [`voice: ${r.voice27.finding}`] : []),
      ...(r.voice27Plant?.finding ? [`voice: ${r.voice27Plant.finding}`] : []),
      // Check 28 (voice.mjs), and its forced case on AFTER.
      ...(r.voice28?.finding ? [`voice: ${r.voice28.finding}`] : []),
      ...(r.voice28Plant?.finding ? [`voice: ${r.voice28Plant.finding}`] : []),
      // Check 29 (voice.mjs), and its forced cases on AFTER.
      ...(r.voice29?.finding ? [`voice: ${r.voice29.finding}`] : []),
      ...(r.voice29Plant || []).filter((x) => !x.caught).map((x) => `voice: check 29 is blind: "${x.phrase}" broken after "${x.after}" was not flagged on both rules (${x.finding || 'no finding'})`),
      // Check 30 (apple.mjs), and its forced cases on AFTER.
      ...(r.apple30?.finding ? [`apple: ${r.apple30.finding}`] : []),
      ...(r.apple30Plant || []).filter((x) => !x.caught).map((x) => `apple: check 30 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 31 (review.mjs), and its forced cases on AFTER.
      ...(r.rate31?.finding ? [`rate: ${r.rate31.finding}`] : []),
      ...(r.rate31Plant || []).filter((x) => !x.caught).map((x) => `rate: check 31 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 34 (terms.mjs), and its forced cases on AFTER.
      ...(r.terms34?.finding ? [`terms: ${r.terms34.finding}`] : []),
      ...(r.terms34Plant || []).filter((x) => !x.caught).map((x) => `terms: check 34 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 75 (signupconfirm.mjs), and its forced cases on AFTER.
      ...(r.su75 ? [r.su75] : []),
      ...(r.su75Plant || []).filter((x) => !x.caught).map((x) => `check 75 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 76 (signupcheck.mjs), and its forced cases on AFTER.
      ...(r.hc76 ? [r.hc76] : []),
      ...(r.hc76Plant || []).filter((x) => !x.caught).map((x) => `check 76 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 74 (photographed.mjs), and its forced cases on AFTER.
      ...(r.photo74?.finding ? [`photographed: ${r.photo74.finding}`] : []),
      ...(r.photo74Plant || []).filter((x) => !x.caught).map((x) => `photographed: check 74 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 35 (legal.mjs), and its forced cases on AFTER.
      ...(r.legal35?.finding ? [`legal: ${r.legal35.finding}`] : []),
      ...(r.legal35Plant || []).filter((x) => !x.caught).map((x) => `legal: check 35 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 40 (pricing.mjs), and its forced cases on AFTER.
      ...(r.pricing40?.finding ? [`pricing: ${r.pricing40.finding}`] : []),
      ...(r.pricing40Plant || []).filter((x) => !x.caught).map((x) => `pricing: check 40 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 36 (mistakes.mjs), and its forced cases on AFTER.
      ...(r.mistakes36?.finding ? [`mistakes: ${r.mistakes36.finding}`] : []),
      ...(r.practice77?.finding ? [`practice: ${r.practice77.finding}`] : []),
      ...(r.mistakes36Plant || []).filter((x) => !x.caught).map((x) => `mistakes: check 36 is blind: the forced case "${x.kind}" was not flagged`),
      ...(r.practice77Plant || []).filter((x) => !x.caught).map((x) => `practice: check 77 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 37 (subjectsettings.mjs), its act, and its forced cases on AFTER.
      ...(r.ss37?.finding ? [`subject settings: ${r.ss37.finding}`] : []),
      ...(job.s.ss?.kind === 'blank' && side === 'after' && r.acted?.error ? [`subject settings: the blank-name act failed: ${r.acted.error}`] : []),
      ...(r.ss37Plant || []).filter((x) => !x.caught).map((x) => `subject settings: check 37 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 32 (tap.mjs): the loading screen, and its forced cases on AFTER.
      ...(r.skel32 ? r.skel32.findings.map((f) => `skeleton: ${f}`) : []),
      ...(r.skel32?.forced && !r.skel32.forced.word ? ['skeleton: check 32 is blind: a word planted in the skeleton was not flagged'] : []),
      ...(r.skel32?.forced && !r.skel32.forced.push ? [`skeleton: check 32 is blind: the first card pushed 40 px (moved ${r.skel32.moved}) was not flagged`] : []),
      // Check 33 (tap.mjs): one press, one request; its planted double must count two.
      ...(r.tap33 ? (r.tap33.error ? [`check 33: the presses failed: ${r.tap33.error}`] : tapVerdict(job, r.tap33)) : []),
      // Check 41 (askwidth.mjs): the answer card's share of the conversation below md; and its forced case on AFTER.
      ...(r.askw41?.finding ? [`ask width: ${r.askw41.finding}`] : []),
      ...(r.askw41Plant?.finding ? [`ask width: ${r.askw41Plant.finding}`] : []),
      // Checks 42 and 43 (askscroll.mjs): the page fits and stays still, the first line under the inset; forced cases.
      ...(r.asks42?.finding ? [`ask still: ${r.asks42.finding}`] : []),
      ...(r.asks42Plant || []).filter((x) => !x.caught).map((x) => `ask still: checks 42/43 are blind: the forced case "${x.kind}" was not flagged`),
      // Check 44 (askpills.mjs): source pills, and its forced cases on AFTER.
      ...(r.askp44?.finding ? [`ask pills: ${r.askp44.finding}`] : []),
      ...(r.askp44Plant || []).filter((x) => !x.caught).map((x) => `ask pills: check 44 is blind: the forced case "${x.kind}" was flagged on ${x.flagged} of ${x.ran}`),
      // Check 45 (askcited.mjs): one pill per cited file, the answer's own markers; judged on AFTER (main must fail it).
      ...(side === 'after' && r.askc45?.finding ? [`ask cited: ${r.askc45.finding}`] : []),
      // Check 49 (homeshift.mjs): judged on AFTER only (main has no live mode); its forced case on AFTER.
      ...(side === 'after' && r.shift49?.finding ? [`shift: ${r.shift49.finding}`] : []),
      ...(r.shift49Plant && !r.shift49Plant.caught ? [`shift: check 49 is blind: a ${SHIFT49_PX} px block appended to the allowance card was not flagged (largest step ${r.shift49Plant.rec.maxStep} px over ${r.shift49Plant.rec.judged} judged frame pair(s))`] : []),
      ...(r.shift49Late && !r.shift49Late.caught ? [`shift: check 49 is blind to the old timing: the row shown only after hydration was not flagged (${r.shift49Late.rec ? `${r.shift49Late.rec.samples} frame(s), row ${r.shift49Late.rec.first?.row ?? '-'} px in the first` : 'no recorder'}; the held-back row ${r.shift49Late.late ? (r.shift49Late.late.hidden ? 'never shown' : `shown at ${r.shift49Late.late.shownAt} ms`) : 'plant never ran'})`] : []),
      // Check 50 (homeshift.mjs), and its forced cases on AFTER.
      ...(r.offer50?.finding ? [`sample offer: ${r.offer50.finding}`] : []),
      ...(r.offer50Plant || []).filter((x) => !x.caught).map((x) => `sample offer: check 50 is blind: the forced case "${x.kind}" was not flagged`),
      // Check 22's real change on ask-sample-desk must fail it.
      ...(r.same22 && r.same22.moved.same ? ['check 22 is blind: the ready question moved 1 px on ask-sample-desk was not flagged'] : []),
      // Check 22 must hold this screen's two raster states to be one picture (the flake of 49681171120).
      ...(r.same22 && !r.same22.states.same ? [`check 22 still flakes: this screen's two raster states (the old order against this shot) are not the same picture: ${r.same22.states.why}`] : []),
    ];
    fontSets.add(JSON.stringify(r.fonts.weightsLoaded));
    const known = bad.filter((b) => KNOWN.some((k) => k.screen.test(job.name) && k.finding.test(b)));
    bad.splice(0, bad.length, ...bad.filter((b) => !known.includes(b)));
    if (side === 'after') failures += bad.length;
    if (side === 'after') dottedForced += r.runs15Plant?.dotted || 0;
    if (side === 'after') authForced += r.auth16Plant?.forced ? 1 : 0;
    if (side === 'after' && r.sample17Plant?.caught) sampleForced[r.sample17Plant.mode] = (sampleForced[r.sample17Plant.mode] || 0) + 1;
    if (side === 'after' && r.whole18Plant?.caught) wholeForced[r.whole18Plant.mode] = (wholeForced[r.whole18Plant.mode] || 0) + 1;
    if (side === 'after' && r.stats19Plant?.caught) a360Forced.stats++;
    if (side === 'after' && r.note20Plant?.caught) a360Forced.note++;
    if (side === 'after' && r.term20Plant?.caught) a360Forced.term++;
    if (side === 'after' && r.chipCut?.caught) a360Forced.chipCut++;
    if (side === 'after' && r.askw41Plant?.caught) askwForced++;
    if (side === 'before' && r.askc45) { const c = askcMain[job.s.askc] || (askcMain[job.s.askc] = { ran: 0, failed: 0 }); c.ran++; if (r.askc45.finding) c.failed++; }
    if (side === 'after') for (const x of r.askp44Plant || []) { const c = askpForced[x.kind] || (askpForced[x.kind] = { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.asks42Plant || []) { const c = asksForced[x.kind] || (asksForced[x.kind] = { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after' && r.same22) { same22Forced.ran++; if (!r.same22.moved.same) same22Forced.caught++; same22Forced.oldOrderWorst.push(`${job.name} ${r.same22.oldOrder.worst}/255 on ${r.same22.oldOrder.off} px`); if (r.same22.states.same) same22Forced.statesSame++; same22Forced.states.push(`${job.name} ${r.same22.states.off} px over 3/255, worst ${r.same22.states.worst}`); }
    if (side === 'after' && r.camera21Plant?.caught) cameraForced++;
    if (side === 'after' && r.iap24Plant?.caught) iapForced++;
    if (side === 'after') for (const x of r.webOffer24Plant || []) { const c = (webOfferForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after' && r.price25Plant?.caught) priceForced++;
    if (side === 'after' && r.split24Plant?.caught) splitForced++;
    if (side === 'after' && r.adjacent24Plant?.caught) adjacentForced++;
    if (side === 'after') for (const x of r.keep26Plant || []) if (x.caught) keepForced[x.phrase] = (keepForced[x.phrase] || 0) + 1;
    if (side === 'after' && r.voice27Plant?.caught) voiceForced[r.voice27Plant.kind]++;
    if (side === 'after' && r.voice28Plant?.forced) { stackForced.ran++; if (r.voice28Plant.caught) stackForced.caught++; }
    if (side === 'after') for (const x of r.apple30Plant || []) { const c = (appleForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.hc76Plant || []) { const c = (hcForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.su75Plant || []) { const c = (suForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.photo74Plant || []) { const c = (photoForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.terms34Plant || []) { const c = (termsForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after' && r.shift49Plant) { shiftForced.ran++; if (r.shift49Plant.caught) shiftForced.caught++; }
    if (side === 'after' && r.shift49Late) { shiftForced.lateRan++; if (r.shift49Late.caught) shiftForced.lateCaught++; }
    if (side === 'after') for (const x of r.offer50Plant || []) { const c = (offerForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.legal35Plant || []) { const c = (legalForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.pricing40Plant || []) { const c = (pricingForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.mistakes36Plant || []) { const c = (mistakesForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.practice77Plant || []) { const c = (practiceForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.ss37Plant || []) { const c = (ssForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after') for (const x of r.rate31Plant || []) { const c = (rateForced[x.kind] ||= { ran: 0, caught: 0 }); c.ran++; if (x.caught) c.caught++; }
    if (side === 'after' && r.skel32?.forced) { skelForced.ran++; if (r.skel32.forced.word && r.skel32.forced.push) skelForced.caught++; }
    if (side === 'after' && r.tap33 && !r.tap33.error) { tapSeen.ran++; if (r.tap33.plant === 2) tapSeen.planted++; if (!tapVerdict(job, r.tap33).length) tapSeen.single++; }
    if (side === 'after') for (const x of r.voice29Plant || []) { const c = (phraseForced[x.phrase] ||= { ran: 0, caught: 0, after: {} }); c.ran++; c.after[x.after] = (c.after[x.after] || 0) + 1; if (x.caught) c.caught++; }
    if (side === 'after' && r.whole18Revert?.flagged) console.log(`       check 18 on d9647f5's layout (${job.name}): ${r.whole18Revert.finding}`);
    const tmin = Math.min(...r.a.text.map((t) => t.got));
    row.sides[side] = {
      url: r.url, landed: r.landed, theme: r.theme, findings: bad,
      known: known.map((b) => ({ finding: b, why: KNOWN.find((k) => k.finding.test(b)).why })), textWorst: Number(tmin.toFixed(2)), text: r.a.text.length, targets: r.a.targets.length, fonts: r.fonts.loaded.length, pausedAnimations: r.anim.paused, shadowsMax: r.a.cost.maxLayers,
      // What tileChecks() read, so a pass says how much it measured.
      rows: r.tiles.measured,
      // What pr3Checks() and pickerCheck() read on a PR 3 screen.
      ...(r.pr3 ? { pr3: { ...r.pr3.measured, pickerOpened: r.picker ? r.picker.opened : undefined } } : {}),
      // What reviewChecks() read on this page.
      review: { ...r.review.measured, ...(r.plant ? { deletePlant: { cards: r.plant.cards, caught: r.plant.caught } } : {}) },
      // What pr4Checks() read, and how much of the thread the page was grown by.
      ...(r.pr4 ? { pr4: { ...r.pr4.measured, act: job.s.act || null, grownBy: r.hidden || 0, ...(r.ring ? { tabRing: r.ring } : {}), ...(r.labelPlant ? { pageLabelPlant: { labels: r.labelPlant.labels, wrapCaught: r.labelPlant.wrapCaught, clipCaught: r.labelPlant.clipCaught, ranges: r.labelPlant.ranges, orderCaught: r.labelPlant.orderCaught, names: r.labelPlant.names, oneWordCaught: r.labelPlant.oneWordCaught, pills: r.labelPlant.pills, bulletCaught: r.labelPlant.bulletCaught, edges: r.labelPlant.edges, edgeCaught: r.labelPlant.edgeCaught } } : {}), ...(r.latin && r.latin.isolates ? { latinPlant: { isolates: r.latin.isolates, mirroredCaught: r.latin.mirroredCaught, shorts: r.latin.shorts, splitCaught: r.latin.splitCaught } } : {}), ...(r.markers && r.markers.cards ? { markerPlant: { cards: r.markers.cards, caught: r.markers.caught, unglued: r.markers.unglued } } : {}), ...(r.orphans && r.orphans.cards ? { orphanPlant: { cards: r.orphans.cards, caught: r.orphans.caught, unpretty: r.orphans.unpretty } } : {}) } } : {}),
      protectedPhrasesRead: r.phrases.read,
      // Activation fix 1: where the upload tile sat in the first viewport, and the forced case.
      ...(r.firstView ? { firstView: { tile: r.firstView.tile, forced: r.firstPlant?.forced ?? null, forcedCaught: r.firstPlant?.caught ?? null } } : {}),
      ...(r.stepsView ? { stepsView: { title: r.stepsView.title, step: r.stepsView.step, limit: r.stepsView.limit, forced: r.stepsPlant?.forced ?? null, forcedCaught: r.stepsPlant?.caught ?? null } } : {}),
      ...(r.crossLink ? { crossLink: r.crossLink } : {}),
      ...(r.askPath ? { askPath: { link: r.askPath.link, forced: r.askPlant?.forced ?? null, forcedCaught: r.askPlant?.caught ?? null } } : {}),
      ...(r.auth16 ? { authErrors: { boxes: r.auth16.boxes, texts: r.auth16.texts, findings: r.auth16.findings, ...(r.auth16Plant ? { forced: r.auth16Plant } : {}) } } : {}),
      latinRuns: { runs: r.runs15.runs, inScope: r.runs15.inScope, isolated: r.runs15.isolated, dotPairs: r.runs15.dotPairs, findingsInScope: r.runs15.findings.filter((f) => f.scope).map((f) => f.text), outsideScope: r.runs15.findings.filter((f) => !f.scope).map((f) => f.text), ...(r.runs15Plant ? { forced: r.runs15Plant } : {}) },
      ...(r.dzError ? { dropZoneError: { zones: r.dzError.zones, controls: r.dzError.controls, finding: r.dzError.finding, forced: r.dzPlant?.forced ?? null, forcedCaught: r.dzPlant?.caught ?? null } } : {}),
      // Every app render states its three gates, measured, so the report says
      // them even when they pass: no Apple button, no Google button, and no
      // plan, price, upgrade or free word.
      ...(r.whole18 ? { whole18: { ...r.whole18.measured, finding: r.whole18.finding, ...(r.whole18Plant ? { forcedCaught: r.whole18Plant.caught, forced: r.whole18Plant.forced } : {}), ...(r.whole18Revert ? { d9647f5: { flagged: r.whole18Revert.flagged, finding: r.whole18Revert.finding } } : {}) } } : {}),
      ...(r.sample17 ? { sample: { mode: r.sample17.mode, ...r.sample17.measured, finding: r.sample17.finding, ...(r.sample17Plant ? { forcedCaught: r.sample17Plant.caught, forced: r.sample17Plant.forced } : {}) } } : {}),
      stats19: { rows: r.stats19.rows, tiles: r.stats19.tiles, finding: r.stats19.finding, ...(r.stats19Plant ? { forcedCaught: r.stats19Plant.caught } : {}) },
      ...(r.note20 ? { signupNote: { ...r.note20, ...(r.note20Plant ? { forcedCaught: r.note20Plant.caught } : {}), ...(r.term20Plant ? { termForcedCaught: r.term20Plant.caught } : {}) } } : {}),
      ...(r.chipCut ? { chipCutForcedCaught: r.chipCut.caught } : {}),
      ...(r.camera21 ? { camera: { expect: job.s.camera, ...r.camera21.measured, finding: r.camera21.finding, ...(r.camera21Plant ? { forced: r.camera21Plant.forced, forcedCaught: r.camera21Plant.caught ?? null } : {}) } } : {}),
      // Check 24 (iap.mjs): read on every render, reported where a screen asked for it or found something.
      ...(r.iap24 && (job.s.iap || r.iap24.finding) ? { iap: { expect: job.s.iap ?? null, ...r.iap24.measured, finding: r.iap24.finding, ...(r.iap24Plant ? { forcedCaught: r.iap24Plant.caught } : {}), ...(r.split24Plant ? { splitForcedCaught: r.split24Plant.caught } : {}) } } : {}),
      ...(r.paywall26 ? { keep26: { read: r.paywall26.read, findings: r.paywall26.findings, ...(r.keep26Plant ? { forced: r.keep26Plant } : {}) } } : {}),
      ...(r.price25 ? { price: { want: priceExpect(job.s.iap), ...r.price25.measured, finding: r.price25.finding, ...(r.price25Plant ? { forced: { caught: r.price25Plant.caught, drawn: r.price25Plant.drawn } } : {}) } } : {}),
      ...(r.voice27 ? { voice: { expect: job.s.voice, ...r.voice27.measured, finding: r.voice27.finding, act: r.acted || null, ...(r.voice27Plant ? { forced: r.voice27Plant.kind ?? null, forcedCaught: r.voice27Plant.caught ?? null } : {}), ...(r.voice29 ? { phrase29: { ...r.voice29.measured, finding: r.voice29.finding, ...(r.voice29Plant?.length ? { forced: r.voice29Plant.map((x) => ({ phrase: x.phrase, caught: x.caught })) } : {}) } } : {}), ...(r.voice28 ? { stack28: { ...r.voice28.measured, finding: r.voice28.finding, ...(r.voice28Plant ? { forced: r.voice28Plant.kind ?? null, forcedCaught: r.voice28Plant.caught ?? null, forcedMeasured: r.voice28Plant.measured ?? null } : {}) } } : {}) } } : {}),
      ...(r.apple30 ? { apple: { expect: job.s.apple, ...r.apple30.measured, finding: r.apple30.finding, ...(r.apple30Plant ? { forced: r.apple30Plant.map((x) => ({ kind: x.kind, caught: x.caught })) } : {}) } } : {}),
      ...(r.rate31 ? { rate: { expect: job.s.rate, ...r.rate31.measured, finding: r.rate31.finding, ...(r.rate31Plant ? { forced: r.rate31Plant.map((x) => ({ kind: x.kind, caught: x.caught })) } : {}) } } : {}),
      ...(r.shift49 ? { shift49: { expect: { home: job.s.iap.home, stub: !!job.s.store?.stub }, judged: side === 'after', rowNow: r.shift49.row, recorder: r.shift49.rec, finding: r.shift49.finding, ...(r.shift49Plant ? { forced: { px: SHIFT49_PX, caught: r.shift49Plant.caught, maxStep: r.shift49Plant.rec?.maxStep ?? null, moves: r.shift49Plant.rec?.moves ?? null } } : {}), ...(r.shift49Late ? { forcedLate: { caught: r.shift49Late.caught, finding: r.shift49Late.finding, first: r.shift49Late.rec?.first ?? null, moves: r.shift49Late.rec?.moves ?? null } } : {}) } } : {}),
      ...(r.offer50 ? { offer50: { expect: job.s.offer50, ...r.offer50.measured, finding: r.offer50.finding, ...(r.offer50Plant ? { forced: r.offer50Plant } : {}) } } : {}),
      ...(r.photo74 ? { photographed: { ...r.photo74.measured, finding: r.photo74.finding, forced: r.photo74Plant.map((x) => ({ kind: x.kind, caught: x.caught })) } } : {}),
      ...(r.terms34 ? { terms: { expect: job.s.terms, ...r.terms34.measured, finding: r.terms34.finding, ...(r.terms34Plant ? { forced: r.terms34Plant.map((x) => ({ kind: x.kind, caught: x.caught })) } : {}) } } : {}),
      ...(r.legal35 ? { legal: { expect: job.s.legal, ...r.legal35.measured, finding: r.legal35.finding, ...(r.legal35Plant ? { forced: r.legal35Plant.map((x) => ({ kind: x.kind, caught: x.caught })) } : {}) } } : {}),
      ...(r.pricing40 ? { pricing: { expect: job.s.pricing, ...r.pricing40.measured, finding: r.pricing40.finding, ...(r.pricing40Plant ? { forced: r.pricing40Plant.map((x) => ({ kind: x.kind, caught: x.caught })) } : {}) } } : {}),
      ...(r.ss37 ? { subjectSettings: { expect: { kind: job.s.ss.kind, state: job.s.ss.state ?? null, where: job.s.ss.where ?? null }, ...r.ss37.measured, finding: r.ss37.finding, act: r.acted || null, ...(r.ss37Plant ? { forced: r.ss37Plant.map((x) => ({ kind: x.kind, caught: x.caught })) } : {}) } } : {}),
      ...(r.mistakes36 ? { mistakes: { expect: mistakesExpect(job), ...r.mistakes36.measured, finding: r.mistakes36.finding, act: r.acted || null, ...(r.mistakes36Plant ? { forced: r.mistakes36Plant.map((x) => ({ kind: x.kind, caught: x.caught })) } : {}) } } : {}),
      ...(r.practice77 ? { practice: { ...r.practice77.measured, finding: r.practice77.finding, act: r.acted || null, ...(r.practice77Plant ? { forced: r.practice77Plant.map((x) => ({ kind: x.kind, caught: x.caught })) } : {}) } } : {}),
      ...(job.s.native ? { app: { appleButtons: r.gate.apple.length, googleButtons: r.gate.google.length, purchaseWords: words } } : {}),
      ...(r.skel32 ? { skeleton: { route: job.s.skel, findings: r.skel32.findings, deltas: r.skel32.deltas, skeleton: r.skel32.skeleton, real: r.skel32.real, ...(r.skel32.forced ? { forced: r.skel32.forced } : {}) } } : {}),
      ...(r.tap33 ? { tap: r.tap33 } : {}),
      ...(r.askw41 ? { askWidth: { ...r.askw41.measured, finding: r.askw41.finding, ...(r.askw41Plant ? { forcedCaught: r.askw41Plant.caught, forcedShare: r.askw41Plant.share } : {}) } } : {}),
      ...(r.same22 ? { check22Proof: r.same22 } : {}),
      ...(r.askc45 ? { askCited: { names: r.askc45.names, runs: r.askc45.runs, docs: r.askc45.docs, heading: r.askc45.heading, finding: r.askc45.finding } } : {}),
      ...(r.askp44 ? { askPills: { pills: r.askp44.pills, lines: r.askp44.lines, heights: r.askp44.heights, names: r.askp44.shown, finding: r.askp44.finding, ...(r.askp44Plant ? { forced: r.askp44Plant } : {}) } } : {}),
      ...(r.asks42 ? { askStill: { ...r.asks42.measured, finding: r.asks42.finding, ...(r.asks42Plant ? { forced: r.asks42Plant.map((x) => ({ kind: x.kind, caught: x.caught })) } : {}) } } : {}),
    };
    console.log(`${side === 'after' && bad.length ? 'FAIL' : 'ok  '} ${side.padEnd(6)} ${job.name}: theme ${r.theme}, ${r.fonts.loaded.length} static faces, text worst ${tmin.toFixed(2)}:1, ${bad.length} finding(s)`);
    for (const b of bad) console.log(`       ${side}: ${b}`);
    for (const b of known) console.log(`       ${side}: known (not failed): ${b}`);
    if (r.askw41) console.log(`       check 41 ${side}: ${askWidthLine(r.askw41)}`);
    if (r.shift49) console.log(`       check 49 ${side}${side === 'after' ? '' : ' (not judged: main has no live mode)'}: the way to Pro ${r.shift49.row.present ? `${r.shift49.row.height} px tall + ${r.shift49.row.marginTop} px margin (${r.shift49.row.display})` : 'absent'} now; recorder ${r.shift49.rec ? `${r.shift49.rec.samples} frame(s), ${r.shift49.rec.judged} pair(s) judged, ${r.shift49.rec.fontSkipped} across a font load, largest step ${r.shift49.rec.maxStep} px, row ${r.shift49.rec.first?.row ?? '-'} px in the first frame (min ${r.shift49.rec.rowMin}, max ${r.shift49.rec.rowMax}), data-kf-store ${r.shift49.rec.first?.store ?? '-'}, layout-shift ${r.shift49.rec.cls} (${r.shift49.rec.clsEntries} entries)` : 'missing'}${r.shift49Plant ? `; forced ${SHIFT49_PX} px ${r.shift49Plant.caught ? 'caught' : 'NOT caught'} (step ${r.shift49Plant.rec.maxStep} px)` : ''}`);
    if (r.asks42) console.log(`       checks 42/43 ${side}: ${askScrollLine(r.asks42)}`);
    if (r.askp44?.pills) console.log(`       check 44 ${side}: ${askPillsLine(r.askp44)}`);
    if (r.askc45) console.log(`       check 45 ${side}: ${askCitedLine(r.askc45)}${r.askc45.finding ? ` (${side === 'before' ? 'main fails it, as it must' : 'FAIL'}: ${r.askc45.findings.join('; ')})` : ''}`);
    if (r.same22) console.log(`       check 22 proof: old order vs this shot ${r.same22.oldOrder.worst}/255 on ${r.same22.oldOrder.off} px; ready question moved 1 px vs main: ${r.same22.moved.same ? 'NOT flagged' : r.same22.moved.why}`);
    for (const f of r.runs15.findings.filter((x) => !x.scope)) console.log(`       ${side}: latin runs, outside this change (not failed): ${f.text}`);
    // Check 11 on the glue undone (94195ab's shape), printed, not failed: the head this PR fixes.
    if (side === 'after' && r.markers?.unglued?.length) for (const u of r.markers.unglued) console.log(`       glue undone (94195ab): ${u}`);
    if (side === 'after' && r.orphans?.unpretty?.length) for (const u of r.orphans.unpretty) console.log(`       text-wrap: pretty undone (main's rule): ${u}`);
  }
  // Check 22 (camera.mjs): a drop-zone screen drawn with shell 1 or the web is the same picture on both sides.
  if (job.s.same && !(job.s.sameExcept || []).includes(job.locale)) {
    const same = await sameCheck(browser, join(out, 'before', `${job.name}.png`), join(out, 'after', `${job.name}.png`));
    sameSeen.compared++;
    if (same.same) sameSeen.same++;
    else { failures++; console.log(`FAIL same   ${job.name}: check 22, shell 1 or the web changed: ${same.why}`); }
    // Never silent: a screen that is the same only by the stray bound is named, here and in the run's summary.
    if (same.stray) { sameSeen.stray.push(`${job.name} (${same.stray} px, worst ${same.worst}/255, first at ${same.first.x},${same.first.y})`); console.log(`       check 22: ${job.name} is the same by the stray bound: ${same.stray} pixel(s) over 3/255, worst ${same.worst}/255, first at ${same.first.x},${same.first.y}`); }
    row.same = { same: same.same, pixels: same.pixels, off: same.off, worst: same.worst, stray: same.stray, why: same.why };
  }
  // Check 22, native breath (askscroll.mjs): AFTER is main plus the breath, and (counted run-wide) main as it is differs.
  if (job.s.shift22) {
    const plus = await sameCheck(browser, join(out, 'check22', `${job.name}-main-plus-breath.png`), join(out, 'after', `${job.name}.png`));
    const raw = await sameCheck(browser, join(out, 'before', `${job.name}.png`), join(out, 'after', `${job.name}.png`));
    shift22Seen.compared++;
    if (plus.same) shift22Seen.same++;
    else { failures++; console.log(`FAIL same   ${job.name}: check 22 (native breath), AFTER is not main plus the 12 px breath: ${plus.why}`); }
    if (!raw.same) shift22Seen.moved++;
    row.shift22 = { plusBreath: { same: plus.same, off: plus.off, worst: plus.worst, why: plus.why }, mainAsIs: { same: raw.same, off: raw.off, worst: raw.worst, why: raw.why } };
  }
  // Check 22, pill rules (askpills.mjs): AFTER is main plus the pill rules; main as it is may differ (counted, named).
  if (job.s.pill22) {
    const plus = await sameCheck(browser, join(out, 'check22', `${job.name}-main-plus-pills.png`), join(out, 'after', `${job.name}.png`));
    const raw = await sameCheck(browser, join(out, 'before', `${job.name}.png`), join(out, 'after', `${job.name}.png`));
    pill22Seen.compared++;
    if (plus.same) pill22Seen.same++;
    else { failures++; console.log(`FAIL same   ${job.name}: check 22 (pill rules), AFTER is not main plus the pill rules: ${plus.why}`); }
    if (!raw.same) { pill22Seen.moved++; pill22Seen.movedNames.push(job.name); }
    row.pill22 = { plusPills: { same: plus.same, off: plus.off, worst: plus.worst, why: plus.why }, mainAsIs: { same: raw.same, off: raw.off, worst: raw.worst, why: raw.why } };
  }
  results.push(row);
}
// Check 38 (sheetportal.mjs): the subject settings sheet opened from the page, motion on. AFTER judged, BEFORE the witness.
// In the gate the eight passes (checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73) come from the passes shard, whose failures its state already counts.
const sheetPortal = MERGE_DIR ? MERGED_PASSES.sheetPortal : RUN_PASSES && (!ONLY || ONLY.test('sheet-portal'))
  ? await sheetPortalRun({ browser, sides: SIDES, out, font: { PIN, FONT_HOST, fontFiles, FAMILY, WEIGHTS }, ua: { APP, SAFARI, ANDROID: ANDROID_UA }, views: { PHONE, A360: A360_VIEW } })
  : null;
if (sheetPortal && !MERGE_DIR) failures += sheetPortal.failures;
// Check 39 (subjectdelete.mjs): the delete button and its confirm view, driven for real, motion on. AFTER judged, BEFORE the witness.
const KEEP39 = keepSubjectDeleteList(resolve('.'));
if (KEEP39.length !== 5) throw new Error('check 39: KEEP_TOGETHER_SUBJECT_DELETE in src/lib/keep-together.ts is not five phrases (three button labels, then the warning page name in ar and en)');
// The owner's iPhone width (iPhone 14/15/16, 393 x 852 pt), where 9298eb8's Arabic warning split "Ask page".
const P393 = { ...PHONE, width: 393, height: 852 };
const subjectDelete = MERGE_DIR ? MERGED_PASSES.subjectDelete : RUN_PASSES && (!ONLY || ONLY.test('subject-delete'))
  ? await subjectDeleteRun({ browser, sides: SIDES, out, font: { PIN, FONT_HOST, fontFiles, FAMILY, WEIGHTS }, ua: { APP, SAFARI, ANDROID: ANDROID_UA }, views: { PHONE, P393, A360: A360_VIEW }, strings: SS37.strings, keep: KEEP39 })
  : null;
if (subjectDelete && !MERGE_DIR) failures += subjectDelete.failures;
// Check 48 (consentscrim.mjs): the AI permission sheet answered by its buttons only (a tap on the scrim leaves it
// open, Escape closes it) and its signed-out state. AFTER judged, BEFORE (the first-ask sheet only) the witness.
// Like checks 38 and 39 it is a pass, not a job: it runs unsharded or on the passes shard, and in the gate it is read
// back from the passes shard's state (its failures already in that shard's count; shards.mjs PASS_NAMES).
const STR48 = consentStrings(resolve('.'));
const consentScrim = MERGE_DIR ? MERGED_PASSES.consentScrim : RUN_PASSES && (!ONLY || ONLY.test('consent-scrim'))
  ? await consentScrimRun({ browser, sides: SIDES, out, font: { PIN, FONT_HOST, fontFiles, FAMILY, WEIGHTS }, ua: { APP, SAFARI }, views: { PHONE }, strings: STR48 })
  : null;
if (consentScrim && !MERGE_DIR) failures += consentScrim.failures;
// Check 52 (authinset.mjs): login, signup, forgot and reset in the iOS app start under the top inset on every iPhone,
// keyboard down and up; the web and Android keep their place. AFTER judged, BEFORE the witness. A pass, as check 48.
const authInset = MERGE_DIR ? MERGED_PASSES.authInset : RUN_PASSES && (!ONLY || ONLY.test('auth-inset'))
  ? await authInsetRun({ browser, sides: SIDES, out, font: { PIN, FONT_HOST, fontFiles, FAMILY, WEIGHTS }, ua: { SAFARI, APP2: `${SAFARI} KnowFlowApp/2` } })
  : null;
if (authInset && !MERGE_DIR) failures += authInset.failures;
// Check 53 (camerafirst.mjs): the iOS app's empty home leads with the camera, one tap to it; every other home as BEFORE.
// A pass, as check 48; it reads both sides of every case itself.
const cameraFirst = MERGE_DIR ? MERGED_PASSES.cameraFirst : RUN_PASSES && (!ONLY || ONLY.test('camera-first'))
  ? await cameraFirstRun({ browser, sides: SIDES, out, font: { PIN, FONT_HOST, fontFiles, FAMILY, WEIGHTS }, ua: { APP, SAFARI, DESK, APP2: `${SAFARI} KnowFlowApp/2` } })
  : null;
if (cameraFirst && !MERGE_DIR) failures += cameraFirst.failures;
// Checks 54 to 69 (landing2.mjs): the home page's doors, badge, plans, bar, lines, chips and question. AFTER only.
const landingTwo = MERGE_DIR ? MERGED_PASSES.landingTwo : RUN_PASSES && (!ONLY || ONLY.test('landing-two'))
  ? await landingTwoRun({ browser, sides: SIDES, out, font: { PIN, FONT_HOST, fontFiles, FAMILY, WEIGHTS }, ua: { SAFARI, DESK }, figures: PRICING40.figures, text: landingData(resolve('.')) })
  : null;
if (landingTwo && !MERGE_DIR) failures += landingTwo.failures;
// Checks 62 and 63 (accountpage.mjs): the account page in every plan state, and the iPhone's plan card moving nothing. AFTER only.
const accountPage = MERGE_DIR ? MERGED_PASSES.accountPage : RUN_PASSES && (!ONLY || ONLY.test('account-page'))
  ? await accountPageRun({ browser, sides: SIDES, out, font: { PIN, FONT_HOST, fontFiles, FAMILY, WEIGHTS }, ua: { APP, SAFARI, DESK, APP2: `${SAFARI} KnowFlowApp/2` }, figures: PRICING40.figures })
  : null;
if (accountPage && !MERGE_DIR) failures += accountPage.failures;
// Checks 70 to 73 (moments.mjs): the moments on the way to Pro, driven with motion on: at rest the still picture, nothing with
// reduced motion, nothing below the offer jumps, each once. AFTER only.
const proMoments = MERGE_DIR ? MERGED_PASSES.proMoments : RUN_PASSES && (!ONLY || ONLY.test('pro-moments'))
  ? await proMomentsRun({ browser, sides: SIDES, out, font: { PIN, FONT_HOST, fontFiles, FAMILY, WEIGHTS }, ua: { SAFARI, DESK, APP2: `${SAFARI} KnowFlowApp/2` } })
  : null;
if (proMoments && !MERGE_DIR) failures += proMoments.failures;
if (browser) await browser.close();
// A SHARD stops here: its counters go to the gate, which judges the tail below over every shard's sum.
if (SHARD) {
  mkdirSync(join(out, 'shards'), { recursive: true });
  const state = {
    version: STATE_VERSION, shard: SHARD.spec, n: RENDER_SHARDS, total: ALL_NAMES.length, digest: namesDigest(ALL_NAMES), fontHashes,
    // The two commits this shard checked out and built (design-c.yml sets them); the gate refuses a mix.
    commits: { before: process.env.KF_DESIGN_C_BEFORE_SHA || null, after: process.env.KF_DESIGN_C_AFTER_SHA || null },
    done: JOBS.map((j) => j.name),
    scalars: { failures, dottedForced, authForced, askwForced, cameraForced, iapForced, priceForced, splitForced, adjacentForced },
    counters: { sampleForced, wholeForced, a360Forced, asksForced, shift22Seen, askpForced, pill22Seen, same22Forced, keepForced, sameSeen, webOfferForced, voiceForced, stackForced, phraseForced, appleForced, rateForced, termsForced, photoForced, suForced, hcForced, shiftForced, offerForced, legalForced, pricingForced, mistakesForced, practiceForced, ssForced, skelForced, tapSeen, askcMain },
    fontSets: [...fontSets], results,
    passes: SHARD.kind === 'passes' ? { sheetPortal, subjectDelete, consentScrim, authInset, cameraFirst, landingTwo, accountPage, proMoments } : null,
  };
  writeFileSync(join(out, 'shards', `${SHARD.spec}.json`), JSON.stringify(state) + '\n');
  console.log(`\nshard ${SHARD.spec}: ${failures} failure(s) on AFTER across ${JOBS.length} screen(s)${state.passes ? ' and checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73' : ''}; the run-wide checks are judged by the gate`);
  process.exit(failures ? 1 : 0);
}
if (fontSets.size !== 1) { console.log(`FAIL the pages loaded different static font sets: ${[...fontSets].join(' | ')}`); failures++; }
// A run-wide forced case never exercised fails the run; in a partial local run (KF_DESIGN_C_ONLY) it is reported only.
const never = (msg) => { console.log(`${ONLY ? 'not judged (partial run):' : 'FAIL'} ${msg}`); if (!ONLY) failures++; };
if (!dottedForced) { never('check 15\'s doubled-dot rule was never forced: no AFTER render had an isolate with a "." on each side');}
else console.log(`check 15's doubled-dot forced case ran on ${dottedForced} isolate(s) across the AFTER renders`);
if (!authForced) { never('check 16 was never forced: no Arabic AFTER render showed an auth error');}
else console.log(`check 16's forced cases ran on ${authForced} Arabic AFTER render(s)`);
for (const m of ['home', 'home-desk', 'absent', 'ask', 'no-question']) {
  if (!sampleForced[m]) { never(`check 17 was never forced in mode ${m}: no AFTER render caught its wrong case`);}
  else console.log(`check 17's forced case (${m}) was caught on ${sampleForced[m]} AFTER render(s)`);
}
for (const m of ['home', 'home-desk', 'ask']) {
  if (!wholeForced[m]) { never(`check 18 was never forced in mode ${m}: no AFTER render caught its wrong case`);}
  else console.log(`check 18's forced case (${m}) was caught on ${wholeForced[m]} AFTER render(s)`);
}
if (!askwForced) never('check 41 was never forced: no AFTER phone render caught the answer card forced back to 85%');
else console.log(`check 41 (the answer card at least ${ASKW_SHARE * 100}% of the conversation below md): forced case caught on ${askwForced} AFTER render(s)`);
for (const k of ['taller', 'guard-off', 'overscroll', 'title-lower', 'picture']) {
  const c = asksForced[k] || { ran: 0, caught: 0 };
  if (!c.ran || c.caught !== c.ran) never(`checks 42/43's forced case "${k}" was caught on ${c.caught} of ${c.ran} AFTER render(s), want all of at least one`);
  else console.log(`checks 42/43's forced case "${k}" was caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
if (SHIFT22.length && (!shift22Seen.compared || !shift22Seen.moved)) never(`check 22 (native breath): ${shift22Seen.compared} screen(s) compared, ${shift22Seen.moved} moved against main as it is: want at least one moved, or the comparison proves nothing`);
else if (SHIFT22.length) console.log(`check 22 (native breath): ${shift22Seen.same} of ${shift22Seen.compared} render(s) are main plus the breath; ${shift22Seen.moved} differ from main as it is`);
for (const k of ['owner', 'height', 'side']) {
  const c = askpForced[k] || { ran: 0, caught: 0 };
  if (!c.ran || c.caught !== c.ran) never(`check 44's forced case "${k}" was caught on ${c.caught} of ${c.ran} AFTER render(s), want all of at least one`);
  else console.log(`check 44's forced case "${k}" was caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 45: its fixtures had to fail on main (BEFORE) while #383 was open, or they proved nothing.
// RETIRED by big item 10, Ask follow-up 5: #383 is on main (acf063f), so main's own pills are one per
// cited file and every fixture now passes there (run 49177269757: 0 of 4 failed, each). Check 45 itself
// still judges AFTER; only the must-fail-on-main hold is gone, as #382 retired #381's shift22 hold.
for (const k of [...ASKC_FIXTURES.map((x) => x.key), 'reopen']) {
  const c = askcMain[k] || { ran: 0, failed: 0 };
  console.log(`check 45's fixture "${k}" fails on main in ${c.failed} of ${c.ran} BEFORE render(s) (retired hold, information only)`);
}
if (PILL22.length && !pill22Seen.compared) never('check 22 (pill rules): no screen compared');
else if (PILL22.length) console.log(`check 22 (pill rules): ${pill22Seen.same} of ${pill22Seen.compared} render(s) are main plus the pill rules; ${pill22Seen.moved} differ from main as it is: ${pill22Seen.movedNames.join(', ') || 'none'}`);
if (!same22Forced.ran || same22Forced.caught !== same22Forced.ran) never(`check 22's real change on ask-sample-desk was caught on ${same22Forced.caught} of ${same22Forced.ran} AFTER render(s), want all of at least one`);
else console.log(`check 22 (ask-sample-desk): a real change caught on ${same22Forced.caught} AFTER render(s); the old order drifted: ${same22Forced.oldOrderWorst.join('; ')}`);
if (same22Forced.ran && same22Forced.statesSame !== same22Forced.ran) never(`check 22 held the two raster states of ask-sample-desk to be one picture on ${same22Forced.statesSame} of ${same22Forced.ran} AFTER render(s), want all: ${same22Forced.states.join('; ')}`);
else if (same22Forced.ran) console.log(`check 22 (ask-sample-desk): the two raster states are one picture on ${same22Forced.statesSame} AFTER render(s) (at most ${STRAY.max} stray pixel(s), none over ${STRAY.worst}/255): ${same22Forced.states.join('; ')}`);
for (const [k, what] of [['stats', "check 19 (one bottom for a stat row's numbers)"], ['note', "check 20 (the sign-up note's last line)"], ['term', 'check 20 ("كلمة مرور" on one line, Arabic)'], ['chipCut', "check 17's cut ready question"]]) {
  if (!a360Forced[k]) never(`${what} was never forced: no AFTER render caught its wrong case`);
  else console.log(`${what}: forced case caught on ${a360Forced[k]} AFTER render(s)`);
}
if (!cameraForced) never('check 21 was never forced: no AFTER render caught the camera title let wrap');
else console.log(`check 21 (the camera title on one line): forced case caught on ${cameraForced} AFTER render(s)`);
if (!iapForced) never('check 24 was never forced: no shell-2 AFTER render caught a purchase word outside data-kf-iap');
else console.log(`check 24 (purchase words only inside data-kf-iap in shell 2): forced case caught on ${iapForced} AFTER render(s)`);
if (!priceForced) never('check 25 was never forced: no Arabic AFTER render caught its price drawn with no isolate');
else console.log(`check 25 (StoreKit's price one isolate, in reading order): forced case caught on ${priceForced} AFTER render(s)`);
if (!splitForced) never('the split-button rule was never forced: no AFTER render caught the manage button as two flex items');
else console.log(`check 24, split-button rule (one flex item per button): forced case caught on ${splitForced} AFTER render(s)`);
if (!adjacentForced) never('the adjacent-isolate rule was never forced: no Arabic AFTER render caught "App" + "Store" as two isolates');
else console.log(`check 24, adjacent-isolate rule (a Latin phrase is one isolate): forced case caught on ${adjacentForced} AFTER render(s)`);
for (const p of KEEP26) {
  if (!keepForced[p]) never(`check 26 was never forced for "${p}": no AFTER paywall render caught it forced onto two lines`);
  else console.log(`check 26 (paywall phrase "${p}" on one line): forced case caught on ${keepForced[p]} AFTER render(s)`);
}
if (!voiceForced.removed) never('check 27 was never forced: no AFTER render caught the microphone removed from a shell-2 screen with the plugin');
else console.log(`check 27 (the mic only at shell 2 with the plugin): forced case "mic removed" caught on ${voiceForced.removed} AFTER render(s)`);
if (!voiceForced.planted) never('check 27 was never forced: no AFTER render caught a microphone planted where none may be');
else console.log(`check 27 (no mic on the web, shell 1, or shell 2 without the plugin): forced case "mic planted" caught on ${voiceForced.planted} AFTER render(s)`);
if (!stackForced.caught) never('check 28 was never forced: no AFTER render caught the voice line put back side by side (0960b1a)');
else console.log(`check 28 (a voice control on its own row below the message): forced case "side by side" caught on ${stackForced.caught} of ${stackForced.ran} AFTER render(s)`);
if (stackForced.ran !== stackForced.caught) never(`check 28's forced case was missed on ${stackForced.ran - stackForced.caught} AFTER render(s)`);
for (const p of KEEP29) {
  const c = phraseForced[p];
  if (!c || !c.caught) never(`check 29 was never forced for "${p}": no AFTER voice render caught it broken after its first word (or its joint word)`);
  else console.log(`check 29 (voice phrase "${p}" on one line, no line ending on its first or joint word): forced cases caught ${c.caught} of ${c.ran} on AFTER renders (${Object.entries(c.after || {}).map(([w, n]) => `${n} after "${w}"`).join(', ')})`);
  if (c && c.ran !== c.caught) never(`check 29's forced case for "${p}" was missed on ${c.ran - c.caught} AFTER render(s)`);
}
// Check 30 (apple.mjs): every forced kind ran and was caught on every AFTER render it ran on, and every kept phrase was forced somewhere.
for (const k of ['contrast', 'removed', 'planted', 'gap', 'alone', 'red', ...KEEP30.map((p) => `phrase:${p}`), ...ENDS30.map((w) => `end:${w}`)]) {
  const c = appleForced[k];
  if (!c || !c.ran) never(`check 30 was never forced for "${k}": no AFTER Apple render ran it`);
  else if (c.caught !== c.ran) never(`check 30 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 30 (Sign in with Apple), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 31 (review.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of RATE_KINDS) {
  const c = rateForced[k];
  if (!c || !c.ran) never(`check 31 was never forced for "${k}": no AFTER rating render ran it`);
  else if (c.caught !== c.ran) never(`check 31 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 31 (the rating row and trigger), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 34 (terms.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of TERMS_KINDS) {
  const c = termsForced[k];
  if (!c || !c.ran) never(`check 34 was never forced for "${k}": no AFTER terms render ran it`);
  else if (c.caught !== c.ran) never(`check 34 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 34 (the App Store terms), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 75 (signupconfirm.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of HC_KINDS) {
  const c = hcForced[k];
  if (!c || !c.ran) never(`check 76 was never forced for "${k}": no AFTER sign-up render ran it`);
  else if (c.caught !== c.ran) never(`check 76 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 76 (the human check on sign-up), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
for (const k of SU_KINDS) {
  const c = suForced[k];
  if (!c || !c.ran) never(`check 75 was never forced for "${k}": no AFTER sign-up render ran it`);
  else if (c.caught !== c.ran) never(`check 75 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 75 (sign-up, confirm-email on and off), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 74 (photographed.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of PHOTO_KINDS) {
  const c = photoForced[k];
  if (!c || !c.ran) never(`check 74 was never forced for "${k}": no AFTER render of a photographed material ran it`);
  else if (c.caught !== c.ran) never(`check 74 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 74 (the photographed material's line), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 35 (legal.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of LEGAL_KINDS) {
  const c = legalForced[k];
  if (!c || !c.ran) never(`check 35 was never forced for "${k}": no AFTER legal render ran it`);
  else if (c.caught !== c.ran) never(`check 35 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 35 (/privacy and /refund from build 9), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 24, the web's offer (iap.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of WEB_OFFER_KINDS) {
  const c = webOfferForced[k];
  if (!c || !c.ran) never(`check 24 was never forced for "${k}": no AFTER render ran it`);
  else if (c.caught !== c.ran) never(`check 24 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 24 (the web's offer: on the web to /pricing, never in a shell), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 40 (pricing.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of PRICING_KINDS) {
  const c = pricingForced[k];
  if (!c || !c.ran) never(`check 40 was never forced for "${k}": no AFTER pricing render ran it`);
  else if (c.caught !== c.ran) never(`check 40 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 40 (/pricing: one structure, the code's figures, the approved error), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 36 (mistakes.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of MISTAKES_KINDS) {
  const c = mistakesForced[k];
  if (!c || !c.ran) never(`check 36 was never forced for "${k}": no AFTER home or review render ran it`);
  else if (c.caught !== c.ran) never(`check 36 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 36 ("Today's review": the card, the two-up row, the review screen), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 77 (practice.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of PRACTICE_KINDS) {
  const c = practiceForced[k];
  if (!c || !c.ran) never(`check 77 was never forced for "${k}": no AFTER practice render ran it`);
  else if (c.caught !== c.ran) never(`check 77 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 77 (the practice test: no plan, no early key, only ids on the device), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 37 (subjectsettings.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of SS_KINDS) {
  const c = ssForced[k];
  if (!c || !c.ran) never(`check 37 was never forced for "${k}": no AFTER subject settings render ran it`);
  else if (c.caught !== c.ran) never(`check 37 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 37 (subject settings: the sheet, the chosen icons, the blank name), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
// Check 32 (tap.mjs): every AFTER skeleton render ran both forced cases, and each was flagged.
if (!skelForced.ran) never('check 32 was never forced: no AFTER skeleton render ran its forced cases');
else if (skelForced.caught !== skelForced.ran) never(`check 32 is blind: its forced cases were flagged on ${skelForced.caught} of ${skelForced.ran} AFTER skeleton render(s)`);
else console.log(`check 32 (the loading screens: no text, no spinner, the chrome unmoved, the first card where the real one is): forced cases flagged on ${skelForced.caught} of ${skelForced.ran} AFTER render(s)`);
// Check 33 (tap.mjs): the planted double counted two on every AFTER render pressed.
if (!tapSeen.ran) never('check 33 never ran: no AFTER render pressed the study or Ask controls');
else if (tapSeen.planted !== tapSeen.ran) never(`check 33 is blind: the planted double counted two on ${tapSeen.planted} of ${tapSeen.ran} AFTER render(s)`);
else console.log(`check 33 (one press, one request): every control sent once on ${tapSeen.single} of ${tapSeen.ran} AFTER render(s); the planted double counted two on all`);
// Check 38 (sheetportal.mjs): both forced cases ran and were caught on every AFTER case.
for (const k of SP_KINDS) {
  const c = sheetPortal ? sheetPortal.forced[k] : null;
  if (!c || !c.ran) never(`check 38 was never forced for "${k}": no AFTER case of the sheet opened from the page ran it`);
  else if (c.caught !== c.ran) never(`check 38 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
  else console.log(`check 38 (the subject settings sheet opened from the page, motion on), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
}
if (sheetPortal) {
  const of = (side) => sheetPortal.rows.filter((r) => r.side === side);
  console.log(`check 38: AFTER ${of('after').filter((r) => !r.findings.length).length} of ${of('after').length} case(s) without a finding; BEFORE (the witness, not judged) ${of('before').filter((r) => r.findings.length).length} of ${of('before').length} case(s) with a finding`);
}
// Check 39 (subjectdelete.mjs): every forced kind ran and was caught on every AFTER case it ran on.
for (const k of SD_KINDS) {
  const c = subjectDelete ? subjectDelete.forced[k] : null;
  if (!c || !c.ran) never(`check 39 was never forced for "${k}": no AFTER case of the subject delete flow ran it`);
  else if (c.caught !== c.ran) never(`check 39 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
  else console.log(`check 39 (the subject delete button and its confirm view), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
}
if (subjectDelete) {
  for (const k of SD_WITNESSES) {
    const w = subjectDelete.forced[k];
    console.log(`check 39, forced case "${k}" (run where not required, reported only): flagged on ${w.caught} of ${w.ran} AFTER case(s)`);
  }
}
if (subjectDelete) {
  const of = (side) => subjectDelete.rows.filter((r) => r.side === side);
  console.log(`check 39: AFTER ${of('after').filter((r) => !r.findings.length).length} of ${of('after').length} case(s) without a finding; BEFORE (the witness, not judged) ${of('before').filter((r) => r.findings.length).length} of ${of('before').length} case(s) with a finding`);
}
// Check 48 (consentscrim.mjs): both forced cases ran and were caught on every AFTER case they ran on.
for (const k of CS_KINDS) {
  const c = consentScrim ? consentScrim.forced[k] : null;
  if (!c || !c.ran) never(`check 48 was never forced for "${k}": no AFTER case of the AI permission sheet ran it`);
  else if (c.caught !== c.ran) never(`check 48 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
  else console.log(`check 48 (the AI permission sheet: its buttons only, Escape, the signed-out state), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
}
if (consentScrim) {
  const of = (side) => consentScrim.rows.filter((r) => r.side === side);
  console.log(`check 48: AFTER ${of('after').filter((r) => !r.findings.length).length} of ${of('after').length} case(s) without a finding; BEFORE (the witness, not judged) ${of('before').filter((r) => r.findings.length).length} of ${of('before').length} case(s) with a finding`);
}
// Check 52 (authinset.mjs): every forced kind ran and was caught on every AFTER case it ran on.
for (const k of AI_KINDS) {
  const c = authInset ? authInset.forced[k] : null;
  if (!c || !c.ran) never(`check 52 was never forced for "${k}": no AFTER case of the sign-in pages ran it`);
  else if (c.caught !== c.ran) never(`check 52 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
  else console.log(`check 52 (the sign-in pages under the top inset in the iOS app), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
}
if (authInset) {
  const of = (side) => authInset.rows.filter((r) => r.side === side);
  console.log(`check 52: AFTER ${of('after').filter((r) => !r.findings.length).length} of ${of('after').length} case(s) without a finding; BEFORE (the witness, not judged) ${of('before').filter((r) => r.findings.length).length} of ${of('before').length} case(s) with a finding`);
}
// Check 53 (camerafirst.mjs): every forced kind ran and was caught on every AFTER case it ran on.
for (const k of CF_KINDS) {
  const c = cameraFirst ? cameraFirst.forced[k] : null;
  if (!c || !c.ran) never(`check 53 was never forced for "${k}": no AFTER home ran it`);
  else if (c.caught !== c.ran) never(`check 53 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
  else console.log(`check 53 (camera first on the iOS app's empty home), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
}
if (cameraFirst) console.log(`check 53: AFTER ${cameraFirst.rows.filter((r) => !r.findings.length).length} of ${cameraFirst.rows.length} case(s) without a finding`);
// Checks 54 to 69 (landing2.mjs): every forced kind ran and was caught on every AFTER case it ran on.
for (const k of L2_KINDS) {
  const c = landingTwo ? landingTwo.forced[k] : null;
  if (!c || !c.ran) never(`checks 54 to 69 were never forced for "${k}": no AFTER home page ran it`);
  else if (c.caught !== c.ran) never(`checks 54 to 69 are blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
  else console.log(`checks 54 to 69 (the home page), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
}
if (landingTwo) console.log(`checks 54 to 69: AFTER ${landingTwo.rows.filter((r) => !r.findings.length).length} of ${landingTwo.rows.length} case(s) without a finding`);
// Checks 62 and 63 (accountpage.mjs): every forced kind ran and was caught on every AFTER case it ran on.
for (const k of AP_KINDS) {
  const c = accountPage ? accountPage.forced[k] : null;
  if (!c || !c.ran) never(`checks 62 and 63 were never forced for "${k}": no AFTER account page ran it`);
  else if (c.caught !== c.ran) never(`checks 62 and 63 are blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
  else console.log(`checks 62 and 63 (the account page), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
}
if (accountPage) console.log(`checks 62 and 63: AFTER ${accountPage.rows.filter((r) => !r.findings.length).length} of ${accountPage.rows.length} case(s) without a finding`);
// Checks 70 to 73 (moments.mjs): every forced kind ran and was caught on every AFTER case it ran on.
for (const k of PM_KINDS) {
  const c = proMoments ? proMoments.forced[k] : null;
  if (!c || !c.ran) never(`checks 70 to 73 were never forced for "${k}": no AFTER moment ran it`);
  else if (c.caught !== c.ran) never(`checks 70 to 73 are blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
  else console.log(`checks 70 to 73 (the moments on the way to Pro), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER case(s)`);
}
if (proMoments) console.log(`checks 70 to 73: AFTER ${proMoments.rows.filter((r) => !r.findings.length).length} of ${proMoments.rows.length} case(s) without a finding`);
// Check 49 (homeshift.mjs): the forced 103 px push ran and was caught on every AFTER render of the shift screens.
if (!shiftForced.ran) never('check 49 was never forced: no AFTER home render planted a push into the allowance card');
else if (shiftForced.caught !== shiftForced.ran) never(`check 49 is blind: the planted ${SHIFT49_PX} px push was flagged on ${shiftForced.caught} of ${shiftForced.ran} AFTER render(s)`);
else if (!shiftForced.lateRan) never('check 49 was never forced with the old timing: no AFTER live home with the plugin was reloaded with the row held back until hydration');
else if (shiftForced.lateCaught !== shiftForced.lateRan) never(`check 49 is blind to the old timing: the row shown after hydration was flagged on ${shiftForced.lateCaught} of ${shiftForced.lateRan} AFTER render(s)`);
else console.log(`check 49 (the home's Pro row moves nothing: in the first frame where the store plugin answers, never drawn where none does), forced ${SHIFT49_PX} px push: caught on ${shiftForced.caught} of ${shiftForced.ran} AFTER render(s); the old timing (row after hydration): caught on ${shiftForced.lateCaught} of ${shiftForced.lateRan}`);
// Check 50 (homeshift.mjs): every forced kind ran and was caught on every AFTER render it ran on.
for (const k of OFFER50_KINDS) {
  const c = offerForced[k];
  if (!c || !c.ran) never(`check 50 was never forced for "${k}": no AFTER sample-limit render ran it`);
  else if (c.caught !== c.ran) never(`check 50 is blind for "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
  else console.log(`check 50 (the sample file's subject refusal with the Pro offer where #395 shows it), forced case "${k}": caught on ${c.caught} of ${c.ran} AFTER render(s)`);
}
if (!sameSeen.compared) never('check 22 compared no screen');
else console.log(`check 22 (shell 1, the web, and shell 2 without the plugin unchanged): ${sameSeen.same} of ${sameSeen.compared} screen(s) the same picture before and after; ${sameSeen.stray.length} of them by the stray bound (at most ${STRAY.max} pixel(s) over 3/255, none over ${STRAY.worst}/255): ${sameSeen.stray.join(', ') || 'none'}`);
writeFileSync(join(out, 'report.json'), JSON.stringify({ fonts: { family: FAMILY, package: '@fontsource/rubik@5.2.5', weights: WEIGHTS, files: fontHashes }, results, sheetPortal: sheetPortal ? sheetPortal.rows : null, subjectDelete: subjectDelete ? subjectDelete.rows : null, consentScrim: consentScrim ? consentScrim.rows : null, authInset: authInset ? authInset.rows : null, cameraFirst: cameraFirst ? cameraFirst.rows : null, landingTwo: landingTwo ? landingTwo.rows : null, accountPage: accountPage ? accountPage.rows : null, proMoments: proMoments ? proMoments.rows : null }, null, 2) + '\n');
console.log(`\nfonts: one static set on every page (${[...fontSets][0]}), ${Object.keys(fontHashes).length} files hashed`);
console.log(`${failures} failure(s) on AFTER across ${JOBS.length} screens (${JOBS.length * 2} renders)`);
process.exit(failures ? 1 : 0);
