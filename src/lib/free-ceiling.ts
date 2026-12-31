/**
 * THE DAILY CEILINGS ON WHAT FREE ACCOUNTS MAY SPEND ON AI: all of them
 * together, and each one alone.
 *
 * The 30-day allowance (src/lib/ai-allowance.ts) bounds ONE account. Nothing
 * bounded a thousand of them: with "Confirm email" off, a script can make
 * accounts as fast as it likes and each brings a fresh allowance. This is the
 * bound in dollars a day for every Free account together (UTC day, the day the
 * daily limits count in). Pro is outside it.
 *
 *   all    10.00 USD: every Free account together.
 *   young   6.00 USD of it: accounts under 7 days old, the only kind a script
 *           makes on the day. 4.00 is therefore always left for older ones.
 *   account 0.50 USD: one account. It bounds the day as the allowance bounds
 *           the month, and it takes a dozen accounts, not four, to empty the
 *           pool. It counts what was SPENT, not what is held: a PDF is held at
 *           0.755 and passes. Calls still running count for "try again
 *           shortly"; files go one at a time. What a broken connection may have
 *           cost counts for the pool only.
 *
 * MEASURED (production `ai_spend`, 30 days to 2026-12-29): the busiest day was
 * 0.97 USD for 24 students (0.040 each), the widest 0.83 USD for 57 (0.015
 * each), nearly all of it from accounts under 7 days old. So 6.00 is six times
 * the busiest day: about 150 new students at the first rate, 400 at the second.
 * One account (30 days to 2026-12-31): 0.3339 on its busiest day, none at 0.40.
 *
 * HOW: the most a call can cost is set aside before it, atomically
 * (free_ai_reserve_for_account, supabase/migrations/20261231_account_day_cap.sql), and
 * replaced by its real price after it. The figures live here, not in the SQL,
 * so changing one is a deploy and not a migration.
 *
 * Pure: the I/O is in src/lib/free-ceiling-server.ts.
 */
import type { Locale } from '@/lib/i18n';
import { useTranslation as dictionaryFor } from '@/lib/i18n';
import { nextDailyReset, resetClause } from '@/lib/limit-messages';
import { purchaseLinksAllowed, type Platform } from '@/lib/platform';
import { modelUsd, voyageUsd, MAX_ESTIMATED_UPLOAD_TOKENS } from '@/lib/ai-allowance';
import { pageReadReserveUsd, PAGE_READ_MAX_TOKENS } from '@/lib/page-reader';

export const FREE_CEILING_USD = { all: 10, young: 6, account: 0.5 } as const;
export const YOUNG_ACCOUNT_DAYS = 7;

/** The refusal's stable code, beside status 429 (`code` in JSON, `X-KF-Refusal` on Ask). */
export const FREE_CEILING_REFUSAL = 'free-day-full';
/** The same, when it is this account's own day that is full. */
export const ACCOUNT_DAY_REFUSAL = 'account-day-full';

/** What a hold is for. `upload` is a file: one at a time per account. */
export type FreeCallKind = 'question' | 'summary' | 'quiz' | 'upload' | 'pages';

/**
 * The student's line: whose limit it is, and when it ends (approved 2026-12-29,
 * app v28). The web's names the plan; the app's may not (Apple 3.1.3(f)). The
 * platform is required, so no caller can send the web's line by omission.
 */
export function freeCeilingMessage(locale: Locale, platform: Platform, now: Date = new Date()): string {
  const { web, app } = dictionaryFor(locale).dashboard.freeDay;
  return `${purchaseLinksAllowed(platform) ? web : app} ${resetClause(locale, nextDailyReset(now), now)}`;
}

/**
 * The line for the account's own day (approved 2026-12-31, app v30). One for the
 * web and the app: it names no plan. It already says when to come back, so no
 * reset clause follows it.
 */
export function accountDayMessage(locale: Locale): string {
  return dictionaryFor(locale).dashboard.accountDay;
}

// --- the most one call can cost -------------------------------------------------
//
// A token is at least one byte of text, so a text's UTF-8 length is a bound on
// its tokens whatever the model or the language. It is about twice the real
// count for Arabic and four times for English; the rest of a hold is given back
// when the call ends. Prompt tokens are priced as cache writes (1.25x), the
// dearest way a prompt is billed.

export const utf8Bytes = (text: string): number => new TextEncoder().encode(text).length;

/** The instructions around the student's text, in bytes: more than any route's (held by scripts/verify-free-ceiling.mjs). */
export const PROMPT_OVERHEAD_BYTES = 6000;

const callUsd = (model: string, promptTokens: number, outputTokens: number): number =>
  modelUsd(model, { input_tokens: 0, output_tokens: outputTokens, cache_read_tokens: 0, cache_write_tokens: Math.ceil(promptTokens) });
const usd6 = (usd: number): number => Math.ceil(usd * 1e6 - 1e-6) / 1e6;

/** A summary or a quiz: one document, one call. */
export function documentHoldUsd(model: string, sourceText: string, maxOutputTokens: number): number {
  return usd6(callUsd(model, utf8Bytes(sourceText) + PROMPT_OVERHEAD_BYTES, maxOutputTokens));
}

/**
 * The most of one passage, and of its file's name, that Ask sends to the model.
 * A passage the service cut is 512 tokens, about 2,500 bytes, so no real one is
 * shortened; but a student can write their own rows, and eight of 80 KB would
 * cost ten times the hold.
 */
export const PASSAGE_BYTES = 6000;
export const PASSAGE_NAME_BYTES = 400;
export function cutBytes(text: string, max: number): string {
  if (text.length * 3 <= max) return text;
  const bytes = new TextEncoder().encode(text);
  // A character cut in half at the end is dropped, not shown as a replacement mark.
  return bytes.length <= max ? text : new TextDecoder().decode(bytes.subarray(0, max), { stream: true });
}

/**
 * A question: its embedding, then the answer. What the search will find is not
 * known yet, so eight passages at the most that is sent, and an earlier
 * conversation at three bytes for each of the characters its budget allows
 * (1,200 tokens at four characters each).
 */
export function questionHoldUsd(model: string, question: string, hasHistory: boolean, maxOutputTokens: number): number {
  const bytes = utf8Bytes(question);
  const prompt = PROMPT_OVERHEAD_BYTES + bytes + 8 * (PASSAGE_BYTES + PASSAGE_NAME_BYTES) + (hasHistory ? 3 * 4 * 1200 : 0);
  return usd6(voyageUsd(bytes) + callUsd(model, prompt, maxOutputTokens));
}

/**
 * An upload's embedding. A text file has at most one token a byte (a little more
 * is sent: passages overlap by 64 tokens in 512). A PDF or an Office file is
 * compressed, so its size says nothing: it is held at the ledger's own estimate
 * for the largest file, 0.755 USD. A real one costs about 0.001.
 */
export function uploadHoldUsd(fileType: string, fileBytes: number): number {
  const plain = fileType === 'txt' || fileType === 'md';
  return usd6(voyageUsd(plain ? Math.ceil(fileBytes * (512 / 448)) + 512 : MAX_ESTIMATED_UPLOAD_TOKENS));
}

/** Photographed pages: every read at its worst, then their text embedded (four bytes a token). */
export function pagesHoldUsd(photos: number): number {
  return usd6(pageReadReserveUsd(photos) + voyageUsd(photos * PAGE_READ_MAX_TOKENS * 4));
}
