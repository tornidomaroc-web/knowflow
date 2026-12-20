import type { createClient } from '@/lib/supabase/client';
import type { SaveResult } from '@/lib/consent-events';

/**
 * Writes the AI permission (or its withdrawal) to the account WITHOUT
 * rewriting the session cookies (2026-12-16).
 *
 * `supabase.auth.updateUser` does two things: PUT /auth/v1/user, and a rewrite
 * of the stored session around the new user object. A Google session is two
 * cookies (`….0`, `….1`), the permission lands inside the first one and moves
 * every byte after it, and the request the student was waiting for (the sample
 * file, a question, an upload) leaves the moment this resolves. A server that
 * is sent the new `.0` with the old `.1` reads a torn session.
 *
 * Nothing needs that rewrite: every reader of the permission asks the auth
 * server with `getUser()` (src/lib/ai-consent.ts), so the copy in the cookie
 * is never consulted. The same endpoint, the student's own token, no cookie
 * write. `getSession()` still refreshes an expired session first.
 */
export async function saveConsentToAccount(
  supabase: Pick<ReturnType<typeof createClient>, 'auth'>,
  data: Record<string, unknown>,
): Promise<boolean> {
  return (await saveConsent(supabase, data)) === 'ok';
}

/**
 * The same write, saying WHY it failed (commercial gap, step 3): the sheet
 * tells a student whose session is gone to sign in again instead of "please
 * try again" forever (`isSessionGone`), and the reason is one of the sheet's
 * events (src/lib/consent-events.ts, `save_failed`).
 *
 * "Gone" must really be gone, or a student who is still signed in is sent to
 * sign in (the review of this change):
 *   - `getSession()` does not throw when its refresh fails: it answers
 *     `{ session: null, error }`, and on a NETWORK failure
 *     (AuthRetryableFetchError) it keeps the stored session. That is
 *     `network`, not `no_session`. A throw (storage, a bug) is `network` too.
 *   - A 401 or 403 from the PUT can be a token the device's clock thinks is
 *     still fresh: one forced `refreshSession()` and one more PUT before the
 *     answer is final.
 */
export async function saveConsent(
  supabase: Pick<ReturnType<typeof createClient>, 'auth'>,
  data: Record<string, unknown>,
): Promise<SaveResult> {
  let token: string | undefined;
  try {
    const { data: held, error } = await supabase.auth.getSession();
    token = held.session?.access_token;
    if (!token) return isRetryable(error) ? 'network' : 'no_session';
  } catch {
    return 'network';
  }
  const first = await put(token, data);
  if (first !== 'http_401' && first !== 'http_403') return first;
  try {
    const { data: fresh, error } = await supabase.auth.refreshSession();
    const again = fresh.session?.access_token;
    if (!again) return isRetryable(error) ? 'network' : first;
    return await put(again, data);
  } catch {
    return 'network';
  }
}

/** A failure that says nothing about the session: no connection, a timeout, the auth server's 5xx. */
function isRetryable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { name?: unknown; status?: unknown };
  return e.name === 'AuthRetryableFetchError' || (typeof e.status === 'number' && (e.status === 0 || e.status >= 500));
}

async function put(token: string, data: Record<string, unknown>): Promise<SaveResult> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json;charset=UTF-8',
      },
      body: JSON.stringify({ data }),
    });
    if (res.ok) return 'ok';
    const status = Number(res.status);
    return Number.isInteger(status) && status >= 100 && status <= 599 ? `http_${status}` : 'network';
  } catch {
    return 'network';
  }
}
