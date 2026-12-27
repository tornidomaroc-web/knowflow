/**
 * CHECKS 64 TO 69: THE HOME PAGE'S MOTION (landing PR B), run by landing2.mjs
 * inside its own pass. Every other landing check, and every screen render.mjs
 * draws, asks for reduced motion and so reads the finished page; these alone
 * let it move (except 66, which asks for less motion and must see none).
 *
 *   64 first    from the first painted frame on, in every frame until the hero
 *               stands: the headline, the text and the way in (Apple's badge on
 *               an iPhone) are opaque, unmoved, not animated, and under a tap
 *   65 end      motion on, after a whole scroll: the picture of the page with
 *               reduced motion (check 22's compare and bound), and no landing
 *               animation still holding an element; ar/en, light/dark, 393/1280
 *   66 less     reduced motion: no animation of any kind in the page, in any frame, through
 *               the load, a whole scroll and an answered question
 *   67 inside   nothing that moves leaves the window at any moment, read every
 *               50 ms of the motion's own clock, at 320 to 1280 (the beam and
 *               the line, pseudo-elements, from their computed boxes); on the
 *               same clock the answer comes first and its file after it
 *   68 once     each waiting drawing plays when it is seen, also after jumping
 *               past it; nothing plays twice: not on a second scroll, not after
 *               printing or a change of the reduced-motion setting, not on a
 *               way back to the page in the same visit; nothing stays hidden
 *   69 shift    the motion moves no layout: Chrome's own layout-shift entries
 *               add up to 0 while everything plays (fonts loaded first: their
 *               swap is a shift of its own, on main too)
 *
 * Each rule is FORCED (LM_KINDS): a fault is planted in a fresh page and the
 * same reading must flag it, every time.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { sameCheck } from './camera.mjs';

export const LM_KINDS = ['m-late', 'm-fade', 'm-hidden', 'm-stuck', 'm-holds', 'm-unguarded', 'm-script', 'm-outside', 'm-beam', 'm-snap', 'm-dead', 'm-loop', 'm-reprint', 'm-again', 'm-shift'];

const PHONE = { w: 393, h: 852 };
const DESK = { w: 1280, h: 800 };
/** The hero's last card stands at 1310 ms; the line and its coins at 1080. */
const LONGEST = 1400;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── The planted faults: a rule of CSS, or a script before the page's own. ── */
const ZZ = '@keyframes zz-fade { from { opacity: 0; } }';
const PLANTS = {
  'm-late': { css: `${ZZ} .l2-cta { animation: zz-fade 600ms 400ms both; }` },
  'm-fade': { css: `${ZZ} .l2-h1 { animation: zz-fade 600ms both; }` },
  'm-hidden': { css: '.l2-cta { visibility: hidden; }' },
  'm-stuck': { css: '@keyframes l2-settle { from { transform: scale(0.94); } to { transform: translateX(3px); } } .l2-out { animation-fill-mode: both !important; }' },
  'm-holds': { css: '.l2-out { animation-fill-mode: both !important; }' },
  'm-unguarded': { css: `${ZZ} .l2-out { animation: zz-fade 600ms; }` },
  'm-outside': { css: '.l2-out-quiz { --l2-dx: 60px !important; }' },
  'm-script': { js: () => addEventListener('load', () => document.querySelector('.l2-out').animate([{ transform: 'translateY(40px)' }, {}], 1500)) },
  'm-beam': { css: '@keyframes l2-beam { from { opacity: 1; transform: translateX(-600px); } }' },
  'm-snap': { css: '.l2-reply, .l2-chat .l2-chip { animation-duration: 0s !important; animation-delay: 0s !important; }' },
  'm-dead': { js: () => { IntersectionObserver.prototype.observe = () => {}; } },
  'm-loop': { css: '.l2-out { animation-iteration-count: 3 !important; }' },
  // A drawing that has played is never marked so.
  'm-reprint': { js: () => { const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (k, v) { if (v !== 'done') set.call(this, k, v); }; } },
  // The mark that ends the motion for this visit is never written.
  'm-again': { js: () => { const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (k, v) { if (k !== 'data-l2-met') set.call(this, k, v); }; } },
  'm-shift': { css: '@keyframes l2-settle { from { margin-top: 24px; } }' },
};

/**
 * A page whose own server refused a connection is not the page: loaded again, up to three times, and said in the log.
 * Only the connection counts (net::ERR_CONNECTION_*). A file that answers with an error, or a page that draws wrong, stands.
 */
const REFUSED = /net::ERR_CONNECTION_/;
async function open(browser, base, c, font, opts) {
  for (let i = 1; ; i++) {
    try { return await openOnce(browser, base, c, font, opts); }
    catch (e) { if (i === 3 || !REFUSED.test(e.message)) throw e; console.log(`       ${c.name}: ${e.message}; loaded again`); await wait(500); }
  }
}
async function openOnce(browser, base, c, font, { reduce = false, plant = null, pin = true, before = null } = {}) {
  const ctx = await browser.createBrowserContext();
  try {
    const tab = await ctx.newPage();
    await tab.setUserAgent(c.ua);
    await tab.setViewport({ width: c.view.w, height: c.view.h, deviceScaleFactor: c.view.w > 1000 ? 1 : 2, isMobile: c.view.w < 1024, hasTouch: c.view.w < 1024 });
    await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }]);
    await tab.setCookie({ name: 'kf-theme', value: c.theme || 'light', url: base });
    await tab.setRequestInterception(true);
    tab.on('request', (r) => {
      if (!r.url().startsWith(font.FONT_HOST)) return r.continue();
      const body = font.fontFiles.get(r.url().slice(font.FONT_HOST.length));
      return body ? r.respond({ status: 200, contentType: 'font/woff2', body, headers: { 'access-control-allow-origin': '*' } }) : r.respond({ status: 404, body: '' });
    });
    const refused = [];
    tab.on('requestfailed', (r) => { const why = r.failure()?.errorText || ''; if (r.url().startsWith(base) && REFUSED.test(why)) refused.push(`${why} at ${r.url()}`); });
    const p = plant ? PLANTS[plant] : {};
    if (p.js) await tab.evaluateOnNewDocument(p.js);
    // The last word in the cascade from the first frame: an adopted sheet stands after every sheet of the page.
    if (p.css) await tab.evaluateOnNewDocument((css) => { const s = new CSSStyleSheet(); s.replaceSync(css); document.adoptedStyleSheets = [s]; }, p.css);
    if (before) await tab.evaluateOnNewDocument(before);
    const res = await tab.goto(`${base}/${c.locale}`, { waitUntil: 'networkidle0', timeout: 90000 });
    if (!res || res.status() !== 200) throw new Error(`the home page answered ${res ? res.status() : 'nothing'}`);
    if (refused.length) throw new Error(refused[0]);
    if (pin) {
      await tab.evaluate((css) => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }, font.PIN);
      await tab.evaluate(async (family, weights) => { await Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, 'اب ab'))); await document.fonts.ready; }, font.FAMILY, font.WEIGHTS);
    }
    return { ctx, tab };
  } catch (e) { await ctx.close().catch(() => {}); throw e; }
}

/** The landing's own CSS animations now in effect, pseudo-elements included. */
const RUNNING = `(() => document.getAnimations().filter((a) => a.animationName && a.effect && a.effect.target && a.effect.target.closest('.l2')))`;
const settled = async (tab) => { for (let i = 0; i < 60; i++) { if (await tab.evaluate(`${RUNNING}().filter((a) => a.playState === 'running').length === 0`)) return; await wait(100); } };
const walk = (tab) => tab.evaluate(async () => { for (let y = 0; y <= document.documentElement.scrollHeight; y += 300) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 50)); } });
const top = (tab) => tab.evaluate(() => new Promise((r) => { scrollTo({ top: 0, behavior: 'instant' }); requestAnimationFrame(() => requestAnimationFrame(r)); }));
const toEnd = (tab) => tab.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
const show = (tab, sel) => tab.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'center', behavior: 'instant' }), sel);
const answer = (tab) => tab.evaluate(() => document.querySelectorAll('.l2-option')[0].click());

/* ── 64: every frame, read before it is painted ────────────────────────── */
function recordFirst() {
  const R = { frames: 0, at: null, bad: {}, end: 0 };
  window.lmFirst = R;
  const say = (what, t) => { if (!(what in R.bad)) R.bad[what] = Math.round(t); };
  const read = () => {
    const t = performance.now();
    // From the frame that holds the whole way in: the drawing after it has been parsed.
    if (document.querySelector('.l2-stage')) {
      R.frames++; R.end = t; if (R.at === null) R.at = t;
      for (const [q, name] of [['.l2-h1', 'headline'], ['.l2-lead', 'text'], ['[data-l2-cta]', 'way in']]) {
        const e = document.querySelector(q);
        for (let x = e; x; x = x.parentElement) {
          const g = getComputedStyle(x);
          if (Number(g.opacity) < 1 || g.visibility !== 'visible') say(`the ${name} is not fully shown`, t);
          if (g.transform !== 'none' || g.filter !== 'none' || g.clipPath !== 'none') say(`the ${name} is moved or clipped`, t);
          if (x.getAnimations().some((a) => a.animationName)) say(`the ${name} is animated`, t);
        }
        if (e.getAnimations({ subtree: true }).some((a) => a.animationName)) say(`something in the ${name} is animated`, t);
      }
      const a = [...document.querySelectorAll('[data-l2-cta] a')].find((x) => x.getClientRects().length);
      const r = a && a.getBoundingClientRect();
      const hit = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit || !a.contains(hit)) say('a tap on the way in does not reach it', t);
      if (a) R.way = a.getAttribute('data-l2-store') || a.getAttribute('href');
    }
    if (R.at === null || t - R.at < 1700) requestAnimationFrame(read);
  };
  requestAnimationFrame(read);
}
/** A starved machine draws too few frames to judge: read again, up to four loads. A fault seen in any of them stands. */
async function first(browser, base, c, font, plant) {
  const faults = new Set();
  for (let i = 1; ; i++) {
    const r = await firstOnce(browser, base, c, font, plant);
    r.f.forEach((x) => faults.add(x));
    if (!r.unread || faults.size || i === 4) return { f: [...faults, ...(r.unread && !faults.size ? [r.unread] : [])], note: `${r.note}${i > 1 ? `, load ${i}` : ''}` };
  }
}
async function firstOnce(browser, base, c, font, plant) {
  const { ctx, tab } = await open(browser, base, c, font, { plant, pin: false, before: recordFirst });
  try {
    await tab.waitForFunction(() => window.lmFirst.at !== null && performance.now() - window.lmFirst.at > 1750, { timeout: 20000 });
    const r = await tab.evaluate(() => ({ ...window.lmFirst, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null }));
    const f = Object.entries(r.bad).map(([what, at]) => `64 ${what} (at ${at} ms)`);
    let unread = null;
    if (r.frames < 10 || r.end - r.at < LONGEST) unread = `64 only ${r.frames} frames over ${Math.round(r.end - r.at)} ms were read`;
    if (r.fcp === null || r.at > r.fcp) unread = `64 the first frame read (${Math.round(r.at)} ms) came after the first paint (${r.fcp && Math.round(r.fcp)} ms)`;
    if (c.view.w < 1024 && r.way !== 'badge') f.push(`64 an iPhone's first way in is ${r.way}, want Apple's badge`);
    return { f, unread, note: `${r.frames} frames from ${Math.round(r.at)} ms (first paint ${Math.round(r.fcp)})` };
  } finally { await ctx.close().catch(() => {}); }
}

/* ── 65: the same picture as with reduced motion ───────────────────────── */
async function picture(browser, base, c, font, file, opts) {
  const { ctx, tab } = await open(browser, base, c, font, opts);
  try {
    await walk(tab); await settled(tab); await top(tab); await wait(200);
    const held = await tab.evaluate(`${RUNNING}().map((a) => a.animationName)`);
    const scenes = await tab.evaluate(() => [...document.querySelectorAll('[data-l2-scene]')].map((e) => e.getAttribute('data-l2-scene')).join());
    await tab.screenshot({ path: file, type: 'png', fullPage: true });
    return { held, scenes };
  } finally { await ctx.close().catch(() => {}); }
}
async function endState(browser, base, c, font, out, plant) {
  const still = join(out, 'landing-motion', `${c.name}-reduced.png`);
  const moved = join(out, 'landing-motion', `${c.name}-${plant || 'motion'}.png`);
  if (!plant) await picture(browser, base, c, font, still, { reduce: true });
  const { held, scenes } = await picture(browser, base, c, font, moved, { plant });
  const same = await sameCheck(browser, still, moved);
  const f = [];
  if (!same.same) f.push(`65 the page does not come to rest as the still one: ${same.why}`);
  if (held.length) f.push(`65 ended animations still hold ${held.length} element(s): ${[...new Set(held)].join(', ')}`);
  if (!plant && scenes !== 'done,done') f.push(`65 the picture proves nothing: the drawings are "${scenes}", want both played`);
  return { f, note: `${same.off ?? 0} px off, worst ${same.worst}/255` };
}

/* ── 66: less motion, none at all ──────────────────────────────────────── */
function recordAny() {
  window.lmAny = { frames: 0, names: [] };
  const read = () => {
    window.lmAny.frames++;
    for (const a of document.getAnimations()) { const t = a.effect && a.effect.target; const name = a.animationName || a.transitionProperty || 'a script'; if (t && t.closest('.l2') && !window.lmAny.names.includes(name)) window.lmAny.names.push(name); }
    if (document.querySelector('[data-l2-scene="wait"], [data-l2-scene="play"]') && !window.lmAny.names.includes('a waiting drawing')) window.lmAny.names.push('a waiting drawing');
    requestAnimationFrame(read);
  };
  requestAnimationFrame(read);
}
async function less(browser, base, c, font, plant) {
  const { ctx, tab } = await open(browser, base, c, font, { reduce: true, plant, before: recordAny });
  try {
    await walk(tab); await answer(tab); await wait(300);
    const r = await tab.evaluate(() => window.lmAny);
    const f = r.names.length ? [`66 with reduced motion the page still has: ${r.names.join(', ')}`] : [];
    if (r.frames < 10) f.push(`66 only ${r.frames} frames were read`);
    return { f, note: `0 animations in ${r.frames} frames` };
  } finally { await ctx.close().catch(() => {}); }
}

/* ── 67: inside the window, on the motion's own clock ──────────────────── */
async function inside(browser, base, c, font, plant) {
  const { ctx, tab } = await open(browser, base, c, font, { plant });
  try {
    await answer(tab);
    const r = await tab.evaluate((longest) => {
      const W = document.documentElement.clientWidth;
      // Everything starts again, and stands still at each moment read.
      const off = new CSSStyleSheet(); off.replaceSync('.l2-out, .l2-dot, .l2-sheet::after { animation: none !important; }');
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, off];
      void document.body.offsetWidth; document.getAnimations();
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== off);
      document.documentElement.removeAttribute('data-l2-met');
      document.querySelector('.l2-quiz').removeAttribute('data-l2-scene');
      for (const e of document.querySelectorAll('.l2-chat, .l2-track')) e.setAttribute('data-l2-scene', 'play');
      void document.body.offsetWidth;
      const all = document.getAnimations().filter((a) => a.animationName && a.effect.target.closest('.l2'));
      const movers = [...new Map(all.map((a) => [a.effect, { e: a.effect.target, pseudo: a.effect.pseudoElement }])).values()];
      // A pseudo-element has no box to ask for: its computed place in its parent, then its transform about its origin.
      const span = ({ e, pseudo }) => {
        const b = e.getBoundingClientRect(); if (!pseudo) return b;
        const g = getComputedStyle(e, pseudo), m = new DOMMatrix(g.transform), o = parseFloat(g.transformOrigin), l = b.left + parseFloat(g.left) + o + m.e;
        return { left: l - o * m.a, right: l + (parseFloat(g.width) - o) * m.a };
      };
      const shown = (q) => Number(getComputedStyle(document.querySelector(q)).opacity);
      const story = [];
      let worst = { by: -Infinity }, page = 0;
      for (let t = 0; t <= longest; t += 50) {
        for (const a of all) { a.pause(); a.currentTime = t; }
        for (const x of movers) { const b = span(x); const by = Math.max(b.right - W, -b.left); if (by > worst.by) worst = { by, t, what: x.e.className + (x.pseudo || '') }; }
        story.push([shown('.l2-chat .l2-reply'), shown('.l2-chat .l2-chip')]);
        page = Math.max(page, document.documentElement.scrollWidth - W);
      }
      return { worst, page, story, names: [...new Set(all.map((a) => a.animationName))].sort() };
    }, LONGEST);
    const f = [];
    if (r.worst.by > 0.5) f.push(`67 "${r.worst.what}" is ${r.worst.by.toFixed(1)} px outside the window at ${r.worst.t} ms`);
    const reply = r.story.findIndex((x) => x[0] > 0.95), file = r.story.findIndex((x) => x[1] > 0);
    if (r.story[0][0] > 0 || r.story[0][1] > 0 || reply < 2 || file < reply || r.story.at(-1).join() !== '1,1') f.push(`67 the answer is not followed by its file: the answer stands at ${reply * 50} ms, the file begins at ${file * 50} ms`);
    if (r.page > 0) f.push(`67 the page is ${r.page} px wider than the window while it moves`);
    if (r.names.join() !== 'l2-beam,l2-grow,l2-pop,l2-rise,l2-settle') f.push(`67 not every drawing was read moving: ${r.names.join()}`);
    return { f, note: `at its closest ${(-r.worst.by).toFixed(1)} px from the window's edge` };
  } finally { await ctx.close().catch(() => {}); }
}

/* ── 68: when seen, once ───────────────────────────────────────────────── */
function recordStarts() {
  window.lmStarts = [];
  const ids = new WeakMap(); let n = 0;
  const note = (kind) => (e) => { if (!e.animationName.startsWith('l2-')) return; if (!ids.has(e.target)) ids.set(e.target, ++n); window.lmStarts.push(`${kind} ${e.animationName} ${e.target.className || e.target.tagName}#${ids.get(e.target)}`); };
  document.addEventListener('animationstart', note('start'), true);
  document.addEventListener('animationiteration', note('repeat'), true);
}
async function once(browser, base, c, font, plant) {
  const { ctx, tab } = await open(browser, base, c, font, { plant, before: recordStarts });
  try {
    const f = [];
    // Past both at once, then back to each.
    await toEnd(tab); await wait(250);
    for (const [sel, parts] of [['.l2-track', '.l2-stop'], ['.l2-chat', '.l2-reply, .l2-chip']]) {
      await show(tab, sel); await wait(200); await settled(tab);
      // The mark is written by the end event, which may come a frame after the clock says so.
      await tab.waitForFunction((q) => document.querySelector(q).getAttribute('data-l2-scene') === 'done', { timeout: 1500 }, sel).catch(() => {});
      const r = await tab.evaluate((q, inner) => { const e = document.querySelector(q); return { scene: e.getAttribute('data-l2-scene'), hidden: [...e.querySelectorAll(inner)].filter((x) => getComputedStyle(x).opacity !== '1').length }; }, sel, parts);
      if (r.scene !== (plant === 'm-reprint' ? 'play' : 'done') || r.hidden) f.push(`68 ${sel} is "${r.scene}" on the screen, ${r.hidden} part(s) of it hidden`);
    }
    await top(tab); await walk(tab); await settled(tab);
    let starts = await tab.evaluate(() => window.lmStarts);
    const again = starts.filter((x, i) => x.startsWith('repeat') || starts.indexOf(x) !== i);
    if (again.length) f.push(`68 ${again.length} movement(s) played again: ${again[0]}`);
    if (!starts.some((x) => x.includes('l2-settle'))) f.push('68 the hero never played');
    // The quiz's mark too, then the two ways a guard stops applying and applies again: a printer, and the visitor's setting.
    await answer(tab); await wait(150); await settled(tab);
    await tab.evaluate(() => { window.lmStarts.length = 0; });
    const beat = () => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await tab.emulateMediaType('print'); await beat(); await tab.emulateMediaType('screen'); await beat();
    await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await beat();
    await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]); await wait(250);
    const more = await tab.evaluate(() => window.lmStarts);
    if (more.length) f.push(`68 after printing or a change of the setting, ${more.length} movement(s) played again: ${more.map((x) => x.split(' ')[1]).join(', ')}`);
    // Away by the page's own link and back by the header's: one visit, one document.
    await tab.evaluate(() => { window.lmStarts.length = 0; window.lmSame = true; document.querySelector('.l2 a[href$="/pricing"]').click(); });
    await tab.waitForFunction(() => !document.querySelector('.l2'), { timeout: 20000 });
    await tab.evaluate((l) => document.querySelector(`header a[href="/${l}"]`).click(), c.locale);
    await tab.waitForFunction(() => document.querySelector('.l2'), { timeout: 20000 });
    await wait(300); await walk(tab); await wait(300);
    const back = await tab.evaluate(() => ({ same: window.lmSame === true, starts: window.lmStarts, waiting: document.querySelectorAll('[data-l2-scene]').length }));
    if (!back.same) f.push('68 the way back loaded a new document: nothing was proved about one visit');
    if (back.starts.length || back.waiting) f.push(`68 back on the page in the same visit, it played again: ${back.starts[0] || 'a drawing waits'}`);
    return { f, note: `${starts.length} movements, each once` };
  } finally { await ctx.close().catch(() => {}); }
}

/* ── 69: no layout moves ───────────────────────────────────────────────── */
async function shift(browser, base, c, font, plant) {
  const { ctx, tab } = await open(browser, base, c, font, { plant, before: recordStarts });
  try {
    await settled(tab);
    // The first showing's end event marks the hero as played; it must be in before the mark is taken off.
    await tab.waitForFunction(() => document.documentElement.hasAttribute('data-l2-met'), { timeout: 5000 });
    await tab.evaluate(() => {
      window.lmStarts.length = 0;
      window.lmShift = [];
      // `buffered: false`: what came before (the font swap) is not the motion's.
      window.lmWatch = new PerformanceObserver((l) => { for (const e of l.getEntries()) window.lmShift.push({ v: e.value, what: e.sources.map((s) => (s.node && s.node.className) || '?').slice(0, 3).join(' + ') }); });
      window.lmWatch.observe({ type: 'layout-shift', buffered: false });
    });
    // The hero again, on the screen, with the fonts already there.
    await tab.evaluate(() => document.documentElement.removeAttribute('data-l2-met'));
    await tab.evaluate(() => { const off = new CSSStyleSheet(); off.replaceSync('.l2-out, .l2-sheet::after { animation: none !important; }'); const was = [...document.adoptedStyleSheets]; document.adoptedStyleSheets = [...was, off]; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { document.adoptedStyleSheets = was; r(); }))); });
    await wait(200);
    await settled(tab);
    const ran = await tab.evaluate(() => window.lmStarts.filter((x) => x.includes('l2-settle')).length);
    for (const sel of ['.l2-chat', '.l2-quiz', '.l2-track']) { await show(tab, sel); await wait(150); if (sel === '.l2-quiz') await answer(tab); await wait(100); await settled(tab); }
    await wait(150);
    const got = await tab.evaluate(() => window.lmShift);
    const sum = got.reduce((s, x) => s + x.v, 0);
    const f = [];
    if (sum > 0) f.push(`69 the motion shifts the layout by ${sum.toFixed(5)}: ${got[0].what}`);
    if (ran < 3) f.push(`69 the hero did not play again (${ran} of its cards)`);
    return { f, note: `shift ${sum}` };
  } finally { await ctx.close().catch(() => {}); }
}

/** Runs checks 64 to 69 on AFTER. Rows of the shape landing2.mjs counts: { name, findings, forced, measured }. */
export async function landingMotionRun({ browser, base, out, font, ua, pool = 4 }) {
  mkdirSync(join(out, 'landing-motion'), { recursive: true });
  const at = (locale, view, extra = {}) => ({ locale, view, ua: view.w < 1024 ? ua.SAFARI : ua.DESK, theme: 'light', ...extra });
  const cases = [];
  const add = (n, run, c, plants) => cases.push({ name: `${c.locale}-landing-motion-${n}-${c.view.w}${n === 65 ? `-${c.theme}` : ''}`, run, c, plants });
  for (const locale of ['ar', 'en']) {
    for (const view of [PHONE, DESK]) {
      add(64, first, at(locale, view), ['m-late', 'm-fade', 'm-hidden']);
      for (const theme of ['light', 'dark']) add(65, endState, at(locale, view, { theme }), theme === 'light' ? ['m-stuck', 'm-holds'] : []);
      add(66, less, at(locale, view), ['m-unguarded', 'm-script']);
      add(68, once, at(locale, view), view === PHONE ? ['m-dead', 'm-loop', 'm-reprint', 'm-again'] : ['m-dead']);
      add(69, shift, at(locale, view), ['m-shift']);
    }
    // A planted card starts 60 px out: past the window on a phone, inside the wide page's own margin.
    for (const w of [320, 360, 393, 768, 1024, 1280]) add(67, inside, at(locale, { w, h: w === 320 ? 568 : w < 700 ? 852 : 800 }), w === 393 ? ['m-outside', 'm-beam', 'm-snap'] : w < 400 ? ['m-outside'] : []);
  }
  const rows = new Array(cases.length);
  let next = 0;
  await Promise.all(Array.from({ length: pool }, async () => {
    while (next < cases.length) {
      const i = next++; const { name, run, c, plants } = cases[i];
      const row = rows[i] = { name, side: 'after', findings: [], forced: [], measured: null };
      try {
        const extra = run === endState ? [out] : [];
        const real = await run(browser, base, { ...c, name }, font, ...extra, null);
        row.findings.push(...real.f); row.measured = real.note;
        for (const kind of plants) {
          const said = await run(browser, base, { ...c, name }, font, ...extra, kind);
          // The plant's own fault must be the one named, not a reading that failed for another reason.
          const f = said.f.filter((x) => LM_SAYS[kind].test(x));
          row.forced.push({ kind, caught: f.length > 0, said: (f.length ? f : said.f).join('; ').slice(0, 300) });
        }
      } catch (e) { row.findings.push(`the case stopped: ${String(e && e.message ? e.message : e).slice(0, 300)}`); }
    }
  }));
  return rows;
}

/** What each planted fault must be refused for. */
const LM_SAYS = {
  'm-late': /^64 the way in is (?:not fully shown|animated)/, 'm-fade': /^64 the headline is (?:not fully shown|animated)/, 'm-hidden': /^64 (?:the way in is not fully shown|a tap on the way in)/,
  'm-stuck': /^65 the page does not come to rest/, 'm-holds': /^65 ended animations still hold/, 'm-unguarded': /^66 with reduced motion the page still has: .*zz-fade/,
  'm-script': /^66 with reduced motion the page still has: .*a script/, 'm-beam': /^67 "[^"]*l2-sheet::after" is .* outside/, 'm-snap': /^67 the answer is not followed/, 'm-reprint': /^68 after printing .*l2-rise.*/,
  'm-outside': /^67 "[^"]*l2-out-quiz[^"]*" is .* outside/, 'm-dead': /^68 \.l2-\w+ is "wait"/, 'm-loop': /^68 .* played again: repeat/, 'm-again': /^68 back on the page/, 'm-shift': /^69 the motion shifts/,
};
