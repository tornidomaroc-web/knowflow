import { authErrorKey, type AuthErrorKey, type AuthErrorLike } from '@/lib/auth/auth-error';

/**
 * WHAT A SIGN-UP ANSWER MEANS, the same words with "Confirm email" ON or OFF,
 * so the owner can turn the setting either way with no deploy.
 *
 * - a session (OFF): signed in;
 * - no session (ON): a mail was sent, EXCEPT for an address that already has a
 *   confirmed account. The auth server then sends nothing and answers with a
 *   made-up user holding no identities; saying "we sent a link" would be false;
 * - `user_already_exists` (OFF): the same fact, said by a code;
 * - "you can only request this after N seconds" (ON): a mail left for this very
 *   address less than a minute ago, so "check your inbox" is still the truth.
 */
type SignupAnswer = {
  data: { user: { identities?: unknown[] | null } | null; session: unknown } | null;
  error: (AuthErrorLike & { message?: string | null }) | null | undefined;
};

export type SignupOutcome = 'signed-in' | 'check-inbox' | AuthErrorKey;

/**
 * How many seconds until the auth server mails this address again, when it
 * refuses because it has just done so; null for every other answer.
 *
 * THE ONE PLACE THAT READS THE SERVER'S ENGLISH (auth-error.ts forbids it
 * elsewhere). It gives this and the project's hourly limit, where NO mail was
 * sent, the same status and the same code; only the sentence tells them apart. It is
 * never shown. Should the server reword it, the page is back to its error
 * sentence, and scripts/verify-signup-check.mjs, which asks the real server, is red.
 */
export function mailedSecondsLeft(error: SignupAnswer['error']): number | null {
  if (error?.code !== 'over_email_send_rate_limit') return null;
  const m = /\bafter (\d{1,5}) seconds?\b/.exec(error.message ?? '');
  return m ? Number(m[1]) : null;
}

export function signupOutcome({ data, error }: SignupAnswer): SignupOutcome {
  if (mailedSecondsLeft(error) !== null) return 'check-inbox';
  if (error) return authErrorKey(error, 'signup');
  if (data?.session) return 'signed-in';
  if (Array.isArray(data?.user?.identities) && data.user.identities.length === 0) return 'accountExists';
  return 'check-inbox';
}
