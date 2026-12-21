import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CONSENT_EVENTS_PER_DAY, type ConsentEventInput } from './consent-events';

/**
 * THE ONE WRITER OF public.ai_consent_events
 * (supabase/migrations/20261220_ai_consent_events.sql), with the service role:
 * no student has a grant or a policy on the table. The twin of
 * src/lib/iap/events-server.ts.
 *
 * NEVER THROWS, NEVER ANSWERS. The route calls it after its response is sent
 * (`after`), so nothing the sheet does waits for it. A row that could not be
 * written is logged with the tag `kf-consent-event-lost` (the event's name
 * and the reason) and that is all.
 *
 * ABOUT 100 ROWS FOR ONE ACCOUNT IN ANY 24 HOURS (`CONSENT_EVENTS_PER_DAY`):
 * a signed-in client that posts in a loop soon writes nothing. A real visit
 * writes two to four rows. The count and the insert are two statements, so
 * requests sent at the same instant can each pass the count: the bound is a
 * brake on a loop, not an exact ceiling (as for iap_events). If the count
 * cannot be read, nothing is written.
 */
export type ConsentEventsAdmin = Pick<SupabaseClient, 'from'>;

function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const lost = (event: string, reason: string) => console.error(JSON.stringify({ tag: 'kf-consent-event-lost', event, reason }));

export async function recordConsentEvent(
  userId: string,
  input: ConsentEventInput,
  admin: ConsentEventsAdmin | null = serviceClient(),
  now: () => number = Date.now
): Promise<'written' | 'dropped' | 'lost'> {
  try {
    if (!admin) {
      lost(input.event, 'no service role');
      return 'lost';
    }
    const since = new Date(now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await admin
      .from('ai_consent_events')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', since);
    if (countError || typeof count !== 'number') {
      lost(input.event, `count: ${countError?.message ?? 'no count'}`);
      return 'lost';
    }
    if (count >= CONSENT_EVENTS_PER_DAY) return 'dropped';
    // No `.select()`: the row is not read back.
    const { error } = await admin
      .from('ai_consent_events')
      .insert({ user_id: userId, event: input.event, source: input.trigger, detail: input.detail });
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
