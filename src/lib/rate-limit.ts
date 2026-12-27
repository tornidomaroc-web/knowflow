/**
 * Per-user rate limiting (B7) — the pre-revenue cost-control backstop.
 *
 * Two layers:
 *  1. A best-effort in-memory burst guard (queries only) that kills tight client
 *     loops cheaply, before any DB work.
 *  2. A durable daily cap backed by usage_counters + the increment_usage RPC,
 *     tier-aware via getEntitlement.
 *
 * Per the standing rule, tier is resolved ONLY through getEntitlement — never a
 * raw subscriptions read.
 */
import { DAILY_CAPS } from '@/lib/daily-caps';
import { getEntitlement } from '@/lib/entitlement';
import { createClient } from '@/lib/supabase/server';
import type { Tier } from '@/types';
import type { Locale } from '@/lib/i18n';
import type { Platform } from '@/lib/platform';
import type { LimitKind } from '@/lib/limit-messages';
import {
  dailyLimitMessage,
  nextDailyReset,
  TOO_FAST,
  TEMPORARILY_UNAVAILABLE,
  summaryFailuresMessage,
  uploadFailuresMessage,
} from '@/lib/limit-messages';
import { giveBackQuestion, usageDay } from '@/lib/question-count-server';
import { uploadVerdict } from '@/lib/upload-allowance';
import { summaryVerdict, unsavedTryNotCounted } from '@/lib/summary-allowance';

// Single source of truth: the kind list lives with the copy it must stay in step
// with (src/lib/limit-messages.ts). Aliased, not restated, so a new kind cannot be
// added to one list and forgotten in the other. Re-exported: callers import it here.
export type UsageKind = LimitKind;

// The caps themselves, with the reasons for each, are in src/lib/daily-caps.ts,
// which the browser can read as well. Re-exported: server code imports them here.
export { DAILY_CAPS };


/**
 * Burst guard: minimum spacing between a user's queries. Best-effort and
 * per-instance (module memory) — it is NOT durable across serverless instances
 * or cold starts. That is fine: its only job is to defang a runaway loop
 * hammering a single warm instance; the daily cap is the hard, durable ceiling.
 * Applied to queries only (the expensive inference path).
 */
const MIN_QUERY_INTERVAL_MS = 2000;
const lastQueryAt = new Map<string, number>();

// Single shape (not a discriminated union): the project compiles with
// strict:false, where union narrowing on a boolean discriminant does NOT kick
// in, so callers couldn't access status/error after an `if (!allowed)` guard.
// On a denial, status + error are set; on an allow, count is set.
export interface LimitResult {
  allowed: boolean;
  count?: number;
  status?: 429 | 503;
  error?: string;
  /**
   * `daily-limit` on a refusal by the day's cap (never on the burst guard,
   * the failed-uploads refusal or a 503). Read by the app's refusal surfaces
   * in shell 2 to put the Pro offer under the message (src/components/iap/
   * ProOffer.tsx); the routes send it as `code` (JSON) or `X-KF-Refusal`
   * (the agent's text). The message itself is unchanged.
   */
  code?: typeof DAILY_LIMIT_REFUSAL;
  /**
   * Kind 'summary' with `keptSummaries` only, on an allow: true when today's
   * saved summaries were read and the next try stays under the attempt
   * ceiling, so a try that ends unsaved did not use one of the day's
   * summaries and can be retried now (`unsavedTryNotCounted`,
   * src/lib/summary-allowance.ts). False when the read failed (the old rule
   * counted the try) or the next try would be refused.
   */
  unsavedNotCounted?: boolean;
  /**
   * Kind 'query' only, on an allow: the UTC day this question was counted on,
   * for `giveBackQuestion` if it ends with no answer. Null when the day turned
   * while it was being counted, so which row holds it is not known.
   */
  day?: string | null;
}

/** The stable code of a refusal by the day's cap. */
export const DAILY_LIMIT_REFUSAL = 'daily-limit';

/**
 * Enforce burst + daily limits for `kind` and atomically record the usage.
 * Returns a denial (with the HTTP status the route should send) or an allow with
 * the new count. The caller MUST short-circuit its work on a denial.
 *
 * `keptSummaries` (kind 'summary' only; ignored for any other kind): today's
 * SAVED summaries, read by the route. Given, the day's cap counts those and the
 * atomic counter is held to the attempt ceiling instead, so a try that was not
 * saved (the model hit the output ceiling, or failed) does not use one of the
 * day's summaries (src/lib/summary-allowance.ts says how and why). Read FIRST,
 * so a student whose day is used up is refused without touching the counter.
 */
export async function enforceLimit(
  userId: string,
  kind: UsageKind,
  locale: Locale,
  // Which shell asked (`platformFromRequest`): the refusal's upgrade sentence
  // is dropped in the store build (Apple 3.1.1(a); src/lib/platform.ts).
  platform: Platform = 'web',
  keptSummaries?: () => Promise<number | null>
): Promise<LimitResult> {
  // Layer 1: burst guard (queries only). Returns before any DB write, so a
  // burst-denied request is not counted against the daily cap.
  if (kind === 'query') {
    const now = Date.now();
    const prev = lastQueryAt.get(userId);
    if (prev !== undefined && now - prev < MIN_QUERY_INTERVAL_MS) {
      return {
        allowed: false,
        status: 429,
        error: TOO_FAST[locale],
      };
    }
    lastQueryAt.set(userId, now);
  }

  // Layer 2: durable daily cap, tier-aware.
  const { tier } = await getEntitlement(userId);
  const cap = DAILY_CAPS[tier][kind];
  const dailyDenial = (): LimitResult => ({
    allowed: false,
    status: 429,
    error: dailyLimitMessage(locale, kind, cap, tier, nextDailyReset(), new Date(), platform),
    code: DAILY_LIMIT_REFUSAL,
  });

  const keptRead = kind === 'summary' && keptSummaries ? keptSummaries : null;
  const kept = keptRead ? await keptRead().catch(() => null) : null;
  if (keptRead && !summaryVerdict({ kept, attempts: null, cap }).allowed) return dailyDenial();

  const supabase = await createClient();
  const dayBefore = usageDay();
  const { data, error } = await supabase.rpc('increment_usage', { p_kind: kind });
  const day = usageDay() === dayBefore ? dayBefore : null;

  if (error || typeof data !== 'number') {
    // Fail CLOSED: the whole point of B7 is to never let runaway cost through, so
    // if we cannot account for usage we deny rather than risk it. A persistent
    // failure here (e.g. migration not applied) is a loud, total block by design
    // — preferable pre-revenue to silently disabling the cost ceiling.
    console.error('increment_usage failed; denying request', { kind, error });
    return {
      allowed: false,
      status: 503,
      error: TEMPORARILY_UNAVAILABLE[locale],
    };
  }

  if (keptRead) {
    const after = summaryVerdict({ kept, attempts: data, cap });
    if (after.reason === 'failures') {
      // Not the day's cap and nothing to buy: no code, so no Pro offer.
      return { allowed: false, status: 429, error: summaryFailuresMessage(locale, nextDailyReset(), new Date()) };
    }
    if (!after.allowed) return dailyDenial();
    return { allowed: true, count: data, unsavedNotCounted: unsavedTryNotCounted({ kept, attempts: data, cap }) };
  }

  if (data > cap) {
    // A refused question is not a question asked. Left on the counter it would
    // sit above the cap, and a place given back later would be eaten by it.
    if (kind === 'query') await giveBackQuestion(userId, day);
    // Nor is a refused quiz a quiz made: Pro bought the same day must find its 20.
    if (kind === 'quiz') await giveBackQuestion(userId, day, 'quiz_count');
    return dailyDenial();
  }

  return { allowed: true, count: data, ...(kind === 'query' ? { day } : {}) };
}

/**
 * ACTIVATION 5 (cause #10): the upload gate. A failed upload no longer uses one
 * of the day's uploads (src/lib/upload-allowance.ts says how and why).
 *
 * `keptToday` reads today's documents that did not fail. It runs FIRST, so a
 * student whose day is used up is refused without touching the counter. Then
 * the atomic counter takes this attempt, exactly as `enforceLimit` does, and is
 * held to the attempt ceiling. If `keptToday` cannot read (null), the counter
 * alone decides against the day's cap: the rule before this change.
 *
 * Fails closed on the counter, like `enforceLimit`.
 */
export async function enforceUploadLimit(
  userId: string,
  locale: Locale,
  platform: Platform,
  keptToday: () => Promise<number | null>
): Promise<LimitResult> {
  const { tier } = await getEntitlement(userId);
  const cap = DAILY_CAPS[tier].upload;
  const deny = (reason: 'daily' | 'failures'): LimitResult => ({
    allowed: false,
    status: 429,
    error: reason === 'failures'
      ? uploadFailuresMessage(locale, nextDailyReset(), new Date())
      : dailyLimitMessage(locale, 'upload', cap, tier, nextDailyReset(), new Date(), platform),
    ...(reason === 'failures' ? {} : { code: DAILY_LIMIT_REFUSAL }),
  });

  const kept = await keptToday().catch(() => null);
  const before = uploadVerdict({ kept, attempts: null, cap });
  if (!before.allowed) return deny(before.reason ?? 'daily');

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('increment_usage', { p_kind: 'upload' });
  if (error || typeof data !== 'number') {
    console.error('increment_usage failed; denying request', { kind: 'upload', error });
    return { allowed: false, status: 503, error: TEMPORARILY_UNAVAILABLE[locale] };
  }

  const after = uploadVerdict({ kept, attempts: data, cap });
  if (!after.allowed) return deny(after.reason ?? 'daily');
  return { allowed: true, count: data };
}
