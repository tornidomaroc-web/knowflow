/**
 * A SUMMARY THAT WAS NOT SAVED DOES NOT USE ONE OF THE DAY'S SUMMARIES
 * (2026-12-16: one student's Arabic summary hit the output ceiling twice, nothing
 * was saved, and each try used one of the day's 5).
 *
 * The same two numbers the upload gate counts (src/lib/upload-allowance.ts),
 * for the same reason: refunding would need a decrement on `usage_counters`,
 * which is read-own and written only by the add-only SECURITY DEFINER
 * `increment_usage`. A decrement RPC is a migration; this change carries none.
 *
 * 1. The day's summaries, the 5 a free student sees, 20 on Pro (`DAILY_CAPS[tier].summary`):
 *    today's (UTC) saved summaries, `documents.summary_generated_at`, read under
 *    RLS (the caller's own documents only). A summary is set only when the model
 *    finished it (register #114), so a refused, cut-off or failed try is never
 *    one of them. This read is NOT atomic: two summaries sent at the same
 *    instant can both see 4 and both pass. Number 2 bounds that.
 * 2. Every attempt, saved or not: the existing atomic counter
 *    (`summary_count`), unchanged, now held to `summaryAttemptCeiling(cap)` =
 *    the day's summaries plus `FAILED_SUMMARY_ALLOWANCE`. That is the cost
 *    bound on the model: whatever fails, a free account sends at most 10
 *    summaries a day, and no student loses a summary to the first 5 failures.
 *
 * Stated, not hidden: a summary whose document (or subject) is deleted the same
 * day no longer counts in number 1; number 2 still counts the attempt, so
 * delete-and-summarize loops stop at the same ceiling. If number 1 cannot be
 * read, every earlier attempt counts as kept: exactly the rule before this.
 *
 * Pure, so scripts/verify-summary-not-counted.mjs can hold it in the typecheck job.
 */
import { utcDayStart } from '@/lib/upload-allowance';

/** Failed summary tries a day that never cost the student a summary. */
export const FAILED_SUMMARY_ALLOWANCE = 5;

/** The atomic counter's ceiling: the day's summaries plus the failed-try allowance. */
export function summaryAttemptCeiling(cap: number): number {
  return cap + FAILED_SUMMARY_ALLOWANCE;
}

/**
 * The stable code on the route's 502 when a try was not saved AND the server
 * knows it did not use one of the day's summaries: today's saved summaries
 * were read (so the day's count is that read, not the counter) and the next
 * try is still under the attempt ceiling. The summary section maps it to
 * `dashboard.summary.errors.notCounted`. Without it (the read failed and the
 * old rule counted this try, or the next try would reach the pause) the
 * section keeps `dashboard.summary.errors.temporary`.
 */
export const SUMMARY_NOT_COUNTED = 'summary-not-counted';

/**
 * Whether a try that is not saved can honestly be called "not counted, try
 * again now". `kept`: today's saved summaries read before this try, or null
 * when unreadable. `attempts`: the atomic counter after this try.
 */
export function unsavedTryNotCounted(input: { kept: number | null; attempts: number; cap: number }): boolean {
  const { kept, attempts, cap } = input;
  return kept !== null && kept < cap && attempts < summaryAttemptCeiling(cap);
}

/** Today's (UTC) saved summaries, from rows of `documents.summary_generated_at`. Not an array: unreadable (null). */
export function keptSummariesToday(rows: unknown, now: Date = new Date()): number | null {
  if (!Array.isArray(rows)) return null;
  const start = utcDayStart(now).getTime();
  return rows.filter((r) => {
    const at = r && typeof r === 'object' ? (r as { summary_generated_at?: unknown }).summary_generated_at : null;
    return typeof at === 'string' && Date.parse(at) >= start;
  }).length;
}

/**
 * The decision. `kept`: today's saved summaries BEFORE this one, or null when
 * unreadable. `attempts`: the atomic counter AFTER this try was added, or null
 * before it is incremented. One shape, not a union (strict:false, see
 * `LimitResult` in rate-limit.ts).
 */
export interface SummaryVerdict {
  allowed: boolean;
  reason: 'daily' | 'failures' | null;
}

export function summaryVerdict(input: { kept: number | null; attempts: number | null; cap: number }): SummaryVerdict {
  const { attempts, cap } = input;
  const kept = input.kept ?? (attempts === null ? null : attempts - 1);
  if (kept !== null && kept >= cap) return { allowed: false, reason: 'daily' };
  if (attempts !== null && attempts > summaryAttemptCeiling(cap)) return { allowed: false, reason: 'failures' };
  return { allowed: true, reason: null };
}
