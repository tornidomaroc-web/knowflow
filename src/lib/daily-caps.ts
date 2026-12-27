import type { Tier } from '@/types';
import type { LimitKind } from '@/lib/limit-messages';

/**
 * THE DAILY CAPS, one table for the limiter and for every screen that names one.
 *
 * A module of its own, with no import that runs, because the browser reads it
 * too: the refusal's sentence and the offer under it say what Pro gives, and a
 * number restated there is how copy and enforcement drift apart (register #1
 * records that exact failure). `src/lib/rate-limit.ts` enforces these and
 * re-exports them; server code keeps importing them from there.
 *
 * Pro is FINITE on purpose: we never allow unbounded inference/ingestion cost,
 * even for paying users (same principle as PRO_LIMITS in limits.ts).
 *
 * `summary` and `quiz` are each a DEDICATED counter (own column, own cap): both
 * send a whole document to Claude, so they must be bounded independently of the
 * query cap and of each other, and must never drain a user's question quota (see
 * Phase 3 / Phase 4 in docs/PROGRESS.md). Free is deliberately low because each is
 * expensive; `quiz` mirrors `summary`.
 */
// THE PRICE THESE ARE SET AGAINST: Pro is 9.99 USD a month, one price for every
// country (2026-11-13). What a sale leaves differs by store and by sales tax
// (from Morocco, 20% VAT included: 7.08 USD through Apple at 15%, 5.83 at 30%),
// so the caps are NOT what bounds a month's cost: the AI allowance is. A Pro
// account may spend 5.00 USD in any 30 days (src/lib/ai-allowance.ts), whatever
// the caps say, and that did not change with them. The unit costs below are the
// measured ones (#94, one 13,421-character Arabic document) unless said.
//
// `pro.query` (register #80(b)): 25 a day. At $0.005622 a question that is $4.22
// per 30 days. It was 2,000 ($337). `enforceLimit` counts every question, so
// keeping one conversation open does not get past it
// (scripts/verify-pro-question-cap.mjs), and neither does opening many: there
// is no monthly cap on conversations. A question that ended with no answer is
// given back (src/lib/question-count-server.ts).
//
// `pro.summary` and `pro.quiz` (owner, 2026-12-27): 20 and 20, one of each for
// every file a Pro student may upload in a day. They were 5 and 5, EQUAL to
// Free's, so 15 of a day's 20 files could have neither. At the
// decision's working prices on claude-haiku-5-5, $0.0018 a summary (the #94
// document itself prices at about $0.0021) and $0.0014 a quiz, the two are
// $1.08 and $0.84 per 30 days at every cap; with questions and uploads, $6.92.
// That is over the 5.00 USD allowance, which therefore stops such a month
// first: every figure we show is "up to" (scripts/verify-pro-summary-quiz-caps.mjs).
//
// `pro.upload` (fix/ai-cost-caps): 20 a day, was 500. An upload's cost is its
// Voyage AI embedding, which grows with the file's text: about $0.0013 for the
// #94 document (estimated at 2 characters a token, not measured), about $0.18 for the largest text one file may hold
// (MAX_CONVERTED_CHARS in services/ingestion/main.py: 4,194,304 characters,
// measured on production as about a million Voyage tokens). At 20 a day that
// is $0.78 to $108 per 30 days; at 500 it was $20 to $2,700. The attempt
// ceiling is 20 + FAILED_UPLOAD_ALLOWANCE = 25 (src/lib/upload-allowance.ts).
// The per-file cap bounds one file, not a month: the AI allowance does that.
export const DAILY_CAPS: Record<Tier, Record<LimitKind, number>> = {
  free: { query: 10, upload: 5, summary: 5, quiz: 5 },
  pro: { query: 25, upload: 20, summary: 20, quiz: 20 },
};

/** Whether Pro gives more of `kind` a day than Free. Where it does not, no refusal names Pro and no offer stands under it. */
export function proRaisesDay(kind: LimitKind): boolean {
  return DAILY_CAPS.pro[kind] > DAILY_CAPS.free[kind];
}

/**
 * How many files a day Pro takes all the way: uploaded, summarised AND quizzed.
 * The smallest of the three caps, so the sentence that prints it
 * (`dashboard.iap.lead`) cannot promise more than any one of them.
 *
 * THE ARABIC SENTENCE COUNTS A NOUN IN THE FORM OF 11 TO 99. Outside that range
 * it is wrong Arabic and needs new approved words; the proof named above fails.
 */
export function proFullFilesADay(): number {
  const { upload, summary, quiz } = DAILY_CAPS.pro;
  return Math.min(upload, summary, quiz);
}
