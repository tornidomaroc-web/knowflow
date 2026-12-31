/**
 * The I/O half of the Free daily ceilings (src/lib/free-ceiling.ts has the rules):
 * every Free account together, and this one alone, asked in one call.
 *
 * ORDER IN EVERY ROUTE: consent, the 30-day allowance, THIS, then the daily
 * counter, then the provider. A refusal here has counted nothing, so there is
 * nothing to give back. Every route closes its hold in a `finally`.
 *
 * FAILS CLOSED: without the SQL, or when it cannot be reached, a Free call is
 * refused with 503, as the allowance is. A ceiling that opens by itself when
 * something is wrong is not there on the day it is needed.
 */
import { createClient } from '@supabase/supabase-js';
import type { Locale } from '@/lib/i18n';
import type { Tier } from '@/types';
import { TEMPORARILY_UNAVAILABLE } from '@/lib/limit-messages';
import type { Platform } from '@/lib/platform';
import { ACCOUNT_DAY_REFUSAL, FREE_CEILING_REFUSAL, FREE_CEILING_USD, YOUNG_ACCOUNT_DAYS, accountDayMessage, freeCeilingMessage, type FreeCallKind } from '@/lib/free-ceiling';

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** What one request set aside. `add` what each call really cost; `close` once, at the end. */
export interface FreeHold {
  add(usd: number): void;
  /**
   * What a call MAY have cost: it was sent and its answer never came, or came
   * without the count, so the figure is the worst case. It counts
   * for the pool, not for the account: a fault of ours or a provider's must not
   * close a student's day.
   */
  maybe(usd: number): void;
  /**
   * Awaits a paid call. When it fails with no HTTP status (the connection broke
   * after the request left), it may be billed all the same: the whole hold is
   * then kept as spent, as `maybe` does. An answer with a status (429, 5xx) is not billed.
   */
  paid<T>(call: PromiseLike<T>): Promise<T>;
  /** The outcome is unknown: the whole hold counts as spent, for the pool. */
  keep(): void;
  close(): Promise<void>;
}

/** Pro, and a request that has not reached the ceiling yet. */
export const NO_HOLD: FreeHold = { add: () => {}, maybe: () => {}, paid: async (call) => call, keep: () => {}, close: async () => {} };

export interface FreeCeilingCheck {
  allowed: boolean;
  hold: FreeHold;
  status?: 429 | 503;
  error?: string;
  code?: string;
}

function holdOn(id: string, held: number): FreeHold {
  let known = 0;
  let unknown = 0;
  let closed = false;
  const keep = () => { unknown = Math.max(unknown, held - known); };
  return {
    keep,
    maybe: (usd) => {
      if (Number.isFinite(usd) && usd > 0) unknown += usd;
    },
    paid: async (call) => {
      try {
        return await call;
      } catch (e) {
        if (typeof (e as { status?: unknown } | null)?.status !== 'number') keep();
        throw e;
      }
    },
    add: (usd) => {
      if (Number.isFinite(usd) && usd > 0) known += usd;
    },
    // Never throws: the student already has the answer. A hold that is not
    // settled stays at its worst case for the day.
    close: async () => {
      if (closed) return;
      closed = true;
      try {
        const usd = Number((known + unknown).toFixed(6));
        const sure = Math.min(usd, Number(known.toFixed(6)));
        if (usd > held) console.error(`[free-ceiling-over-hold] ${JSON.stringify({ held_usd: held, spent_usd: usd })}`);
        const admin = serviceClient();
        const { error } = admin ? await admin.rpc('free_ai_settle_for_account', { p_id: id, p_usd: usd, p_known: sure }) : { error: { message: 'no service role' } };
        if (error) console.error(`[free-ceiling-not-settled] ${JSON.stringify({ held_usd: held, spent_usd: usd, reason: error.message })}`);
      } catch (e) {
        console.error(`[free-ceiling-not-settled] ${JSON.stringify({ held_usd: held, reason: String(e) })}`);
      }
    },
  };
}

/**
 * Before every Free AI call: sets `usd`, the most the request can cost, aside
 * in today's pool, unless this account's own day is full. Pro (and only Pro)
 * passes without asking. `platform` is the request's (`platformFromRequest`):
 * it picks the pool's refusal line; the account's has one for both.
 */
export async function openFreeHold(userId: string, tier: Tier | undefined, locale: Locale, platform: Platform, usd: number, kind: FreeCallKind): Promise<FreeCeilingCheck> {
  if (tier === 'pro') return { allowed: true, hold: NO_HOLD };
  const unavailable: FreeCeilingCheck = { allowed: false, hold: NO_HOLD, status: 503, error: TEMPORARILY_UNAVAILABLE[locale] };
  try {
    const admin = serviceClient();
    if (!admin) {
      console.error('[free-ceiling-unread] no service role');
      return unavailable;
    }
    const { data, error } = await admin.rpc('free_ai_reserve_for_account', {
      p_user: userId,
      p_usd: usd,
      p_all: FREE_CEILING_USD.all,
      p_young: FREE_CEILING_USD.young,
      p_young_days: YOUNG_ACCOUNT_DAYS,
      p_account: FREE_CEILING_USD.account,
      p_kind: kind,
    });
    const r = data as { ok?: boolean; id?: string; pool?: 'all' | 'young' | 'account'; reason?: string; spent?: number; held?: number } | null;
    if (error || !r || (r.ok === true && !r.id)) {
      console.error(`[free-ceiling-unread] ${error?.message ?? 'no answer'}`);
      return unavailable;
    }
    if (r.ok === true) return { allowed: true, hold: holdOn(r.id as string, usd) };
    // No user in the line. `busy`: real spend leaves room, calls still running
    // do not; over in seconds, so the student is told to try again shortly.
    const line = JSON.stringify({ pool: r.pool, spent_usd: r.spent, held_usd: r.held, asked_usd: usd, kind, ceiling_usd: r.pool ? FREE_CEILING_USD[r.pool] : null });
    // One account's own day is ordinary: its lines have tags of their own, since
    // any [free-ceiling-...] line on a quiet day is a reason to look.
    if (r.pool === 'account') {
      if (r.reason !== 'full') {
        console.warn(`[account-day-busy] ${line}`);
        return unavailable;
      }
      console.warn(`[account-day-full] ${line}`);
      return { allowed: false, hold: NO_HOLD, status: 429, error: accountDayMessage(locale), code: ACCOUNT_DAY_REFUSAL };
    }
    if (r.reason === 'busy') {
      console.warn(`[free-ceiling-busy] ${line}`);
      return unavailable;
    }
    console.warn(`[free-ceiling-hit] ${line}`);
    return { allowed: false, hold: NO_HOLD, status: 429, error: freeCeilingMessage(locale, platform), code: FREE_CEILING_REFUSAL };
  } catch (e) {
    console.error(`[free-ceiling-unread] ${String(e)}`);
    return unavailable;
  }
}
