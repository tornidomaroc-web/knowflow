/**
 * THE STEPS BEFORE A PURCHASE (supabase/migrations/20261231_funnel_records.sql):
 * where an account was made, which Pro offers were really on the screen, and
 * how often the web's /pricing is read. The paywall's own steps are
 * src/lib/iap/events.ts.
 *
 * Pure: no React, no network, no database. src/lib/funnel-report.ts is the
 * browser's half and src/lib/funnel-server.ts the only writer.
 */
import { IDENTITY_AGE_GAP_MS } from './auth/password-replaced';
import { platformFromHeaders, type Platform } from './platform';

type Read = (name: string) => string | null | undefined;

/** `app` is the iPhone and iPad app, `android` the Android shell, `web` any browser, on a phone too. The SQL check is the same list. */
export const FUNNEL_PLATFORMS = ['app', 'web', 'android'] as const;
export type FunnelPlatform = (typeof FUNNEL_PLATFORMS)[number];

/** Where this request comes from: the shell's own marker (src/lib/platform.ts), then which system the shell runs on. */
export function funnelPlatform(get: Read): FunnelPlatform {
  if (platformFromHeaders(get) !== 'native') return 'web';
  return /\bAndroid\b/i.test(get('user-agent') ?? '') ? 'android' : 'app';
}

/**
 * The key the sign-up page puts in the new account's metadata. An email
 * account needs it: the confirmation link is often opened somewhere else (an
 * account made in the app, confirmed in Safari), so the first signed-in
 * request says where the MAIL was read, not where the account was made.
 */
export const SIGNUP_PLATFORM_KEY = 'signup_platform';

/**
 * What the sign-up page puts there. App or web is the page's own platform, as
 * the server read it; which system the shell runs on is Capacitor's word, the
 * one the store and Apple bridges ask too. A shell that does not say is left out: unknown.
 */
export function signupPlatformHere(platform: Platform): { [SIGNUP_PLATFORM_KEY]?: FunnelPlatform } {
  if (platform !== 'native') return { [SIGNUP_PLATFORM_KEY]: 'web' };
  let system: unknown;
  try {
    system = (globalThis as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.();
  } catch {
    // A sign-up does not fail over this.
  }
  return system === 'ios' ? { [SIGNUP_PLATFORM_KEY]: 'app' } : system === 'android' ? { [SIGNUP_PLATFORM_KEY]: 'android' } : {};
}

/** How long after an account was made its page's word is still waited for: a student may confirm days later. */
const TOLD_MS = 30 * 24 * 60 * 60 * 1000;
/** Google and Apple sign in the moment they make the account, so the first request is the same visit. */
const SAME_VISIT_MS = 15 * 60 * 1000;

interface NewUser {
  created_at?: string;
  app_metadata?: { provider?: unknown };
  user_metadata?: Record<string, unknown>;
  identities?: { created_at?: string }[] | null;
}

/**
 * Where this account was made, or null: NOT KNOWN IS NOT GUESSED. The page's
 * own word first; without one, only an account a provider made in this very
 * visit is judged by the request. An older account, and an email account whose
 * page was loaded before this existed, stay unknown for good.
 *
 * The page's word can be forged by the student it is about, and gains nothing:
 * nothing in the app reads it back.
 */
export function signupPlatform(user: NewUser, get: Read, now: number): FunnelPlatform | null {
  const age = now - Date.parse(user.created_at ?? '');
  if (!(age < TOLD_MS)) return null;
  const told = user.user_metadata?.[SIGNUP_PLATFORM_KEY];
  if ((FUNNEL_PLATFORMS as readonly unknown[]).includes(told)) return told as FunnelPlatform;
  // An email account that never confirmed, taken over by Google or Apple with the same address, keeps its age and loses
  // its page's word (src/lib/auth/password-replaced.ts): its provider did not make it.
  const made = now - age;
  if (user.identities?.some((i) => Date.parse(i.created_at ?? '') - made > IDENTITY_AGE_GAP_MS)) return null;
  const provider = user.app_metadata?.provider;
  return (provider === 'google' || provider === 'apple') && age < SAME_VISIT_MS ? funnelPlatform(get) : null;
}

/**
 * Where a Pro offer stands. The paywall's own names for the same screens
 * (IAP_SOURCES), so "shown" and "opened from" can be read side by side, and
 * `pricing`: the web's /pricing, read by a student who is signed in and not
 * Pro. The SQL check is the same list.
 */
export const OFFER_PLACES = [
  'home',
  'settings',
  'limit-subjects',
  'limit-files',
  'refusal-ask',
  'refusal-upload',
  'refusal-camera',
  'refusal-summary',
  'refusal-quiz',
  'pricing',
] as const;
export type OfferPlace = (typeof OFFER_PLACES)[number];

/** The body of POST /api/offer-seen, checked: the place, or null and nothing is written. */
export function readOfferPlace(body: unknown): OfferPlace | null {
  const place = body && typeof body === 'object' ? (body as { place?: unknown }).place : null;
  return (OFFER_PLACES as readonly unknown[]).includes(place) ? (place as OfferPlace) : null;
}

const BOT = /bot\b|crawl|spider|slurp|headless|preview|facebookexternalhit|lighthouse|pagespeed|monitor|curl|wget|python|axios|node-fetch|undici|okhttp|java\/|go-http/i;

/**
 * Whether a request to POST /api/plans-view is a person's browser on our own
 * page, as far as a request can say. The page asks only once its script runs
 * and it is on the screen, which most bots never reach; this drops the ones
 * that say what they are, and every call from another site or from a program
 * that sends no `Origin`. What is left is held by the day's ceiling in SQL.
 */
export function countsAsPricingView(get: Read): boolean {
  // Cubot is a make of phone, not a robot.
  const agent = (get('user-agent') ?? '').replace(/cubot/gi, '');
  if (!/^Mozilla\//.test(agent) || BOT.test(agent) || funnelPlatform(get) !== 'web') return false;
  const site = get('sec-fetch-site');
  if (site && site !== 'same-origin') return false;
  try {
    return new URL(get('origin') ?? '').host === get('host');
  } catch {
    return false;
  }
}
