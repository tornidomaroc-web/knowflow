/**
 * BIG ITEM 10, B3: THE APP'S OTHER TEXT FIELDS WITH THE KEYBOARD UP.
 *
 * WHAT WAS WRONG. The cause is the one ask-keyboard.ts records: iOS keeps the
 * page the whole screen tall under a keyboard and moves it to show the field.
 * On a page with an ordinary form that move puts the focused field in the
 * middle of what the keyboard leaves (the two real readings agree: ios-smoke
 * 50539912109, a field at 778 to 826 of 956 with 543 visible, moved 474, the
 * most that page can; ios-signed-in 50442251283, Ask, 403, the most it can).
 * So on login and sign-up the title and Apple's button went up under the
 * clock, the gold button was cut by or under the keyboard, and sign-up stayed
 * 61 pt down after the close. On the signed-in screens the fixed scrim that
 * keeps the clock clear went up with the page and the tab bar came up over
 * the keyboard. The subject settings sheet did not move, so Save stayed under
 * the keyboard.
 *
 * WHAT THIS DOES. The rule (`keyboardHeight`) and the state on <html>
 * (`data-kf-keyboard`, `--kf-keyboard`) are Ask's; the value "fields" tells
 * the two apart, and globals.css's page rules (body, shell, <main>, tab bar)
 * are shared.
 *   A PAGE  ([data-kf-kb-page]: the four auth pages, <main> inside the app)
 *           becomes a scroller exactly as tall as what the keyboard leaves,
 *           so iOS has nothing to move and the fixed scrim stays. It starts
 *           where iOS had put the page, then moves only as far as the field
 *           and its button need. [data-kf-kb-hide] is not drawn;
 *           [data-kf-kb-title] is, unless the button would not fit under it
 *           (`data-kf-kb-tight`): whole or gone, never cut.
 *   A SHEET ([data-kf-kb-sheet] in a dialog) is stood on the keyboard; the
 *           page behind it is not touched.
 *   THE BUTTON ([data-kf-kb-action="stick"]) stays above the keyboard
 *           where the form is taller than the room.
 * At the close everything is removed and the page is scrolled back to where
 * it was before the field took focus.
 *
 * NOT HERE: the Ask composer (ask-keyboard.ts), and controls that open no
 * keyboard (the quiz's radios, <select>, the reminder's time, a system
 * picker). Inside the iOS app only (FieldKeyboard.tsx). No `:has()`, no
 * lookbehind: iOS 15.0.
 */
import { KB_ATTR, KB_MIN, KB_VAR, keyboardHeight } from '@/components/agent/ask-keyboard';

export const FIELDS = 'fields';
export const TIGHT_ATTR = 'data-kf-kb-tight';
/** On <html> once the button's own place has been read: only then may it stick. */
export const STICK_ATTR = 'data-kf-kb-stick';
/** On the scroller or the sheet's panel the state is acting on. */
export const ON_ATTR = 'data-kf-kb-on';

/** The breath kept above the keyboard and under the top edge, and between a field and a stuck button. */
const EDGE = 8;
const OVER_BUTTON = 12;

const TEXT_TYPES = ['text', 'email', 'password', 'search', 'tel', 'url', 'number'];
function textField(el: Element | null): HTMLElement | null {
  if (!el) return null;
  if (el.tagName === 'TEXTAREA') return el as HTMLElement;
  return el.tagName === 'INPUT' && TEXT_TYPES.includes((el as HTMLInputElement).type) ? (el as HTMLElement) : null;
}

/** What the state acts on for this field: the sheet's panel, the page's scroller, or nothing. */
function scopeOf(field: HTMLElement): HTMLElement | null {
  if (field.closest('[data-kf-ask-col]')) return null;
  const panel = field.closest<HTMLElement>('[role="dialog"]');
  if (panel) return field.closest('[data-kf-kb-sheet]') ? panel : null;
  return field.closest<HTMLElement>('[data-kf-kb-page]');
}

/** The button that finishes what the field is for: the nearest one around it. */
function actionOf(field: HTMLElement, scope: HTMLElement): HTMLElement | null {
  for (let el = field.parentElement; el; el = el.parentElement) {
    const a = el.querySelector<HTMLElement>('[data-kf-kb-action]');
    if (a) return a;
    if (el === scope) break;
  }
  return null;
}

/**
 * How far to scroll (px, down is positive) so that `want` is inside `room`.
 * With both edges out, the top wins: the start of the field is never lost.
 */
export function scrollBy(want: { top: number; bottom: number }, room: { top: number; bottom: number }): number {
  if (want.top < room.top) return want.top - room.top;
  if (want.bottom > room.bottom) return Math.min(want.bottom - room.bottom, want.top - room.top);
  return 0;
}

interface Open {
  scope: HTMLElement;
  /** The element that scrolls: the page's scope itself, or the sheet's form. */
  scroller: HTMLElement;
  sheet: boolean;
  kb: number;
  path: string;
  /** The window's scroll before the field took focus. */
  rest: number;
  field: HTMLElement | null;
}

/** Starts the watcher; the returned `sync` reads again, `stop` ends it and clears the state. */
export function watchFieldKeyboard(): { sync: () => void; stop: () => void } {
  const vv = window.visualViewport;
  if (!vv) return { sync: () => {}, stop: () => {} };
  const root = document.documentElement;
  let open: Open | null = null;
  let base = 0;
  let baseW = -1;
  let rest = 0;
  const timers = new Set<number>();

  /** Scrolls so the field, and its button with it where both fit, are in the room left. */
  const place = (o: Open, field: HTMLElement) => {
    const box = o.scroller.getBoundingClientRect();
    // <main> clears the top inset with its own padding; the others start under it.
    const pad = o.sheet ? 0 : o.scope.tagName === 'MAIN' ? parseFloat(getComputedStyle(o.scroller).paddingTop) || 0 : 0;
    const room = { top: box.top + Math.max(pad, EDGE), bottom: box.bottom - EDGE };
    const label = (field as HTMLInputElement).labels?.[0]?.getBoundingClientRect();
    const f = field.getBoundingClientRect();
    const top = label && label.height > 0 && label.top < f.top && f.top - label.bottom < 24 ? label.top : f.top;
    const action = actionOf(field, o.scope);
    let want = { top, bottom: f.bottom };
    if (action) {
      // Its own place, not where it is stuck.
      root.removeAttribute(STICK_ATTR);
      const a = action.getBoundingClientRect();
      if (action.getAttribute('data-kf-kb-action') === 'stick') root.setAttribute(STICK_ATTR, '');
      if (a.bottom - top <= room.bottom - room.top) want = { top, bottom: Math.max(f.bottom, a.bottom) };
      else if (action.getAttribute('data-kf-kb-action') === 'stick') room.bottom -= a.height + OVER_BUTTON;
    }
    const by = scrollBy(want, room);
    if (Math.abs(by) > 0.5) o.scroller.scrollTop += by;
    o.field = field;
  };

  const clear = (o: Open) => {
    root.removeAttribute(TIGHT_ATTR);
    root.removeAttribute(STICK_ATTR);
    o.scope.removeAttribute(ON_ATTR);
    if (!o.sheet) root.removeAttribute(KB_ATTR);
    root.style.removeProperty(KB_VAR);
  };

  const close = () => {
    const o = open;
    if (!o) return;
    open = null;
    clear(o);
    // Another page by now (a sign-in, a created subject): it opens at its top.
    window.scrollTo(0, location.pathname === o.path ? o.rest : 0);
    // The keyboard went because the page has something to say (sign-up's "check your inbox"): that is what to show.
    if (document.activeElement?.hasAttribute('data-kf-told')) document.activeElement.scrollIntoView({ block: 'center' });
  };

  const apply = (scope: HTMLElement, field: HTMLElement, kb: number) => {
    const first = !open;
    const sheet = scope.getAttribute('role') === 'dialog';
    const scroller = sheet ? field.closest<HTMLElement>('[data-kf-kb-sheet]')! : scope;
    // What iOS shows now: the scroller opens on it, so the page is not seen to move.
    const seen = first ? window.scrollY : 0;
    const o: Open = open ?? { scope, scroller, sheet, kb, path: location.pathname, rest, field: null };
    o.kb = kb;
    open = o;
    root.style.setProperty(KB_VAR, `${kb}px`);
    if (!sheet) root.setAttribute(KB_ATTR, FIELDS);
    scope.setAttribute(ON_ATTR, '');
    if (!sheet) {
      // Whole or gone: the title stays only where the button fits under it.
      root.removeAttribute(TIGHT_ATTR);
      root.removeAttribute(STICK_ATTR);
      const title = scope.querySelector('[data-kf-kb-title]');
      const action = actionOf(field, scope);
      if (title && action) {
        const end = action.getBoundingClientRect().bottom + scroller.scrollTop;
        if (end > scroller.getBoundingClientRect().bottom - EDGE) root.setAttribute(TIGHT_ATTR, '');
      }
      // A page whose head was just taken away starts at its top; a long one where it was.
      if (first && !title) scroller.scrollTop = seen;
    }
    place(o, field);
  };

  const sync = () => {
    if (Math.abs(vv.width - baseW) > 1) { baseW = vv.width; base = 0; }
    base = Math.max(base, vv.height);
    const field = textField(document.activeElement);
    const scope = field && scopeOf(field);
    const kb = scope ? keyboardHeight(Math.max(root.clientHeight, base), vv.height, vv.scale, true) : 0;
    if (open && (!kb || open.scope !== scope)) close();
    if (scope && field && kb) {
      if (!open || open.kb !== kb) apply(scope, field, kb);
      else if (open.field !== field) place(open, field);
    }
    // The page fits what is visible (or, under a sheet, is not the one to
    // move): give back any scroll iOS gave it.
    if (open) {
      const y = open.sheet ? open.rest : 0;
      if (window.scrollY !== y || vv.offsetTop !== 0) window.scrollTo(0, y);
    }
  };
  const later = (ms: number) => {
    const id = window.setTimeout(() => { timers.delete(id); sync(); }, ms);
    timers.add(id);
  };
  const onFocusIn = () => {
    // Where the page is at rest: read before iOS moves it, never over a keyboard.
    if (!open && base - vv.height < KB_MIN) rest = window.scrollY;
    sync();
    later(400);
  };
  // Not at once: between two fields nothing has the focus for a moment, and
  // the whole layout would go and come back.
  const onFocusOut = () => { later(0); later(400); };

  // A drag on a page that fits moves the whole page under a keyboard
  // (AskScrollLock.tsx), so while the state is on a drag may only move what
  // can still scroll that way. A sideways one is free only over something that
  // scrolls sideways (a long address in its field); a move of 0 px over a
  // scroller is let through (3D Touch sends one, and WebKit may judge the
  // whole drag by it).
  let x = 0;
  let y = 0;
  const onTouchStart = (e: TouchEvent) => { const t = e.touches[0]; if (t) { x = t.clientX; y = t.clientY; } };
  const onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!open || !t || !e.cancelable) return;
    const dx = t.clientX - x;
    const dy = t.clientY - y;
    x = t.clientX;
    y = t.clientY;
    const side = Math.abs(dx) > Math.abs(dy);
    for (let el = e.target instanceof Element ? e.target : null; el && el !== document.body; el = el.parentElement) {
      if (side && el.scrollWidth > el.clientWidth + 1 && (el === textField(el) || /^(auto|scroll)$/.test(getComputedStyle(el).overflowX))) return;
      if (el.scrollHeight <= el.clientHeight + 1) continue;
      if (el.tagName !== 'TEXTAREA' && !/^(auto|scroll)$/.test(getComputedStyle(el).overflowY)) continue;
      const atTop = el.scrollTop <= 0;
      const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      if (!((dy > 0 && atTop) || (dy < 0 && atEnd))) return;
    }
    e.preventDefault();
  };

  vv.addEventListener('resize', sync);
  vv.addEventListener('scroll', sync);
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('focusout', onFocusOut);
  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  sync();
  return {
    sync,
    stop: () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      if (open) { clear(open); open = null; }
    },
  };
}
