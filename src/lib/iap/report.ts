import { IAP_SOURCES, iapEventDetail, readIapSource, type IapClientEvent, type IapSource } from './events';

/**
 * THE BROWSER HALF OF THE PAYWALL'S EVENTS (src/lib/iap/events.ts).
 *
 * `reportIapEvent` sends one event and returns at once. It is never awaited,
 * never throws and reads no answer: the purchase, the restore and the page do
 * exactly what they did, whether the event arrives, is refused, or the table
 * does not exist yet. `keepalive` lets an event sent just before a navigation
 * still leave.
 */
export const IAP_EVENT_PATH = '/api/iap/event';

export function reportIapEvent(event: IapClientEvent, source: IapSource, detail?: string | null, fetcher: typeof fetch = fetch): void {
  try {
    const sending = fetcher(IAP_EVENT_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, source, detail: iapEventDetail(detail) }),
      credentials: 'same-origin',
      keepalive: true,
    });
    // A rejected request is nothing to the student.
    if (sending && typeof sending.catch === 'function') sending.catch(() => {});
  } catch {
    // Nothing: an event is never a reason for anything to fail.
  }
}

/**
 * WHERE THE VISIT STARTED. A link to the paywall notes its screen here when it
 * is pressed, and the paywall takes the note once when it opens. Kept in the
 * tab's sessionStorage and nowhere else, so the paywall's address stays
 * exactly `/dashboard/pro` (the proofs and the device runs find the links by
 * it). No note (a reload, a link from before this change) reads `direct`.
 */
const SOURCE_KEY = 'kf-iap-from';

export function noteIapSource(source: IapSource): void {
  try {
    if ((IAP_SOURCES as readonly string[]).includes(source)) globalThis.sessionStorage?.setItem(SOURCE_KEY, source);
  } catch {
    // Storage refused (private mode, a full quota): the visit reads `direct`.
  }
}

export function takeIapSource(): IapSource {
  try {
    const value = globalThis.sessionStorage?.getItem(SOURCE_KEY);
    globalThis.sessionStorage?.removeItem(SOURCE_KEY);
    return readIapSource(value);
  } catch {
    return 'direct';
  }
}
