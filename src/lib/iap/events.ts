/**
 * THE PAYWALL'S EVENTS (commercial gap, step 2): what a signed-in student did
 * on the way to Pro inside the iOS app, so a purchase that never happens can
 * be told apart: nobody opened the paywall, the price never loaded, nobody
 * pressed Subscribe, the App Store sheet was cancelled, or StoreKit failed.
 * Before this, only a COMPLETED purchase left a row (`apple_subscriptions`).
 *
 * Pure: no React, no network, no database. The client sends an event with
 * `reportIapEvent` (src/lib/iap/report.ts), the route
 * `POST /api/iap/event` checks it with `readIapEvent` and writes one row to
 * `public.iap_events` with the service role
 * (supabase/migrations/20261220_iap_events.sql). No student can read or write
 * that table, their own rows included.
 *
 * WHAT A ROW MAY HOLD: the account's id (from the session, never from the
 * body), the event's name, where the paywall was opened from, and one short
 * detail. The names and the places are closed lists. The detail is either a
 * code from this file or, for a failure, the message StoreKit handed the web
 * code, passed through `iapEventDetail`: no address, no email, no long run of letters and
 * digits (a token, a receipt, a signed transaction), no identifier, cut to
 * 120 characters. Never a name, a price, a product's signed data or a body.
 */

/** Every event, in the order a visit can produce them. */
export const IAP_EVENTS = [
  'paywall_opened',
  'products_loaded',
  'products_unavailable',
  'subscribe_pressed',
  'purchase_succeeded',
  'purchase_cancelled',
  'purchase_failed',
  'purchase_pending',
  'purchase_unverified',
  'restore_pressed',
  'restore_result',
] as const;
export type IapEvent = (typeof IAP_EVENTS)[number];

/**
 * `purchase_succeeded` IS THE SERVER'S ALONE. The paywall used to send it, so
 * a purchase approved later (Ask to Buy), or verified later (a failed first
 * verify, a restore, Apple's own notification), turned Pro on and left no
 * event: the funnel could say 0 purchases when somebody had bought. It is now
 * written where the subscription is saved (src/lib/apple-iap/handlers.ts,
 * `onPurchase`; `recordPurchase` in src/lib/iap/events-server.ts). The route
 * refuses it from a client, so a page loaded before this change cannot count
 * the same purchase a second time, and nobody can claim one.
 */
export type IapClientEvent = Exclude<IapEvent, 'purchase_succeeded'>;

const isClientEvent = (value: string): value is IapClientEvent =>
  value !== 'purchase_succeeded' && (IAP_EVENTS as readonly string[]).includes(value);

/**
 * A purchase the server has just saved, for its one `purchase_succeeded` row.
 *
 * `how` is the row's detail, and says which request counted it first: `press`,
 * the student's press on Subscribe (kept as null, as these rows always were);
 * `later`, the app at a later opening, or Restore Purchases; `apple`, Apple's
 * notification, which can also be first by a moment while the student is
 * still on the paywall.
 */
export interface IapPurchase {
  userId: string;
  environment: string;
  transactionId: string;
  /** Apple's time of the purchase, in milliseconds; null when it was not named. */
  purchasedAt: number | null;
  how: 'press' | 'later' | 'apple';
}

/**
 * Where a paywall visit started: the screen whose link was pressed (the link
 * notes it in the tab's sessionStorage, src/lib/iap/report.ts; the paywall's
 * address carries nothing). `direct` is a visit with no note: a reload, a
 * link from a page loaded before this change.
 */
export const IAP_SOURCES = [
  'home',
  'settings',
  'limit-subjects',
  'limit-files',
  'refusal-ask',
  'refusal-upload',
  'refusal-camera',
  'refusal-summary',
  'refusal-quiz',
  'direct',
] as const;
export type IapSource = (typeof IAP_SOURCES)[number];

/** A noted place, checked: the place, or `direct` for anything else. */
export function readIapSource(value: unknown): IapSource {
  return typeof value === 'string' && (IAP_SOURCES as readonly string[]).includes(value) ? (value as IapSource) : 'direct';
}

/** The longest detail a row holds; the SQL check is the same number. */
export const IAP_DETAIL_MAX = 120;

/** An address: StoreKit's errors can quote one (an NSError's failing URL), and its query can carry anything. */
const URL_LIKE = /[a-z][a-z0-9+.-]*:\/\/\S+/gi;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const EMAIL = /[^\s@<>()[\]]+@[^\s@<>()[\]]+/g;
/** 24 or more characters with no space: a token, a receipt, a signed transaction, a key. */
const LONG_RUN = /[A-Za-z0-9_\-+/=.:%]{24,}/g;
const DIGITS = /\d{7,}/g;

/**
 * A failure message made safe to keep. Applied in the browser before sending
 * AND by the route before writing, so a client that skips it gains nothing.
 * Returns null for anything that is not a non-empty string.
 */
export function iapEventDetail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw
    .replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ')
    .replace(URL_LIKE, '[url]')
    .replace(UUID, '[id]')
    .replace(EMAIL, '[email]')
    .replace(LONG_RUN, '[long]')
    .replace(DIGITS, '[n]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, IAP_DETAIL_MAX)
    .trim();
  return clean || null;
}

/** The message of whatever a rejected native call threw, or null. */
export function failureMessage(thrown: unknown): string | null {
  if (typeof thrown === 'string') return thrown;
  if (thrown && typeof thrown === 'object') {
    const t = thrown as { message?: unknown; errorMessage?: unknown; code?: unknown };
    const message = typeof t.message === 'string' && t.message ? t.message : typeof t.errorMessage === 'string' ? t.errorMessage : '';
    const code = typeof t.code === 'string' && t.code ? t.code : '';
    if (message && code && !message.includes(code)) return `${code}: ${message}`;
    return message || code || null;
  }
  return null;
}

/** One event as the route accepts it. */
export interface IapEventInput {
  event: IapClientEvent;
  source: IapSource;
  detail: string | null;
}

/**
 * The body of a POST, checked. Null when the event is not one of the list, or
 * is the server's own (`purchase_succeeded`): nothing is written. An unknown place becomes `direct`; the detail is
 * cleaned again here whatever the client did.
 */
export function readIapEvent(body: unknown): IapEventInput | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as { event?: unknown; source?: unknown; detail?: unknown };
  if (typeof b.event !== 'string' || !isClientEvent(b.event)) return null;
  return { event: b.event, source: readIapSource(b.source), detail: iapEventDetail(b.detail) };
}

/** About this many rows for one account in any 24 hours; further events are dropped, silently (events-server.ts says why "about"). */
export const IAP_EVENTS_PER_DAY = 200;
