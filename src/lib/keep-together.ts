/**
 * PHRASES THAT NEVER SPLIT ACROSS TWO LINES (the owner's review of #305,
 * 2026-11-05): the AI permission sheet broke "الذكاء / الاصطناعي" and
 * "أيّ / منهما". At render time the space inside each phrase becomes a
 * no-break space (U+00A0); the dictionary's approved words are not changed.
 * A phrase that sits inside a longer word ("بالذكاء الاصطناعي") is matched
 * there too, since the space is the same space.
 *
 * "صوّر الصفحات" joined the list in the owner's review of #336 at 60e9ce6
 * (2026-11-18): the camera's none-read message broke "صوّر / الصفحات".
 *
 * "من App Store" joined in the owner's review of #338 at 69f160f (2026-11-18):
 * at 390 pt the Arabic delete note (dashboard.iap.deleteNote) ended a line on
 * "من" and began the next with "App Store". The no-break space sits between
 * "من" and the left-to-right isolate LatinText draws "App Store" in. The
 * shorter set the owner approved the same day (docs/copy/ARABIC_STRINGS_app_v12.md)
 * no longer says "من App Store"; the entry stays as a guard for the next
 * string that does, and scripts/verify-iap-app.mjs proves it on a planted note.
 *
 * scripts/design-c/pr4.mjs reads this list (KEEP_TOGETHER) and fails a render
 * on which any of these phrases spans two lines.
 */
export const KEEP_TOGETHER = ['الذكاء الاصطناعي', 'أيّ منهما', 'أيٌّ منهما', 'a ready question', 'سؤال جاهز', 'صوّر الصفحات', 'من App Store'] as const;

const PATTERN = new RegExp(KEEP_TOGETHER.map((p) => p.split(' ').join('[ \\u00A0]+')).join('|'), 'g');

export function keepTogether(text: string): string {
  return text.replace(PATTERN, (m) => m.replace(/ +/g, ' '));
}

/**
 * PHRASES KEPT ON ONE LINE IN THE PAYWALL ONLY (the owner's render review of
 * #338's merge, design-c 44420154517, 2026-11-19): at 360 pt the Arabic 3.1.2
 * disclosure ended a line on "بـ24" and began the next with "ساعة"; at 390 the
 * Arabic other-account message broke "سجّل / الدخول"; the English disclosure
 * broke "Apple / Account" twice and the unavailable message "Try / again".
 *
 * A list of its own, NOT KEEP_TOGETHER: design-c's phrase check (pr4.mjs)
 * holds EVERY screen to KEEP_TOGETHER, and "Try again" and "سجّل الدخول" stand
 * outside the paywall too (the limit refusals, the auth pages), where this
 * change must not reach. keepTogetherPaywall() is called by
 * src/components/iap/Paywall.tsx alone (the paywall is shell 2 only), so the
 * web and build 8 stay the same picture (design-c check 22). The method is
 * KEEP_TOGETHER's: the space inside a phrase becomes a no-break space; no
 * string is changed.
 *
 * scripts/design-c/iap.mjs (check 26) reads this list: a paywall render on
 * which one of these phrases spans two lines fails, and on every AFTER
 * paywall render each phrase present is forced onto two lines and must be
 * flagged.
 */
export const KEEP_TOGETHER_PAYWALL = ['بـ24 ساعة', 'سجّل الدخول', 'Apple Account', 'Try again'] as const;

const PAYWALL_PATTERN = new RegExp(KEEP_TOGETHER_PAYWALL.map((p) => p.split(' ').join('[ \\u00A0]+')).join('|'), 'g');

/** keepTogether(), plus the paywall's own phrases. */
export function keepTogetherPaywall(text: string): string {
  return keepTogether(text).replace(PAYWALL_PATTERN, (m) => m.replace(/ +/g, ' '));
}

/**
 * PHRASES KEPT ON ONE LINE IN THE VOICE LINE ONLY (the owner's review of PR
 * #340 at 3b2fe21, 2026-11-19): at 390 pt the Arabic failed message
 * (dashboard.agent.voice.failed) ended a line on its "or" and began the next
 * with "type your question". Keeping that tail alone moved the break to
 * "try" / "again" (the owner's review at 62c9f7a), so the list is now, per
 * language, the failed message's whole second sentence without its full stop,
 * then its "try again" head; the head also guards the denied and noSpeech
 * messages. Each long phrase comes before the short one it contains, so the
 * alternation takes the long one where both fit. The Arabic phrases are cut
 * from the approved file (docs/copy/ARABIC_STRINGS_app_v13.md) by script.
 *
 * Last, "try again" in lower case (item 4j, before build 9): the English
 * denied message ends "..., then try again.", which the capital "Try again"
 * does not match (the match is case-sensitive, like every list here). A line
 * of it ended on "try" at 29 of 151 widths in the local 120-420 px sweep
 * (346-362 among them). An entry of its own, not a case-insensitive match, so
 * the list stays the exact text check 29 plants and reads, and the denied
 * message's "try again" is held whole the same way.
 *
 * A list of its own, like KEEP_TOGETHER_PAYWALL: keepTogetherVoice() is called
 * by src/components/agent/VoiceButton.tsx alone, and the voice line is drawn
 * only at shell 2 with the KnowFlowSpeech plugin, so the web and build 8 stay
 * the same picture (design-c check 22). The method is KEEP_TOGETHER's: the
 * spaces inside a phrase become no-break spaces; no string is changed.
 *
 * scripts/design-c/voice.mjs (check 29) reads this list: a voice message line
 * that ends with a phrase's first word ("try"), or with the word that follows
 * a shorter kept phrase inside a longer one ("or"), or a phrase split across
 * two lines, fails; on every AFTER render each phrase present is forced onto two lines
 * and must be flagged. scripts/verify-voice-input.mjs holds the list to the
 * approved file.
 */
export const KEEP_TOGETHER_VOICE = ['حاول مجددًا أو اكتب سؤالك', 'حاول مجددًا', 'Try again, or type your question', 'Try again', 'try again'] as const;

const VOICE_PATTERN = new RegExp(KEEP_TOGETHER_VOICE.map((p) => p.split(' ').join('[ \\u00A0]+')).join('|'), 'g');

/** keepTogether(), plus the voice line's own phrases. */
export function keepTogetherVoice(text: string): string {
  return keepTogether(text).replace(VOICE_PATTERN, (m) => m.replace(/ +/g, '\u00A0'));
}

/**
 * NAMES KEPT ON ONE LINE WITHOUT CHANGING A CHARACTER (the owner's review of
 * PR #322 at d9647f5, 2026-11-12): the en declined sentence broke "Voyage" /
 * "AI.". In a right-to-left sentence LatinText already draws "Voyage AI" as
 * a short left-to-right isolate on one line (#316); in a left-to-right one
 * there is no Latin run to cut (the whole sentence is Latin), so these names
 * are drawn as their own nowrap piece by LatinText. Not a no-break space:
 * ios-signed-in.yml reads "Voyage AI" with a plain space in the consent sheet.
 * scripts/design-c/sample.mjs (check 18) reads the list.
 */
export const KEEP_WHOLE = ['Voyage AI'] as const;

export type Kept = string | { keep: string };

/** `text` cut into plain pieces and the KEEP_WHOLE names it holds; joined, it is `text`. */
export function splitKeepWhole(text: string): Kept[] {
  const out: Kept[] = [];
  // The names hold no regex character (letters and a space).
  const re = new RegExp(KEEP_WHOLE.join('|'), 'g');
  let at = 0;
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    if (start > at) out.push(text.slice(at, start));
    out.push({ keep: m[0] });
    at = start + m[0].length;
  }
  if (at < text.length || !out.length) out.push(text.slice(at));
  return out;
}

/**
 * PHRASES KEPT ON ONE LINE IN THE DELETE CARD'S APPLE LINES ONLY (Sign in with
 * Apple, item 4f, PR 1): the names of Apple's own places in the iPhone
 * Settings path (appleNotRevoked) and Apple's account name, so a student
 * following the path reads each place whole. Longer phrases come before the
 * shorter ones they contain. A list of its own, like KEEP_TOGETHER_VOICE:
 * keepTogetherApple() is called by the delete card's Apple lines alone, which
 * only an account with an Apple identity sees, so every other screen stays the
 * same picture (design-c check 22). scripts/design-c/apple.mjs (check 30)
 * reads this list: an Apple line on which one of these phrases spans two
 * lines fails, and each phrase present is forced onto two lines on every AFTER
 * render and must be flagged.
 */
export const KEEP_TOGETHER_APPLE = ['تسجيل الدخول باستخدام Apple', 'تسجيل الدخول والأمان', 'حساب Apple', 'وصول KnowFlow', 'بريدك الإلكتروني', 'Sign in with Apple', 'Sign-In & Security', 'Apple Account', 'email address'] as const;

const APPLE_PATTERN = new RegExp(KEEP_TOGETHER_APPLE.map((p) => p.split(' ').join('[ \u00A0]+')).join('|'), 'g');

/**
 * WORDS THAT MAY NOT END AN APPLE LINE: "then" and "or" and their Arabic twins
 * (U+062B U+0645, U+0623 U+0648). Each is glued to the word after it with a
 * no-break space, so a line never ends on "then" with its step on the next
 * line (the owner's render review of #341: appleNotRevoked ended a line on
 * the Arabic "then"). Check 30 reads the same four words.
 */
export const APPLE_NO_LINE_END = ['\u062B\u0645', 'then', '\u0623\u0648', 'or'] as const;

const APPLE_GLUE = new RegExp(`(^|[\\s\\u00A0])(${APPLE_NO_LINE_END.join('|')}) +`, 'gi');

/** keepTogether(), plus the Apple lines' own phrases, and no line ending on "then" or "or". */
export function keepTogetherApple(text: string): string {
  // The hyphen of Sign-In becomes a non-breaking one (U+2011): a line may break after an ordinary hyphen.
  return keepTogether(text)
    .replace(APPLE_PATTERN, (m) => m.replace(/ +/g, '\u00A0').replace(/-/g, '\u2011'))
    .replace(APPLE_GLUE, (_m, before: string, word: string) => `${before}${word}\u00A0`);
}

/**
 * PHRASES KEPT ON ONE LINE IN THE SUBJECT DELETE BUTTONS ONLY (big item 6b,
 * PR 2): the subject settings sheet's "Delete subject" button and its confirm
 * view's "Delete permanently" and "Keep subject". In Arabic each is two words
 * (dashboard.subjectSettings.deleteConfirm, deleteKeep, deleteOpen, approved 2026-12-05 in
 * docs/copy/ARABIC_STRINGS_app_v18.md); a button label broken over two lines
 * reads as two labels. The English needs none (each button is full width).
 * The entries are those three values, read from ar.ts by script and written
 * as code points (no Arabic was typed); scripts/verify-subject-delete-ui.mjs
 * holds them equal to ar.ts.
 *
 * A list of its own, like KEEP_TOGETHER_PAYWALL: keepTogetherSubjectDelete()
 * is called by src/components/materials/SubjectSettings.tsx alone, on those
 * three labels. scripts/design-c/subjectdelete.mjs (check 39) reads this
 * list: a delete button whose label spans two lines fails, and each phrase is
 * forced apart on every Arabic AFTER case and must be flagged.
 *
 * The warning's page name (the owner's iPhone, 393 pt, after #370 merged at
 * 9298eb8, 2026-12-06): the Arabic warning (deleteWarning) ended its second
 * line on the word for "page" and began the next with the Ask page's name, so
 * "Ask page" read as two things. The fourth entry is the last two words
 * before the warning's first sentence stop, read from ar.ts by script and
 * written as code points; the fifth is its English twin. The warning goes
 * through keepSubjectDeleteWarning() (below), which applies this list AND
 * keepLastSentence(), so both rules hold at once. The whole list is applied
 * to the warning, so the warning's opening words, which hold the
 * "Delete subject" phrase inside a longer word, are glued as well (harmless:
 * two short words at a line start).
 */
export const KEEP_TOGETHER_SUBJECT_DELETE = ['\u0627\u062D\u0630\u0641 \u0646\u0647\u0627\u0626\u064A\u064B\u0627', '\u0623\u0628\u0642\u0650 \u0627\u0644\u0645\u0627\u062F\u0629', '\u062D\u0630\u0641 \u0627\u0644\u0645\u0627\u062F\u0629', '\u0635\u0641\u062D\u0629 \u0627\u0633\u0623\u0644', 'Ask conversations'] as const;

const SUBJECT_DELETE_PATTERN = new RegExp(KEEP_TOGETHER_SUBJECT_DELETE.map((p) => p.split(' ').join('[ \u00A0]+')).join('|'), 'g');

/** keepTogether(), plus the subject delete buttons' own phrases. */
export function keepTogetherSubjectDelete(text: string): string {
  return keepTogether(text).replace(SUBJECT_DELETE_PATTERN, (m) => m.replace(/ +/g, '\u00A0'));
}

/**
 * THE LAST WORDS OF A PARAGRAPH KEPT ON ITS LAST LINE (the owner's review of
 * PR #370 at 90b268a, 2026-12-05): the Arabic subject delete warning
 * (dashboard.subjectSettings.deleteWarning) ended with its last two words
 * alone on the last line at 360 and 390 pt, light and dark. The spaces
 * between the last `n` words become no-break spaces at render time, so the
 * last line always holds at least `n` words; the approved string is not
 * changed. Arabic and English alike (the space is the same space).
 *
 * Called by src/components/materials/SubjectSettings.tsx on the delete
 * warning alone. scripts/design-c/subjectdelete.mjs (check 39) reads the
 * warning's last line on every case (at least three words) and, with the glue
 * removed, must flag the Arabic app-shell cases the owner saw;
 * scripts/verify-subject-delete-ui.mjs proves the helper in node.
 */
export const LAST_LINE_WORDS = 3;

export function keepLastWords(text: string, n: number = LAST_LINE_WORDS): string {
  const parts = text.split(/( +)/);
  // parts alternates word, space, word...; glue the last n-1 space runs.
  let glued = 0;
  for (let i = parts.length - 2; i > 0 && glued < n - 1; i -= 2) {
    if (/^ +$/.test(parts[i])) {
      parts[i] = '\u00A0';
      glued++;
    }
  }
  return parts.join('');
}

/**
 * THE LAST SENTENCE OF A PARAGRAPH KEPT WHOLE ON ONE LINE (the owner's review
 * of PR #370 at e518694, 2026-12-06): gluing only the last three words of the
 * Arabic delete warning pulled one more word onto the last line and left the
 * last sentence's first word (its negation) alone at the end of the line
 * above. Now every space inside the last sentence becomes a no-break space at
 * render time; the approved string is not changed.
 *
 * The last sentence is found by script, not by a count: the text after the
 * last sentence stop (. ! ? or the Arabic question mark U+061F) that is
 * followed by a space, i.e. the last stop before the final one. With no such
 * stop, keepLastWords() (the last three words). scripts/design-c/subjectdelete.mjs
 * (check 39) holds the same rule: no line may end inside that sentence.
 *
 * Two limits (objections 9 and 10 on #370, taken 2026-12-06):
 *  - a last sentence of more than LAST_SENTENCE_MAX_WORDS words is not glued
 *    whole (one unbreakable run that long could not fit a 360 pt line and
 *    would overflow); it falls back to keepLastWords() (the last three words);
 *  - a stop followed by closing quotes or brackets (SENTENCE_CLOSERS: " ' and
 *    the curly and Arabic quotes, ) ] }) and then a space is a sentence stop
 *    too, so `... "done." Next` starts its last sentence at "Next".
 */
export const SENTENCE_STOP = /[.!?\u061F]/;
export const SENTENCE_CLOSERS = /["'\u2019\u201D\u00BB\u00AB)\]}]/;
export const LAST_SENTENCE_MAX_WORDS = 6;

/** Where the last sentence starts (after its leading space), or -1 if the text has one sentence. */
export function lastSentenceStart(text: string): number {
  for (let i = text.length - 2; i >= 0; i--) {
    if (!SENTENCE_STOP.test(text[i])) continue;
    let j = i + 1;
    while (j < text.length && SENTENCE_CLOSERS.test(text[j])) j++;
    if (j >= text.length || !/\s/.test(text[j])) continue;
    while (j < text.length && /\s/.test(text[j])) j++;
    return j < text.length ? j : -1;
  }
  return -1;
}

export function keepLastSentence(text: string): string {
  const at = lastSentenceStart(text);
  if (at < 0) return keepLastWords(text);
  const tail = text.slice(at);
  if (tail.split(/[ \u00A0]+/).filter(Boolean).length > LAST_SENTENCE_MAX_WORDS) return keepLastWords(text);
  return text.slice(0, at) + tail.replace(/ +/g, '\u00A0');
}

/**
 * NO LINE ENDS ON A LONE PARTICLE (the owner's iPhone report on 9298eb8,
 * 2026-12-06, check 39's second new rule): a word of one or two letters is
 * glued to the word after it with a no-break space, so it can never end a
 * line. Letters are counted without marks (harakat, shadda). A word that
 * ends in punctuation (a comma, a stop) is not a lone particle: it closes a
 * clause, and a line may end there (the Arabic kept line's pronoun before
 * its Arabic comma, the English "is."). Used on the subject delete warning
 * and kept line only; the approved strings are not changed.
 */
export const SHORT_WORD_LETTERS = 2;

export function isLoneParticle(word: string): boolean {
  if (/\p{P}$/u.test(word)) return false;
  const letters = (word.match(/\p{L}/gu) || []).length;
  return letters >= 1 && letters <= SHORT_WORD_LETTERS;
}

/*
 * No lookbehind in this file (PR #371, fix 3): WKWebView and Safari parse a
 * lookbehind only from iOS 16.4, the app runs from iOS 15.0, and a regex
 * literal the engine cannot parse is a SyntaxError for the whole chunk, which
 * holds the dashboard layout (AiConsentProvider imports this file).
 * scripts/verify-subject-delete-ui.mjs section 9 fails on one.
 *
 * The match needs no "start of word" guard: \S+ is greedy and every run of
 * non-space characters starts at the text's start or after a space, so the
 * first place the scan can match is always a whole word; a run not followed
 * by plain spaces and a word fails from every start inside it alike; and a
 * match ends on the spaces before the next word, so the scan resumes on a
 * word's first character. Section 9 holds this output equal to the earlier
 * lookbehind form on fixed and generated texts.
 */
const SHORT_WORD_GAP = /(\S+) +(?=\S)/gu;

export function glueShortWords(text: string): string {
  return text.replace(SHORT_WORD_GAP, (m, word: string) => (isLoneParticle(word) ? `${word}\u00A0` : m));
}

/** The subject delete warning: its kept phrases, its whole last sentence, no line ending on a particle. */
export function keepSubjectDeleteWarning(text: string): string {
  return glueShortWords(keepLastSentence(keepTogetherSubjectDelete(text)));
}

/** The subject delete kept line: no line ending on a particle. */
export function keepSubjectDeleteKept(text: string): string {
  return glueShortWords(text);
}

/**
 * PHRASES KEPT ON ONE LINE ON /pricing ONLY (big item 8, design-c run
 * 48838521765 at 875273b, 2026-12-11): at 1280 the Arabic note of the draft
 * ended a line inside a two-word phrase. A list of its own, as the
 * paywall's: these phrases may stand elsewhere, where this change must not
 * reach. keepTogetherPricing() is called by src/components/plans/PricingView.tsx
 * (the note) and ProCheckout.tsx (the checkout error) alone. The method is
 * KEEP_TOGETHER's: the space inside a phrase becomes a no-break space; no
 * string is changed.
 *
 * The owner's approval of 2026-12-11 (docs/copy/ARABIC_STRINGS_public_v5.md)
 * dropped the note's "ceiling" sentence, so its two-word phrase left the list;
 * "any 30 days" stays. The checkout error keeps "if it is repeated" with its
 * "that" (U+0648 U+0625 U+0646 U+0020 U+062A U+0643 U+0631 U+0631 U+0020
 * U+0630 U+0644 U+0643, cut from the approved code points) and its English
 * twin "If it keeps happening" on one line. The new entries are written as
 * code points; scripts/design-c/pricing.mjs decodes them.
 *
 * scripts/design-c/pricing.mjs (check 40) reads this list: a pricing render
 * on which one of these phrases spans two lines in the note or the error
 * fails, and on every AFTER pricing render the note (and the error, on the
 * error preview) is narrowed until each phrase present would split, and that
 * must be flagged.
 */
export const KEEP_TOGETHER_PRICING = ['\u0623\u064A 30 \u064A\u0648\u0645\u064B\u0627', 'any 30 days', '\u0648\u0625\u0646 \u062A\u0643\u0631\u0631 \u0630\u0644\u0643', 'If it keeps happening'] as const;

const PRICING_PATTERN = new RegExp(KEEP_TOGETHER_PRICING.map((p) => p.split(' ').join('[ \\u00A0]+')).join('|'), 'g');

/** keepTogether(), plus the pricing page's own phrases. */
export function keepTogetherPricing(text: string): string {
  return keepTogether(text).replace(PRICING_PATTERN, (m) => m.replace(/ +/g, '\u00A0'));
}

/**
 * The pricing note (the owner's approval of 2026-12-11): its kept phrases,
 * and no line ending on a lone particle (glueShortWords: the Arabic "or" and
 * "with", U+0623 U+0648 and U+0645 U+0639, and every other word of one or two
 * letters, in both languages), plus PRICING_NO_LINE_END: the English "with",
 * four letters, which the letter count does not reach. Check 40 reads
 * SHORT_WORD_LETTERS and PRICING_NO_LINE_END and holds every such word on one
 * line with the word after it.
 */
export const PRICING_NO_LINE_END = ['with'] as const;

const PRICING_GLUE = new RegExp(`(^|[\\s\\u00A0])(${PRICING_NO_LINE_END.join('|')}) +(?=\\S)`, 'g');

export function keepPricingNote(text: string): string {
  return glueShortWords(keepTogetherPricing(text)).replace(PRICING_GLUE, (_m, before: string, word: string) => `${before}${word}\u00A0`);
}
