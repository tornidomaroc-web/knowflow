/**
 * THE HUMAN CHECK ON SIGN-UP, the page's half (Cloudflare Turnstile, Managed
 * mode). The server's half is signup-pass-server.ts.
 *
 * THIS NEVER DECIDES. Whatever happens here (no key, script blocked, too slow,
 * our route down), the page still asks Supabase for the account. Only
 * Supabase's hook refuses one, and it answers 403 (auth-error.ts).
 *
 * WATCH OR HOLD. While the hook is off a check that fails costs an account
 * nothing, so it may not cost the student anything either: the sign-up goes at
 * once and the check is only WATCHED beside it, up to 30 seconds, for the line
 * our server logs. A build with NEXT_PUBLIC_SIGNUP_CHECK=enforce HOLDS the
 * sign-up until the pass is written. Turning the hook on with no deploy still
 * works: its first 403 makes a watching page hold (`holdHumanCheck`), and the
 * page asks Supabase once more.
 *
 * - No site key, nothing at all: no script, no box, no request. CI, previews
 *   and local runs have none.
 * - Cloudflare is not contacted before the student touches a field, so whoever
 *   uses Apple or Google never meets it. The script must come from Cloudflare's
 *   own address; it may not be copied to ours.
 * - The box is normally not drawn. Cloudflare asks for it before it needs a
 *   tick, and `onBox` tells the page (HumanCheck.tsx) to make room. While
 *   watching, no box opens once the button was pressed.
 * - A failed try is repeated ONCE, by us, a second later. Cloudflare's own
 *   repeat ends about 13.7 s after the start, later than any press waits.
 * - No wait outlives its chance: it ends with the token, with the second
 *   failure, or when the script or its frame did not load.
 * - A token serves once, so every sign-up that did not go through asks for a
 *   new one.
 *
 * One sign-up form exists at a time, so the state is the module's. No
 * AbortSignal.timeout here: iOS 15 does not have it.
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
export const humanCheckOn = SITE_KEY !== '';

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** Holding: how long the button waits for a token, and how long for a student who has a box to tick. */
const WAIT_MS = 10_000;
const BOX_WAIT_MS = 45_000;
/** Watching: how long after the press the check may still end and be logged. */
const WATCH_MS = 30_000;
/** Our second try: how long after the first one failed, and how long it may take. */
const RETRY_MS = 1_000;
const RETRY_ROOM_MS = 5_000;
const TRIES = 2;
const ROUTE_MS = 6_000;
/** Under this width Cloudflare's normal box does not fit; at 360 the card leaves 284. */
const FULL_WIDTH = 300;

interface Turnstile {
  render(el: HTMLElement, options: Record<string, unknown>): string | null | undefined;
  reset(id: string): void;
  remove(id: string): void;
}
interface Place { el: HTMLElement; language: string; theme: string; width: number; onBox: (shown: boolean) => void }

/**
 * How a press's check ended, for the log: with a token; blocked (script or
 * frame not loaded); failed twice; out of time; a box left unticked when the
 * sign-up was already done; the student left; another press took its place.
 */
type End = 'token' | 'blocked' | 'failed' | 'time' | 'box' | 'left' | 'next';

let place: Place | null = null;
let widget: string | null = null;
let token: string | null = null;
/** A try is under way, or our second one is about to be. */
let running = false;
let tries = 0;
let again: ReturnType<typeof setTimeout> | null = null;
/** When a second try under way must have ended. */
let retryEnds = 0;
/** Cloudflare asks for a tick; and whether the page shows it. */
let boxAsked = false;
let boxShown = false;
/** No box may open now: a watched sign-up is on its way, or done. */
let quiet = false;
/** The sign-up went through: nobody is asked for a tick any more. */
let done = false;
/** The sign-up waits for the check: the build says so, or the hook has just refused; and since when, then. */
let holds = false;
let heldFrom = 0;
/** Cloudflare's script, or its frame, did not load. */
let blocked = false;
let loading: Promise<void> | null = null;
let changed: (() => void)[] = [];
/** The press whose check is being waited for. */
let press = 0;
/** What the next log line says of Cloudflare: when the check began, and what came of it. */
let began = 0;
let scriptMs: number | null = null;
let tokenMs: number | null = null;
let code: string | null = null;
let fails = 0;
let boxSeen = false;

const api = () => (window as unknown as { turnstile?: Turnstile }).turnstile;
const tell = () => { const now = changed; changed = []; now.forEach((f) => f()); };
const showBox = () => { const shown = boxAsked && !quiet; if (boxShown !== shown) { boxShown = shown; place?.onBox(shown); } tell(); };
const forget = () => { tokenMs = null; code = null; fails = 0; boxSeen = boxAsked; };

/** The page has a place for the box. Returns the undo, for when the page goes. */
export function placeHumanCheck(at: Place): () => void {
  if (!humanCheckOn) return () => {};
  place = at;
  holds = process.env.NEXT_PUBLIC_SIGNUP_CHECK === 'enforce';
  // A student who goes to the mail app takes the page's timers along.
  document.addEventListener('visibilitychange', tell);
  return () => {
    document.removeEventListener('visibilitychange', tell);
    if (place !== at) return;
    if (widget !== null) try { api()?.remove(widget); } catch { /* already gone */ }
    if (again !== null) clearTimeout(again);
    place = null; widget = null; token = null; running = false; again = null; boxAsked = false; boxShown = false; quiet = false; done = false; blocked = false;
    tell();
  };
}

/** The student touched a field. Safe to call at every touch. */
export function startHumanCheck(): void {
  if (!humanCheckOn || !place || widget !== null || loading) return;
  blocked = false; // a new try, perhaps on another network: the press waits for it
  began = Date.now();
  loading = load().then((ok) => {
    loading = null;
    blocked = !ok;
    if (ok) { scriptMs = Date.now() - began; draw(); }
    tell();
  });
}

function load(): Promise<boolean> {
  if (api()) return Promise.resolve(true);
  return new Promise((done) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => done(!!api());
    // Taken out again, so the next touch can try once more.
    s.onerror = () => { s.remove(); done(false); };
    document.head.appendChild(s);
  });
}

function draw(): void {
  const at = place;
  if (!at || widget !== null) return;
  running = true;
  tries = TRIES;
  try {
    widget = api()?.render(at.el, {
      sitekey: SITE_KEY,
      action: 'signup',
      appearance: 'interaction-only',
      language: at.language,
      theme: at.theme,
      size: at.width >= FULL_WIDTH ? 'flexible' : 'compact',
      'response-field': false,
      retry: 'never',
      callback: (t: string) => { token = t; tokenMs = Date.now() - began; running = false; blocked = false; boxAsked = false; showBox(); },
      // Cloudflare makes the next one by itself.
      'expired-callback': () => { token = null; running = true; tell(); },
      'before-interactive-callback': () => { blocked = false; boxAsked = true; boxSeen = true; showBox(); },
      'error-callback': (why: unknown) => { failed(String(why)); return true; },
    }) ?? null;
  } catch {
    widget = null;
  }
  if (widget === null) running = false;
}

function failed(why: string): void {
  token = null;
  boxAsked = false; // the next try asks again if it needs a tick
  showBox();
  code = why;
  fails += 1;
  tries -= 1;
  if (tries > 0) {
    retryEnds = Date.now() + RETRY_MS + RETRY_ROOM_MS;
    if (again !== null) clearTimeout(again);
    again = setTimeout(() => { again = null; reset(); }, RETRY_MS);
  } else {
    running = false;
    // 200500: Cloudflare's frame did not load.
    blocked = why === '200500';
  }
  tell();
}

function reset(): void {
  if (widget === null) return;
  running = true;
  try { api()?.reset(widget); } catch { running = false; tell(); }
}

/** A new check, unless one is under way or its token is still unused. */
function renew(): void {
  if (widget === null || running || token) return;
  tries = TRIES;
  retryEnds = 0;
  blocked = false;
  began = Date.now();
  reset();
}

/** Waits for this press's token as long as one can still come. */
async function waitForToken(mine: number): Promise<End> {
  const from = Date.now();
  for (;;) {
    if (mine !== press) return 'next';
    if (token) return 'token';
    if (!place) return 'left';
    if (blocked) return 'blocked';
    if (!running && !loading) return 'failed';
    if (!holds && document.visibilityState === 'hidden') return 'left';
    if (!holds && done && boxAsked) return 'box';
    const start = Math.max(from, heldFrom);
    const until = !holds ? from + WATCH_MS : boxAsked ? start + BOX_WAIT_MS : Math.max(start + WAIT_MS, retryEnds);
    const left = until - Date.now();
    if (left <= 0) return 'time';
    await new Promise<void>((next) => {
      const timer = setTimeout(next, left);
      changed.push(() => { clearTimeout(timer); next(); });
    });
  }
}

/**
 * At the press: gets the token and has our server write the pass and the log
 * line. Always resolves; true when there was a token to send. It never says
 * how it went. The page waits for it only when `humanCheckHolds()`.
 */
export async function passHumanCheck(email: string): Promise<boolean> {
  if (!humanCheckOn) return false;
  try {
    const mine = ++press;
    tell();
    const from = Date.now();
    startHumanCheck();
    renew();
    tries = TRIES;
    done = false;
    quiet = !holds && !boxShown;
    showBox();
    const end = await waitForToken(mine);
    const got = end === 'token' ? token : null;
    if (got) token = null;
    const notLoaded = end === 'blocked' || (end === 'time' && humanCheckBlocked());
    const seen = { mode: holds ? 'hold' : 'watch', end, code, fails, box: boxSeen, scriptMs, tokenMs, waitMs: Date.now() - from, scrollCss: CSS.supports('animation-timeline', 'scroll()') };
    forget();
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ROUTE_MS);
    try {
      await fetch('/api/signup-check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, token: got, blocked: notLoaded, seen }),
        keepalive: true, // it may be sent while the student leaves
        signal: stop.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    return got !== null;
  } catch {
    // Supabase's hook decides, not this.
    return false;
  }
}

/** Must the sign-up wait for the check? */
export function humanCheckHolds(): boolean {
  return humanCheckOn && holds;
}

/** The hook refused a sign-up that did not wait. From now on this page waits; true when that is news. */
export function holdHumanCheck(): boolean {
  if (!humanCheckOn || holds) return false;
  holds = true;
  heldFrom = Date.now();
  quiet = false;
  showBox();
  return true;
}

/** Did Cloudflare's script never arrive? Then "try another network" is the true advice. */
export function humanCheckBlocked(): boolean {
  return humanCheckOn && (blocked || (loading !== null && !api()));
}

/**
 * After a sign-up that did not go through: a used token needs another, and a
 * check that failed another try. One still running, or a token that came too
 * late for this press, is left alone: it serves the next one.
 */
export function renewHumanCheck(): void {
  if (!humanCheckOn) return;
  quiet = false;
  showBox();
  renew();
}

/** The mail is sent: nothing is left to tick. A check still running is watched to its end. */
export function closeHumanCheck(): void {
  done = true;
  quiet = true;
  showBox();
}
