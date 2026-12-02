/**
 * G3: the spaced-review schedule of quiz mistakes. Pure: no I/O, no clock of its
 * own (the caller passes `now` / `today`), so every rule below is proven in node
 * by scripts/verify-mistakes-schedule.mjs.
 *
 * Named "mistakes", never "review": `src/lib/review/*` is the App Store rating
 * feature, and the two must not be confused by a grep or a design-c check.
 *
 * THE RULES (owner-approved, g3-study-e126261):
 *   - a WRONG attempted answer, in a quiz (first take or retake) or in review,
 *     puts the item at stage 0, due tomorrow (today + 1). Not today: a reset
 *     inside a session must not come back in the same session;
 *   - a RIGHT answer in a QUIZ RETAKE changes nothing. The retake comes seconds
 *     after the key was revealed; letting it clear a mistake would empty the
 *     queue without any recall;
 *   - a RIGHT answer in REVIEW at stage s < 3 moves to s + 1, due today +
 *     MISTAKE_INTERVALS[s + 1]; at stage 3 (the fourth right in review) the row
 *     is deleted. Written by the review submit (PR 2); PR 1 ships and proves it;
 *   - an UNATTEMPTED item is unchanged;
 *   - intervals count from the day it was answered, not from `due_on`, so a late
 *     review is neither punished nor allowed to jump ahead.
 *
 * Days are calendar dates ('YYYY-MM-DD') in the student's IANA zone, from the
 * same `kf_tz` cookie and the same default as the streak (`streak.ts`).
 */
import { DEFAULT_TIME_ZONE } from '@/lib/streak';
import { addDays, localDayIn } from '@/lib/local-day';

/** Days until the next showing, by stage: stage 0 is due +1, 1 +3, 2 +7, 3 +14. */
export const MISTAKE_INTERVALS = [1, 3, 7, 14] as const;
export const LAST_STAGE = MISTAKE_INTERVALS.length - 1;

export type MistakeOutcome = 'right' | 'wrong' | 'unattempted';
export type MistakeSource = 'quiz' | 'review';
export type MistakeStep =
  | { action: 'none' }
  | { action: 'upsert'; stage: number; due_on: string }
  | { action: 'delete' };

/**
 * The calendar date of `now` in `timeZone`, as 'YYYY-MM-DD'.
 *
 * An absent, empty or invalid zone uses DEFAULT_TIME_ZONE (the streak's default,
 * imported so it lives in one place). Unlike the streak's home read, which shows
 * "not measured" without a zone, a wrong answer is still recorded without one:
 * at worst its due date is a day off.
 *
 * The zone arithmetic itself is `src/lib/local-day.ts`, shared with the streak
 * (G3 PR 2), so a mistake's day and a study day are the same day by
 * construction: both come from Node's tz data, never from Postgres zone names.
 */
export function localDay(now: Date, timeZone: string | undefined | null): string {
  return localDayIn(now, timeZone, DEFAULT_TIME_ZONE);
}

export { addDays };

/** "Due today" includes overdue: due_on <= today. */
export function isDue(dueOn: string, today: string): boolean {
  return dueOn <= today;
}

/**
 * What one answer does to one item's mistake row.
 * `state` is the row as read (null when the student has no row for the item).
 */
export function nextState(
  state: { stage: number } | null,
  outcome: MistakeOutcome,
  source: MistakeSource,
  today: string
): MistakeStep {
  if (outcome === 'unattempted') return { action: 'none' };
  if (outcome === 'wrong') return { action: 'upsert', stage: 0, due_on: addDays(today, MISTAKE_INTERVALS[0]) };
  // Right.
  if (source === 'quiz' || state === null) return { action: 'none' };
  if (state.stage >= LAST_STAGE) return { action: 'delete' };
  const stage = state.stage + 1;
  return { action: 'upsert', stage, due_on: addDays(today, MISTAKE_INTERVALS[stage]) };
}
