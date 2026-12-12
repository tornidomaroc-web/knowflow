/**
 * BIG ITEM 10, ASK FOLLOW-UP 2 (the owner's iPhone, 2026-12-12, after #380):
 * inside the app (1) the whole Ask screen moved up and down with a scroll, and
 * (2) a large empty band sat between the status bar and the "Ask" title.
 *
 * (1) Only the conversation moves under a finger now (AskScrollLock.tsx): a
 *     drag anywhere on the app's Ask screen is cancelled wherever no element
 *     under it can still scroll that way, and at the conversation's two ends; `overscroll-behavior` on the conversation and
 *     the page holds the same from iOS 16 (globals.css). iOS 15.0 to 15.3,
 *     which drop `dvh`, get the column's height on `100vh` instead.
 * (2) Inside the app the breath under the top inset is 8 px (0.5rem) on
 *     every screen, not 20 (DashboardShell); the Ask column gives the 12 px
 *     to the conversation (ask-column.ts). Every native screen moves alike,
 *     so a tab switch moves no title.
 *
 * Screens (ar and en, light and dark; render.mjs makes the four jobs), each
 * new (same: false), with the iPhone's safe areas emulated on both sides
 * (`insets`: top 59, bottom 34, the 393 x 852 iPhone's), so BEFORE is main
 * as the phone draws it:
 *   asks-long-<w>-s<n>   the long conversation (?open=c2), shell 1 and 2, at
 *                        360 x 800, 390 x 844, 393 x 852 and 430 x 932
 *   asks-empty-393-s<n>  the empty Ask, shell 1 and 2, at 393 x 852 (its
 *                        column 647 px: the picture gives its height), and
 *                        shell 2 at 360 x 800 and 430 x 932 (727: kept)
 *   asks-title-<tab>-393 Settings, Subjects and the home, shell 2, 393 x 852:
 *                        the other tabs' first line, for check 43
 *
 * CHECK 42 (askScrollMeasure, AFTER judged, at the screen's own size, before
 * the shot): on Ask the document is never taller than the viewport and the
 * page has no scroll range; the emulated top inset really is 59; the
 * conversation's `overscroll-behavior-y` is `contain` and the page's `none`;
 * and synthetic touch drags: cancelled on the title (a move and a move of
 * 0 px), a subject chip pushed up or down, a field that shows all its lines,
 * main's gutter, the tab bar, and the conversation at its top pulled down and
 * at its end pushed up; let through on the conversation mid-scroll both ways
 * and on the chips sideways where they overflow.
 * CHECK 43 (same function): the screen's first line (the large title; on the
 * home its date line) starts BREATH px under the top inset, within half a px.
 *
 * askScrollPlant(), after the shot, on AFTER, at the screen's own size with
 * the insets set again: a 1 px box in <main> above the column (the page one
 * px too tall), the column without its lock marker (the guard off), the
 * conversation's overscroll back to `auto`, and the title 1 px lower. Each
 * must be flagged, or the run fails.
 */
export const BREATH = 8;
export const INSETS = { top: 59, bottom: 34 };

export function askScrollScreens(add, { APP, PHONE }) {
  const APP2 = APP.replace(/KnowFlowApp\/1$/, 'KnowFlowApp/2');
  const sizes = [[360, 800], [390, 844], [393, 852], [430, 932]];
  const o = (asks, view, more) => ({ asks, insets: INSETS, view: { ...PHONE, ...view }, native: true, same: false, ...more });
  for (const [ua, n] of [[APP, 1], [APP2, 2]]) {
    for (const [width, height] of sizes) add(`asks-long-${width}-s${n}`, 'preview/ask', { platform: 'native', view: 'app', open: 'c2' }, ua, o('long', { width, height }, { pr4: 'ask' }));
    add(`asks-empty-393-s${n}`, 'preview/ask', { platform: 'native', view: 'app' }, ua, o('empty', { width: 393, height: 852 }, { pr4: 'ask' }));
  }
  for (const [width, height] of [[360, 800], [430, 932]]) add(`asks-empty-${width}-s2`, 'preview/ask', { platform: 'native', view: 'app' }, APP2, o('empty', { width, height }, { pr4: 'ask' }));
  add('asks-title-settings-393', 'preview/settings', { platform: 'native' }, APP2, o('title', { width: 393, height: 852 }));
  add('asks-title-subjects-393', 'preview/subjects', { platform: 'native' }, APP2, o('title', { width: 393, height: 852 }));
  add('asks-title-home-393', 'preview/student-home', { platform: 'native', state: 'full' }, APP2, o('title', { width: 393, height: 852 }));
}

/** The safe-area override, sent through a CDP session before the page loads and again after every resize. */
export async function setInsets(cdp, insets) {
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: insets.top, topMax: insets.top, bottom: insets.bottom, bottomMax: insets.bottom, left: 0, leftMax: 0, right: 0, rightMax: 0 } });
}

/**
 * CHECKS 42 AND 43. Self-contained: serialised into the page. `mode` is the
 * screen's (`long`, `empty`, `title`); `want` is { breath, insetTop } on
 * AFTER and null on BEFORE (measured, not judged).
 */
export function askScrollMeasure(mode, want) {
  const W = window.innerWidth, H = window.innerHeight;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  const inset = { top: parseFloat(getComputedStyle(probe).paddingTop), bottom: parseFloat(getComputedStyle(probe).paddingBottom) };
  probe.remove();
  const main = document.querySelector('[data-kf-shell] > main');
  // The first line: the large title where the screen has one, else (the home) main's first element with text of
  // its own (the date line), not a wrapper whose top is main's padding edge by construction.
  const firstBox = (root) => {
    for (const el of root ? root.querySelectorAll('*') : []) {
      if (el.closest('svg') || getComputedStyle(el).display === 'none') continue;
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (own && el.getBoundingClientRect().height > 1) return el;
    }
    return null;
  };
  const title = (main && main.querySelector('h1.kf-title')) || firstBox(main);
  const titleTop = title ? Math.round(title.getBoundingClientRect().top * 100) / 100 : null;
  const bad = [];
  if (want && Math.abs(inset.top - want.insetTop) > 0.01) bad.push(`check 42/43: the emulated top inset is ${inset.top}, want ${want.insetTop}: the screen was not drawn with the iPhone's safe areas`);
  if (want && (titleTop === null || Math.abs(titleTop - inset.top - want.breath) > 0.5)) bad.push(`check 43: the first line (${title ? title.tagName.toLowerCase() + (title.className && typeof title.className === 'string' ? '.' + title.className.split(/\s+/)[0] : '') : 'none'}) starts ${titleTop === null ? 'nowhere' : (titleTop - inset.top).toFixed(2) + ' px'} under the top inset, want ${want.breath}`);
  const measured = { viewport: `${W} x ${H}`, inset, title: { top: titleTop, underInset: titleTop === null ? null : Math.round((titleTop - inset.top) * 100) / 100 } };
  if (mode === 'title') return { mode, measured, finding: bad.length ? bad.join('; ') : null };

  // CHECK 42: the page fits, and has no scroll range.
  const doc = document.documentElement.scrollHeight;
  const body = document.body.scrollHeight;
  const before = window.scrollY;
  window.scrollTo(0, 100000);
  const range = window.scrollY;
  window.scrollTo(0, before);
  measured.page = { document: doc, body, range };
  if (want && (doc > H || body > H || range > 0)) bad.push(`check 42: the page is ${doc} px (body ${body}) in a ${H} px viewport and scrolls ${range} px: the whole screen can move`);
  const thread = document.querySelector('[data-kf-thread]');
  const ob = { thread: thread ? getComputedStyle(thread).overscrollBehaviorY : null, page: getComputedStyle(document.documentElement).overscrollBehaviorY };
  measured.overscroll = ob;
  if (want && ob.thread !== 'contain') bad.push(`check 42: the conversation's overscroll-behavior-y is ${ob.thread}, want contain`);
  if (want && ob.page !== 'none') bad.push(`check 42: the page's overscroll-behavior-y is ${ob.page}, want none`);
  // The empty Ask's picture: no height where the column is under 700 px, its 56 px from there up (globals.css).
  // pr4's own rule then holds every suggestion whole inside the list.
  const art = document.querySelector('[data-kf-ask-empty] [data-kf-clay-art="empty-ask"]');
  const colEl = document.querySelector('[data-kf-ask-col]');
  if (mode === 'empty' && art && colEl) {
    const colH = colEl.getBoundingClientRect().height, artH = art.getBoundingClientRect().height;
    measured.emptyArt = { column: Math.round(colH * 100) / 100, art: artH };
    const wantArt = H <= 820 || colH < 700 ? 0 : 56;
    if (want && Math.abs(artH - wantArt) > 0.5) bad.push(`check 42: the empty Ask's picture is ${artH} px tall in a ${colH.toFixed(1)} px column, want ${wantArt}`);
  }

  // The guard, with synthetic one-finger drags (Touch and TouchEvent; the page has touch).
  const drag = (el, dx, dy, at) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const x = at ? at.x : Math.round(r.left + r.width / 2), y = at ? at.y : Math.round(r.top + Math.min(r.height / 2, 20));
    const touch = (cx, cy) => new Touch({ identifier: 7, target: el, clientX: cx, clientY: cy });
    const fire = (type, t) => { const ev = new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], targetTouches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true, composed: true }); el.dispatchEvent(ev); return ev; };
    fire('touchstart', touch(x, y));
    const move = fire('touchmove', touch(x + dx, y + dy));
    fire('touchend', touch(x + dx, y + dy));
    return move.defaultPrevented;
  };
  const chip = document.querySelector('[data-kf-chips] button, [data-kf-chips] a');
  const chips = document.querySelector('[data-kf-chips]');
  const field = document.querySelector('[data-kf-composer] textarea');
  const tabbar = document.querySelector('nav.kf-tabbar');
  const mr = main ? main.getBoundingClientRect() : null;
  // A field that shows all its lines has nothing to scroll: a drag on it is cancelled like any other (with the
  // keyboard up it would move the page); main's gutter and the tab bar, outside the column, too.
  const cases = {
    title: { want: true, got: drag(title, 0, 12) },
    titleStill: { want: true, got: drag(title, 0, 0) },
    chip: { want: true, got: drag(chip, 0, 12) },
    field: { want: true, got: field && field.scrollHeight <= field.clientHeight + 1 ? drag(field, 0, 12) : null },
    gutter: { want: true, got: mr ? drag(main, 0, 12, { x: Math.round(mr.left + 4), y: Math.round(mr.top + mr.height / 2) }) : null },
    tabBar: { want: true, got: drag(tabbar, 0, -12) },
  };
  // The chips sideways, slightly diagonal, where they overflow: free.
  if (chips && chips.scrollWidth > chips.clientWidth + 1) cases.chipSideways = { want: false, got: drag(chip, -12, 5) };
  if (thread) {
    const keep = thread.scrollTop;
    const range = thread.scrollHeight - thread.clientHeight;
    const at = (top) => { thread.scrollTop = top; return thread.scrollTop; };
    if (range > 40) {
      at(Math.round(range / 2));
      cases.middleUp = { want: false, got: drag(thread, 0, -12) };
      cases.middleDown = { want: false, got: drag(thread, 0, 12) };
      at(range);
      cases.endUp = { want: true, got: drag(thread, 0, -12) };
    }
    at(0);
    cases.topDown = { want: true, got: drag(thread, 0, 12) };
    thread.scrollTop = keep;
  }
  measured.drags = cases;
  if (want) for (const [k, c] of Object.entries(cases)) if (c.got !== null && c.got !== c.want) bad.push(`check 42: a drag ${k} was ${c.got ? 'cancelled' : 'let through'}, want ${c.want ? 'cancelled' : 'let through'}`);
  return { mode, measured, finding: bad.length ? bad.join('; ') : null };
}

/** The forced cases, after the shot, on AFTER: each must be flagged by askScrollMeasure. */
export function askScrollPlant(mode, want) {
  const out = [];
  const run = (kind, apply, undo) => {
    let r;
    apply();
    try { r = window.askScrollMeasure(mode, want); } finally { undo(); }
    out.push({ kind, caught: !!(r && r.finding), finding: r ? r.finding : null });
  };
  const main = document.querySelector('[data-kf-shell] > main');
  const title = (main && main.querySelector('h1.kf-title')) || null;
  const style = (css) => { const t = document.createElement('style'); t.textContent = css; return t; };
  if (mode !== 'title') {
    const box = document.createElement('div');
    box.style.cssText = 'height:1px;flex:none';
    run('taller', () => main.insertBefore(box, main.firstChild), () => box.remove());
    const lock = document.querySelector('[data-kf-ask-lock]');
    const parent = lock ? lock.parentElement : null;
    const next = lock ? lock.nextSibling : null;
    run('guard-off', () => { if (lock) lock.remove(); }, () => { if (lock && parent) parent.insertBefore(lock, next); });
    const t = style('[data-kf-thread] { overscroll-behavior-y: auto !important; }');
    run('overscroll', () => document.head.appendChild(t), () => t.remove());
  }
  // The empty Ask's picture back at 56 px (main's rule) where the column is under 700 px.
  const col = document.querySelector('[data-kf-ask-col]');
  if (mode === 'empty' && col && col.getBoundingClientRect().height < 700 && window.innerHeight > 820) {
    const art = style('[data-kf-ask-empty] [data-kf-clay-art="empty-ask"] { height: 56px !important; }');
    run('picture', () => document.head.appendChild(art), () => art.remove());
  }
  const lower = style('[data-kf-shell] > main h1.kf-title, [data-kf-shell] > main > :first-child { margin-top: 1px !important; }');
  if (title || main) run('title-lower', () => document.head.appendChild(lower), () => lower.remove());
  return out;
}

/** One line per side for the log. */
export function askScrollLine(m) {
  const x = m.measured;
  const parts = [`viewport ${x.viewport}; inset ${x.inset.top}/${x.inset.bottom}; first line ${x.title.underInset} px under the inset`];
  if (x.page) parts.push(`page ${x.page.document} px (body ${x.page.body}), scroll range ${x.page.range}`);
  if (x.overscroll) parts.push(`overscroll conversation ${x.overscroll.thread}, page ${x.overscroll.page}`);
  if (x.drags) parts.push(`drags ${Object.entries(x.drags).map(([k, c]) => `${k} ${c.got === null ? 'n/a' : c.got ? 'cancelled' : 'free'}`).join(', ')}`);
  return parts.join('; ');
}

/**
 * CHECK 22, NATIVE BREATH (the same change, seen everywhere else). Every other
 * native screen below md that check 22 held moves up by 12 px and nothing
 * else: BEFORE is shot a second time with this CSS (the change, as CSS) and
 * that picture must be AFTER's, at check 22's tolerance. BEFORE as it is must
 * differ from AFTER on at least one screen of the run, or the change is not
 * visible at all and the comparison proves nothing.
 */
export const SHIFT22_CSS = [
  '[data-kf-shell="native"] > main { padding-top: calc(0.5rem + env(safe-area-inset-top)) !important; }',
  '.kf-topfade { height: calc(env(safe-area-inset-top) + 0.5rem) !important; }',
  '[class*="h-[calc(100dvh-1.25rem-6.5rem"] { height: calc(100dvh - 0.5rem - 6.5rem - env(safe-area-inset-top) - env(safe-area-inset-bottom)) !important; }',
].join('\n');
