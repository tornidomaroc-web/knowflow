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
 *
 * THE LOG LINE is the evidence for switching the hook on: one per press that
 * reached Supabase, and WHY when there was no pass. `code` is Cloudflare's own
 * code from the page, `verify` its answer to our server. Everything under `seen` is the
 * page's word: a program can write what it likes there, so only known words, short
 * codes and numbers are let into the log, and nothing here decides by it.
 *
 * HOW TO COUNT IT, web and app apart. A watching page waits longer than a holding one,
 * and its student leaves for the mail app as told, so `outcome` alone misleads:
 *   passed      outcome pass (or unreachable) and waitMs at most 10000;
 *   failed      pass later than that; refused; script-blocked; end failed or time;
 *   unfinished  end left, next or box: neither, unless fails is 1 or more, then failed.
 * One student is one line, their last finished one: the lines of one visit carry
 * the same scriptMs, platform and ios. If more than one visit in five is
 * unfinished, the reading does not decide anything.
 */
import { createClient } from '@supabase/supabase-js';
import type { Platform } from '@/lib/platform';

export const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** Cloudflare's own limit on a token's length. */
export const MAX_TOKEN = 2048;
const VERIFY_MS = 3000;

export type SignupCheckOutcome = 'pass' | 'unreachable' | 'refused' | 'no-token' | 'script-blocked' | 'no-key' | 'bad-key' | 'not-saved';
export interface SignupCheckInput { email: string; token: string | null; blocked: boolean; seen?: SignupCheckSeen }

/** What the page saw of the check (`passHumanCheck`, src/lib/auth/human-check.ts). */
export interface SignupCheckSeen {
  mode: 'watch' | 'hold' | null;
  end: string | null;
  /** Cloudflare's last error code since the last line, and how many failures there were. */
  code: string | null;
  fails: number | null;
  box: boolean;
  /** Since the first touch of a field: the script ready; the token made. */
  scriptMs: number | null;
  tokenMs: number | null;
  /** From the press to the end of the check. */
  waitMs: number | null;
  /** The iPhone's iOS version, from the request. */
  ios: string | null;
}

const ENDS = ['token', 'blocked', 'failed', 'time', 'box', 'left', 'next'];
const number = (v: unknown, max: number) => (typeof v === 'number' && v >= 0 && v <= max ? Math.round(v) : null);
const word = (v: unknown, shape: RegExp) => (typeof v === 'string' && shape.test(v) ? v : null);

/**
 * From iOS 26 WebKit writes 18 in the user agent for good. Scroll-driven
 * animations arrived with 26, so the page says whether it has them.
 */
function iosVersion(userAgent: string, scrollCss: boolean): string | null {
  const v = /\((?:iPhone|iPad|iPod)[^)]* OS (\d{1,2})_/.exec(userAgent)?.[1] ?? null;
  return v === '18' && scrollCss ? '26+' : v;
}

function readSeen(raw: unknown, userAgent: string): SignupCheckSeen {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    mode: s.mode === 'watch' || s.mode === 'hold' ? s.mode : null,
    end: typeof s.end === 'string' && ENDS.includes(s.end) ? s.end : null,
    code: word(s.code, /^\d{3,6}$/),
    fails: number(s.fails, 99),
    box: s.box === true,
    scriptMs: number(s.scriptMs, 86_400_000),
    tokenMs: number(s.tokenMs, 86_400_000),
    waitMs: number(s.waitMs, 86_400_000),
    ios: iosVersion(userAgent, s.scrollCss === true),
  };
}

/** The request's body, or null when it is not one the page sends. */
export function readSignupCheck(body: unknown, userAgent = ''): SignupCheckInput | null {
  if (!body || typeof body !== 'object') return null;
  const { email, token, blocked, seen } = body as Record<string, unknown>;
  if (typeof email !== 'string' || email.length > 255 || email.indexOf('@') < 1) return null;
  const given = token === null ? null : typeof token === 'string' && token.length > 0 && token.length <= MAX_TOKEN ? token : undefined;
  if (given === undefined) return null;
  return { email, token: given, blocked: blocked === true, seen: readSeen(seen, userAgent) };
}

type Verdict = 'yes' | 'refused' | 'unreachable' | 'bad-key';
/** Why Cloudflare did not say yes to our server: its own word, or the HTTP status. */
type Why = { verify: string | null };

async function askCloudflare(secret: string, token: string, why: Why): Promise<Verdict> {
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
  if (!res.ok) why.verify = `http-${res.status}`;
  if (res.status >= 500) return 'unreachable';
  // Anything else that is not a yes is a no, an unreadable answer or a "too many
  // requests" included: flooding this route must not be a way to be let through.
  const answer = (await res.json().catch(() => null)) as { success?: unknown; 'error-codes'?: unknown } | null;
  if (answer?.success === true) return 'yes';
  const codes = Array.isArray(answer?.['error-codes']) ? answer['error-codes'] : [];
  why.verify = word(codes[0], /^[a-z-]{1,40}$/) ?? why.verify;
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

/** One check, start to finish. Leaves one log line, never the address or the token. */
export async function checkSignup(input: SignupCheckInput, platform: Platform): Promise<SignupCheckOutcome> {
  const why: Why = { verify: null };
  const outcome = await decide(input, why);
  const line = `[signup-check] ${JSON.stringify({ outcome, platform, ...input.seen, ...why })}`;
  if (outcome === 'no-key' || outcome === 'bad-key' || outcome === 'not-saved' || outcome === 'unreachable') console.error(line);
  else console.log(line);
  return outcome;
}

async function decide({ email, token, blocked }: SignupCheckInput, why: Why): Promise<SignupCheckOutcome> {
  if (!token) return blocked ? 'script-blocked' : 'no-token';
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return 'no-key';
  const verdict = await askCloudflare(secret, token, why);
  if (verdict === 'refused' || verdict === 'bad-key') return verdict;
  const written = await givePass(email, token);
  if (written === null) return 'not-saved';
  if (!written) return 'refused';
  return verdict === 'yes' ? 'pass' : 'unreachable';
}
