/**
 * THE ORDER OF THE OPTIONS IS OURS, NOT THE MODEL'S. The model writes the right
 * option first or second in most questions: over the 60 questions of the quizzes
 * students get today (test of 2026-12-30) it stood at A 14 times, B 37, C 9 and
 * D 0, so a student who always taps B scored 62% without reading.
 *
 * mixQuizOptions runs ONCE, on the server, just before a new quiz is saved
 * (/api/quiz/generate, step 12). The saved row is the only order there is: the
 * quiz, a retake, the grading and the mistakes review all read it, so nothing
 * else has to know the options were mixed. A quiz saved before this keeps its
 * order: its questions may be on a screen, and an answer is sent as an index.
 *
 * Fisher-Yates with node:crypto's randomInt (no modulo bias): every order of the
 * options is equally likely, so the right one is equally likely in every place.
 * Options move by PLACE, never by their text, so two equal options cannot
 * confuse the answer, and no text is touched.
 *
 * The one save site must use this: scripts/verify-quiz-shuffle.mjs (CI, job tsc).
 */
import { randomInt } from 'node:crypto';

export function mixQuizOptions<T extends { options: string[]; correct_index: number }>(items: T[]): T[] {
  return items.map((item) => {
    const order = item.options.map((_, place) => place);
    for (let i = order.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    return { ...item, options: order.map((place) => item.options[place]), correct_index: order.indexOf(item.correct_index) };
  });
}
