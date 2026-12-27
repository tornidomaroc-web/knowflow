/**
 * CHECKS 54 TO 69: THE HOME PAGE (landing PR 1), as a phone and a computer draw it.
 *
 * WHAT IS DRIVEN: the real /ar and /en in light, at 360, 390 and 1280, each
 * with an iPhone's, an Android phone's and a computer's user agent, and once
 * per phone and desktop width with JavaScript off; then the layout's edges
 * (EDGES: 320, 932 on its side, 1024), one device each. The renders are kept
 * (landing-two/after). BEFORE is the old landing and is not opened.
 *
 *   54 doors    the first way in is the visitor's own: Apple's on an iPhone,
 *               the browser everywhere else; Android is offered no iPhone
 *               app to install; with no JavaScript both ways stand
 *   55 badge    every App Store link is the campaign link, to the character;
 *               at most one of Apple's badges is drawn, unsquashed, 40 px
 *               tall or more, nothing within a quarter of its height
 *   56 plans    Free's and Pro's figures are the limits code's (the same
 *               reading check 40 holds /pricing to), each bar in proportion,
 *               the price /pricing's own
 *   57 bar      the phone's bar never covers a section's last line, read off
 *               the words' own boxes at every step of the scroll; it does
 *               show somewhere on a phone, and never on a computer
 *   58 figure   no disputed ATP figure anywhere in the page's text
 *   59 lines    no line ends on a word that leans on the next one, no word
 *               leaves its card or the window, the drawings included, before
 *               and after the question is answered
 *   60 chip     a file's name and its extension are drawn in reading order
 *   61 quiz     an answer is marked, said in a live region, moves nothing
 *
 * All of these ask for reduced motion and read the finished page. Checks 64 to
 * 69, the page's motion, are landingmotion.mjs, run at the end of this pass.
 *
 * Each rule is FORCED on AFTER (L2_KINDS) and must flag its plant every time.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { landingMotionRun, LM_KINDS } from './landingmotion.mjs';

export const L2_KINDS = ['door', 'link', 'squash', 'crowd', 'figure', 'bar', 'cover', 'disputed', 'shortend', 'overflow', 'chip', 'silent', 'shift', ...LM_KINDS];
export const L2_LINK = 'https://apps.apple.com/app/apple-store/id6820418649?pt=129370782&ct=web-landing&mt=8';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const VIEWS = [{ w: 360, h: 780 }, { w: 390, h: 844 }, { w: 1280, h: 800 }];
/** The edges of the layout: the smallest phone, a phone on its side, the first width with two columns. One device each. */
const EDGES = [[{ w: 320, h: 568 }, 'iphone'], [{ w: 932, h: 430 }, 'iphone'], [{ w: 1024, h: 768 }, 'other']];
const POOL = Number(process.env.KF_LANDING2_POOL || 4);

/** The dictionaries' own words the page must show (one line each, plain literals). */
export function landingData(root) {
  const out = {};
  for (const loc of ['ar', 'en']) {
    const src = readFileSync(join(root, `src/lib/i18n/locales/${loc}.ts`), 'utf8');
    const pick = (re, what) => { const m = re.exec(src); if (!m) throw new Error(`checks 54-61: no ${what} in ${loc}.ts`); return m[1]; };
    const pro = pick(/\n {2}pricing: \{([\s\S]*?)\n {2}\}/, 'pricing');
    const price = /\n {4}pro: \{[\s\S]*?price: "([^"]+)"/.exec(pro)?.[1];
    if (!price) throw new Error(`checks 54-61: no pricing.pro.price in ${loc}.ts`);
    out[loc] = { price, wrong: pick(/\n {2}landing2: \{[\s\S]*?\n {6}wrong: "([^"]+)"/, 'landing2.quiz.wrong') };
  }
  return out;
}

/* ── Read in the page. Each is self-contained. ─────────────────────────── */

/** The lines of every text block of the page, hidden drawings included. */
function readLines(noscript) {
  const root = document.querySelector('[data-kf-landing2]');
  const blocks = new Map();
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const el = n.parentElement;
    if (!n.data.trim() || el.closest(noscript ? 'script, style, .sr-only' : 'script, style, noscript, .sr-only') || getComputedStyle(el).visibility === 'hidden') continue;
    let b = el;
    while (getComputedStyle(b).display.startsWith('inline') && !/flex|grid/.test(getComputedStyle(b).display)) b = b.parentElement;
    blocks.set(b, [...(blocks.get(b) || []), n]);
  }
  const out = [];
  for (const [b, nodes] of blocks) {
    let text = ''; const at = [];
    for (const n of nodes) { at.push({ n, from: text.length }); text += n.data; }
    const charBox = (i) => { let k = at.length - 1; while (at[k].from > i) k--; const g = document.createRange(); g.setStart(at[k].n, i - at[k].from); g.setEnd(at[k].n, i - at[k].from + 1); return g.getBoundingClientRect(); };
    const words = [];
    for (const m of text.matchAll(/\S+/g)) {
      const a = charBox(m.index), z = charBox(m.index + m[0].length - 1);
      if (a.height < 1) continue;
      words.push({ w: m[0], left: Math.min(a.left, z.left), right: Math.max(a.right, z.right), top: z.top, bottom: z.bottom });
    }
    if (!words.length) continue;
    const lines = [];
    for (const w of words) {
      const l = lines[lines.length - 1];
      const mid = (w.top + w.bottom) / 2;
      if (l && mid > l.top - 4 && mid < l.bottom + 4 && Math.abs(mid - l.mid) < (w.bottom - w.top) * 0.6) { l.words.push(w.w); l.bottom = Math.max(l.bottom, w.bottom); l.top = Math.min(l.top, w.top); l.left = Math.min(l.left, w.left); l.right = Math.max(l.right, w.right); l.mid = mid; }
      else lines.push({ words: [w.w], top: w.top, bottom: w.bottom, left: w.left, right: w.right, mid });
    }
    const holder = b.closest('.l2-shot, .l2-tr > span, .l2-out, .l2-chip, .l2-bubble, .l2-reply, .l2-option, .l2-head, .l2-button, .l2-table, .l2-card');
    const h = holder ? holder.getBoundingClientRect() : { left: 0, right: window.innerWidth };
    const sec = b.closest('section');
    out.push({ text: text.trim().slice(0, 50), lines, left: h.left, right: h.right, section: sec ? [...document.querySelectorAll('[data-kf-landing2] section')].indexOf(sec) : -1, y: window.scrollY });
  }
  return out;
}

function readPage() {
  const root = document.querySelector('[data-kf-landing2]');
  if (!root) return null;
  const seen = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const box = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top + scrollY, bottom: r.bottom + scrollY, width: r.width, height: r.height }; };
  const hero = root.querySelector('[data-l2-cta]');
  const ways = (e) => [...e.querySelectorAll('a')].filter(seen).map((a) => ({ to: a.hasAttribute('data-l2-store') ? 'store' : a.getAttribute('href'), kind: a.getAttribute('data-l2-store') || (a.hasAttribute('data-l2-start') ? 'start' : 'quiet'), ...box(a) }));
  const doors = [...root.querySelectorAll('[data-l2-door]')].filter(seen).map((d) => ({ door: d.getAttribute('data-l2-door'), ways: ways(d), ...box(d) })).sort((a, b) => a.top - b.top || (getComputedStyle(root).direction === 'rtl' ? b.right - a.right : a.left - b.left));
  const badges = [...root.querySelectorAll('[data-l2-store="badge"]')].filter(seen).map((a) => {
    const i = a.querySelector('img'), b = box(i), clear = b.height / 4 - 0.5;
    const near = [];
    const hit = (r) => r.width > 0 && r.right > b.left - clear && r.left < b.right + clear && r.bottom + scrollY > b.top - clear && r.top + scrollY < b.bottom + clear;
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) if (n.data.trim() && seen(n.parentElement) && !n.parentElement.closest('script, style, noscript, [data-l2-stick]')) { const g = document.createRange(); g.selectNodeContents(n); if ([...g.getClientRects()].some(hit)) near.push(n.data.trim().slice(0, 30)); }
    for (const e of document.querySelectorAll('.l2 img, .l2 svg, .l2 .kf-gold')) if (e !== i && seen(e) && !e.closest('[data-l2-stick]') && hit(e.getBoundingClientRect())) near.push(e.tagName);
    return { ...b, natural: i.naturalWidth / i.naturalHeight, loaded: i.complete && i.naturalWidth > 0, near, link: box(a).height };
  });
  const plans = [...root.querySelectorAll('[data-l2-plan]')].map((r) => ({ key: r.getAttribute('data-l2-plan'), ...Object.fromEntries(['free', 'pro'].map((t) => { const b = r.querySelector(`[data-l2-bar="${t}"]`); return [t, { n: b.querySelector('b').textContent.trim(), w: b.querySelector('.l2-fill').getBoundingClientRect().width, last: b.querySelector('b').getBoundingClientRect().right }]; })) }));
  const chips = [...root.querySelectorAll('[data-l2-chip]')].map((c) => {
    const letters = []; const tw = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) for (let i = 0; i < n.data.length; i++) { const g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + 1); const r = g.getBoundingClientRect(); if (r.width > 0) letters.push({ c: n.data[i], left: r.left, right: r.right, top: r.top }); }
    return letters;
  });
  const wide = document.documentElement.scrollWidth;
  return {
    device: document.documentElement.getAttribute('data-kf-device'), dir: getComputedStyle(root).direction, W: innerWidth, wide,
    hero: ways(hero), doors, badges, hrefs: [...document.querySelectorAll('a[href*="apple.com"], [data-l2-store]')].map((a) => a.getAttribute('href')),
    plans, price: root.querySelector('.l2-price')?.textContent.trim(), chips, bar: seen(root.querySelector('[data-l2-stick]')),
    // Each text node by itself: two table cells side by side must not read as one number.
    text: (() => { const t = []; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (!n.parentElement.closest('script, style')) t.push(n.data); return t.join('\n'); })(),
    said: [...root.querySelectorAll('.l2-said')].filter(seen).map((p) => p.textContent.replace(/\u00A0/g, ' ')), height: document.documentElement.scrollHeight,
    cells: [...root.querySelectorAll('.l2-tr')].map((r) => [...r.children].map((c) => Math.round(getComputedStyle(root).direction === 'rtl' ? c.getBoundingClientRect().right : c.getBoundingClientRect().left))),
  };
}

/* ── Judged here ───────────────────────────────────────────────────────── */
const LEANS = new Set(['إلى', 'على', 'حتى', 'عن', 'من', 'في', 'مع', 'أو', 'كل', 'لا', 'أي', 'the', 'and', 'any', 'for']);
/** A word that may not end a line: one or two letters, a preposition, a bare number. A stop or comma after it frees it; so do capitals (MD, AI). */
export function leansOnNext(word) {
  const w = word.normalize('NFC').replace(/\p{M}/gu, '');
  if (/[.,!?:;،؛؟)\]]$/u.test(w)) return false;
  if (/^و?\d+$/u.test(w)) return true;
  if (/^[A-Z]+$/.test(w)) return false;
  return LEANS.has(w.toLowerCase()) || LEANS.has(w.replace(/^و/u, '')) || (/^\p{L}{1,2}$/u.test(w));
}
export function judgeLines(blocks, W) {
  const f = [];
  for (const b of blocks) {
    b.lines.forEach((l, i) => {
      if (i < b.lines.length - 1 && leansOnNext(l.words[l.words.length - 1])) f.push(`59 a line ends on "${l.words[l.words.length - 1]}" in "${b.text}"`);
      if (l.left < b.left - 0.5 || l.right > b.right + 0.5 || l.left < -0.5 || l.right > W + 0.5) f.push(`59 "${l.words.join(' ')}" leaves its box (${Math.round(l.left)} to ${Math.round(l.right)} in ${Math.round(b.left)} to ${Math.round(b.right)})`);
    });
  }
  return f;
}
function judgePage(r, c, data) {
  if (!r) return ['54 this is not the new home page'];
  const f = [];
  const signup = `/${c.locale}/signup`;
  const say = (list) => JSON.stringify(list.map((x) => [x.kind, x.to]));
  const want = {
    iphone: { hero: [['badge', 'store'], ['quiet', signup]], first: 'iphone', iphone: ['button'] },
    android: { hero: [['start', signup]], first: 'web', iphone: [] },
    other: { hero: [['start', signup], ['quiet', '#doors']], first: 'web', iphone: ['badge'] },
    null: { hero: [['badge', 'store'], ['start', signup]], first: 'iphone', iphone: ['button'] },
  }[c.device];
  if (String(r.device) !== String(c.device)) f.push(`54 the page took the visitor for ${r.device}, want ${c.device}`);
  if (say(r.hero) !== JSON.stringify(want.hero)) f.push(`54 the ways in are ${say(r.hero)}, want ${JSON.stringify(want.hero)}`);
  if (r.doors.length !== 2 || r.doors[0].door !== want.first) f.push(`54 the doors are ${r.doors.map((d) => d.door)}, want ${want.first} first of two`);
  for (const d of r.doors) {
    const got = d.ways.map((x) => x.kind).join(); const w = (d.door === 'iphone' ? want.iphone : ['start']).join();
    if (got !== w || d.ways.some((x) => x.to !== (d.door === 'iphone' ? 'store' : signup))) f.push(`54 the ${d.door} door offers "${got}" ${say(d.ways)}, want "${w}"`);
  }
  for (const x of [...r.hero, ...r.doors.flatMap((d) => d.ways)]) if (x.height < 43.5) f.push(`54 a way in is ${x.height} px tall (${x.kind})`);
  if (r.hrefs.length < 4 || r.hrefs.some((h) => h !== L2_LINK)) f.push(`55 an App Store link is not the campaign link: ${JSON.stringify(r.hrefs.filter((h) => h !== L2_LINK))} of ${r.hrefs.length}`);
  if (r.badges.length !== (c.device === 'android' ? 0 : 1)) f.push(`55 ${r.badges.length} of Apple's badges drawn`);
  for (const b of r.badges) {
    if (!b.loaded) f.push('55 the badge did not load');
    if (Math.abs(b.width / b.height / b.natural - 1) > 0.01) f.push(`55 the badge is ${b.width} x ${b.height}, out of proportion`);
    if (b.height < 40) f.push(`55 the badge is ${b.height} px tall`);
    if (b.near.length) f.push(`55 inside the badge's clear space: ${b.near.join(', ')}`);
  }
  const F = data.figures;
  if (r.plans.map((p) => p.key).join() !== 'subjects,materials,questions,uploads,summaries,quizzes') f.push(`56 the plan rows are ${r.plans.map((p) => p.key)}`);
  for (const p of r.plans) {
    for (const t of ['free', 'pro']) if (p[t].n !== String(F[t][p.key])) f.push(`56 ${t} ${p.key} says ${p[t].n}, the code gives ${F[t][p.key]}`);
    if (Math.abs(p.free.w / p.pro.w - F.free[p.key] / F.pro[p.key]) > 0.01) f.push(`56 the ${p.key} bars are ${p.free.w.toFixed(0)} and ${p.pro.w.toFixed(0)} px, not ${F.free[p.key]} to ${F.pro[p.key]}`);
  }
  if (r.price !== data.text[c.locale].price) f.push(`56 the price says ${r.price}, /pricing says ${data.text[c.locale].price}`);
  const bad = /(?:^|\D)(3[1-9])(?!\d)/.exec(r.text);
  if (bad) f.push(`58 a disputed figure, "${bad[1]}", is in the page`);
  if (r.wide > r.W) f.push(`59 the page is ${r.wide} wide in a ${r.W} window`);
  for (const [i, row] of r.cells.entries()) if (row.some((x, j) => Math.abs(x - r.cells[0][j]) > 1)) f.push(`59 row ${i} of the summary table leaves its columns`);
  if (r.chips.length !== 2) f.push(`60 ${r.chips.length} file chips`);
  for (const letters of r.chips) {
    const s = letters.map((l) => l.c).join(''); const at = s.lastIndexOf('.pdf');
    const ext = letters.slice(at, at + 4), name = letters.slice(0, at).filter((l) => /\p{L}/u.test(l.c));
    if (at < 0) { f.push(`60 the chip "${s}" has no extension`); continue; }
    if (ext.some((l, i) => i && l.left < ext[i - 1].left)) f.push(`60 the extension of "${s}" is not drawn as ".pdf"`);
    else if (r.dir === 'rtl' ? ext[3].right > Math.min(...name.map((l) => l.left)) + 1 : ext[0].left < Math.max(...name.map((l) => l.right)) - 1) f.push(`60 the extension of "${s}" is on the wrong side of the name`);
    if (new Set(letters.map((l) => Math.round(l.top / 8))).size > 2) f.push(`60 the chip "${s}" is cut over lines`);
  }
  return f;
}

/* ── Driven ────────────────────────────────────────────────────────────── */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (tab, c) => (c.js ? tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))) : wait(120));

/** Check 57: down the page in steps; the words' own boxes against the bar's. Stops at the first cover when `first`. */
async function barWalk(tab, first) {
  return tab.evaluate(async (blocks, stopAtFirst) => {
    const bar = document.querySelector('[data-l2-stick]');
    const H = innerHeight, last = new Map();
    // A section's last line is the lowest line of words in it, page coordinates.
    for (const b of blocks) if (b.section >= 0) for (const l of b.lines) { const y = l.bottom + b.y; if (!last.has(b.section) || last.get(b.section).bottom < y) last.set(b.section, { top: l.top + b.y, bottom: y, words: l.words.join(' ') }); }
    const found = []; let shown = 0, steps = 0;
    for (let y = 0; y <= document.documentElement.scrollHeight - H; y += 29) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      steps++;
      const covers = () => { const top = bar.getBoundingClientRect().top; return getComputedStyle(bar).visibility === 'hidden' || getComputedStyle(bar).display === 'none' ? null : [...last].filter(([, l]) => l.bottom - scrollY > top + 0.5 && l.top - scrollY < H); };
      // A busy machine may draw the bar's answer a few frames late: a cover counts when it stays.
      let now = covers();
      for (let i = 0; i < 12 && now && now.length; i++) { await new Promise((r) => requestAnimationFrame(r)); now = covers(); }
      if (!now) continue;
      shown++;
      for (const [s, l] of now) found.push(`57 at ${y} px the bar covers the last line of section ${s + 1}, "${l.words.slice(0, 40)}"`);
      if (stopAtFirst && found.length) break;
    }
    scrollTo({ top: 0, behavior: 'instant' });
    return { found, shown, steps, sections: last.size };
  }, await tab.evaluate(readLines), first);
}

async function quiz(tab, c, data) {
  const before = await tab.evaluate(() => document.documentElement.scrollHeight);
  await tab.evaluate(() => document.querySelectorAll('.l2-option')[0].click());
  await frames(tab, c);
  const r = await tab.evaluate(() => ({ marks: [...document.querySelectorAll('.l2-option')].map((o) => o.getAttribute('data-mark')), said: document.querySelector('.l2-said').textContent.replace(/\u00A0/g, ' '), live: document.querySelector('.l2-said').getAttribute('aria-live'), h: document.documentElement.scrollHeight }));
  const f = [];
  if (r.marks.join() !== 'wrong,right,,') f.push(`61 the answers are marked ${r.marks}`);
  if (r.said !== data.text[c.locale].wrong) f.push(`61 the answer says "${r.said}"`);
  if (r.live !== 'polite') f.push('61 the answer is not announced');
  if (r.h !== before) f.push(`61 answering moved the page by ${r.h - before} px`);
  return f;
}

async function open(browser, base, c, font) {
  const ctx = await browser.createBrowserContext();
  const tab = await ctx.newPage();
  await tab.setUserAgent(c.ua);
  await tab.setJavaScriptEnabled(c.js);
  await tab.setViewport({ width: c.view.w, height: c.view.h, deviceScaleFactor: c.view.w > 1000 ? 1 : 2, isMobile: c.view.w < 1024, hasTouch: c.view.w < 1024 });
  await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await tab.setRequestInterception(true);
  tab.on('request', (r) => {
    if (!r.url().startsWith(font.FONT_HOST)) return r.continue();
    const body = font.fontFiles.get(r.url().slice(font.FONT_HOST.length));
    return body ? r.respond({ status: 200, contentType: 'font/woff2', body, headers: { 'access-control-allow-origin': '*' } }) : r.respond({ status: 404, body: '' });
  });
  const res = await tab.goto(`${base}/${c.locale}`, { waitUntil: 'networkidle0', timeout: 90000 });
  if (!res || res.status() !== 200) throw new Error(`the home page answered ${res ? res.status() : 'nothing'}`);
  await tab.evaluate((css) => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }, font.PIN);
  await tab.evaluate(async (family, weights) => { await Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, 'اب ab'))); }, font.FAMILY, font.WEIGHTS);
  await frames(tab, c);
  return { ctx, tab };
}

async function one(browser, base, c, font, data, out) {
  const row = { name: c.name, side: 'after', findings: [], forced: [], measured: null };
  let opened = null;
  try {
    opened = await open(browser, base, c, font);
    const { tab } = opened;
    const phone = c.view.w < 1024;
    const page = async () => judgePage(await tab.evaluate(readPage), c, data);
    const lines = async () => judgeLines(await tab.evaluate(readLines, !c.js), c.view.w);
    const r = await tab.evaluate(readPage);
    row.findings.push(...judgePage(r, c, data), ...(await lines()));
    await tab.screenshot({ path: join(out, 'landing-two', 'after', `${c.name}.png`), type: 'png', fullPage: true });
    if (!c.js) {
      if (r?.bar) row.findings.push('57 the bar shows without JavaScript');
      if (r?.said.join('|') !== data.text[c.locale].wrong) row.findings.push(`61 without JavaScript the question says ${JSON.stringify(r?.said)}, want its answer alone`);
      row.measured = 'both doors, no bar';
      return row;
    }
    const walk = phone ? await barWalk(tab, false) : null;
    if (walk) {
      row.findings.push(...walk.found.slice(0, 5));
      if (!walk.shown) row.findings.push('57 the bar never shows');
      if (walk.sections !== 8) row.findings.push(`57 the last lines of ${walk.sections} sections read, want 8`);
    } else if (await tab.evaluate(() => getComputedStyle(document.querySelector('[data-l2-stick]')).display !== 'none')) row.findings.push('57 the bar is on a computer');
    row.measured = `${r.badges.length} badge, ${r.plans.length} plan rows${walk ? `, the bar at ${walk.shown} of ${walk.steps} steps` : ''}`;

    const force = async (kind, on, judge, arg) => {
      const undo = await tab.evaluateHandle(on, arg);
      await frames(tab, c);
      const said = await judge();
      await tab.evaluate((u) => u(), undo);
      row.forced.push({ kind, caught: said.length > 0, said: said.join('; ').slice(0, 300) });
    };
    const only = (n, judge) => async () => (await judge()).filter((x) => x.startsWith(n));
    // A plant sets something and hands back how to undo it.
    await force('door', () => { const h = document.documentElement, d = h.getAttribute('data-kf-device'); h.setAttribute('data-kf-device', d === 'iphone' ? 'android' : 'iphone'); return () => h.setAttribute('data-kf-device', d); }, only('54 the ways in', page));
    await force('link', () => { const a = document.querySelector('[data-l2-store]'), h = a.getAttribute('href'); a.setAttribute('href', h.replace('ct=web-landing', 'ct=web-app-page')); return () => a.setAttribute('href', h); }, only('55 an App Store link', page));
    if (r.badges.length) {
      await force('squash', () => { const i = [...document.querySelectorAll('.l2-badge img')]; i.forEach((x) => { x.style.width = '120px'; x.style.height = '54px'; }); return () => i.forEach((x) => { x.style.cssText = ''; }); }, only('55 the badge is', page));
      await force('crowd', () => { const n = [...document.querySelectorAll('.l2-badge')].map((b) => { const s = document.createElement('span'); s.textContent = 'x'; s.style.cssText = 'display:block;line-height:1;margin-top:2px'; b.append(s); return s; }); return () => n.forEach((s) => s.remove()); }, only('55 inside', page));
    }
    await force('figure', () => { const b = document.querySelector('[data-l2-plan="questions"] [data-l2-bar="pro"] b'), t = b.textContent; b.textContent = '30'; return () => { b.textContent = t; }; }, only('56 pro questions', page));
    await force('bar', () => { const b = document.querySelector('[data-l2-plan="uploads"] [data-l2-bar="free"]'), s = b.style.getPropertyValue('--share'); b.style.setProperty('--share', '0.1'); return () => b.style.setProperty('--share', s); }, only('56 the uploads bars', page));
    await force('disputed', () => { const p = document.querySelector('.l2-tr:last-child span:nth-child(2)'), h = p.innerHTML; p.textContent = '38'; return () => { p.innerHTML = h; }; }, only('58', page));
    // The first paragraph cut short: its first line ends on a word that leans on the next.
    await force('shortend', (word) => { const p = document.querySelector('.l2-lead'), s = document.createElement('p'); s.className = 'l2-lead'; s.innerHTML = `xxxx ${word}<br> yyyy`; p.after(s); return () => s.remove(); }, only('59 a line ends', lines), c.locale === 'ar' ? 'في' : 'to');
    await force('overflow', () => { const p = document.querySelector('.l2-out-quiz p'); p.style.whiteSpace = 'nowrap'; p.style.width = 'max-content'; p.style.paddingInlineStart = '150px'; return () => { p.style.cssText = ''; }; }, only('59 "', lines));
    // The prototype's defect: the name as plain text, no isolate.
    if (c.locale === 'ar') await force('chip', () => { const n = [...document.querySelectorAll('[data-l2-chip]')].map((x) => { const k = x.cloneNode(true); x.replaceChildren(document.createTextNode(k.textContent.replace(/^1/, '').replace(/[\u2066-\u2069\u200E\u200F]/g, ''))); return [x, k]; }); return () => n.forEach(([x, k]) => x.replaceChildren(...k.childNodes)); }, only('60 the extension', page));
    if (phone) await force('cover', () => { const b = document.querySelector('[data-l2-stick]'); b.style.visibility = 'visible'; return () => { b.style.visibility = ''; }; }, async () => (await barWalk(tab, true)).found);
    await force('silent', () => { const s = document.querySelector('.l2-said'); s.removeAttribute('aria-live'); return () => s.setAttribute('aria-live', 'polite'); }, async () => (await quiz(tab, c, data)).filter((x) => /not announced/.test(x)));
    // From here the question is answered: a fresh page for the real reading of check 61.
    await opened.ctx.close();
    opened = await open(browser, base, c, font);
    row.findings.push(...(await quiz(opened.tab, c, data)), ...judgeLines(await opened.tab.evaluate(readLines), c.view.w).map((x) => `${x} (answered)`));
    await (await opened.tab.$('.l2-quiz')).screenshot({ path: join(out, 'landing-two', 'after', `${c.name}-answered.png`), type: 'png' });
    if (c.view.w < 700) {
      await opened.ctx.close();
      opened = await open(browser, base, c, font);
      await opened.tab.evaluate(() => { document.querySelector('.l2-tallest').style.display = 'none'; });
      const said = (await quiz(opened.tab, c, data)).filter((x) => /moved the page/.test(x));
      row.forced.push({ kind: 'shift', caught: said.length > 0, said: said.join('; ') });
    }
  } catch (e) {
    row.findings.push(`the case stopped: ${String(e && e.message ? e.message : e).slice(0, 300)}`);
  } finally {
    if (opened) await opened.ctx.close().catch(() => {});
  }
  return row;
}

/** Runs every case on AFTER. Returns { failures, rows, forced }; one line a case. `figures` is pricing.mjs's reading. */
export async function landingTwoRun({ browser, sides, out, font, ua, figures, text }) {
  const devices = [['iphone', ua.SAFARI], ['android', ANDROID], ['other', ua.DESK]];
  const cases = [];
  for (const locale of ['ar', 'en']) for (const view of VIEWS) {
    for (const [device, agent] of devices) cases.push({ name: `${locale}-landing-two-${view.w}-${device === 'other' ? 'desktop' : device}`, locale, view, device, ua: agent, js: true });
    if (view.w !== 360) cases.push({ name: `${locale}-landing-two-${view.w}-nojs`, locale, view, device: null, ua: view.w > 700 ? ua.DESK : ua.SAFARI, js: false });
  }
  for (const locale of ['ar', 'en']) for (const [view, device] of EDGES) cases.push({ name: `${locale}-landing-two-edge-${view.w}`, locale, view, device, ua: devices.find((d) => d[0] === device)[1], js: true });
  mkdirSync(join(out, 'landing-two', 'after'), { recursive: true });
  const forced = Object.fromEntries(L2_KINDS.map((k) => [k, { ran: 0, caught: 0 }]));
  const rows = new Array(cases.length);
  let next = 0;
  await Promise.all(Array.from({ length: POOL }, async () => { while (next < cases.length) { const i = next++; rows[i] = await one(browser, sides.after, cases[i], font, { figures, text }, out); } }));
  rows.push(...await landingMotionRun({ browser, base: sides.after, out, font, ua, pool: POOL }));
  let failures = 0;
  for (const r of rows) {
    for (const x of r.forced) { forced[x.kind].ran++; if (x.caught) forced[x.kind].caught++; }
    if (r.findings.length) { failures += r.findings.length; console.log(`FAIL checks 54-69 after  ${r.name}: ${r.findings.join('; ')} [${r.measured}]`); }
    else console.log(`ok   checks 54-69 after  ${r.name}: ${r.measured}`);
  }
  return { failures, rows, forced };
}
