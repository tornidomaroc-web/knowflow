/**
 * THE HUMAN CHECK ON SIGN-UP, our server's half: asks Cloudflare whether the
 * token is good and, on a yes, writes the pass that Supabase's "Before User
 * Created" hook takes away again (supabase/migrations/20261229_signup_pass.sql).
 *
 * It decides nothing by itself. Until the owner switches the hook on, a pass is
 * a row nobody reads, and every outcome below ends in the same sign-up.
 *
 *   pass            Cloudflare said yes; the pass is written.
 *   unreachable     Cloudflare did not answer for a token we did receive: the
 *                   pass is written too. The caller cannot cause that.
 *   refused         Cloudflare said no, or this token has already given a pass.
 *   no-token        the page had none to send (too slow, not ticked).
 *   script-blocked  the page says Cloudflare's script never loaded. A program
 *                   can say the same, so it gets no pass either.
 *   no-key, bad-key our own setting is missing or wrong. No pass: that must be
 *                   seen while the hook is still off, not become a way in.
 *   not-saved       the pass could not be written.
 */
import { createClient } from '@supabase/supabase-js';
import type { Platform } from '@/lib/platform';

export const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** Cloudflare's own limit on a token's length. */
export const MAX_TOKEN = 2048;
const VERIFY_MS = 3000;

export type SignupCheckOutcome = 'pass' | 'unreachable' | 'refused' | 'no-token' | 'script-blocked' | 'no-key' | 'bad-key' | 'not-saved';
export interface SignupCheckInput { email: string; token: string | null; blocked: boolean }

/** The request's body, or null when it is not one the page sends. */
export function readSignupCheck(body: unknown): SignupCheckInput | null {
  if (!body || typeof body !== 'object') return null;
  const { email, token, blocked } = body as Record<string, unknown>;
  if (typeof email !== 'string' || email.length > 255 || email.indexOf('@') < 1) return null;
  const given = token === null ? null : typeof token === 'string' && token.length > 0 && token.length <= MAX_TOKEN ? token : undefined;
  if (given === undefined) return null;
  return { email, token: given, blocked: blocked === true };
}

type Verdict = 'yes' | 'refused' | 'unreachable' | 'bad-key';

async function askCloudflare(secret: string, token: string): Promise<Verdict> {
  let res: Response;
  try {
    res = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret, response: token }),
      cache: 'no-store',
      signal: AbortSignal.timeout(VERIFY_MS),
    });
  } catch {
    return 'unreachable';
  }
  if (res.status >= 500) return 'unreachable';
  // Anything else that is not a yes is a no, an unreadable answer or a "too many
  // requests" included: flooding this route must not be a way to be let through.
  const answer = (await res.json().catch(() => null)) as { success?: unknown; 'error-codes'?: unknown } | null;
  if (answer?.success === true) return 'yes';
  const codes = Array.isArray(answer?.['error-codes']) ? answer['error-codes'] : [];
  return codes.includes('invalid-input-secret') || codes.includes('missing-input-secret') ? 'bad-key' : 'refused';
}

/** True: written. False: this token was used. Null: it could not be written. */
async function givePass(email: string, token: string): Promise<boolean | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  try {
    const { data, error } = await createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).rpc('kf_signup_pass_give', { p_email: email, p_token: token });
    return error ? null : data === true;
  } catch {
    return null;
  }
}

/** One check, start to finish. Leaves one log line: the outcome and web or app, never the address or the token. */
export async function checkSignup(input: SignupCheckInput, platform: Platform): Promise<SignupCheckOutcome> {
  const outcome = await decide(input);
  const line = `[signup-check] ${JSON.stringify({ outcome, platform })}`;
  if (outcome === 'no-key' || outcome === 'bad-key' || outcome === 'not-saved' || outcome === 'unreachable') console.error(line);
  else console.log(line);
  return outcome;
}

async function decide({ email, token, blocked }: SignupCheckInput): Promise<SignupCheckOutcome> {
  if (!token) return blocked ? 'script-blocked' : 'no-token';
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return 'no-key';
  const verdict = await askCloudflare(secret, token);
  if (verdict === 'refused' || verdict === 'bad-key') return verdict;
  const written = await givePass(email, token);
  if (written === null) return 'not-saved';
  if (!written) return 'refused';
  return verdict === 'yes' ? 'pass' : 'unreachable';
}
