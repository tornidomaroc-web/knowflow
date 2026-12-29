import { createClient as createAdminClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { claimAccount, mayNeedClaim, needsClaim, type ClaimResult, type ClaimTools } from '@/lib/auth/claim-account';

/** The service role and the account deletion, server side only. */
export function claimTools(): ClaimTools | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const admin: SupabaseClient = createAdminClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    admin,
    remove: async (user) => {
      // Loaded only here: the billing client refuses to load without its key, and no sign-in may depend on that.
      const [{ deleteAccount, deletionFailed }, { paddleClient }] = await Promise.all([import('@/lib/account-deletion/orchestrate'), import('@/lib/paddle')]);
      const gone = await deleteAccount(admin, paddleClient, user.id, user.email ?? '');
      if (deletionFailed(gone)) console.error('[auth/claim] delete', { user_id: user.id, stage: gone.stage, reason: gone.reason });
      return gone.ok;
    },
  };
}

/**
 * The dashboard's half of the claim (claim-account.ts). Google passes
 * /api/auth/callback, which claims at once; Sign in with Apple in the app never
 * does, and a claim that failed there is retried here. Every other page load
 * stops at `mayNeedClaim`, which asks the auth server nothing.
 */
export async function claimOnDashboard(user: User): Promise<ClaimResult | null> {
  if (!mayNeedClaim(user)) return null;
  try {
    const supabase = await createClient();
    // The token only: `getRequestUser()` has just had the auth server accept it.
    const { data } = await supabase.auth.getSession();
    if (!needsClaim(user, data.session?.access_token)) return null;
    return await claimAccount(supabase, claimTools(), user.id);
  } catch (e) {
    console.error('[auth/claim] threw', { user_id: user.id, error: e instanceof Error ? e.message : String(e) });
    return { result: 'failed' };
  }
}
