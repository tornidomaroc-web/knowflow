import { purchaseLinksAllowed, type Platform } from '@/lib/platform';

/**
 * WHERE SIGNING IN RETURNS (web limit offer). A visitor who presses the Pro
 * button on /pricing without a session is sent to sign in, and used to be left
 * on the dashboard afterwards, to find the page again alone.
 *
 * What travels is a KEY of the closed list below, never an address:
 * `?next=pricing` on our own pages, the same word in a short cookie across
 * Google, the same word in the account's metadata for the confirmation link.
 * Every reader passes it through `readNext`, which answers one of the keys or
 * null, so a hand-written link, cookie or metadata value cannot send anyone
 * anywhere: the path is always one written here, on this origin.
 *
 * Never inside the app: /pricing sells outside in-app purchase (Apple 3.1.1),
 * so `readNext` asks `purchaseLinksAllowed` and a shell always gets null. The
 * middleware sends a shell away from /pricing as well.
 */
export type NextKey = 'pricing';

const TARGETS: Record<NextKey, string> = { pricing: '/pricing' };

/** Google's way back: its return address is on an allow list, so nothing may be added to it. */
export const NEXT_COOKIE = 'kf-next';
const COOKIE_SECONDS = 600;

/** One of the keys, or null: whatever the address, the cookie or the metadata held. */
export function readNext(value: unknown, platform: Platform): NextKey | null {
  return value === 'pricing' && purchaseLinksAllowed(platform) ? value : null;
}

/** The path (no locale) a sign-in ends on: the dashboard unless a key says otherwise. */
export function nextPath(next: NextKey | null): string {
  return next ? TARGETS[next] : '/dashboard';
}

/** One of our own links, carrying the key when there is one. */
export function withNext(href: string, next: NextKey | null): string {
  return next ? `${href}?next=${next}` : href;
}

/** The key of the page the visitor is on, for the header's sign-in links. */
export function nextFromPage(pathname: string, locale: string): NextKey | null {
  return pathname === `/${locale}${TARGETS.pricing}` ? 'pricing' : null;
}

/** Just before leaving for Google. Without a key, one left by an attempt that was given up is dropped. */
export function rememberNext(next: NextKey | null): void {
  const secure = window.location.protocol === 'https:' ? '; secure' : '';
  if (next) document.cookie = `${NEXT_COOKIE}=${next}; path=/; max-age=${COOKIE_SECONDS}; samesite=lax${secure}`;
  else if (document.cookie.includes(`${NEXT_COOKIE}=`)) document.cookie = `${NEXT_COOKIE}=; path=/; max-age=0; samesite=lax${secure}`;
}
