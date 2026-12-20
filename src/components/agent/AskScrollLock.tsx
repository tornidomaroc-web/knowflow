'use client';

import { useEffect } from 'react';
import { watchAskKeyboard } from './ask-keyboard';

/**
 * BIG ITEM 10, ASK FOLLOW-UP 2 (the owner's iPhone, 2026-12-12): inside the
 * app, "the whole conversation window moves up and down with the scroll".
 *
 * WHY IT MOVES. With the keyboard down the Ask page is exactly one viewport
 * tall (ask-column.ts) and Capacitor turns the web view's bounce off
 * (CAPBridgeViewController: `scrollView.bounces = false`), so nothing can
 * move. The keyboard changes that. Sending a question does not close it (a
 * tap on a button leaves the field focused), the app has no keyboard plugin,
 * and WKWebView lets a page that fits be dragged by up to the keyboard's
 * height, to keep the focused field in view. A drag on the title or the
 * subject bar then moves the whole page, and so does a drag that starts on
 * the conversation once the conversation is at its end: the scroll is handed
 * to the page (scroll chaining). That is the title, the card and the composer
 * moving together. The same happens on iOS 15.0 to 15.3, where `dvh` is not
 * parsed and the page really is taller than the screen (ask-column.ts).
 *
 * WHAT THIS DOES. While the app's Ask screen is open, a drag anywhere on the
 * screen (the column, main's gutters and the breath above the title, the tab
 * bar) moves nothing but an element under the finger that can still scroll
 * that way: the conversation in the middle of its scroll, a field holding
 * more lines than it shows, the subject chips sideways. Everything else, and
 * the conversation or a field at the end it is pushed against, has the move
 * cancelled, so the page under it never moves, with the keyboard up too.
 * Sheets (role="dialog") keep their own scrolling. Pinch zoom is off in the
 * app (Capacitor's zoomingEnabled), so a second finger is judged like the
 * first: the deltas follow one finger by its identifier. A move of 0 px is
 * judged too, as WebKit may decide the whole drag on it (3D Touch phones send
 * one for a pressure change). `overscroll-behavior` (globals.css) does the
 * same at the conversation's ends from iOS 16; this is what holds on 15.
 *
 * It renders a hidden marker in the Ask column; the listeners are
 * document-level (iOS honours `preventDefault` on `touchmove` only from a
 * non-passive listener, which React's own `onTouchMove` is not) and act only
 * while a marker is in the document, so a remount is harmless.
 */
const LOCK = 'data-kf-ask-lock';
// On <html> while a lock is mounted: globals.css keys the app's Ask rules on it
// (not on `html:has(...)`, which iOS 15.0 to 15.3 do not parse and which makes
// the browser look again at the whole page on every change).
const LOCKED = 'data-kf-ask-locked';
let mounted = 0;
// Ask follow-up 8: the keyboard-up layout (ask-keyboard.ts), with the lock.
let stopKeyboard: (() => void) | null = null;
let finger: number | null = null;
let lastX = 0;
let lastY = 0;

function canScroll(el: Element, axis: 'x' | 'y'): boolean {
  if (axis === 'y' && el.tagName === 'TEXTAREA') return el.scrollHeight > el.clientHeight + 1;
  const cs = getComputedStyle(el);
  const overflow = axis === 'y' ? cs.overflowY : cs.overflowX;
  if (overflow !== 'auto' && overflow !== 'scroll') return false;
  return axis === 'y' ? el.scrollHeight > el.clientHeight + 1 : el.scrollWidth > el.clientWidth + 1;
}

function seed(touches: TouchList) {
  const t = touches[0];
  if (!t) { finger = null; return; }
  finger = t.identifier;
  lastX = t.clientX;
  lastY = t.clientY;
}

function onTouchStart(e: TouchEvent) {
  if (finger === null || ![...e.touches].some((t) => t.identifier === finger)) seed(e.touches);
}

function onTouchEnd(e: TouchEvent) {
  if (![...e.touches].some((t) => t.identifier === finger)) seed(e.touches);
}

function onTouchMove(e: TouchEvent) {
  if (!e.cancelable || !document.querySelector(`[${LOCK}]`)) return;
  const target = e.target instanceof Element ? e.target : null;
  if (!target || target.closest('select, [contenteditable="true"], [contenteditable=""], [role="dialog"]')) return;
  const t = [...e.touches].find((x) => x.identifier === finger) ?? e.touches[0];
  if (!t) return;
  if (t.identifier !== finger) { finger = t.identifier; lastX = t.clientX; lastY = t.clientY; }
  const dx = t.clientX - lastX;
  const dy = t.clientY - lastY;
  lastX = t.clientX;
  lastY = t.clientY;
  // The nearest element under the finger that can scroll each way; the page
  // itself (html, body) never counts.
  let ys: Element | null = null;
  let xs: Element | null = null;
  for (let el: Element | null = target; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (!ys && canScroll(el, 'y')) ys = el;
    if (!xs && canScroll(el, 'x')) xs = el;
  }
  if (ys) {
    // The finger moving down scrolls towards the top. At the end it is pushed
    // against, the drag would be handed to the page, so it stops here.
    const atTop = ys.scrollTop <= 0;
    const atEnd = ys.scrollTop + ys.clientHeight >= ys.scrollHeight - 1;
    if (Math.abs(dx) > 2 * Math.abs(dy) || !((dy > 0 && atTop) || (dy < 0 && atEnd))) return;
  } else if (xs) {
    // Sideways only (the subject chips): free unless clearly vertical.
    if (Math.abs(dy) <= 2 * Math.abs(dx)) return;
  }
  e.preventDefault();
}

export function AskScrollLock() {
  useEffect(() => {
    if (mounted++ === 0) {
      document.addEventListener('touchstart', onTouchStart, { passive: true });
      document.addEventListener('touchmove', onTouchMove, { passive: false });
      document.addEventListener('touchend', onTouchEnd, { passive: true });
      document.addEventListener('touchcancel', onTouchEnd, { passive: true });
      document.documentElement.setAttribute(LOCKED, '');
      stopKeyboard = watchAskKeyboard();
    }
    return () => {
      if (--mounted === 0) {
        document.removeEventListener('touchstart', onTouchStart);
        document.removeEventListener('touchmove', onTouchMove);
        document.removeEventListener('touchend', onTouchEnd);
        document.removeEventListener('touchcancel', onTouchEnd);
        document.documentElement.removeAttribute(LOCKED);
        stopKeyboard?.();
        stopKeyboard = null;
      }
    };
  }, []);
  return <span hidden {...{ [LOCK]: '' }} />;
}
