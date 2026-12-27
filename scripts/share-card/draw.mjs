/**
 * DRAWS THE HOME PAGE'S TWO SHARE PICTURES (og:image of /ar and /en), 1200 x 630.
 *
 * The picture is the landing's own hero: the page is opened from a build of
 * this commit, its headline and its drawing are MOVED into a card-sized box,
 * and that box is photographed. So every word on it is the page's approved
 * word, drawn by the page's own components: the file name by FileName, the
 * mixed Arabic and Latin lines by LandingText. Nothing is typed here but the
 * brand's name. No Apple badge, no price.
 *
 * WHAT IS CHECKED WHILE DRAWING (a wrong one is not written, and the run exits 1):
 * each letter's own box is read in the browser, and
 *   - the file name is drawn in reading order, by the same rule as design-c's
 *     check 60 on the live page: ".pdf" left to right, on the far side of the
 *     name (to its left in Arabic);
 *   - every other Latin run ("ATP", "KnowFlow") is drawn left to right;
 *   - no word is cut by the picture's edge or its card's.
 *
 * It writes the two PNGs and share-cards.json beside them: each file's sha256,
 * the words on it with their dictionary keys, and the file pill's box.
 * scripts/verify-landing.mjs (Tier 0, in CI) holds the committed files to that
 * record and the record to the dictionaries: change an approved word and the
 * check asks for this script again.
 *
 * Usage: node scripts/share-card/draw.mjs --out src/components/landing2
 *   env BASE (a `next start` of this commit, default http://localhost:3000),
 *   CHROME (the browser's path), PUPPETEER_DIR (where puppeteer-core is). The
 *   committed pictures came from Playwright's Chromium headless shell 1243 on
 *   Windows; another browser draws the soft shadows a few levels off.
 *   --plant raw-name   draws the file name without its isolation. The run must
 *                      refuse it; the picture goes to <out>/planted-*.png.
 */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const out = resolve(opt('--out') || 'share-card-out');
const plant = opt('--plant');
if (plant && plant !== 'raw-name') throw new Error(`no such plant: ${plant}`);
const BASE = (process.env.BASE || 'http://localhost:3000').replace(/\/$/, '');
const puppeteer = createRequire(join(resolve(process.env.PUPPETEER_DIR || '.'), 'noop.js'))('puppeteer-core');
mkdirSync(out, { recursive: true });

const CSS = `
html, body { overflow: hidden !important; }
.share { position: fixed; inset: 0; z-index: 9999; background: var(--background); display: grid; grid-template-columns: 470px 1fr; gap: 40px; align-items: center; padding: 0 56px; }
.share-brand { display: flex; align-items: center; gap: 16px; width: max-content; margin-bottom: 34px; }
.share-brand b { font-size: 44px; font-weight: 800; line-height: 1; }
.share-brand b span { color: var(--accent-text); }
[dir=ltr] .share .l2-h1 { font-size: 70px; line-height: 1.1; white-space: nowrap; }
[dir=rtl] .share .l2-h1 { font-size: 74px; line-height: 1.28; }
.share .l2-stage { height: 530px; margin: 0; width: 578px; max-width: none; }
.share .l2-out p, .share .l2-out .l2-label { font-size: 19px; }
.share .l2-right { font-size: 17px; }
.share .l2-sheet { height: 380px; }
.share .l2-out-summary { top: 178px; width: 42%; }
.share .l2-out-quiz { top: 66px; width: 45%; }
[dir=ltr] .share .l2-out-summary { top: 214px; }
[dir=ltr] .share .l2-out-quiz { top: 112px; }
.share .l2-out-ask { inset-inline: 4%; }
.share .l2-out-ask .l2-asked { font-size: 22px; }
.share .l2-out-ask .l2-answered { font-size: 18px; }
.share .l2-chip { font-size: 15px; }`;

/** In the page: build the card. */
function build(css, plant) {
  const root = document.querySelector('.l2');
  const h1 = root.querySelector('.l2-h1');
  const stage = root.querySelector('.l2-stage');
  const icon = root.querySelector('[data-l2-door="iphone"] span img').parentElement.cloneNode(true);
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const brand = el('div', 'share-brand', icon, el('b', '', 'Know', el('span', '', 'Flow')));
  brand.dir = 'ltr';
  if (plant) { const name = stage.querySelector('[data-l2-chip] [data-filename]'); name.replaceWith(document.createTextNode(name.textContent)); }
  document.head.append(el('style', '', css));
  root.append(el('div', 'share', el('div', '', brand, h1), stage));
}

/** In the page: each text on the card, with each letter's box. */
function read() {
  const letters = (e) => {
    const got = [];
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) for (let i = 0; i < n.data.length; i++) {
      const g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + 1);
      const r = g.getBoundingClientRect();
      if (r.width > 0) got.push({ c: n.data[i], left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    return got;
  };
  const card = document.querySelector('.share');
  const one = (sel) => { const e = card.querySelector(sel); const o = e.closest('.l2-out, .l2-sheet'); const b = o && o.getBoundingClientRect(); return { text: e.textContent.replace(/\u00A0/g, ' ').trim(), letters: letters(e), box: b && !o.matches('.l2-sheet') ? { left: b.left, right: b.right, top: b.top, bottom: b.bottom } : null }; };
  const chip = card.querySelector('[data-l2-chip]').getBoundingClientRect();
  return {
    rtl: document.documentElement.dir === 'rtl',
    texts: {
      brand: one('.share-brand b'), 'hero.title': one('.l2-h1'), 'demo.lesson': one('.l2-sheet b'),
      'demo.summary': one('.l2-out-summary .l2-label'), 'demo.summaryText': one('.l2-out-summary p'),
      'demo.quiz': one('.l2-out-quiz .l2-label'), 'demo.quizQuestion': one('.l2-out-quiz p'), 'demo.quizAnswer': one('.l2-right'),
      'demo.question': one('.l2-asked'), 'demo.answer': one('.l2-answered'), 'demo.file': one('[data-l2-chip]'),
    },
    all: card.textContent.replace(/\u00A0/g, ' '),
    chip: { x: Math.round(chip.left), y: Math.round(chip.top), width: Math.round(chip.width), height: Math.round(chip.height) },
    fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
  };
}

/** What is wrong with a card as drawn. */
function findings({ rtl, texts, fonts }) {
  const f = [];
  if (!fonts.some((x) => /rubik/i.test(x) && !/fallback/i.test(x))) f.push('Rubik is not loaded');
  for (const [key, t] of Object.entries(texts)) {
    const edge = t.box || { left: 0, right: 1200, top: 0, bottom: 630 };
    if (t.letters.some((l) => l.left < edge.left || l.right > edge.right || l.top < edge.top || l.bottom > edge.bottom)) f.push(`${key} is cut`);
    // A Latin run: its letters, in the order written, each to the right of the one before on the same line.
    for (const m of t.letters.map((l) => l.c).join('').matchAll(/[A-Za-z]{2,}/g)) {
      const run = t.letters.slice(m.index, m.index + m[0].length);
      if (run.some((l, i) => i && l.top === run[i - 1].top && l.left < run[i - 1].left)) f.push(`${key}: "${m[0]}" is not drawn left to right`);
    }
  }
  const s = texts['demo.file'].letters;
  const at = s.map((l) => l.c).join('').lastIndexOf('.pdf');
  const ext = s.slice(at, at + 4);
  const name = s.slice(0, at).filter((l) => /\p{L}/u.test(l.c));
  if (at < 0) f.push('the file name has no .pdf');
  else if (ext.some((l, i) => i && l.left < ext[i - 1].left)) f.push('the file name\'s extension is not drawn as ".pdf"');
  else if (rtl ? ext[3].right > Math.min(...name.map((l) => l.left)) + 1 : ext[0].left < Math.max(...name.map((l) => l.right)) - 1) f.push('the extension is on the wrong side of the name');
  return f;
}

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'google-chrome', headless: 'shell' });
const record = {};
let bad = 0;
for (const locale of ['ar', 'en']) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(`${BASE}/${locale}`, { waitUntil: 'networkidle0' });
  await page.evaluate(build, CSS, plant);
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
  const seen = await page.evaluate(read);
  const wrong = findings(seen);
  const drawn = [...seen.texts['demo.file'].letters].sort((a, b) => a.left - b.left).map((l) => l.c);
  console.log(`${wrong.length ? 'FAIL' : 'ok  '} ${locale}: ${Object.keys(seen.texts).length} texts; the file name's first five letters from the left: ${drawn.slice(0, 5).map((c) => (/[!-~]/.test(c) ? c : `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`)).join(' ')}${wrong.length ? ' -> ' + wrong.join('; ') : ''}`);
  const png = Buffer.from(await page.screenshot());
  if (wrong.length) { bad++; if (plant) writeFileSync(join(out, `planted-${locale}.png`), png); continue; }
  if (plant) continue;
  writeFileSync(join(out, `share-card-${locale}.png`), png);
  const { brand, ...words } = Object.fromEntries(Object.entries(seen.texts).map(([k, t]) => [k, t.text]));
  record[locale] = { sha256: createHash('sha256').update(png).digest('hex'), chip: seen.chip, brand, words };
  console.log(`     share-card-${locale}.png ${png.length} bytes, sha256 ${record[locale].sha256}`);
}
await browser.close();
if (plant) { console.log(bad ? `planted ${plant}: refused on ${bad} card(s)` : `planted ${plant}: MISSED`); process.exit(bad ? 0 : 1); }
if (bad) process.exit(1);
writeFileSync(join(out, 'share-cards.json'), JSON.stringify(record, null, 2) + '\n');
