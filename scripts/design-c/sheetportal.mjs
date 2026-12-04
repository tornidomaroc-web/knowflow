/**
 * CHECK 38: THE SUBJECT SETTINGS SHEET, OPENED FROM THE PAGE (design-c).
 *
 * WHY. After PR #366 the sheet opened from the subject header's tile was drawn
 * INSIDE the header card on a phone: its top (the name field) cut off, the
 * sheet stuck in the card. The sheet is `position: fixed`, and a fixed box is
 * measured from the nearest ancestor with a transform. The header card rises
 * in (`.rise`, globals.css: `kf-rise ... both`, a transform animation that
 * fills forwards), so once it has played the card's transform is
 * `matrix(1, 0, 0, 1, 0, 0)`, not `none`, for good, and the card is the box
 * the sheet was measured from. Check 37 could not see it: every design-c
 * render asks for reduced motion (render.mjs, shoot()), under which `.rise`
 * does not apply at all, and it opens the sheet through `?sheet=`, not
 * through the tile.
 *
 * WHAT THIS DOES, on the subject page as the app draws it (preview/subject:
 * the real DashboardShell, SubjectHeader and SubjectSettingsControl on fixed
 * data; the signed-in route needs a session design-c does not have), with
 * motion ON (prefers-reduced-motion: no-preference), the entrance animations
 * left to end by themselves, at 390 x 844 and 360 x 800, in the app shell and
 * on the web, in ar and en (8 cases a side):
 *   1. before the tile is touched, one swipe must move the page (so a later
 *      "it did not move" means the sheet held it);
 *   2. the header's tile is TAPPED (a real touch), the sheet waited for;
 *   3. sheetPortalRead(), in the page:
 *      (a) the sheet is not inside the subject header card, and no ancestor
 *          of it is a box that `position: fixed` is measured from (transform,
 *          translate, rotate, scale, perspective, filter, backdrop-filter,
 *          contain, will-change, container-type): the element and the
 *          property are named;
 *      (b) the sheet's layer is the screen, and the sheet is inside it
 *          (top >= 0, bottom <= height + 1), as wide as the screen, or its
 *          own largest width centred;
 *      (c) the title and the name field are in view and uncovered
 *          (elementFromPoint at each one's centre is it, or inside it);
 *      and: focus is in the sheet, it is aria-modal, and its bottom padding
 *      keeps the 24 px above the safe area;
 *   4. the picture (the screen, not the whole page);
 *   5. (d) a swipe with the sheet open must NOT move the page;
 *   6. Escape closes it; focus is back on the tile; a swipe moves the page
 *      again.
 *
 * AFTER is judged: a finding fails the run. BEFORE is the witness: the same
 * steps on the base, reported, never judged (while the base is f5c9f97 it
 * shows (a), (b), (c) and (d) failing; once the base has the fix it passes).
 * So that the check cannot go blind when the base passes, two cases are
 * forced on every AFTER case, each undone:
 *   "inside":   the sheet's layer is moved into the header card and the card
 *               given a transform; the read must report (a) and (b);
 *   "unlocked": the page's lock is taken off under the open sheet; the swipe
 *               must move the page (so step 5's swipe is a real one).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const SP_KINDS = ['inside', 'unlocked'];

/** Steps 3 (a)-(c), IN THE PAGE. Self-contained (passed to evaluate as source). */
export function sheetPortalRead() {
  const f = [];
  const m = {};
  const T = 'check 38';
  const r1 = (n) => Math.round(n * 10) / 10;
  const name = (n) => (n ? `${n.tagName.toLowerCase()}${[...n.classList].slice(0, 3).map((c) => `.${c}`).join('')}` : 'nothing');
  const rect = (el) => { const b = el.getBoundingClientRect(); return { left: r1(b.left), top: r1(b.top), right: r1(b.right), bottom: r1(b.bottom), width: r1(b.width), height: r1(b.height) }; };
  const W = window.innerWidth;
  const H = window.innerHeight;
  m.screen = `${W}x${H}`;
  const tile = document.querySelector('[data-kf-subject-settings]');
  const card = tile && tile.closest('header');
  const form = document.querySelector('[data-kf-subject-sheet]');
  const dialog = form && form.closest('[role="dialog"]');
  if (!tile || !card) return { finding: `${T}: no subject header tile on the page`, measured: m };
  m.card = { is: name(card), transform: getComputedStyle(card).transform, animations: card.getAnimations().map((a) => `${a.animationName || a.transitionProperty || 'anonymous'}:${a.playState}`) };
  if (!form || !dialog) return { finding: `${T}: the sheet did not open`, measured: m };
  const layer = dialog.parentElement;
  // (a) where the sheet is written, and what its `position: fixed` is measured from.
  m.parent = name(layer.parentElement);
  if (card.contains(dialog)) f.push(`${T} (a): the sheet is inside the subject header card (${name(card)})`);
  const holds = (n) => {
    const cs = getComputedStyle(n);
    const out = [];
    for (const p of ['transform', 'translate', 'rotate', 'scale', 'perspective', 'filter']) if (cs[p] && cs[p] !== 'none') out.push(`${p}: ${cs[p]}`);
    const bf = cs.backdropFilter || cs.webkitBackdropFilter;
    if (bf && bf !== 'none') out.push(`backdrop-filter: ${bf}`);
    if (/paint|layout|strict|content/.test(cs.contain || '')) out.push(`contain: ${cs.contain}`);
    if (/transform|translate|rotate|scale|perspective|filter/.test(cs.willChange || '')) out.push(`will-change: ${cs.willChange}`);
    if (cs.containerType && cs.containerType !== 'normal') out.push(`container-type: ${cs.containerType}`);
    return out;
  };
  m.fixedFrom = [];
  for (let n = layer.parentElement; n && n !== document.documentElement; n = n.parentElement) {
    const why = holds(n);
    if (why.length) m.fixedFrom.push(`${name(n)} { ${why.join('; ')} }`);
  }
  if (m.fixedFrom.length) f.push(`${T} (a): the sheet's position: fixed is measured from ${m.fixedFrom.join(', then ')}, not from the screen`);
  // (b) the layer is the screen; the sheet is inside it and as wide as it (or its largest width, centred).
  const lb = rect(layer);
  const db = rect(dialog);
  m.layer = lb;
  m.sheet = db;
  if (Math.abs(lb.left) > 0.5 || Math.abs(lb.top) > 0.5 || Math.abs(lb.width - W) > 1 || Math.abs(lb.height - H) > 1) f.push(`${T} (b): the sheet's layer is ${lb.width} x ${lb.height} at ${lb.left}, ${lb.top}, not the ${W} x ${H} screen`);
  if (db.top < -0.5) f.push(`${T} (b): the sheet starts ${r1(-db.top)} px above the screen`);
  if (db.bottom > H + 1) f.push(`${T} (b): the sheet ends ${r1(db.bottom - H)} px below the screen`);
  const full = db.left <= 0.5 && db.right >= W - 0.5;
  const centred = W > 512 && db.width <= 512.5 && Math.abs(db.left - (W - db.right)) <= 1;
  if (!full && !centred) f.push(`${T} (b): the sheet spans ${db.left} to ${db.right} of a ${W} px screen (neither the screen's width nor its largest width centred)`);
  // (c) the title and the name field: in view, and what a finger at their centre would touch.
  const seen = (el, what) => {
    if (!el) { f.push(`${T} (c): no ${what} in the sheet`); return; }
    const b = rect(el);
    const cx = (b.left + b.right) / 2;
    const cy = (b.top + b.bottom) / 2;
    const hit = cx >= 0 && cy >= 0 && cx <= W && cy <= H ? document.elementFromPoint(cx, cy) : null;
    m[what] = { top: b.top, bottom: b.bottom, hit: name(hit) };
    if (b.width <= 0 || b.height <= 0 || b.top < -0.5 || b.bottom > H + 1 || b.left < -0.5 || b.right > W + 0.5) f.push(`${T} (c): the ${what} is cut off (${b.left}, ${b.top} to ${b.right}, ${b.bottom} on a ${W} x ${H} screen)`);
    else if (!hit || !(hit === el || el.contains(hit))) f.push(`${T} (c): the ${what} is covered: the point at its centre is ${name(hit)}`);
  };
  seen(form.querySelector('h2'), 'title');
  seen(form.querySelector('[data-kf-subject-name]'), 'name field');
  // Focus, the dialog, the room above the home indicator.
  m.focus = name(document.activeElement);
  if (!dialog.contains(document.activeElement)) f.push(`${T}: focus is on ${m.focus}, not in the sheet`);
  if (dialog.getAttribute('aria-modal') !== 'true') f.push(`${T}: the sheet is not aria-modal`);
  if (layer.getAttribute('aria-hidden') === 'true') f.push(`${T}: the open sheet's layer is aria-hidden`);
  m.padBottom = parseFloat(getComputedStyle(form).paddingBottom);
  if (!(m.padBottom >= 24)) f.push(`${T}: the sheet's bottom padding is ${m.padBottom} px, want at least 24 (1.5rem + the safe area)`);
  m.pageY = Math.round(window.scrollY);
  m.rootOverflow = getComputedStyle(document.documentElement).overflowY;
  return { finding: f.length ? f.join('; ') : null, measured: m };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Finite animations and transitions end by themselves; an infinite one (a spinner) is held at its first frame. */
const settle = (tab) => tab.evaluate(async () => {
  const all = document.getAnimations();
  const finite = all.filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
  for (const a of all) if (!finite.includes(a)) { try { a.pause(); a.currentTime = 0; } catch {} }
  await Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 4000))]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
});

async function one(browser, base, c, font) {
  const findings = [];
  const measured = {};
  const forced = [];
  const ctx = await browser.createBrowserContext();
  const tab = await ctx.newPage();
  let png = null;
  try {
    await tab.setUserAgent(c.ua);
    await tab.setViewport(c.view);
    // Motion ON: the header card's entrance is the cause, and reduced motion removes it.
    await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    if (font) {
      await tab.setRequestInterception(true);
      tab.on('request', (r) => {
        const u = r.url();
        if (!u.startsWith(font.FONT_HOST)) return r.continue();
        const body = font.fontFiles.get(u.slice(font.FONT_HOST.length));
        return body ? r.respond({ status: 200, contentType: 'font/woff2', body, headers: { 'access-control-allow-origin': '*' } }) : r.respond({ status: 404, body: '' });
      });
    }
    const q = new URLSearchParams({ platform: c.platform, theme: 'light' }).toString();
    const res = await tab.goto(`${base}/${c.locale}/preview/subject?${q}`, { waitUntil: 'networkidle0', timeout: 90000 });
    if (!res || res.status() !== 200) throw new Error(`preview/subject answered ${res ? res.status() : 'nothing'}`);
    if (font) {
      await tab.addStyleTag({ content: font.PIN });
      await tab.evaluate(async (family, weights) => {
        await Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, 'اب ab')));
        await document.fonts.ready;
      }, font.FAMILY, font.WEIGHTS);
    }
    await settle(tab);
    const W = c.view.width;
    const H = c.view.height;
    // One swipe: a finger down at the middle of the screen's width, y px down it, dragged up 150 px
    // in ten moves, lifted (real touch events, as a phone sends them; CDP's synthesizeScrollGesture
    // with a touch source moves nothing in headless Chrome). Returns how far the page moved.
    const swipe = async (y) => {
      const y0 = await tab.evaluate(() => window.scrollY);
      const x = Math.round(W / 2);
      await tab.touchscreen.touchStart(x, Math.round(y));
      for (let i = 1; i <= 10; i++) { await tab.touchscreen.touchMove(x, Math.round(y) - i * 15); await sleep(16); }
      await tab.touchscreen.touchEnd();
      await sleep(400);
      await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      return Math.round((await tab.evaluate(() => window.scrollY)) - y0);
    };
    // 1. The page moves under a swipe while no sheet is open.
    measured.room = await tab.evaluate(() => Math.round(document.documentElement.scrollHeight - window.innerHeight));
    if (measured.room < 120) findings.push(`check 38: the page has ${measured.room} px to scroll, too little to judge the lock`);
    measured.movedBefore = await swipe(H * 0.6);
    if (measured.movedBefore < 50) findings.push(`check 38: with no sheet open a 150 px swipe moved the page ${measured.movedBefore} px (the swipe is not a real one here)`);
    await tab.evaluate(() => window.scrollTo(0, 0));
    await sleep(100);
    // 2. The tile, tapped.
    await tab.waitForSelector('[data-kf-subject-settings]', { timeout: 10000 });
    await tab.tap('[data-kf-subject-settings]');
    await tab.waitForSelector('[role="dialog"] [data-kf-subject-sheet]', { timeout: 10000 });
    await settle(tab);
    // 3. The read.
    await tab.evaluate(`window.sheetPortalRead = ${sheetPortalRead.toString()};`);
    const read = await tab.evaluate(() => window.sheetPortalRead());
    Object.assign(measured, read.measured);
    if (read.finding) findings.push(read.finding);
    // 4. The picture: the screen.
    if (c.png) { png = c.png; await tab.screenshot({ path: png, type: 'png' }); }
    // 5. (d) the page behind does not move.
    const top = read.measured.sheet ? read.measured.sheet.top : H;
    const at = Math.min(Math.max(top - 24, 170), H - 40);
    measured.movedOpen = await swipe(at);
    if (Math.abs(measured.movedOpen) > 1) findings.push(`check 38 (d): the page behind moved ${measured.movedOpen} px under the open sheet`);
    const still = await tab.evaluate(() => { const f = document.querySelector('[data-kf-subject-sheet]'); return !!f && f.closest('[role="dialog"]').parentElement.getAttribute('aria-hidden') !== 'true'; });
    if (!still) findings.push('check 38: the swipe closed the sheet');
    // The forced cases (AFTER only), each undone.
    if (c.force && still) {
      const y0 = await tab.evaluate(() => window.scrollY);
      const was = await tab.evaluate(() => { const r = document.documentElement; const w = r.style.overflow; r.style.overflow = ''; return w; });
      const moved = await swipe(at).catch(() => 0);
      await tab.evaluate((w, y) => { document.documentElement.style.overflow = w; window.scrollTo(0, y); }, was, y0);
      await sleep(100);
      forced.push({ kind: 'unlocked', caught: Math.abs(moved) >= 50, moved });
      const inside = await tab.evaluate(() => {
        const form = document.querySelector('[data-kf-subject-sheet]');
        const layer = form.closest('[role="dialog"]').parentElement;
        const card = document.querySelector('[data-kf-subject-settings]').closest('header');
        const home = layer.parentElement;
        const next = layer.nextSibling;
        const style = card.getAttribute('style');
        // Moving an element takes focus off what is inside it: it is given back with the layer.
        const focused = document.activeElement;
        card.appendChild(layer);
        card.style.transform = 'translateZ(0)';
        try { return window.sheetPortalRead().finding; } finally {
          home.insertBefore(layer, next);
          if (style === null) card.removeAttribute('style'); else card.setAttribute('style', style);
          if (focused && focused.focus) focused.focus();
        }
      });
      forced.push({ kind: 'inside', caught: !!inside && /\(a\): the sheet is inside/.test(inside) && /\(a\): the sheet's position: fixed is measured from/.test(inside) && /\(b\): /.test(inside), said: (inside || '').slice(0, 400) });
      const again = await tab.evaluate(() => window.sheetPortalRead().finding);
      if (again) findings.push(`check 38: after the forced cases were undone the read says: ${again}`);
    }
    // 6. Escape closes it, focus goes back to the tile, the page moves again.
    await tab.keyboard.press('Escape');
    const closed = await tab.waitForFunction(() => {
      const f = document.querySelector('[data-kf-subject-sheet]');
      return !f || f.closest('[role="dialog"]').parentElement.getAttribute('aria-hidden') === 'true';
    }, { timeout: 5000 }).then(() => true, () => false);
    if (!closed) findings.push('check 38: Escape did not close the sheet');
    await settle(tab);
    const end = await tab.evaluate(() => ({ back: document.activeElement === document.querySelector('[data-kf-subject-settings]'), focus: document.activeElement ? document.activeElement.tagName.toLowerCase() : 'nothing', overflow: document.documentElement.style.overflow }));
    measured.focusBack = end.back;
    if (!end.back) findings.push(`check 38: after closing, focus is on ${end.focus}, not back on the header's tile`);
    if (end.overflow) findings.push(`check 38 (d): after closing, the page's root still has overflow: ${end.overflow}`);
    measured.movedAfter = await swipe(H * 0.6);
    if (measured.movedAfter < 50) findings.push(`check 38 (d): after closing, a 150 px swipe moved the page ${measured.movedAfter} px (scrolling was not given back)`);
  } catch (e) {
    findings.push(`check 38: the case stopped: ${String(e && e.message ? e.message : e).slice(0, 300)}`);
  } finally {
    await ctx.close().catch(() => {});
  }
  return { name: c.name, findings, measured, forced, png };
}

/**
 * Runs the 8 cases on AFTER (judged, forced cases, pictures) and on BEFORE (the witness).
 * Returns { failures, rows, forced }; prints one line a case.
 */
export async function sheetPortalRun({ browser, sides, out, font, ua, views, only }) {
  const dir = join(out, 'sheet-portal');
  const cases = [];
  for (const locale of ['ar', 'en']) {
    for (const [shell, platform] of [['app', 'native'], ['web', 'web']]) {
      for (const [w, view] of [[390, views.PHONE], [360, views.A360]]) {
        const agent = shell === 'app' ? ua.APP : w === 360 ? ua.ANDROID : ua.SAFARI;
        cases.push({ name: `${locale}-sheet-portal-${shell}-${w}`, locale, platform, view, ua: agent });
      }
    }
  }
  const rows = [];
  const forced = Object.fromEntries(SP_KINDS.map((k) => [k, { ran: 0, caught: 0 }]));
  let failures = 0;
  for (const side of ['before', 'after']) {
    mkdirSync(join(dir, side), { recursive: true });
    for (const c of cases) {
      if (only && !only.test(c.name)) continue;
      const r = await one(browser, sides[side], { ...c, force: side === 'after', png: join(dir, side, `${c.name}.png`) }, font);
      rows.push({ side, ...r, png: r.png ? `sheet-portal/${side}/${c.name}.png` : null });
      const s = r.measured.sheet;
      const facts = `sheet ${s ? `${s.left},${s.top} ${s.width}x${s.height}` : 'not read'} on ${r.measured.screen || '?'}; written in ${r.measured.parent || '?'}; header card transform ${r.measured.card ? r.measured.card.transform : '?'}; page moved ${r.measured.movedBefore ?? '?'} / ${r.measured.movedOpen ?? '?'} / ${r.measured.movedAfter ?? '?'} px (closed / open / closed again); focus back ${r.measured.focusBack ?? '?'}`;
      if (side === 'after') {
        for (const x of r.forced) { forced[x.kind].ran++; if (x.caught) forced[x.kind].caught++; }
        if (r.findings.length) { failures += r.findings.length; console.log(`FAIL check 38 after  ${c.name}: ${r.findings.join('; ')} [${facts}]`); }
        else console.log(`ok   check 38 after  ${c.name}: ${facts}`);
      } else {
        console.log(`${r.findings.length ? 'witness (not judged), check 38 FAILS on before' : 'witness (not judged), check 38 passes on before'} ${c.name}: ${r.findings.join('; ') || 'no finding'} [${facts}]`);
      }
    }
  }
  return { failures, rows, forced };
}
