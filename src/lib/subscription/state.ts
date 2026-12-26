import type { SupabaseClient } from '@supabase/supabase-js';
import type { Paddle, Subscription } from '@paddle/paddle-node-sdk';
import { computeTier } from '@/lib/entitlement-core';
import { proItemsProblem } from '@/lib/paddle-pro-grant';

/**
 * WHAT PADDLE SAYS HAPPENS AT THE END OF EACH SUBSCRIPTION, one answer each.
 *
 * Our table does not know whether a cancellation is scheduled: there is no
 * column, and adding one was refused (./cancel.ts), so Paddle is asked on each
 * visit to Settings. "Not cancelled" and "could not ask" are different facts,
 * and the page may not say the first when it only knows the second. Hence
 * three states, and one per subscription: a cancelled one says nothing about
 * another that still renews.
 */
export type PaddleState = 'renews' | 'ends' | 'unknown';

/** One Paddle subscription that grants Pro now, or whose period is over and that Paddle may still charge (`lapsed`). */
export interface PaddleLine {
  state: PaddleState;
  /** The day Pro is paid to: Paddle's own when it is set to end, else the row's. */
  paidUntil: string;
  /** It grants nothing now: its day is past and is never printed, but it may not lose its way out. */
  lapsed?: boolean;
  /** Whether a scheduled end may be taken back here (`resumeVerdict`). Absent: nothing was read that says so. */
  resume?: ResumeVerdict;
}

/** Why the way back is neither offered nor taken. */
export type ResumeBar =
  | 'unread'
  | 'nothing'
  | 'app-store'
  | 'another-renews'
  | 'past-due'
  | 'ended'
  | 'too-late'
  | 'not-theirs'
  | 'not-the-pro-price';

/** One subscription's own half of the answer: the id to act on, or why not. */
export type ResumeVerdict = { subscriptionId: string; renews: boolean } | { bar: ResumeBar };

/** Paddle locks a subscription in the 30 minutes before its end; five more for a page left open and a slow answer. */
export const RESUME_CUTOFF_MS = 35 * 60 * 1000;

/** The Paddle SDK's fetch has no limit of its own, and this one is awaited before the page is drawn. */
export const PADDLE_TIMEOUT_MS = 4000;

/**
 * `work`, or an error after `ms`. The request itself is NOT stopped (the SDK
 * takes no signal), so a change that timed out may still be applied: a caller
 * that writes may not read "timed out" as "nothing happened".
 */
export async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no answer from Paddle in ${ms} ms`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const RENEWING: ReadonlySet<string> = new Set(['active', 'trialing', 'past_due']);

/** Pure: one row that grants Pro, and Paddle's answer about it. A pause, or a status this app never sets, is `unknown`. */
export function lineOf(rowEnd: string, sub: Subscription): PaddleLine {
  if (sub.status === 'canceled') return { state: 'ends', paidUntil: rowEnd };
  const change = sub.scheduledChange;
  if (change?.action === 'cancel') return { state: 'ends', paidUntil: change.effectiveAt };
  return { state: !change && RENEWING.has(sub.status) ? 'renews' : 'unknown', paidUntil: rowEnd };
}

/**
 * Pure: may this one subscription's end be taken back, or does it renew
 * already? Its owner is checked a second time here (the first is that the row
 * is theirs): checkout writes the student's id into `custom_data`. The price
 * is checked too: the confirmation names the pricing page's price, so that
 * must be the one that will be charged.
 */
export function resumeVerdict(sub: Subscription, userId: string, now = Date.now()): ResumeVerdict {
  if (sub.status === 'canceled') return { bar: 'ended' };
  if (sub.status === 'past_due') return { bar: 'past-due' };
  if (sub.status !== 'active' && sub.status !== 'trialing') return { bar: 'nothing' };
  if ((sub.customData as { user_id?: unknown } | null)?.user_id !== userId) return { bar: 'not-theirs' };
  const change = sub.scheduledChange;
  if (!change) return { subscriptionId: sub.id, renews: true };
  if (change.action !== 'cancel') return { bar: 'nothing' };
  // `!(>)`, so an unreadable date is refused too.
  if (!(Date.parse(change.effectiveAt) - now > RESUME_CUTOFF_MS)) return { bar: 'too-late' };
  const proPriceId = process.env.PADDLE_PRO_PRICE_ID;
  if (!proPriceId || proItemsProblem(sub.items, proPriceId)) return { bar: 'not-the-pro-price' };
  return { subscriptionId: sub.id, renews: false };
}

/**
 * Pure: THE ONE SUBSCRIPTION TO RESUME, or why there is none. The page offers
 * by this and the route acts by this. Resuming starts charges again, so any
 * other payer, and any doubt, is a no: an App Store subscription that is not
 * over, or whose table could not be read (`appleClear`); another Paddle one
 * that renews or may still be charged; one Paddle could not tell us about.
 * Of several that are ending, the one that ends last.
 */
export function resumeTarget(lines: PaddleLine[], appleClear: boolean): ResumeVerdict & { renewsAt?: string } {
  if (!appleClear) return { bar: 'app-store' };
  if (!lines.length || lines.some((l) => l.state === 'unknown')) return { bar: 'unread' };
  if (lines.some((l) => l.state === 'renews')) {
    const only = lines.length === 1 && !lines[0].lapsed ? lines[0].resume : undefined;
    return only && 'renews' in only && only.renews ? only : { bar: 'another-renews' };
  }
  const bar = (l: PaddleLine) => (l.resume && 'bar' in l.resume ? l.resume.bar : null);
  const open = lines.filter((l) => bar(l) !== 'ended');
  if (!open.length) return { bar: 'ended' };
  if (open.some((l) => bar(l) === 'past-due')) return { bar: 'past-due' };
  const last = open.reduce((a, b) => (Date.parse(b.paidUntil) > Date.parse(a.paidUntil) ? b : a));
  return last.resume ? { ...last.resume, renewsAt: last.paidUntil } : { bar: 'unread' };
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Every Paddle row of `userId` that grants Pro now, and every other one the
 * cancel button would act on (a Paddle id, not `canceled`): a `past_due` one
 * whose period is over grants nothing and may still be charged, so a student
 * who then bought again must not lose the button when the new one is
 * cancelled. NEVER THROWS: Settings must
 * not become an error page over a billing read. Each subscription is asked on
 * its own, all at once, so one lost answer leaves the others standing and the
 * page waits `ms` at most. A failed ask is logged: the day the API key stops
 * working, this line is what says so. An empty list means our own table could
 * not be read, or holds nothing; the caller reads that as `unknown` too.
 *
 * Takes the RLS-bound server client: the user reads their own rows and no one
 * else's, so no service role is needed to draw a page.
 */
export async function readPaddleLines(
  supabase: SupabaseClient,
  paddle: Paddle,
  userId: string,
  ms = PADDLE_TIMEOUT_MS
): Promise<PaddleLine[]> {
  try {
    const { data, error } = await supabase
      .from('subscriptions')
      .select('paddle_subscription_id, status, current_period_end')
      .eq('user_id', userId);
    if (error) throw new Error(`subscription read failed: ${error.message}`);

    const rows = (data ?? [])
      .map((row) => ({ ...row, lapsed: computeTier(row.status, row.current_period_end) !== 'pro' }))
      .filter((row) => !row.lapsed || (row.paddle_subscription_id && row.status !== 'canceled'));
    return await Promise.all(
      rows.map(async (row): Promise<PaddleLine> => {
        const id = row.paddle_subscription_id;
        const lapsed = row.lapsed ? { lapsed: true } : {};
        const unknown: PaddleLine = { state: 'unknown', paidUntil: row.current_period_end, ...lapsed };
        // Pro with no Paddle id (./unaccounted.ts): there is nothing to ask about.
        if (!id) return unknown;
        try {
          const sub = await withTimeout(paddle.subscriptions.get(id), ms);
          return { ...lineOf(row.current_period_end, sub), ...lapsed, resume: resumeVerdict(sub, userId) };
        } catch (e) {
          console.error(`[subscription-state-unknown] user=${userId} subscription=${id} reason=${message(e)}`);
          return unknown;
        }
      })
    );
  } catch (e) {
    console.error(`[subscription-state-unknown] user=${userId} reason=${message(e)}`);
    return [];
  }
}
