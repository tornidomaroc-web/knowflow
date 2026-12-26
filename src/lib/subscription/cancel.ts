import type { SupabaseClient } from '@supabase/supabase-js';
import type { Paddle, Subscription } from '@paddle/paddle-node-sdk';
import {
  countUnaccountedBillingRows,
  unaccountedReason,
  type BillingRow,
} from './unaccounted';
import { PADDLE_TIMEOUT_MS, withTimeout } from './state';

/**
 * Cancelling a subscription WITHOUT destroying the account. Register #70,
 * issue #96: until this existed, the only way a paying customer could stop
 * being billed was to delete every byte of their data.
 *
 *
 * PERIOD END, NEVER IMMEDIATELY -- AND THIS IS THE DECISION, NOT A DEFAULT
 * -----------------------------------------------------------------------
 * The customer has already paid for the current period. Cancelling immediately
 * takes that time away and does NOT refund it: a refund in Paddle is a separate
 * `adjustments` call this codebase has never made and has no code for. So
 * `immediately` here would mean keeping their money and withdrawing the
 * service, which is the worst of the three available outcomes and the one you
 * get by default if nobody rules.
 *
 * `src/lib/account-deletion/paddle.ts` passes `immediately` and stays correct
 * for the opposite reason: there the account is being destroyed, so billing to
 * period end would charge for a service that no longer exists. Same API, two
 * call sites, two different right answers. Neither is the other's default.
 *
 * THE REFUND EDGE, STATED RATHER THAN HIDDEN. Someone who cancels the day after
 * renewal gets nothing back. That follows from having no refund code, and it is
 * acceptable -- but only because the UI says so before they click. The defect
 * would not be the policy; it would be shipping the button silently. See
 * `settings.cancelSubscription.noRefund` in both locales.
 *
 *
 * WHY `verifiablyCanceled` FROM THE DELETION MODULE IS **NOT** REUSED
 * ------------------------------------------------------------------
 * Read this before "simplifying" the two into one helper.
 *
 * `account-deletion/paddle.ts` asserts `status === 'canceled' && !scheduledChange`.
 * That is the correct end state for an IMMEDIATE cancellation and it is the
 * EXACT OPPOSITE of the correct end state here. A period-end cancellation
 * succeeds by leaving the subscription `active` and ATTACHING a scheduled
 * change; Paddle's own default for `subscriptions.cancel` is
 * `next_billing_period`, which is why that module had to pass `immediately`
 * explicitly and read the status back.
 *
 * So reusing that predicate here would report FAILURE ON EVERY SUCCESS -- and
 * the caller would then tell a customer their cancellation had failed while
 * Paddle had in fact scheduled it, inviting them to cancel again or to reach
 * for the deletion button instead. The two predicates look like duplication and
 * are not.
 *
 *
 * NOTHING IS WRITTEN TO THE DATABASE, AND THE ABSENCE OF THE WRITE IS THE DESIGN
 * -----------------------------------------------------------------------------
 * DO NOT ADD ONE. `src/lib/entitlement.ts` grants Pro iff the status is
 * entitling AND `current_period_end` is in the future. After a period-end
 * cancellation Paddle leaves the status `active`, and our row already says
 * `active` with a future `current_period_end` -- so entitlement is ALREADY
 * correct, stays Pro for the time that was paid for, and lapses BY THE CLOCK
 * when the date passes. No column, no migration, no webhook needed for that.
 *
 * The tempting write is `status = 'canceled'`, and it is a trap: `canceled` is
 * not in `ENTITLED_STATUSES`, so writing it would revoke access INSTANTLY and
 * take away exactly the time this module exists to protect. The schema as it
 * stands already expresses the truth; a write would make it lie.
 *
 * There is also no column for a scheduled cancellation (`20260414_subscriptions.sql`
 * has `status` and `current_period_end` and nothing else that could hold one),
 * and adding one was refused: Paddle already knows, the settings page asks it
 * directly (./state.ts), and a second copy is a second thing that can drift.
 *
 *
 * SERVICE ROLE, AND WHY THE READ IS PLURAL
 * ----------------------------------------
 * `subscriptions` grants exactly one RLS policy -- `FOR SELECT` -- so this runs
 * server-side with the service-role client, never in a browser holding a Paddle
 * key.
 *
 * The read is a plain `select` over ALL matching rows and never `.single()` or
 * `.maybeSingle()`, for the reason `account-deletion/paddle.ts` records at
 * length: `subscriptions.user_id` has NO unique constraint (register #9), so a
 * user who subscribed, cancelled and subscribed again owns two rows and either
 * could name a live subscription. Cancelling only "the" subscription would
 * leave the other one billing.
 */

/** Same guard, same reason, as the deletion module's: a malformed id matches
 *  zero rows and would read as "this user has nothing to cancel" -- a false
 *  clear. Wrong answers are refused rather than returned. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TABLE = 'subscriptions';

/**
 * Which legitimate outcome occurred. `nothing-to-cancel` is not a failure: it is
 * the state of every free user, and the caller renders the affordance only for
 * Pro anyway, so reaching it means the row went away between render and click.
 */
export type CancelScheduleOutcome = 'nothing-to-cancel' | 'scheduled';

export type CancelScheduleResult =
  | { ok: true; outcome: CancelScheduleOutcome; scheduled: number; effectiveAt: string | null }
  | {
      ok: false;
      reason: string;
      /** How many WERE scheduled before/after the failures. May be > 0. */
      scheduled: number;
      /**
       * How many ATTEMPTS are KNOWN to have failed: Paddle answered, and the
       * subscription has no pending cancellation. Zero on the two pre-flight
       * refusals above (a bad userId, an unreadable table), where nothing was
       * ever attempted -- those are total failures with nothing known about the
       * list.
       */
      failed: number;
      /**
       * How many we could not find out about: the answer was lost, or the state
       * could not be read. Paddle may hold the cancellation, so these may be
       * reported neither as done nor as "nothing was changed".
       */
      unconfirmed: number;
      /**
       * How many rows grant Pro but carry NO paddle_subscription_id -- billing
       * we cannot reach, let alone cancel. Non-zero here can NEVER be reported
       * to a customer as success. See ./unaccounted.ts.
       */
      unverifiable: number;
      /** How many the customer owns in total, so a caller can say "1 of 3". */
      total: number;
      /**
       * The soonest effective date among the ones that DID schedule, or null if
       * none did. A partial failure still has a real date to show the customer
       * for the part that worked.
       */
      effectiveAt: string | null;
    };

/**
 * Explicit type predicate rather than `if (!result.ok)`, for the reason
 * `account-deletion/orchestrate.ts` records: `tsconfig` sets `strict: false`
 * (register #41), so `strictNullChecks` is off and TypeScript does NOT narrow a
 * discriminated union on a boolean discriminant.
 *
 * CONFIRMED HERE RATHER THAN ASSUMED: the first build of the route reading
 * `result.reason` after `if (!result.ok)` failed with
 * `TS2339: Property 'reason' does not exist on type 'CancelScheduleResult'`.
 * The predicate narrows regardless of the flag.
 */
export function cancelScheduleFailed(
  r: CancelScheduleResult
): r is Extract<CancelScheduleResult, { ok: false }> {
  return !r.ok;
}

/**
 * THE END STATE IS THE TEST, NOT THE CALL'S RETURN -- the same principle the
 * deletion module applies, pointed at the opposite target.
 *
 * A resolved promise proves nothing: Paddle can accept a cancellation and hand
 * back a subscription with no scheduled change attached. What we require is the
 * scheduled change itself, because that is the thing that will actually stop the
 * next charge. `pause` and `resume` are the other members of the union and
 * neither is what was asked for, so the action is compared exactly.
 */
export function verifiablyScheduledToCancel(sub: Subscription): boolean {
  return sub.scheduledChange?.action === 'cancel';
}

/** Paddle's own refusal (the SDK's ApiError), as opposed to no usable answer: a lost connection, a timeout, a body that is not Paddle's. */
export function paddleAnswered(e: unknown): boolean {
  const answer = e as { type?: unknown; code?: unknown; detail?: unknown } | null;
  return typeof answer?.type === 'string' && typeof answer.code === 'string' && typeof answer.detail === 'string';
}

/**
 * Schedule one cancellation and prove it. Returns the effective date on success
 * (null when the subscription had already ended at Paddle: nothing is left to
 * schedule and nothing will be charged), or the reason it could not be proved.
 *
 * ON FAILURE WE RE-READ, for the same reason the deletion module does: a
 * subscription that is ALREADY scheduled to cancel plausibly throws rather than
 * returning cleanly, and a customer who clicks twice must not be told their
 * cancellation failed when it is already in place. `get()` answers the only
 * question that matters -- is it scheduled to cancel now? -- and costs one
 * request on a path that is not the common case.
 *
 * `unconfirmed` SEPARATES "REFUSED" FROM "COULD NOT FIND OUT". Only Paddle's own
 * answer AND a read that shows nothing pending prove that nothing was changed.
 * After a lost answer a read that shows nothing is not proof: the request may
 * still be on its way (withTimeout does not stop it).
 */
async function scheduleAndVerify(
  paddle: Paddle,
  subscriptionId: string,
  ms: number
): Promise<{ effectiveAt: string | null } | { reason: string; unconfirmed: boolean }> {
  let result: Subscription;

  try {
    result = await withTimeout(
      paddle.subscriptions.cancel(subscriptionId, { effectiveFrom: 'next_billing_period' }),
      ms
    );
  } catch (cancelError) {
    const first = cancelError instanceof Error ? cancelError.message : String(cancelError);

    try {
      const current = await withTimeout(paddle.subscriptions.get(subscriptionId), ms);
      if (verifiablyScheduledToCancel(current)) {
        return { effectiveAt: current.scheduledChange!.effectiveAt };
      }
      if (current.status === 'canceled') return { effectiveAt: null };
      return {
        reason: `cancel failed (${first}); ${subscriptionId} has no pending cancellation`,
        unconfirmed: !paddleAnswered(cancelError),
      };
    } catch (readError) {
      const second = readError instanceof Error ? readError.message : String(readError);
      return {
        reason: `cancel failed (${first}) and state could not be re-read (${second}) for ${subscriptionId}`,
        unconfirmed: true,
      };
    }
  }

  if (!verifiablyScheduledToCancel(result)) {
    const attached = result.scheduledChange
      ? ` (a '${result.scheduledChange.action}' change is scheduled instead)`
      : ' (no scheduled change was attached)';
    return {
      reason: `cancel returned success but ${subscriptionId} is not scheduled to cancel${attached}`,
      unconfirmed: false,
    };
  }

  return { effectiveAt: result.scheduledChange!.effectiveAt };
}

/**
 * Schedule cancellation of every Paddle subscription belonging to `userId`, at
 * the end of the period each has already been paid for.
 *
 * Unlike the deletion path, a failure here costs the caller nothing
 * irreversible: no account is destroyed, nothing is deleted, and the customer
 * can simply try again. That is why this returns a plain failure rather than
 * demanding an abort protocol -- the asymmetry is the whole point of having a
 * cancel path separate from deletion.
 *
 * SEQUENTIAL, AND IT DOES NOT STOP AT THE FIRST FAILURE. Every id in the list
 * is this user's OWN subscription and they have asked for all of them to end, so
 * the only thing an early return buys is a live subscription still drawing money
 * from someone who explicitly asked to stop -- the worst outcome available here.
 * There is no opposing risk to weigh: continuing cannot cancel anything the
 * customer did not ask to cancel. So every id is attempted, the failures are
 * collected, and the result reports the truth about what was scheduled AND what
 * was not.
 *
 * MEASURED, NOT ASSUMED, 2026-09-07: the earlier early-return was executed
 * against the sandbox with a stub returning two ids. The second id was NEVER
 * attempted. For a customer with three subscriptions whose second one fails, the
 * third was never touched, kept billing, and the UI told them nothing had
 * changed.
 *
 * A ROW ALREADY `canceled` IS SKIPPED. It ended (Paddle's `canceled` is final),
 * Paddle refuses a cancel for it, and that refusal told a customer who had left
 * and come back that their OLD subscription "could not be cancelled and is still
 * billing", on every try.
 *
 * The counts are returned on BOTH arms: with two subscriptions, a failure on the
 * second must not be reported as if neither had been scheduled. `scheduled`,
 * `failed` and `total` exist so the caller can tell "nothing worked" apart from
 * "some worked", which are different things to say to a person.
 */
export async function scheduleSubscriptionCancellation(
  admin: SupabaseClient,
  paddle: Paddle,
  userId: string,
  ms = PADDLE_TIMEOUT_MS
): Promise<CancelScheduleResult> {
  if (!UUID_RE.test(userId)) {
    // Nothing was attempted, so nothing failed and nothing is known about how
    // many exist. Zeroes here are honest; the caller reads `scheduled === 0` and
    // reports a total failure, which is what this is.
    return {
      ok: false,
      reason: 'refusing to cancel: userId is not a UUID, so a zero-row result would prove nothing',
      scheduled: 0,
      failed: 0,
      unconfirmed: 0,
      total: 0,
      unverifiable: 0,
      effectiveAt: null,
    };
  }

  // WIDENED from `paddle_subscription_id` alone. Those three columns together
  // are what separate "this row was never billing" from "this row is billing
  // through a source I cannot see" -- see ./unaccounted.ts.
  const { data, error } = await admin
    .from(TABLE)
    .select('paddle_subscription_id, status, current_period_end')
    .eq('user_id', userId);

  // Checked before `data`: "there is nothing to cancel" and "I could not find
  // out whether there is anything to cancel" are different facts, and only one
  // of them may be reported to a customer as success.
  if (error) {
    return {
      ok: false,
      reason: `subscription read failed: ${error.message}`,
      scheduled: 0,
      failed: 0,
      unconfirmed: 0,
      total: 0,
      unverifiable: 0,
      effectiveAt: null,
    };
  }

  const rows = (data ?? []) as BillingRow[];

  // Counted BEFORE the ids are filtered, because the filter is exactly what used
  // to throw this information away.
  const unverifiable = countUnaccountedBillingRows(rows);

  const subscriptionIds = rows
    .filter((row) => row.status !== 'canceled')
    .map((row) => row.paddle_subscription_id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);

  // `nothing-to-cancel` is a success and must stay one -- but ONLY when there is
  // genuinely nothing. With an unaccounted row present, "nothing to cancel" is
  // false and telling the customer their subscription is cancelled would be the
  // same lie in a new place.
  if (subscriptionIds.length === 0 && unverifiable === 0) {
    return { ok: true, outcome: 'nothing-to-cancel', scheduled: 0, effectiveAt: null };
  }

  let scheduled = 0;
  let unconfirmed = 0;
  let effectiveAt: string | null = null;
  const reasons: string[] = [];

  for (const subscriptionId of subscriptionIds) {
    const attempt = await scheduleAndVerify(paddle, subscriptionId, ms);
    if ('reason' in attempt) {
      // CONTINUE, do not return. See the note above: stopping here leaves the
      // customer's remaining subscriptions billing after they asked to stop.
      reasons.push(attempt.reason);
      if (attempt.unconfirmed) unconfirmed += 1;
      continue;
    }
    scheduled += 1;
    // The soonest date is the one the customer cares about: it is when their
    // access actually starts lapsing.
    if (attempt.effectiveAt && (!effectiveAt || attempt.effectiveAt < effectiveAt)) effectiveAt = attempt.effectiveAt;
  }

  if (reasons.length > 0 || unverifiable > 0) {
    const all = unverifiable > 0 ? [...reasons, unaccountedReason(unverifiable)] : reasons;
    return {
      ok: false,
      // Joined rather than nested: this string is for an operator's log line and
      // is NEVER returned to the browser -- it carries Paddle subscription ids.
      reason: all.join(' | '),
      scheduled,
      failed: reasons.length - unconfirmed,
      unconfirmed,
      // Everything that is billing, reachable or not. A customer with one Paddle
      // subscription and one we cannot see owns TWO, and saying "1 of 1" would
      // understate what is still charging them.
      total: subscriptionIds.length + unverifiable,
      unverifiable,
      effectiveAt,
    };
  }

  return { ok: true, outcome: 'scheduled', scheduled, effectiveAt };
}
