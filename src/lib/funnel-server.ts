import { after } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { signupPlatform, type FunnelPlatform, type OfferPlace } from './funnel';

/**
 * THE ONE WRITER of public.signup_platforms, public.offer_views and
 * public.pricing_views (supabase/migrations/20261231_funnel_records.sql), with
 * the service role: no student has a grant or a policy on any of them.
 *
 * NEVER THROWS, NEVER WAITED FOR. Every write runs after the answer was sent
 * (`after`), so a slow database, a refused write or a missing table changes
 * nothing for the student. What could not be written is one log line,
 * `kf-funnel-lost`, with which record and why, and no account.
 */
export type FunnelAdmin = Pick<SupabaseClient, 'from' | 'rpc'>;

function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function write(what: string, admin: FunnelAdmin | null, run: (a: FunnelAdmin) => PromiseLike<{ error: { code?: string } | null }>): Promise<boolean> {
  let why = 'no service role';
  try {
    if (admin) {
      const { error } = await run(admin);
      if (!error) return true;
      why = error.code || 'refused';
    }
  } catch (e) {
    why = e instanceof Error ? e.name : 'threw';
  }
  console.error(JSON.stringify({ tag: 'kf-funnel-lost', what, why }));
  return false;
}

/** ON CONFLICT DO NOTHING: the first word stands, whoever asks again. */
export const recordSignupPlatform = (userId: string, platform: FunnelPlatform, admin: FunnelAdmin | null = serviceClient()) =>
  write('signup-platform', admin, (a) => a.from('signup_platforms').upsert({ user_id: userId, platform }, { onConflict: 'user_id', ignoreDuplicates: true }));

/** The day is the database's own. The second sight of a place in a day is no row. */
export const recordOfferSeen = (userId: string, place: OfferPlace, platform: FunnelPlatform, admin: FunnelAdmin | null = serviceClient()) =>
  write('offer-seen', admin, (a) => a.from('offer_views').upsert({ user_id: userId, place, platform }, { onConflict: 'user_id,place,day', ignoreDuplicates: true }));

export const recordPricingView = (admin: FunnelAdmin | null = serviceClient()) => write('pricing-view', admin, (a) => a.rpc('kf_pricing_view'));

/** Accounts this server has already written, so that a new student's every screen does not ask the database again. */
const noted = new Set<string>();
const NOTED_MAX = 5000;

/**
 * WHERE AN ACCOUNT WAS MADE. No one place sees every new account being made
 * (email and Apple go from the page straight to Supabase; Google comes back to
 * our callback), but each one's first signed-in request passes one of two:
 * /api/auth/callback, for Google and for a confirmation link, or the
 * dashboard's layout. Both call this, and the primary key keeps the first.
 *
 * Never throws, for a page or a sign-in stands behind it.
 */
export function noteSignupPlatform(user: Parameters<typeof signupPlatform>[0] & { id: string }, get: (name: string) => string | null | undefined): void {
  try {
    if (noted.has(user.id)) return;
    const platform = signupPlatform(user, get, Date.now());
    if (!platform) return;
    after(async () => {
      if (!(await recordSignupPlatform(user.id, platform))) return;
      if (noted.size >= NOTED_MAX) noted.clear();
      noted.add(user.id);
    });
  } catch {
    // Not worth a sign-in.
  }
}
