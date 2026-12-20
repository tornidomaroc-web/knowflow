import type { Locale } from '@/lib/i18n';

/**
 * THE AI PERMISSION SHEET'S EVENTS (commercial gap, step 3).
 *
 * 45 accounts made a subject and never gave the AI permission, and nothing on
 * record says whether they saw the sheet (src/components/ai-consent/
 * AiConsentProvider.tsx) and pressed "Not now", or never reached an AI action
 * at all: before this, only "I agree" left a trace (`user_metadata.ai_consent`).
 * These events split them.
 *
 * Pure: no React, no network, no database. The browser sends an event with
 * `reportConsentEvent` (src/lib/consent-events-report.ts), the route
 * `POST /api/consent/event` checks it with `readConsentEvent` and writes one
 * row to `public.ai_consent_events` with the service role
 * (supabase/migrations/20261220_ai_consent_events.sql, the same lists). No
 * student can read or write that table, their own rows included.
 *
 * WHAT A ROW MAY HOLD: the account's id (from the session, never from the
 * body), the event's name, what opened the sheet, and one short code. All
 * three are closed lists: there is no free text anywhere, so no file name, no
 * question, no error message, no address can reach the table. Never the
 * content of a material, a question, a name or an email.
 */

/** Every event. */
export const CONSENT_EVENTS = [
  // The sheet opened. detail: `first` (no permission on the account) or
  // `photos-again` (a version-1 permission asked once more for the camera).
  'sheet_shown',
  // "I agree" pressed AND saved.
  'agreed',
  // The student declined. detail: `button` ("Not now") or `escape` (the key).
  'not_now',
  // A second ask arrived while the sheet was open and answered the first "no"
  // (src/components/ai-consent/AiConsentProvider.tsx, `ensure`). No student press.
  'superseded',
  // "I agree" pressed, the permission NOT saved. detail: SAVE_FAILURES.
  'save_failed',
  // The drop zone's file tile, pressed by an account without the permission,
  // whether or not a file is then picked and the sheet follows. detail: which
  // control (the names of its `data-kf-upload` attribute).
  'file_tile_pressed',
] as const;
export type ConsentEvent = (typeof CONSENT_EVENTS)[number];

/** What opened the sheet (or, for `file_tile_pressed`, which way the file was to come). */
export const CONSENT_TRIGGERS = ['upload', 'camera', 'sample', 'ask', 'summary', 'quiz', 'settings'] as const;
export type ConsentTrigger = (typeof CONSENT_TRIGGERS)[number];

/**
 * Why "I agree" was not saved (src/lib/ai-consent-save.ts, `saveConsent`):
 * `no_session` the browser holds no session (an expired or revoked refresh
 * token); `http_<status>` the auth server answered that status; `network` the
 * request itself failed.
 */
export const SAVE_FAILURE = /^(no_session|network|http_[1-5]\d\d)$/;
export type SaveResult = 'ok' | 'no_session' | 'network' | `http_${number}`;

/**
 * The failures that only signing in again can end: no session in the browser,
 * or a token the auth server refuses. Every retry of "I agree" fails the same
 * way, so the sheet says so instead of "please try again" (finding F1 of the
 * study, docs/copy-drafts/ai_consent_events.md).
 */
export function isSessionGone(result: SaveResult): boolean {
  return result === 'no_session' || result === 'http_401' || result === 'http_403';
}

/** The codes each event may carry; null where the event takes none. */
const DETAILS: Record<ConsentEvent, readonly string[] | RegExp | null> = {
  sheet_shown: ['first', 'photos-again'],
  agreed: null,
  not_now: ['button', 'escape'],
  superseded: null,
  save_failed: SAVE_FAILURE,
  file_tile_pressed: ['tile', 'add', 'sheet-file', 'sheet-camera'],
};

/** One event as the route accepts it. */
export interface ConsentEventInput {
  event: ConsentEvent;
  trigger: ConsentTrigger;
  detail: string | null;
}

/**
 * The body of a POST, checked. Null (nothing is written) when the event or
 * the trigger is not one of the lists, or the detail is not one of the
 * event's codes. A detail on an event that takes none is dropped.
 */
export function readConsentEvent(body: unknown): ConsentEventInput | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as { event?: unknown; trigger?: unknown; detail?: unknown };
  if (typeof b.event !== 'string' || !(CONSENT_EVENTS as readonly string[]).includes(b.event)) return null;
  if (typeof b.trigger !== 'string' || !(CONSENT_TRIGGERS as readonly string[]).includes(b.trigger)) return null;
  const event = b.event as ConsentEvent;
  const allowed = DETAILS[event];
  if (allowed === null) return { event, trigger: b.trigger as ConsentTrigger, detail: null };
  const detail = typeof b.detail === 'string' ? b.detail : '';
  const ok = Array.isArray(allowed) ? allowed.includes(detail) : (allowed as RegExp).test(detail);
  return ok ? { event, trigger: b.trigger as ConsentTrigger, detail } : null;
}

/** About this many rows for one account in any 24 hours; further events are dropped (consent-events-server.ts says why "about"). */
export const CONSENT_EVENTS_PER_DAY = 100;

/**
 * DRAFT COPY, awaiting the owner (docs/copy-drafts/ai_consent_events.md): the
 * line the sheet shows when "I agree" could not be saved because the session
 * is gone. Kept out of the dictionaries until approved, as every draft is
 * (scripts/verify-arabic-copy.mjs counts their leaves). The button under it
 * reuses the approved `nav.signIn`.
 */
export const SIGNED_OUT_LINE: Record<Locale, string> = {
  en: 'You are signed out, so your answer was not saved and nothing was sent. Sign in again, then try once more.',
  ar: 'تم تسجيل خروجك، لذا لم تُحفظ إجابتك ولم يُرسَل شيء. سجّل الدخول من جديد، ثم حاول مرة أخرى.',
};

/**
 * What the sheet needs to send a signed-out student to sign in again: the
 * locale's login page (a full page load), the approved `nav.signIn` as the
 * button, and the DRAFT line above it.
 */
export function consentSignIn(locale: Locale, button: string): { href: string; button: string; line: string } {
  return { href: `/${locale}/login`, button, line: SIGNED_OUT_LINE[locale] };
}
