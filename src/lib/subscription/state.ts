import type { SupabaseClient } from '@supabase/supabase-js';
import type { Paddle, Subscription } from '@paddle/paddle-node-sdk';
import { computeTier } from '@/lib/entitlement-core';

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
}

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
          return { ...lineOf(row.current_period_end, await withTimeout(paddle.subscriptions.get(id), ms)), ...lapsed };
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
