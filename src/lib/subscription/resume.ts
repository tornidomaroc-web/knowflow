import type { SupabaseClient } from '@supabase/supabase-js';
import type { Paddle, Subscription } from '@paddle/paddle-node-sdk';
import { paddleAnswered } from './cancel';
import { PADDLE_TIMEOUT_MS, readPaddleLines, resumeTarget, withTimeout, type ResumeBar } from './state';

/**
 * RESUMING: taking back a cancellation that has not taken effect yet. The same
 * subscription, the same period, and no charge now; the charges start again at
 * its next renewal. Owner-approved 2026-12-26, on the web only.
 *
 * It is `PATCH /subscriptions/{id}` with `scheduled_change: null`, and NOT
 * Paddle's `resume`, which is for a paused subscription.
 *
 * WHAT IT REFUSES is decided in one place, `resumeTarget` (./state.ts), which
 * the Settings page asks too: what is offered and what is accepted cannot
 * drift apart. Above all, it never starts a second payment beside another one.
 *
 * NOTHING IS WRITTEN TO THE DATABASE, for ./cancel.ts's reason: our row says
 * `active` with the same end before and after, so the tier does not move and
 * Pro is never granted here. Only the student's own client is used (RLS: own
 * rows); there is no service role on this path.
 */
export type ResumeOutcome =
  | 'resumed'
  /** A repeat, or a second tab: it renews already and nothing was sent. */
  | 'already-renewing'
  /** Not allowed, or refused by Paddle with a read that shows the cancellation still in place: nothing was changed. */
  | 'refused'
  /** It is over at Paddle: final, only a new subscription brings Pro back. */
  | 'ended'
  /** Something could not be read, before anything was sent. */
  | 'unread'
  /** Sent, now or perhaps by an earlier try, and we do not know what became of it. Never "nothing was changed". */
  | 'unconfirmed';

export interface ResumeResult {
  outcome: ResumeOutcome;
  /** For the log only: it may carry Paddle's ids. */
  reason: string;
}

/** THE END STATE IS THE TEST: nothing scheduled any more, and a next charge on the calendar. */
export function verifiablyRenewing(sub: Subscription): boolean {
  return (sub.status === 'active' || sub.status === 'trialing') && !sub.scheduledChange && !!sub.nextBilledAt;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

const BARRED: Record<ResumeBar, ResumeOutcome> = {
  unread: 'unread',
  ended: 'ended',
  nothing: 'refused',
  'app-store': 'refused',
  // One of several renews: perhaps the very one an earlier try, whose answer was
  // lost, brought back. So not "nothing was changed"; the page is to be read again.
  'another-renews': 'unconfirmed',
  'past-due': 'refused',
  'too-late': 'refused',
  'not-theirs': 'refused',
  'not-the-pro-price': 'refused',
};

/**
 * Takes no subscription id: it is found among the rows of the session's own
 * user. `appleClear` is `readEntitlementDetail`'s: false also when Apple's
 * table could not be read. Never throws.
 */
export async function resumeSubscription(
  supabase: SupabaseClient,
  paddle: Paddle,
  userId: string,
  appleClear: boolean,
  ms = PADDLE_TIMEOUT_MS
): Promise<ResumeResult> {
  const target = resumeTarget(await readPaddleLines(supabase, paddle, userId, ms), appleClear);
  if ('bar' in target) return { outcome: BARRED[target.bar], reason: target.bar };
  const id = target.subscriptionId;
  if (target.renews) return { outcome: 'already-renewing', reason: id };

  // Paddle's own refusal of the request. An answer that Paddle itself broke down is not one.
  let refused = false;
  let first: string;
  try {
    const answer = await withTimeout(paddle.subscriptions.update(id, { scheduledChange: null }), ms);
    if (verifiablyRenewing(answer)) return { outcome: 'resumed', reason: id };
    first = 'answered, and not set to renew';
  } catch (e) {
    refused = paddleAnswered(e) && (e as { type?: string }).type === 'request_error';
    first = message(e);
  }

  // One read, and no second PATCH.
  let now: Subscription;
  try {
    now = await withTimeout(paddle.subscriptions.get(id), ms);
  } catch (e) {
    return { outcome: 'unconfirmed', reason: `${id}: resume (${first}), and it could not be read again (${message(e)})` };
  }
  if (verifiablyRenewing(now)) return { outcome: 'resumed', reason: id };
  if (now.status === 'canceled') return { outcome: 'ended', reason: `${id}: resume (${first}); it has ended` };
  // Only Paddle's refusal AND a cancellation still in place prove that nothing
  // was changed. A request that timed out may still be on its way.
  if (refused && now.scheduledChange?.action === 'cancel') {
    return { outcome: 'refused', reason: `${id}: Paddle refused (${first}); still set to end` };
  }
  return { outcome: 'unconfirmed', reason: `${id}: resume (${first}); now ${now.status}, scheduled: ${now.scheduledChange?.action ?? 'nothing'}` };
}
