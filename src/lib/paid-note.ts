/**
 * A STUDENT WHO HAS JUST PAID ON THE WEB, before the server knows it. Paddle's
 * webhook writes the plan some seconds after the payment, so until then every
 * read says Free. This is the browser's own note that THIS account has paid:
 * it keeps /pricing's button off and the dashboard's offers away, ten minutes
 * at most, and it never says anyone is Pro. Only the server says that.
 *
 * /pricing writes a second kind when it finds the account already Pro (bought
 * in the App Store, or on another device), so that a dashboard this tab drew
 * earlier is drawn again. That one never holds the button: Pro may end.
 *
 * Kept in localStorage, so a reload and a second tab have it too. Storage can
 * be refused (a private window): the note then lasts as long as this page.
 */
const PAID_NOTE = 'kf-paid';
const PAID_NOTE_MS = 10 * 60 * 1000;
let unstored: string | null = null;
const listeners = new Set<() => void>();

function write(userId: string, kind: 'paid' | 'pro') {
  const note = `${userId} ${Date.now()} ${kind}`;
  try { localStorage.setItem(PAID_NOTE, note); } catch { unstored = note; }
  listeners.forEach((f) => f());
}

export const notePaid = (userId: string) => write(userId, 'paid');
export const notePro = (userId: string) => write(userId, 'pro');

/** The note that holds for this account now, if any. */
function noteOf(userId: string): 'paid' | 'pro' | null {
  let note = unstored;
  try { note = localStorage.getItem(PAID_NOTE) ?? unstored; } catch { /* see above */ }
  const [who, at, kind] = (note ?? '').split(' ');
  const age = Date.now() - Number(at);
  if (who !== userId || !(age >= 0 && age < PAID_NOTE_MS)) return null;
  return kind === 'pro' ? 'pro' : 'paid';
}

/** This account has just paid: /pricing does not sell to it again. */
export const paidLately = (userId: string): boolean => noteOf(userId) === 'paid';
/** It has just paid, or was found Pro: a dashboard drawn as Free is out of date. */
export const notFree = (userId: string): boolean => noteOf(userId) !== null;

/** Calls back when a note is written, in this tab or another, and now and then, so that one that has run out is seen. */
export function onPaidNote(f: () => void): () => void {
  listeners.add(f);
  window.addEventListener('storage', f);
  const clock = setInterval(f, 30_000);
  return () => { clearInterval(clock); listeners.delete(f); window.removeEventListener('storage', f); };
}

/** Whether the signed-in account is Pro. Any failure is "no": the button stays, and the checkout API asks again. */
export async function readsPro(): Promise<boolean> {
  try {
    const res = await fetch('/api/entitlement', { cache: 'no-store' });
    return res.ok && (await res.json())?.tier === 'pro';
  } catch {
    return false;
  }
}

/** After a payment the plan is asked for every 3 s for a minute (the webhook usually takes seconds), then every 15 s. */
const PAID_POLL_MS = 3000;
const PAID_POLLS = 20;
const PAID_SLOW_MS = 15000;

/** Asks until the server says Pro, then calls back once. `first`: the wait before the first question. Returns the stop. */
export function untilPro(onPro: () => void, first = PAID_POLL_MS): () => void {
  let live = true;
  let timer: ReturnType<typeof setTimeout>;
  const ask = async (left: number) => {
    const pro = await readsPro();
    if (!live) return;
    if (pro) onPro();
    else timer = setTimeout(() => ask(left - 1), left > 1 ? PAID_POLL_MS : PAID_SLOW_MS);
  };
  timer = setTimeout(() => ask(PAID_POLLS), first);
  return () => { live = false; clearTimeout(timer); };
}
