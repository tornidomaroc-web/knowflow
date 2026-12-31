/**
 * The practice test from saved questions: its lengths, which first quizzes a
 * length needs, and which questions a test takes. Pure, shared by the screen,
 * the routes and the proof (scripts/verify-practice-test.mjs).
 */
import { isAnswerable, type MaterialTextFields } from '@/lib/material-text';

export const PRACTICE_LENGTHS = [5, 10, 15, 20] as const;
export const PRACTICE_MAX = 20;
/** What a file's first quiz is counted as before it is made (/api/quiz/generate asks for five). */
export const FIRST_QUIZ = 5;
/** /api/quiz/generate's own floor, in characters that are not white space. The proof holds the two equal. */
export const MIN_QUIZ_TEXT_CHARS = 200;

export interface PracticeFile {
  id: string;
  filename: string;
  /** Questions saved for this file; 0 = no quiz yet. */
  saved: number;
  /** Too little text for a quiz, and none saved: it cannot be chosen. */
  thin: boolean;
}

/** A question on its way to the screen: never the answer key (register #29). */
export interface PracticeItem {
  id: string;
  question: string;
  options: string[];
  lang: string;
  document_id: string;
  filename: string;
}

export function isThin(text: string | null | undefined): boolean {
  return (text ?? '').replace(/\s/g, '').length < MIN_QUIZ_TEXT_CHARS;
}

/**
 * The card on the subject page: at least one file a test can come from. Text
 * the page does not hold (undefined) is unknown, not thin.
 */
export function offersPractice(docs: (MaterialTextFields & { id: string; markdown_content?: string | null })[], quizzed: Set<string>): boolean {
  return docs.some((d) => d.status === 'ready' && (quizzed.has(d.id) || (isAnswerable(d) && (d.markdown_content === undefined || !isThin(d.markdown_content)))));
}

const holds = (f: PracticeFile) => f.saved || FIRST_QUIZ;

/** The lengths the chosen files can fill. One or none: there is nothing to choose. */
export function lengthsFor(chosen: PracticeFile[]): number[] {
  const all = chosen.reduce((n, f) => n + holds(f), 0);
  return PRACTICE_LENGTHS.filter((n) => n <= all);
}

/** The files whose first quiz must be made for a test of `count`: only as many as it needs. */
export function firstQuizzes(chosen: PracticeFile[], count: number): PracticeFile[] {
  let have = chosen.reduce((n, f) => n + f.saved, 0);
  const make: PracticeFile[] = [];
  for (const f of chosen) {
    if (have >= count) break;
    if (f.saved) continue;
    make.push(f);
    have += FIRST_QUIZ;
  }
  return make;
}

/** Up to `count` questions, one file after the other in turn, so that no chosen file is left out while another gives two. */
export function takeInTurn<T>(files: T[][], count: number): T[] {
  const out: T[] = [];
  for (let i = 0; out.length < count && files.some((f) => i < f.length); i += 1) {
    for (const f of files) if (i < f.length && out.length < count) out.push(f[i]);
  }
  return out;
}

export interface SavedQuiz<I> {
  document_id: string;
  lang: string;
  quiz_items: I[];
}

/**
 * The one quiz of a file a test uses: the app's language, else the other one,
 * which costs nothing and beats making a second. A quiz with no questions (its
 * insert was cut short) is no quiz.
 */
export function quizOf<I>(quizzes: SavedQuiz<I>[], documentId: string, lang: string): SavedQuiz<I> | null {
  const own = quizzes.filter((q) => q.document_id === documentId && q.quiz_items.length > 0);
  return own.find((q) => q.lang === lang) ?? own[0] ?? null;
}
