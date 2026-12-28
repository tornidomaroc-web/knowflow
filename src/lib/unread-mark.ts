/**
 * "[?]": WHAT THE PAGE READER WRITES WHERE IT COULD NOT READ (PAGE_READ_PROMPT,
 * src/lib/page-reader.ts), and what Ask, the summary and the quiz do with it.
 *
 * WHY "[?]" and not a word: it is already the mark the reader was told to use,
 * so pages stored before today carry it; it is the same in both languages, so
 * it is no string to translate; and it can be taken for neither a word of the
 * page nor a citation (src/lib/cited-sources.ts reads digits only).
 *
 * On an Arabic page the model also writes it with the Arabic question mark,
 * "[\u061F]": the one mark of the 40-page reading test was that one. Both forms,
 * with a space or a Markdown escape inside, count.
 *
 * A mark is not content. The three model inputs get one note that says so,
 * ONLY when the text sent holds a mark: every other request stays byte for byte
 * what it was, so nothing measured on the answer, summary and quiz prompts
 * moves. What is saved for good is also checked here, not left to the model,
 * when its source held a mark: a summary loses a sentence that carries one, a
 * quiz loses such a question, and when too little is left nothing is saved. An
 * answer in Ask is streamed and not final, so it has the note only.
 *
 * Pure: scripts/verify-unread-mark.mjs.
 */
export const UNREAD_MARK = '[?]';
const MARK = /\\?\[\s*[?\u061F]+\s*\\?\]/;
const MARKS = new RegExp(MARK.source, 'g');

export function hasUnread(text: string): boolean {
  return MARK.test(text);
}

const MEANS =
  'Note: [?] or [\u061F] in the text below marks a word, number or symbol that could not be read from a picture of the page. It is not part of the text.';

/** For Ask's user turn; empty when no passage holds a mark. */
export function unreadNoteForAnswer(text: string): string {
  return hasUnread(text)
    ? `${MEANS} It is not a citation. Never write the mark, never guess what it stands for, and if the answer depends on it, say that this part of the page could not be read clearly.\n\n`
    : '';
}

/** For the summary's user turn; empty when the document holds no mark. */
export function unreadNoteForSummary(text: string): string {
  return hasUnread(text) ? `\n\n${MEANS} Never write the mark and never guess what it stands for: leave out any fact that depends on it.` : '';
}

/** For the quiz's user turn; empty when the document holds no mark. */
export function unreadNoteForQuiz(text: string): string {
  return hasUnread(text) ? `\n\n${MEANS} Never write the mark and never guess what it stands for: do not ask about anything that depends on it.` : '';
}

const HOLD = '\uE000';
/** A sentence: up to . ! ? \u061F or an ellipsis and any closing quote or bracket, before a space or the line's end. */
const SENTENCE = /.*?[.!?\u061F\u2026]+["'\u201D\u2019\u00BB)\]]*(?=\s|$)\s*|.+$/g;
/** A piece that ends no sentence: a list number ("2." or "\u0662.") or a short title ("Dr."). It goes with what follows. */
const LEAD = /^\s*(?:[\d\u0660-\u0669]+|[A-Z][a-z]{0,2})\.\s*$/;

/** The text without the sentences that carry a mark. Text without a mark comes back as is. */
export function withoutUnreadSentences(text: string): string {
  if (!hasUnread(text)) return text;
  return text
    .replace(MARKS, HOLD)
    .split('\n')
    .map((line) => {
      if (!line.includes(HOLD)) return line;
      const sentences: string[] = [];
      let lead = '';
      for (const piece of line.match(SENTENCE) ?? []) {
        if (LEAD.test(piece)) lead += piece;
        else {
          sentences.push(lead + piece);
          lead = '';
        }
      }
      return (sentences.filter((s) => !s.includes(HOLD)).join('') + lead).trimEnd();
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** The summary to save, or '' when the marks took half of it or more: a summary is written once and kept, so a stump is not saved. */
export function summaryToSave(summary: string, source: string): string {
  if (!hasUnread(source)) return summary;
  const kept = withoutUnreadSentences(summary);
  return kept.length * 2 > summary.length ? kept : '';
}

/** The fewest questions a quiz may be left with: a quiz too is made once and kept. */
export const MIN_QUIZ_LEFT = 3;

/** The questions to save: those with no mark in the question or in any option, or null when the marks left too few. */
export function itemsToSave<T extends { question: string; options: string[] }>(items: T[], source: string): T[] | null {
  if (!hasUnread(source)) return items;
  const kept = items.filter((it) => !hasUnread(it.question) && !it.options.some(hasUnread));
  return kept.length === items.length || kept.length >= MIN_QUIZ_LEFT ? kept : null;
}
