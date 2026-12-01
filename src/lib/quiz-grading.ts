/**
 * The one definition of an ATTEMPTED quiz answer, shared by every route that
 * grades: /api/quiz/submit today, the mistakes review submit (G3 PR 2) next.
 *
 * ATTEMPTED means the student picked a REAL option on this item: a non-negative
 * integer that indexes inside this item's own `options`.
 *
 * THE SINGLE DEFINITION. Three decisions hinge on it, and they must never drift
 * apart:
 *   1. the answer-key reveal (register #29) — an attempt earns `correct_index`;
 *   2. the P5.2 `quiz_submitted` study event — a submission with zero attempts is
 *      not studying and emits nothing;
 *   3. G3 — only an attempted wrong answer enters `quiz_mistakes`; a skipped item
 *      was never engaged and its key was never revealed.
 * `{"answers": []}` once revealed the whole key for zero attempts; an all-`99`
 * body did the same while selecting nothing, because a non-negative integer is
 * not necessarily an option, so "not null" is not a sufficient test. Without the
 * in-range bound, one empty POST per day would sustain a streak forever.
 *
 * Its own module so that no grading route can quietly grow a second, weaker copy
 * of this rule (scripts/verify-mistakes-schedule.mjs C1 proves there is one). If
 * it is ever loosened, the reveal, the streak and the mistakes loosen together,
 * visibly, in one place.
 */
export function isAttempted(selected: number | null | undefined, optionCount: number): boolean {
  return typeof selected === 'number' && selected < optionCount;
}
