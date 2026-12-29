/**
 * THE HUMAN CHECK ON SIGN-UP, the page's half (Cloudflare Turnstile, Managed
 * mode). The server's half is signup-pass-server.ts.
 *
 * THIS NEVER DECIDES. Whatever happens here (no key, script blocked, too slow,
 * our route down), the page still asks Supabase for the account. Only
 * Supabase's hook refuses one, and it answers 403 (auth-error.ts).
 *
 * - No site key, nothing at all: no script, no box, no request. CI, previews
 *   and local runs have none.
 * - Cloudflare is not contacted before the student touches a field, so whoever
 *   uses Apple or Google never meets it. The script must come from Cloudflare's
 *   own address; it may not be copied to ours.
 * - The box is normally not drawn. Cloudflare asks for it before it needs a
 *   tick, and `onBox` tells the page (HumanCheck.tsx) to make room.
 * - A token serves once, so every sign-up that did not go through asks for a
 *   new one.
 *
 * One sign-up form exists at a time, so the state is the module's. No
 * AbortSignal.timeout here: iOS 15 does not have it.
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
export const humanCheckOn = SITE_KEY !== '';

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** How long the button waits for a token, and how long for a student who has a box to tick. */
const WAIT_MS = 10_000;
const BOX_WAIT_MS = 45_000;
const ROUTE_MS = 6_000;
/** Under this width Cloudflare's normal box does not fit; at 360 the card leaves 284. */
const FULL_WIDTH = 300;

interface Turnstile {
  render(el: HTMLElement, options: Record<string, unknown>): string | null | undefined;
  reset(id: string): void;
  remove(id: string): void;
}
interface Place { el: HTMLElement; language: string; theme: string; width: number; onBox: (shown: boolean) => void }

let place: Place | null = null;
let widget: string | null = null;
let token: string | null = null;
/** The last token was handed out: it serves once. */
let spent = false;
let boxShown = false;
/** Cloudflare's script, or its frame, did not load. */
let blocked = false;
let loading: Promise<void> | null = null;
let changed: (() => void)[] = [];

const api = () => (window as unknown as { turnstile?: Turnstile }).turnstile;
const tell = () => { const now = changed; changed = []; now.forEach((f) => f()); };
const setBox = (shown: boolean) => { if (boxShown !== shown) { boxShown = shown; place?.onBox(shown); } tell(); };

/** The page has a place for the box. Returns the undo, for when the page goes. */
export function placeHumanCheck(at: Place): () => void {
  place = at;
  return () => {
    if (place !== at) return;
    if (widget !== null) try { api()?.remove(widget); } catch { /* already gone */ }
    place = null; widget = null; token = null; spent = false; boxShown = false; blocked = false;
    tell();
  };
}

/** The student touched a field. Safe to call at every touch. */
export function startHumanCheck(): void {
  if (!humanCheckOn || !place || widget !== null || loading) return;
  blocked = false; // a new try, perhaps on another network: the press waits for it
  loading = load().then((ok) => {
    loading = null;
    blocked = !ok;
    if (ok) draw();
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
  try {
    widget = api()?.render(at.el, {
      sitekey: SITE_KEY,
      action: 'signup',
      appearance: 'interaction-only',
      language: at.language,
      theme: at.theme,
      size: at.width >= FULL_WIDTH ? 'flexible' : 'compact',
      'response-field': false,
      callback: (t: string) => { token = t; blocked = false; setBox(false); },
      'expired-callback': () => { token = null; },
      'before-interactive-callback': () => { blocked = false; setBox(true); },
      // 200500: Cloudflare's frame did not load. Anything else it tries again by itself.
      'error-callback': (code: unknown) => { token = null; if (String(code) === '200500') blocked = true; tell(); return true; },
    }) ?? null;
  } catch {
    widget = null;
  }
}

/** Resolves with a token, or null when it did not come in time. */
async function takeToken(): Promise<string | null> {
  const from = Date.now();
  while (!token && !blocked && place) {
    const left = (boxShown ? BOX_WAIT_MS : WAIT_MS) - (Date.now() - from);
    if (left <= 0) break;
    await new Promise<void>((next) => {
      const timer = setTimeout(next, left);
      changed.push(() => { clearTimeout(timer); next(); });
    });
  }
  const got = token;
  token = null;
  spent = got !== null;
  return got;
}

/**
 * Before the page asks Supabase: gets the token and has our server write the
 * pass. Always resolves, and never says how it went: nothing may hang on it.
 */
export async function passHumanCheck(email: string): Promise<void> {
  if (!humanCheckOn) return;
  try {
    startHumanCheck();
    const got = await takeToken();
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ROUTE_MS);
    try {
      await fetch('/api/signup-check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, token: got, blocked: !got && humanCheckBlocked() }),
        signal: stop.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Supabase's hook decides, not this.
  }
}

/** Did Cloudflare's script never arrive? Then "try another network" is the true advice. */
export function humanCheckBlocked(): boolean {
  return humanCheckOn && (blocked || (loading !== null && !api()));
}

/**
 * After a sign-up that did not go through: a used token needs another, and a
 * frame that did not load another try. A check still running, or a token that
 * came too late for this press, is left alone: it serves the next one.
 */
export function renewHumanCheck(): void {
  if (!humanCheckOn || widget === null || boxShown || !(spent || blocked)) return;
  token = null; spent = false; blocked = false;
  try { api()?.reset(widget); } catch { /* the next press waits, then asks Supabase anyway */ }
}
