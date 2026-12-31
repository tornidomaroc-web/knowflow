import type { OfferPlace } from './funnel';

/**
 * THE BROWSER'S HALF of src/lib/funnel.ts. Both senders return at once, never
 * throw and read no answer; nothing on the page waits for them.
 */
export const OFFER_SEEN_PATH = '/api/offer-seen';
export const PLANS_VIEW_PATH = '/api/plans-view';

function send(path: string, init: RequestInit, fetcher: typeof fetch, lost?: () => void): void {
  try {
    // A browser driven by a program (a test, a crawler) is not a reader.
    if (navigator.webdriver) return;
    const sending = fetcher(path, { method: 'POST', ...init });
    if (sending && typeof sending.then === 'function') sending.then((r) => { if (!r.ok) lost?.(); }, () => lost?.());
  } catch {
    // A count is never a reason for anything to fail.
  }
}

/** Told already by this page: account, place and UTC day. The database holds the rule; this only saves the requests, and forgets one that did not arrive. */
const told = new Set<string>();

export function reportOfferSeen(account: string, place: OfferPlace, fetcher: typeof fetch = fetch): void {
  const key = `${account} ${place} ${new Date().toISOString().slice(0, 10)}`;
  if (told.has(key)) return;
  told.add(key);
  // keepalive: a press on the offer leaves the page at once.
  send(OFFER_SEEN_PATH, { keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ place }), credentials: 'same-origin' }, fetcher, () => told.delete(key));
}

/** `omit`: the request carries no cookie, so the server cannot tell who read the page. The route reads none either, whatever a browser sends. */
export function reportPricingView(fetcher: typeof fetch = fetch): void {
  send(PLANS_VIEW_PATH, { credentials: 'omit' }, fetcher);
}

/** How long the button has to stay on the screen before the offer counts as seen. */
const SEEN_MS = 1000;

/**
 * Calls back when `el` has REALLY been on the screen: at least half of
 * it inside the window for a second, in a tab that is in front, and with
 * nothing over its middle (the tab bar, a sheet, the keyboard's own bar). An
 * offer below the fold, or display:none in a shell with no store, is never
 * seen. A press is proof enough by itself. It goes on watching: an app left
 * open overnight shows its offer again the next day. Returns the stop.
 */
export function onSeen(el: Element, seen: () => void): () => void {
  el.addEventListener('click', seen);
  if (typeof IntersectionObserver === 'undefined') return () => el.removeEventListener('click', seen);
  let inside = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const look = () => {
    timer = undefined;
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!top || !(el.contains(top) || top.contains(el))) return wait();
    seen();
  };
  const wait = () => {
    clearTimeout(timer);
    timer = inside && document.visibilityState === 'visible' ? setTimeout(look, SEEN_MS) : undefined;
  };
  const io = new IntersectionObserver((entries) => {
    inside = entries[entries.length - 1].intersectionRatio >= 0.5;
    wait();
  }, { threshold: 0.5 });
  io.observe(el);
  document.addEventListener('visibilitychange', wait);
  return () => {
    io.disconnect();
    clearTimeout(timer);
    el.removeEventListener('click', seen);
    document.removeEventListener('visibilitychange', wait);
  };
}
