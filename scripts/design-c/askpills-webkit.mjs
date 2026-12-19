/**
 * CHECK 46, THE ASK SOURCE PILLS IN WEBKIT (big item 10, Ask follow-up 5).
 *
 * The owner's iPhone (2026-12-13 22:09, 393 pt, shell 2, Arabic dark): ONE
 * pill under an answer read "[1] Book..." with an ellipsis, although the pill
 * had room for "[1] Book 3". design-c (render.mjs) draws every screen in
 * Chrome, with static per-weight Rubik files pinned on both sides; the phone
 * draws them in WebKit with the site's own variable Rubik. Neither the engine
 * nor the font of the iPhone is in design-c, so this check runs the real Ask
 * screens in WebKit (Playwright's), with the fonts the app itself serves.
 *
 * Screens: `preview/ask?view=app&open=<c>` for c7 (one pill "[1] [3] [5]
 * Book 3"), c8 (eight pills "[n] Book n") and c9 (one pill "[1] Book 3", the
 * owner's answer; main has no c9 and opens no conversation there), Arabic
 * (dark, as the owner's) and English, at 360 x 800 (the web) and 393 x 852
 * and 430 x 932 (the app's user agent), DPR 3, both sides.
 *
 * CHECK 46 (both sides, judged on AFTER):
 *   (a) natural: no pill's name is drawn with an ellipsis while the whole pill
 *       would fit at its widest (the row's width, the bubble column's less
 *       the row's padding);
 *   (b) the iPhone's shortfall: each pill given 1/64 px (one LayoutUnit),
 *       0.5 px and 1 px less than its own laid-out width (what WebKit gave
 *       the owner's pills, #382 and now this) must still show its whole name.
 *       WebKit draws an ellipsis at ANY overflow, and its name box is only
 *       0.0006 to 0.013 px wider than its text, so on main the ellipsis comes
 *       back at the first step: (b) must flag every fitting pill of BEFORE,
 *       or the check is blind and the run fails;
 *   (c) a name truly too long for the pill's widest width still ends with an
 *       ellipsis inside the pill (the row's padding edge), its first word
 *       inside the pill, next to the number: planted on AFTER by renaming the first pill's
 *       file to a long one (Arabic and Latin).
 *
 * THE HOLD ON MAIN IS RETIRED WHERE MAIN HAS THE FIX. (b)'s "must flag every
 * fitting pill of BEFORE" proved the check could see the defect while main
 * still had it. #384 put the fix on main (src/components/agent/
 * pill-name-fit.ts), so a BEFORE built from a tree that holds that file is
 * read and logged, not required to fail; a BEFORE without it (an older ref
 * given by hand) is still held. Found while adding check 47: the job had not
 * run since #384, and by (b)'s own rule a main with the fix shows no ellipsis
 * to flag, so the hold could no longer be met (read from the rule, not run).
 *
 * Usage: node scripts/design-c/askpills-webkit.mjs --out <dir>
 *   env PW_DIR (the folder where playwright is installed), BEFORE, AFTER (the
 *   two servers, 3001 and 3000 by default).
 * Writes <dir>/report.json, <dir>/<side>/<screen>.png (the pill rows) and
 * exits 1 on any AFTER finding or a blind (b) on BEFORE.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = process.argv[process.argv.indexOf('--out') + 1];
if (!out || out.startsWith('--')) throw new Error('usage: askpills-webkit.mjs --out <dir>');
const PW = process.env.PW_DIR ? join(process.env.PW_DIR, 'node_modules', 'playwright', 'index.mjs') : 'playwright';
const { webkit } = await import(process.env.PW_DIR ? pathToFileURL(PW).href : PW);

const SIDES = { before: process.env.BEFORE || 'http://127.0.0.1:3001', after: process.env.AFTER || 'http://127.0.0.1:3000' };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const VIEWS = [
  { key: '360', width: 360, height: 800, platform: 'web', ua: IPHONE },
  { key: '393', width: 393, height: 852, platform: 'native', ua: `${IPHONE} KnowFlowApp/2` },
  { key: '430', width: 430, height: 932, platform: 'native', ua: `${IPHONE} KnowFlowApp/2` },
];
const OPENS = ['c7', 'c8', 'c9'];
const LOCALES = [{ locale: 'ar', theme: 'dark' }, { locale: 'en', theme: 'light' }];

/** Self-contained: serialised into the page. Every source pill with a size. */
function measure() {
  const pills = [...document.querySelectorAll('[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] > .kf-pill')].filter((p) => p.getBoundingClientRect().width > 0);
  // The width a box's content would take with no cap: a clone laid out at max-content beside it.
  const natural = (el, extra = '') => {
    const c = el.cloneNode(true);
    c.setAttribute('style', `position:absolute;visibility:hidden;left:0;top:0;width:max-content;max-width:none;min-width:0;flex:none;overflow:visible;${extra}`);
    c.removeAttribute('data-kf-fits');
    el.parentElement.appendChild(c);
    const w = c.getBoundingClientRect().width;
    c.remove();
    return w;
  };
  return pills.map((p) => {
    const name = p.querySelector('[data-kf-source-name]');
    const file = name && name.querySelector('[data-filename]');
    const row = p.parentElement;
    const column = row.closest('[data-kf-bubble-row]');
    const rs = getComputedStyle(row);
    const widest = column.getBoundingClientRect().width - parseFloat(rs.paddingLeft) - parseFloat(rs.paddingRight);
    const pillMax = natural(p);
    // The box that clips the name, and whether it draws an ellipsis now: the
    // text wider than that box while the box clips with an ellipsis.
    // WebKit's own rule (InlineDisplayLineBuilder.cpp: content wider than the
    // line box, a plain float comparison): ANY overflow draws the ellipsis,
    // so the laid-out text (a Range over it, the clip lifted for the reading)
    // is compared with its box with no tolerance.
    const clip = file ? [file, ...file.querySelectorAll('*')].find((e) => getComputedStyle(e).textOverflow === 'ellipsis' && getComputedStyle(e).overflowX !== 'visible') : null;
    let ellipsis = false;
    let text = 0;
    let box = 0;
    if (clip) {
      const cs = getComputedStyle(clip);
      box = clip.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const { overflow, textOverflow } = clip.style;
      clip.style.overflow = 'visible';
      clip.style.textOverflow = 'clip';
      const r = document.createRange();
      r.selectNodeContents(clip);
      text = r.getBoundingClientRect().width;
      clip.style.overflow = overflow;
      clip.style.textOverflow = textOverflow;
      ellipsis = text > box;
    }
    const pr = p.getBoundingClientRect();
    const R = row.getBoundingClientRect();
    return {
      label: (name ? name.textContent : p.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      pill: +pr.width.toFixed(3), pillMax: +pillMax.toFixed(3), widest: +widest.toFixed(3),
      fitsAtWidest: pillMax <= widest + 0.01, text: +text.toFixed(3), box: +box.toFixed(3), ellipsis, fits: !!(file && file.hasAttribute('data-kf-fits')),
      inRow: pr.left >= R.left - 0.5 && pr.right <= R.right + 0.5, height: +pr.height.toFixed(2),
    };
  });
}

/** Each pill a given number of px narrower than it is laid out, measured, then restored. */
async function shortfall(page, d) {
  await page.evaluate((d) => {
    const ps = [...document.querySelectorAll('[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] > .kf-pill')].filter((p) => p.getBoundingClientRect().width > 0);
    window.__kfSaved = ps.map((p) => [p, p.getAttribute('style'), p.getBoundingClientRect().width]);
    for (const [p, , w] of window.__kfSaved) { p.style.width = `${w - d}px`; p.style.flexShrink = '0'; }
  }, d);
  // Two frames: a ResizeObserver's answer lands before the next paint.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const m = await page.evaluate(`(${measure})()`);
  await page.evaluate(() => {
    for (const [p, s] of window.__kfSaved) { if (s === null) p.removeAttribute('style'); else p.setAttribute('style', s); }
    delete window.__kfSaved;
  });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return m;
}

/** (c): the first pill's file renamed to a name too long for any phone, Arabic or Latin. */
async function longName(page, locale, shot) {
  const long = locale === 'ar'
    ? 'ملخص شامل لمحاضرات الكيمياء العضوية والتفاعلات الأساسية مع التمارين المحلولة'
    : 'A complete summary of the organic chemistry lectures with the solved exercises';
  await page.evaluate((long) => {
    const p = document.querySelector('[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] > .kf-pill');
    const f = p && p.querySelector('[data-filename]');
    if (!f) return;
    window.__kfLong = [f, [...f.childNodes].map((n) => n.cloneNode(true)), f.getAttribute('dir')];
    // The shape FileName gives a name with no Latin tail: the text straight in the isolate.
    f.replaceChildren(document.createTextNode(long));
    f.setAttribute('dir', /[\u0600-\u06ff]/.test(long) ? 'rtl' : 'ltr');
  }, long);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const m = (await page.evaluate(`(${measure})()`))[0];
  // The name is in view from its first word: the clipping box lies inside the
  // pill's padding edge, and the first word starts at the box's start edge
  // (right in Arabic, left in English), where the ellipsis never falls. 1.5 px:
  // WebKit's rect of an Arabic word reaches about 1 px past its own box on the
  // start side (glyph overhang; run 49175953130 and the review's local runs),
  // where the picture shows it inside.
  const edge = await page.evaluate(() => {
    const p = document.querySelector('[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] > .kf-pill');
    const f = p.querySelector('[data-filename]');
    const n = document.createTreeWalker(f, NodeFilter.SHOW_TEXT).nextNode();
    const r = document.createRange();
    const end = n.data.search(/\s/);
    r.setStart(n, 0);
    r.setEnd(n, end > 0 ? end : n.data.length);
    const L = [...r.getClientRects()].filter((x) => x.width > 0);
    const P = p.getBoundingClientRect();
    const B = f.getBoundingClientRect();
    const cs = getComputedStyle(p);
    const lo = P.left + parseFloat(cs.paddingLeft) - 0.5;
    const hi = P.right - parseFloat(cs.paddingRight) + 0.5;
    const rtl = getComputedStyle(f).direction === 'rtl';
    const word = L.length ? [Math.min(...L.map((x) => x.left)), Math.max(...L.map((x) => x.right))] : null;
    const atStart = !!word && (rtl ? Math.abs(word[1] - B.right) <= 1.5 : Math.abs(word[0] - B.left) <= 1.5);
    const boxIn = B.left >= lo && B.right <= hi;
    return { inside: atStart && boxIn, word: word && word.map((v) => +v.toFixed(2)), box: [+B.left.toFixed(2), +B.right.toFixed(2)], room: [+lo.toFixed(2), +hi.toFixed(2)] };
  });
  await page.locator('[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] > .kf-pill').first().screenshot({ path: shot });
  await page.evaluate(() => {
    if (!window.__kfLong) return;
    const [f, nodes, dir] = window.__kfLong;
    f.replaceChildren(...nodes);
    if (dir === null) f.removeAttribute('dir'); else f.setAttribute('dir', dir);
    delete window.__kfLong;
  });
  return { ...m, firstWordInside: edge.inside, firstWord: edge.word, box: edge.box, room: edge.room };
}

mkdirSync(out, { recursive: true });
const browser = await webkit.launch();
const report = { engine: `WebKit ${browser.version()}`, screens: [] };
const findings = { before: [], after: [] };
// The job checks BEFORE out beside this tree (../before); main since #384 has the fix.
const beforeFixed = existsSync(join('..', 'before', 'src', 'components', 'agent', 'pill-name-fit.ts'));
let blind = 0;
let plantedB = 0;
for (const side of ['before', 'after']) {
  mkdirSync(join(out, side), { recursive: true });
  for (const { locale, theme } of LOCALES) {
    for (const v of VIEWS) {
      for (const open of OPENS) {
        const key = `askwk-${open}-${locale}-${v.key}`;
        const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: v.ua, locale: locale === 'ar' ? 'ar' : 'en-US' });
        await ctx.addCookies([{ name: 'kf-theme', value: theme, url: SIDES[side] }]);
        const page = await ctx.newPage();
        const url = `${SIDES[side]}/${locale}/preview/ask?platform=${v.platform}&view=app&open=${open}&theme=${theme}`;
        const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        const natural = await page.evaluate(`(${measure})()`);
        const entry = { side, key, url: url.replace(SIDES[side], ''), status: res ? res.status() : 0, pills: natural.length, natural };
        if (natural.length) {
          // The pill row's picture, for the review.
          const row = page.locator('[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"]').last();
          await row.scrollIntoViewIfNeeded();
          await row.screenshot({ path: join(out, side, `${key}.png`) });
          for (const m of natural) {
            if (m.ellipsis && m.fitsAtWidest) findings[side].push(`46(a) ${key}: "${m.label}" ends with an ellipsis though the pill fits at its widest (${m.pillMax} <= ${m.widest}; text ${m.text} in ${m.box})`);
            if (!m.inRow) findings[side].push(`46(a) ${key}: "${m.label}" runs out of its row`);
          }
          entry.shortfall = {};
          for (const d of [1 / 64, 0.5, 1]) {
            const s = await shortfall(page, d);
            entry.shortfall[d] = s.map((m) => ({ label: m.label, ellipsis: m.ellipsis, text: m.text, box: m.box }));
            const hit = s.filter((m) => m.ellipsis && m.fitsAtWidest);
            for (const m of hit) findings[side].push(`46(b) ${key}: "${m.label}" given ${d} px less than its width shows an ellipsis (text ${m.text} in ${m.box})`);
            if (side === 'before') { plantedB += s.length; if (hit.length < s.filter((m) => m.fitsAtWidest).length) blind++; }
          }
          if (side === 'after') {
            const c = await longName(page, locale, join(out, side, `${key}-long.png`));
            entry.long = c;
            if (!c.ellipsis) findings.after.push(`46(c) ${key}: a name too long for the pill shows no ellipsis`);
            if (!c.inRow) findings.after.push(`46(c) ${key}: a name too long for the pill pushes it out of its row`);
            if (!c.firstWordInside) findings.after.push(`46(c) ${key}: a long name's first word is not at its box's start, or the box is not inside the pill (word ${JSON.stringify(c.firstWord)}, box ${JSON.stringify(c.box)}, room ${JSON.stringify(c.room)})`);
          }
        }
        report.screens.push(entry);
        const line = natural.map((m) => `${m.label}${m.ellipsis ? ' (ellipsis)' : ''}`).join(' | ') || 'no pill';
        console.log(`${side.padEnd(6)} ${key.padEnd(22)} ${String(entry.status)} ${line}`);
        await ctx.close();
      }
    }
  }
}
await browser.close();
// AFTER must have every screen's pills: a screen with none means the fixture did not open.
const empty = report.screens.filter((s) => s.side === 'after' && !s.pills).map((s) => s.key);
for (const k of empty) findings.after.push(`46 ${k}: no source pill on AFTER (the conversation did not open)`);
report.findings = findings;
report.blind = blind;
report.plantedBefore = plantedB;
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(`\n${report.engine}`);
console.log(`BEFORE: ${findings.before.length} finding(s) (46(b) is expected to flag main's pills; ${plantedB} pill(s) given a shortfall)`);
for (const f of findings.before.slice(0, 12)) console.log(`  before  ${f}`);
console.log(`AFTER: ${findings.after.length} finding(s)`);
for (const f of findings.after) console.log(`  after   ${f}`);
report.beforeFixed = beforeFixed;
if (beforeFixed) console.log(`BEFORE holds the fix (pill-name-fit.ts, #384): 46(b) is not required to flag it (${blind} screen/shortfall pair(s) without an ellipsis)`);
if (!plantedB && !beforeFixed) console.log('FAIL: no pill on BEFORE was given a shortfall, so 46(b) proved nothing');
if (blind && !beforeFixed) console.log(`FAIL: 46(b) missed main's ellipsis on ${blind} screen/shortfall pair(s): the check is blind`);
process.exit(findings.after.length || (!beforeFixed && (blind || !plantedB)) ? 1 : 0);
