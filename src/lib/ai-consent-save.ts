import type { createClient } from '@/lib/supabase/client';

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
  try {
    const { data: held } = await supabase.auth.getSession();
    const token = held.session?.access_token;
    if (!token) return false;
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json;charset=UTF-8',
      },
      body: JSON.stringify({ data }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
