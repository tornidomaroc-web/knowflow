import type { SupabaseClient, User } from '@supabase/supabase-js';
import { AI_CONSENT_WITHDRAWN } from '@/lib/ai-consent';

/**
 * THE OWNER OF AN ADDRESS TAKES THEIR ACCOUNT BACK.
 *
 * With "Confirm email" OFF, anyone can sign up with a student's address and be
 * signed in at once. When the student then enters with Google or Apple, the
 * auth server links them to that same account and, because it counts as
 * confirmed, leaves the first person's password and sessions working. (With
 * the setting ON it removes them itself: `password-replaced.ts`.) Measured on
 * v2.200.0, both settings: scripts/verify-signup-confirm.mjs.
 *
 * So the first Google or Apple session on an account whose address was never
 * proven CLAIMS it: second factors removed, password replaced by a random one,
 * every other session ended, the AI permission asked again. The student's own
 * session stays.
 *
 * WHAT DECIDES, AND WHY NONE OF IT CAN BE FORGED BY THE FIRST PERSON:
 * - the email identity's `identity_data.email_verified`, which only opening a
 *   mail sent to that address sets, PROVIDED Supabase's "Secure email change"
 *   is OFF. With it ON and confirm-email OFF, the server accepts the link it
 *   mailed to the OLD address alone, so an account could be moved onto a
 *   student's address and look proven. Turn it off at least a day before
 *   confirm-email. NOT `user_metadata.email_verified` nor
 *   `email_confirmed_at`: both say "yes" for every account once the setting
 *   is off;
 * - THIS session's sign-in method, in the access token. Without it the first
 *   person's own page load would throw the student out;
 * - `app_metadata`, which only the service role writes, holds the "done" mark.
 *   In `user_metadata` the first person could write it in advance.
 *
 * SECOND FACTORS. KnowFlow offers none, but the auth server lets any session
 * enrol one, and then refuses a password change from a session without it. One
 * enrolled by the first person would block this claim AND the reset by mail.
 *
 * SOMEONE ELSE'S IDENTITY (`isTampered`). Any session can also attach its own
 * Google or Apple account through the token endpoint, whatever the "manual
 * linking" setting says, and no route removes it for us. Such an account cannot
 * be cleaned: the identity would always lead back in. If the account was born
 * with confirm-email off (`bornConfirmed`), nobody ever proved its address: it
 * is deleted, in the app's own order (account-deletion/orchestrate.ts), and the
 * student starts a fresh one. Any other is only closed, its files kept, and
 * left for the operator.
 *
 * AN ADDRESS CHANGE LEFT PENDING outlives a new password: the server keeps the
 * wanted address, and anyone may ask for its link again without signing in. The
 * service role setting the account's own address again is what clears it.
 *
 * WHAT REMAINS: an access token already issued is accepted by the database's
 * own API until it expires (an hour by default). It cannot be renewed.
 */
export const CLAIMED_KEY = 'kf_claimed_at';

/** The sign-in methods in an access token already accepted by the auth server. */
export function sessionMethods(accessToken: string | null | undefined): string[] {
  try {
    const payload = JSON.parse(Buffer.from(String(accessToken).split('.')[1], 'base64url').toString('utf8'));
    return Array.isArray(payload.amr) ? payload.amr.map((a: { method?: unknown }) => String(a?.method)) : [];
  } catch {
    return [];
  }
}

const isMail = (provider: string) => provider === 'email' || provider === 'phone';

const mailIdentity = (user: User) => (user.identities ?? []).find((i) => i?.provider === 'email');
const settled = (user: User) => !!user.app_metadata?.[CLAIMED_KEY];
const unproven = (user: User) => mailIdentity(user)?.identity_data?.email_verified !== true;

/**
 * Confirmed by the server at the very moment it was made: confirm-email was off
 * and no mail was opened. Both times are the server's own and no password or
 * address change touches them, unlike `confirmation_sent_at`, which a password
 * change empties.
 */
export function bornConfirmed(user: User): boolean {
  const gap = Date.parse(user.email_confirmed_at ?? '') - Date.parse(user.created_at);
  return Math.abs(gap) < 2000;
}

/**
 * An identity that is not the account's address, on an account nobody has
 * claimed. A PROVEN address counts only on an account born confirmed: there the
 * first person can have moved it since. On an older one it is an honest
 * student's, whose Google address simply changed.
 */
export function isTampered(user: User | null | undefined): boolean {
  if (!user || settled(user) || !mailIdentity(user)) return false;
  const own = (user.email ?? '').toLowerCase();
  return (user.identities ?? []).some(
    (i) =>
      i && !isMail(i.provider) &&
      String(i.identity_data?.email ?? '').toLowerCase() !== own &&
      (unproven(user) || bornConfirmed(user))
  );
}

/** The account half of the test: cheap, read from the user already in hand. */
export function mayNeedClaim(user: User | null | undefined): boolean {
  if (!user || settled(user) || !mailIdentity(user)) return false;
  return isTampered(user) || (unproven(user) && (user.identities ?? []).some((i) => i && !isMail(i.provider)));
}

export function needsClaim(user: User | null | undefined, accessToken: string | null | undefined): boolean {
  return mayNeedClaim(user) && sessionMethods(accessToken).includes('oauth');
}

/**
 * A reset link was opened. Opening it proves the address, so an account nobody
 * had proven is claimed BEFORE the form shows: saving a new password alone would
 * leave whatever the first person attached or left pending. The same for a
 * second factor, with which the server would refuse the new password. The form
 * then saves the student's own.
 */
export function resetNeedsClaim(user: User | null | undefined): boolean {
  if (!user) return false;
  return (user.factors?.length ?? 0) > 0 || isTampered(user) || (!settled(user) && !!mailIdentity(user) && unproven(user));
}

/** 32 random bytes, plus one of each kind a password rule may ask for. */
function randomPassword(): string {
  return Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(32))).toString('base64url') + 'aA1!';
}

/**
 * `claimed`: done, this session lives. `signed-out`: every session ended, this
 * one too; the student signs in once more. `failed`: nothing is settled and the
 * next page load tries again.
 */
export type ClaimResult = { result: 'claimed' | 'signed-out' | 'failed'; user?: User };

export type ClaimTools = {
  /** The service role. */
  admin: SupabaseClient;
  /** Deletes the account in the app's own order; false when it could not. */
  remove: (user: User) => Promise<boolean>;
  /** Longer than one password request takes on the auth server. */
  pauseMs?: number;
};

export async function claimAccount(student: SupabaseClient, tools: ClaimTools | null, userId: string): Promise<ClaimResult> {
  const say = (step: string, error?: { code?: string; message?: string } | null) =>
    console.error('[auth/claim]', { user_id: userId, step, error: error?.code ?? error?.message ?? null });
  if (!tools) {
    say('no service role');
    return { result: 'failed' };
  }
  const { admin } = tools;
  const read = async () => (await admin.auth.admin.getUserById(userId)).data?.user ?? null;
  const dropFactors = async () => {
    const { data, error } = await admin.auth.admin.mfa.listFactors({ userId });
    if (error) return error;
    for (const f of data?.factors ?? []) {
      const { error: e } = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId });
      if (e) return e;
    }
    return null;
  };
  /** The student's own session, so the auth server ends every OTHER one; the service role, which ends all, if refused. */
  let kept = true;
  const replacePassword = async () => {
    if (kept) {
      const { error } = await student.auth.updateUser({ password: randomPassword(), data: AI_CONSENT_WITHDRAWN });
      if (!error) return null;
      say('own session refused', error);
      kept = false;
    }
    return (await admin.auth.admin.updateUserById(userId, { password: randomPassword(), user_metadata: AI_CONSENT_WITHDRAWN })).error;
  };
  const closeTampered = async (user: User): Promise<ClaimResult> => {
    const removed = bornConfirmed(user) && (await tools.remove(user));
    // Banned too: the attached identity would still sign in.
    if (!removed) await admin.auth.admin.updateUserById(userId, { password: randomPassword(), ban_duration: '87600h' });
    say(removed ? 'tampered account deleted' : 'TAMPERED ACCOUNT CLOSED, NEEDS THE OPERATOR');
    return { result: 'signed-out' };
  };

  const before = await read();
  if (!before) {
    say('read');
    return { result: 'failed' };
  }
  if (isTampered(before)) return closeTampered(before);

  // Factors first: a service role that does not work stops everything before the password changes.
  // The address after the password: by then no session is left to ask for another change.
  const pass = async () =>
    (await dropFactors()) ?? (await replacePassword()) ?? (await admin.auth.admin.updateUserById(userId, { email: before.email })).error;
  let error = await pass();
  if (error) {
    say('first pass', error);
    return { result: 'failed' };
  }
  // Twice, with a pause: the auth server does not lock the account while it
  // works, so a password request already on its way from the first person can
  // land after ours. None can start once their sessions are gone.
  await new Promise((r) => setTimeout(r, tools.pauseMs ?? 2000));
  error = await pass();
  if (error) {
    say('second pass', error);
    return { result: 'failed' };
  }
  // What they managed to do between the student's sign-in and now.
  const now = await read();
  if (!now) {
    say('second read');
    return { result: 'failed' };
  }
  if (isTampered(now)) return closeTampered(now);

  // The mark last: until it is written, the next page load does all this again.
  const mark = { app_metadata: { [CLAIMED_KEY]: new Date().toISOString() } };
  const done = await admin.auth.admin.updateUserById(userId, mark);
  if (done.error) {
    const again = await admin.auth.admin.updateUserById(userId, mark);
    if (again.error) say('mark', again.error);
  }
  console.log('[auth/claim] claimed', { user_id: userId, kept });
  return kept ? { result: 'claimed', user: now } : { result: 'signed-out' };
}
