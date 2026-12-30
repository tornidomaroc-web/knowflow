
/**
 * WHAT AN AUTH FORM SHOWS WHEN SUPABASE REFUSES (audit cause #8, 2026-11-09:
 * GoTrue's own English sentence, "Invalid login credentials", "User already
 * registered", "Failed to fetch", reached the Arabic sign-up, sign-in and
 * new-password pages as it came).
 *
 * The forms now show a sentence of OURS, in the page's language, chosen from
 * the error's CODE. Display only: the auth calls, their handlers, the
 * callback and the confirmation flow are unchanged.
 *
 * THE ORDER IS code, then the error's class name, then the HTTP status. The
 * English message text is NEVER read: auth-js gives every reply from GoTrue
 * a code (`error_code`, or `code` under API version 2024-01-01), and the
 * errors it raises itself carry a class name (AuthRetryableFetchError when
 * the request never got an answer or got a 502, 503 or 504;
 * AuthSessionMissingError when there is no session to update). A reply with
 * no code and no known class falls back to its status (429 is a rate limit),
 * then to the generic sentence. (Sign-up reads it once before this file is
 * asked, to tell a mail sent a moment ago from the hourly limit:
 * signup-outcome.ts, `mailedSecondsLeft`.) So an Arabic screen never shows a raw English
 * sentence, whatever GoTrue answers.
 *
 * EACH FORM SHOWS ONLY WHAT IS TRUE FOR IT. A key outside the form's list
 * (an "email not confirmed" on the new-password page, say) becomes the
 * generic sentence.
 *
 * DISCLOSURE: never more than before (docs/copy-drafts/auth_errors.md has the
 * review), with one change (PR 1 of confirm-email off): sign-up now says when
 * the address already has an account. The auth server's own answer says it to
 * anyone who asks, so a vague sentence here hid nothing and left a returning
 * student stuck. Sign-in and reset still never name an account: a
 * wrong password and an unknown address are the same reply
 * (`invalid_credentials`). The send limit says nothing of an earlier mail.
 */
export type AuthForm = 'signup' | 'login' | 'reset';

export type AuthErrorKey =
  | 'invalidCredentials'
  | 'emailNotConfirmed'
  | 'weakPassword'
  | 'samePassword'
  | 'invalidEmail'
  | 'accountExists'
  | 'emailRateLimit'
  | 'requestRateLimit'
  | 'check'
  | 'checkBlocked'
  | 'sessionMissing'
  | 'network'
  | 'generic';

/** What the mapper reads from a Supabase AuthError: never its message. */
export type AuthErrorLike = { code?: string | null; name?: string | null; status?: number | null } | null | undefined;

const BY_CODE: Record<string, AuthErrorKey> = {
  invalid_credentials: 'invalidCredentials',
  email_not_confirmed: 'emailNotConfirmed',
  weak_password: 'weakPassword',
  same_password: 'samePassword',
  email_address_invalid: 'invalidEmail',
  over_email_send_rate_limit: 'emailRateLimit',
  over_request_rate_limit: 'requestRateLimit',
  session_not_found: 'sessionMissing',
  session_expired: 'sessionMissing',
  refresh_token_not_found: 'sessionMissing',
  refresh_token_already_used: 'sessionMissing',
  request_timeout: 'network',
  // Named on sign-up only (ALLOWED below; see above).
  user_already_exists: 'accountExists',
  email_exists: 'accountExists',
  identity_already_exists: 'generic',
};

const BY_NAME: Record<string, AuthErrorKey> = {
  AuthRetryableFetchError: 'network',
  AuthSessionMissingError: 'sessionMissing',
  AuthWeakPasswordError: 'weakPassword',
  // auth-js raises it before any request when the email or password is missing.
  AuthInvalidCredentialsError: 'invalidCredentials',
};

const ALLOWED: Record<AuthForm, readonly AuthErrorKey[]> = {
  signup: ['weakPassword', 'invalidEmail', 'accountExists', 'emailRateLimit', 'requestRateLimit', 'check', 'network', 'generic'],
  login: ['invalidCredentials', 'emailNotConfirmed', 'requestRateLimit', 'network', 'generic'],
  reset: ['weakPassword', 'samePassword', 'sessionMissing', 'requestRateLimit', 'network', 'generic'],
};

/** The message key for a Supabase auth error on this form. */
export function authErrorKey(error: AuthErrorLike, form: AuthForm): AuthErrorKey {
  const key = pick(error);
  // A 403 on sign-up is our own hook's: no pass from the human check
  // (supabase/migrations/20261229_signup_pass.sql). The auth server gives it no
  // code of ours, so the status says it. `checkBlocked` is the page's to choose.
  if (form === 'signup' && key === 'generic' && error?.status === 403) return 'check';
  return ALLOWED[form].includes(key) ? key : 'generic';
}

function pick(error: AuthErrorLike): AuthErrorKey {
  if (!error) return 'generic';
  if (typeof error.code === 'string' && BY_CODE[error.code]) return BY_CODE[error.code];
  if (typeof error.name === 'string' && BY_NAME[error.name]) return BY_NAME[error.name];
  if (error.status === 429) return 'requestRateLimit';
  return 'generic';
}

/** The dictionary strings a form's error box reads (approved, app v9). */
export type AuthErrorDict = {
  resetNoSession: string;
  errors: Record<Exclude<AuthErrorKey, 'sessionMissing'>, string>;
};

/**
 * The sentence for a key, in the page's language: `auth.errors[key]` from the
 * dictionary (approved by the owner 2026-11-10, docs/copy/ARABIC_STRINGS_app_v9.md).
 * `sessionMissing` reuses the approved `auth.resetNoSession`.
 */
export function authErrorText(key: AuthErrorKey, t: { auth: AuthErrorDict }): string {
  if (key === 'sessionMissing') return t.auth.resetNoSession;
  return t.auth.errors[key];
}

/** The page's sentence for a Supabase auth error on this form. */
export function authErrorMessage(error: AuthErrorLike, form: AuthForm, t: { auth: AuthErrorDict }): string {
  return authErrorText(authErrorKey(error, form), t);
}
