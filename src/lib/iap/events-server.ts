import { createHash } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { IAP_EVENTS_PER_DAY, readIapSource, type IapEventInput, type IapPurchase } from './events';

/**
 * THE ONE WRITER OF public.iap_events (supabase/migrations/20261220_iap_events.sql),
 * with the service role: no student has a grant or a policy on the table.
 *
 * NEVER THROWS, NEVER ANSWERS. The route calls it after its response is sent
 * (`after`), so nothing the paywall does waits for it. A row that could not
 * be written is logged with the tag `kf-iap-event-lost` (the event's name and
 * the reason, never its detail) and that is all.
 *
 * ABOUT 200 ROWS FOR ONE ACCOUNT IN ANY 24 HOURS (`IAP_EVENTS_PER_DAY`): a
 * signed-in client that posts in a loop soon writes nothing. A real visit
 * writes about five rows. The count and the insert are two statements, so
 * requests sent at the same instant can each pass the count: the bound is a
 * brake on a loop, not an exact ceiling (an exact one needs a function that
 * locks per account; not built). If the count cannot be read, nothing is
 * written.
 */
export type IapEventsAdmin = Pick<SupabaseClient, 'from'>;

function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const lost = (event: string, reason: string) => console.error(JSON.stringify({ tag: 'kf-iap-event-lost', event, reason }));

export async function recordIapEvent(
  userId: string,
  input: IapEventInput,
  admin: IapEventsAdmin | null = serviceClient(),
  now: () => number = Date.now
): Promise<'written' | 'dropped' | 'lost'> {
  try {
    if (!admin) {
      lost(input.event, 'no service role');
      return 'lost';
    }
    const since = new Date(now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await admin
      .from('iap_events')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', since);
    if (countError || typeof count !== 'number') {
      lost(input.event, `count: ${countError?.message ?? 'no count'}`);
      return 'lost';
    }
    if (count >= IAP_EVENTS_PER_DAY) return 'dropped';
    // No `.select()`: the row is not read back.
    const { error } = await admin.from('iap_events').insert({ user_id: userId, event: input.event, source: input.source, detail: input.detail });
    if (error) {
      lost(input.event, error.message);
      return 'lost';
    }
    return 'written';
  } catch (e) {
    lost(input.event, String(e));
    return 'lost';
  }
}

/**
 * THE ROW'S ID IS MADE FROM THE TRANSACTION, so one transaction is one row
 * however many requests report it, at once or days apart: the table's primary
 * key refuses the second. A digest, not the transaction's number, which this
 * table never holds (public.apple_subscriptions does).
 */
export function purchaseEventId(environment: string, transactionId: string): string {
  const h = createHash('sha256').update(`purchase_succeeded:${environment}:${transactionId}`).digest('hex');
  // Shaped as a version 8 UUID (RFC 9562: an id of the application's own making).
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Postgres unique_violation. */
const UNIQUE_VIOLATION = '23505';

/**
 * How far back a purchase looks for the press on Subscribe that started it.
 * Apple drops an Ask to Buy request nobody answers after 24 hours; the rest is
 * room for a first verify that failed and an app opened again days later.
 */
const PRESS_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * COUNTED ALREADY BY THE PAYWALL ITSELF? Until 2026-12-31 the paywall sent
 * this event, and its row has the table's random id, so the key cannot see
 * that a restore or Apple's notification now brings the same purchase. Such a
 * row, written once the purchase was made, is that purchase's. Only those rows
 * are asked about: one of this file's own (version 8) never stops a purchase.
 */
async function countedByThePaywall(purchase: IapPurchase, admin: IapEventsAdmin): Promise<boolean> {
  if (purchase.purchasedAt === null) return false;
  const { data } = await admin
    .from('iap_events')
    .select('id')
    .eq('user_id', purchase.userId)
    .eq('event', 'purchase_succeeded')
    .gte('created_at', new Date(purchase.purchasedAt).toISOString())
    .limit(100);
  return ((data as { id?: unknown }[] | null) ?? []).some((row) => typeof row.id === 'string' && row.id[14] !== '8');
}

/**
 * THE ONE `purchase_succeeded` ROW OF A PURCHASE, written by the server when it
 * saves the subscription (src/lib/apple-iap/handlers.ts, `onPurchase`).
 *
 * Its screen is the one the student last pressed Subscribe from, or `direct`
 * when there is no such press (an offer code, the App Store's own page) or it
 * cannot be read: a purchase is counted even when its screen is not known. No
 * 200-a-day bound: only a transaction Apple signed gets here.
 *
 * Never throws; a row that could not be written is logged as `recordIapEvent`
 * logs it, with no account and no transaction. It is written after all if the
 * same purchase reaches the server again (Apple's notification, a restore);
 * public.apple_subscriptions stays the record of who paid.
 */
export async function recordPurchase(
  purchase: IapPurchase,
  admin: IapEventsAdmin | null = serviceClient(),
  now: () => number = Date.now
): Promise<'written' | 'already' | 'lost'> {
  try {
    if (!admin) {
      lost('purchase_succeeded', 'no service role');
      return 'lost';
    }
    if (await countedByThePaywall(purchase, admin)) return 'already';
    const { data } = await admin
      .from('iap_events')
      .select('source')
      .eq('user_id', purchase.userId)
      .eq('event', 'subscribe_pressed')
      .gte('created_at', new Date(now() - PRESS_LOOKBACK_MS).toISOString())
      .order('created_at', { ascending: false })
      .limit(1);
    const { error } = await admin.from('iap_events').insert({
      id: purchaseEventId(purchase.environment, purchase.transactionId),
      user_id: purchase.userId,
      event: 'purchase_succeeded',
      source: readIapSource((data as { source?: unknown }[] | null)?.[0]?.source),
      detail: purchase.how === 'press' ? null : purchase.how,
    });
    if (error?.code === UNIQUE_VIOLATION) return 'already';
    if (error) {
      lost('purchase_succeeded', error.code || 'insert');
      return 'lost';
    }
    return 'written';
  } catch (e) {
    lost('purchase_succeeded', e instanceof Error ? e.name : 'threw');
    return 'lost';
  }
}
