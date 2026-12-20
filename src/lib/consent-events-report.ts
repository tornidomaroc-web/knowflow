import { readConsentEvent, type ConsentEvent, type ConsentEventInput, type ConsentTrigger } from './consent-events';

/**
 * THE BROWSER HALF OF THE PERMISSION SHEET'S EVENTS (src/lib/consent-events.ts).
 *
 * `reportConsentEvent` sends one event and returns at once. It is never
 * awaited, never throws and reads no answer: the sheet, the upload and the
 * page do exactly what they did, whether the event arrives, is refused, or the
 * table does not exist yet. `keepalive` lets an event sent just before a
 * navigation still leave. The twin of src/lib/iap/report.ts.
 */
export const CONSENT_EVENT_PATH = '/api/consent/event';

export function reportConsentEvent(
  event: ConsentEvent,
  trigger: ConsentTrigger,
  detail: string | null = null,
  fetcher: typeof fetch = fetch,
  /** Called when the route answers 401: no session, so the row was not written (the provider holds it, below). */
  onSignedOut?: () => void
): void {
  try {
    const sending = fetcher(CONSENT_EVENT_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, trigger, detail }),
      credentials: 'same-origin',
      keepalive: true,
    });
    // A rejected request is nothing to the student.
    if (sending && typeof sending.then === 'function') {
      sending.then(
        (res) => {
          try { if (res && res.status === 401) onSignedOut?.(); } catch { /* nothing */ }
        },
        () => {},
      );
    }
  } catch {
    // Nothing: an event is never a reason for anything to fail.
  }
}

/**
 * AN EVENT WITH NO SESSION cannot be written when it happens: the route takes
 * the account from the session, and there is none. The "save failed" that
 * found the session gone, and any event the route refused with 401, is noted
 * here, in the tab's sessionStorage, with the id of the account the page was
 * drawn for, and sent by the next dashboard page that is drawn for THE SAME
 * account (the student signed in again). Another account, or a tab that is
 * closed, and it is dropped. At most a few, codes only.
 *
 * KNOWN: a held event is written with the time it is SENT (the table's
 * created_at), not the time it happened; the body carries no client time, on
 * purpose (nothing a client says about time is trusted). Read held rows as
 * "happened before the next sign-in".
 */
const PENDING_KEY = 'kf-consent-pending';
const PENDING_MAX = 6;

type Pending = ConsentEventInput & { uid: string };

function readPending(): Pending[] {
  try {
    const raw = globalThis.sessionStorage?.getItem(PENDING_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return list.flatMap((p) => {
      const input = readConsentEvent(p);
      const uid = p && typeof p === 'object' ? (p as { uid?: unknown }).uid : null;
      return input && typeof uid === 'string' && uid ? [{ ...input, uid }] : [];
    });
  } catch {
    return [];
  }
}

export function holdConsentEvent(uid: string, event: ConsentEvent, trigger: ConsentTrigger, detail: string | null = null): void {
  try {
    const input = readConsentEvent({ event, trigger, detail });
    if (!input || !uid) return;
    const next = [...readPending(), { ...input, uid }].slice(-PENDING_MAX);
    globalThis.sessionStorage?.setItem(PENDING_KEY, JSON.stringify(next));
  } catch {
    // Storage refused (private mode, a full quota): the event is lost, nothing else.
  }
}

/** Sends what was held for `uid` and forgets everything held. Returns how many were sent. */
export function flushConsentEvents(uid: string, fetcher: typeof fetch = fetch): number {
  let held: Pending[] = [];
  try {
    held = readPending();
    globalThis.sessionStorage?.removeItem(PENDING_KEY);
  } catch {
    return 0;
  }
  const mine = held.filter((p) => p.uid === uid);
  for (const p of mine) reportConsentEvent(p.event, p.trigger, p.detail, fetcher);
  return mine.length;
}
