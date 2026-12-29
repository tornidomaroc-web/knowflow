import { authErrorKey, type AuthErrorKey, type AuthErrorLike } from '@/lib/auth/auth-error';

/**
 * WHAT A SIGN-UP ANSWER MEANS, the same words with "Confirm email" ON or OFF,
 * so the owner can turn the setting either way with no deploy.
 *
 * - a session (OFF): signed in;
 * - no session (ON): a mail was sent, EXCEPT for an address that already has a
 *   confirmed account. The auth server then sends nothing and answers with a
 *   made-up user holding no identities; saying "we sent a link" would be false;
 * - `user_already_exists` (OFF): the same fact, said by a code.
 */
type SignupAnswer = {
  data: { user: { identities?: unknown[] | null } | null; session: unknown } | null;
  error: AuthErrorLike;
};

export type SignupOutcome = 'signed-in' | 'check-inbox' | AuthErrorKey;

export function signupOutcome({ data, error }: SignupAnswer): SignupOutcome {
  if (error) return authErrorKey(error, 'signup');
  if (data?.session) return 'signed-in';
  if (Array.isArray(data?.user?.identities) && data.user.identities.length === 0) return 'accountExists';
  return 'check-inbox';
}
