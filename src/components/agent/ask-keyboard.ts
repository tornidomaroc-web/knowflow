/**
 * BIG ITEM 10, ASK FOLLOW-UP 8: THE APP'S ASK SCREEN WITH THE KEYBOARD UP.
 *
 * WHAT WAS WRONG (ios-signed-in run 50442251283, 390 x 844, shell 2, and the
 * same open state in probe #385 under contentInset 'automatic'). iOS does not
 * resize a web view's page for the keyboard: the layout viewport stays the
 * whole screen (844 pt) and only the VISUAL viewport shrinks (441 pt). The
 * Ask page is exactly one screen tall (ask-column.ts), with the composer at
 * its bottom, above the tab bar. To show the focused field WebKit scrolls the
 * page as far as it goes, 844 - 441 = 403 pt, so the bottom 441 pt of the
 * page was on screen: the title and the subject chips gone off the top, a
 * suggestion card under the status bar clock (the top scrim is `fixed`, and
 * went up with the page), and under the composer the tab bar (68 pt) and the
 * 46 pt it floats above the screen's bottom edge.
 *
 * WHAT THIS DOES. While the composer's field is focused and the visual
 * viewport is at least KB_MIN px shorter than the layout viewport, <html>
 * carries `data-kf-keyboard` and `--kf-keyboard: <height>px`. globals.css
 * then makes the PAGE as tall as what the keyboard leaves: the column loses
 * the keyboard's height, <main> its tab-bar padding, the tab bar and (on a
 * phone) the large title and the "Asking about" line are not drawn, and
 * <body> is held to that height, so no wrapper around the shell can keep the
 * page taller. The page
 * is then exactly the visual viewport, so it has nothing to scroll by; the
 * scroll WebKit gave it while it was taller is taken back once
 * (`scrollTo(0, 0)`). The conversation keeps its bottom line where it was
 * (its scrollTop moves by what its box lost, and back at the close), except
 * the empty conversation, which keeps its top. At the close everything is
 * removed and the screen is the one before.
 *
 * ONLY THE COMPOSER. A field in a sheet (role="dialog", fixed to the layout
 * viewport) is left to WebKit: a page that cannot scroll would leave such a
 * sheet under the keyboard. Sheets take the focus when they open (Sheet.tsx),
 * which closes the keyboard and this state with it.
 *
 * No `:has()`, no lookbehind, no `dvh` in script: iOS 15.0 has
 * `visualViewport` (since 13). Started by AskScrollLock, inside the app only.
 */
export const KB_ATTR = 'data-kf-keyboard';
export const KB_VAR = '--kf-keyboard';
/** A software keyboard is 216 pt at its smallest (iPhone SE, no bar); a hardware keyboard's bar is about 55. */
export const KB_MIN = 120;
/** Under this much room the column cannot hold the chips and the composer; WebKit's own reveal is left alone. */
export const ROOM_MIN = 260;

/**
 * The keyboard's height in CSS px, or 0 when the screen must stay as it is:
 * the composer's field not focused, the page zoomed, a difference too small
 * to be a software keyboard, or too little room left to lay the column out.
 */
export function keyboardHeight(layoutH: number, visualH: number, scale: number, composerFocused: boolean): number {
  if (!composerFocused || !(layoutH > 0) || !(visualH > 0) || Math.abs(scale - 1) > 0.01) return 0;
  const kb = Math.round(layoutH - visualH);
  if (kb < KB_MIN || visualH < ROOM_MIN) return 0;
  return kb;
}

/** Starts the watcher; the returned function stops it and clears the state. */
export function watchAskKeyboard(): () => void {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const root = document.documentElement;
  let open = 0;
  // The tallest visual viewport seen at this width: the layout viewport's
  // height where `clientHeight` is not it. A rotation starts again.
  let base = 0;
  let baseW = -1;
  const timers = new Set<number>();

  const sync = () => {
    if (Math.abs(vv.width - baseW) > 1) { baseW = vv.width; base = 0; }
    base = Math.max(base, vv.height);
    const a = document.activeElement;
    const focused = !!a && a.tagName === 'TEXTAREA' && !!a.closest('[data-kf-ask-col] [data-kf-composer]');
    const kb = keyboardHeight(Math.max(root.clientHeight, base), vv.height, vv.scale, focused);
    const changed = kb !== open;
    if (changed) {
      const thread = document.querySelector('[data-kf-ask-col] [data-kf-thread]');
      const keepEnd = !!thread && !thread.querySelector('[data-kf-ask-empty]');
      const had = thread ? thread.clientHeight : 0;
      const top = thread ? thread.scrollTop : 0;
      if (kb) {
        root.style.setProperty(KB_VAR, `${kb}px`);
        root.setAttribute(KB_ATTR, '');
      } else {
        root.removeAttribute(KB_ATTR);
        root.style.removeProperty(KB_VAR);
      }
      open = kb;
      // Reading clientHeight lays the page out with the new rules. From the
      // scrollTop read BEFORE them: a conversation at its end is clamped by
      // the browser when its box grows back, and must not be moved twice
      // (check 47's first run: 657 -> 437 after the close).
      if (thread && keepEnd) thread.scrollTop = top + had - thread.clientHeight;
    }
    // The page now fits what is visible: give back the scroll WebKit gave
    // it to reveal the field, and any it gives again while the keyboard is up.
    if ((open && (window.scrollY !== 0 || vv.offsetTop !== 0)) || (changed && !open)) window.scrollTo(0, 0);
  };
  const soon = () => {
    sync();
    const id = window.setTimeout(() => { timers.delete(id); sync(); }, 400);
    timers.add(id);
  };

  vv.addEventListener('resize', sync);
  vv.addEventListener('scroll', sync);
  document.addEventListener('focusin', soon);
  document.addEventListener('focusout', soon);
  sync();
  return () => {
    vv.removeEventListener('resize', sync);
    vv.removeEventListener('scroll', sync);
    document.removeEventListener('focusin', soon);
    document.removeEventListener('focusout', soon);
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    root.removeAttribute(KB_ATTR);
    root.style.removeProperty(KB_VAR);
  };
}
