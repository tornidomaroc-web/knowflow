/**
 * CHECK 47, THE APP'S ASK SCREEN WITH THE KEYBOARD UP (big item 10, Ask
 * follow-up 8).
 *
 * ios-signed-in run 50442251283 (iPhone 17e simulator, 390 x 844, shell 2,
 * main 52b4f69) read, with the keyboard up on Ask: the page scrolled 403 pt,
 * the title and the subject chips off the top, a suggestion card under the
 * status bar clock, the tab bar and 46 pt between the composer and the
 * keyboard. src/components/agent/ask-keyboard.ts and globals.css make the
 * page as tall as what the keyboard leaves.
 *
 * A software keyboard exists only on a phone, and the signed-in simulator run
 * reads production after a merge. So that a change is judged BEFORE it
 * merges, this draws the keyboard on the real Ask screen
 * (`preview/ask?platform=native&view=app`, the real KBSelector, ChatBox and
 * AskScrollLock) in Playwright's Chromium and WebKit, both sides:
 *
 *   1. the composer's field is focused, `visualViewport.height` is made the
 *      screen less the keyboard, and the viewport's `resize` event is sent:
 *      the only two things the page can know a keyboard by, on a phone too;
 *   2. WHAT WEBKIT DOES NEXT IS DRAWN, NOT ASSUMED AWAY: a page taller than
 *      what is visible is moved up by the difference, at most the keyboard's
 *      height, fixed elements with it (a transform on <body>). That is the
 *      run's own reading on main: 844 - 441 = 403, a fixed top:0 marker at
 *      -403. A page that fits is not moved;
 *   3. a grey block the keyboard's height is drawn over the screen's bottom
 *      and, in the top inset, a clock. Both are the proof's, outside <body>.
 *
 * It is a drawing of the layout's answer to a keyboard, not a keyboard: the
 * keyboard's animation, WebKit's own scroll and a finger are the simulator's
 * and the phone's to prove (scripts/ios/keyboard_proof.py in ios-signed-in).
 * Chromium has the iPhone's safe areas (CDP); Playwright's WebKit has none
 * (top inset 0), and is here for the engine.
 *
 * THE JUDGE IS keyboard_proof.py's `checks` (--judge), the same assertions
 * the simulator run uses, on the same reading (--read-js): page, top,
 * composer, tabgone, titlewhole, thread with the keyboard up; innerH, fixed,
 * tab, scroll, title, threadback, cleared after the close. Judged on AFTER;
 * BEFORE is read and logged. Forced cases on AFTER, each of which must be
 * flagged under its own name or the run fails:
 *   nofix  the state taken off <html> (the page as main lays it out)
 *   tall   <body> unbound and the shell a screen tall again (run 50538456773:
 *          main's padding alone no longer shows, <body> clips it)
 *   gap    the column 60 px short of the keyboard (40 left a tablet in
 *          WebKit, which has no top inset, exactly at the 24 px limit)
 *   tab    the tab bar drawn (phones)
 *   title  the title drawn 20 px higher than it was (phones)
 * One web screen (360 x 800, a browser): the same keyboard must leave AFTER
 * exactly as BEFORE, and unmarked.
 *
 * Screens: empty and with an answer (?open=c2), Arabic and English, at
 * 390 x 844 (insets 47/34, keyboard 403: the run's), 375 x 667 (20/0,
 * keyboard 304, assumed) and, empty only, 393 x 852 (59/34, 403: probe
 * #385); the sample subject's card (does not stretch) at 390; a tablet
 * (820 x 1180, keyboard 420, assumed) with an answer, English.
 *
 * Usage: node scripts/design-c/askkeyboard.mjs --out <dir>
 *   env PW_DIR, BEFORE, AFTER as askpills-webkit.mjs; KF_ENGINES
 *   (default "chromium,webkit"); PYTHON (default python3).
 * Writes <dir>/report.json, <dir>/cases.json and
 * <dir>/<engine>/<side>/<screen>-down.png, -up.png (and -closed.png where the
 * picture after the close is not the one before, byte for byte).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = process.argv[process.argv.indexOf('--out') + 1];
if (!out || out.startsWith('--')) throw new Error('usage: askkeyboard.mjs --out <dir>');
const PW = process.env.PW_DIR ? join(process.env.PW_DIR, 'node_modules', 'playwright', 'index.mjs') : 'playwright';
const pw = await import(process.env.PW_DIR ? pathToFileURL(PW).href : PW);
const PY = process.env.PYTHON || 'python3';
const PROOF = join('scripts', 'ios', 'keyboard_proof.py');
const py = (args) => {
  const r = spawnSync(PY, [PROOF, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new Error(`${PY} ${PROOF} ${args[0]} failed: ${r.error || r.stderr || r.stdout}`);
  return r.stdout.trim();
};
const READ = py(['--read-js']);

const SIDES = { before: process.env.BEFORE || 'http://127.0.0.1:3001', after: process.env.AFTER || 'http://127.0.0.1:3000' };
const ENGINES = (process.env.KF_ENGINES || 'chromium,webkit').split(',').map((s) => s.trim()).filter(Boolean);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const APP2 = `${IPHONE} KnowFlowApp/2`;
const P390 = { key: '390', width: 390, height: 844, kb: 403, insets: { top: 47, bottom: 34 } };
const P393 = { key: '393', width: 393, height: 852, kb: 403, insets: { top: 59, bottom: 34 } };
const P375 = { key: '375', width: 375, height: 667, kb: 304, insets: { top: 20, bottom: 0 } };
const TABLET = { key: '820', width: 820, height: 1180, kb: 420, insets: { top: 24, bottom: 20 } };
const EMPTY = { key: 'empty', q: {} };
const ANSWER = { key: 'answer', q: { open: 'c2' } };
const SAMPLE = { key: 'sample', q: { sample: '1', kb: 'ks' } };

const SCREENS = [];
for (const locale of ['ar', 'en']) {
  for (const v of [P390, P375]) for (const s of [EMPTY, ANSWER]) SCREENS.push({ locale, v, s });
  SCREENS.push({ locale, v: P393, s: EMPTY });
  SCREENS.push({ locale, v: P390, s: SAMPLE });
}
SCREENS.push({ locale: 'en', v: TABLET, s: ANSWER });
const WEB = { locale: 'en', v: { key: 'web360', width: 360, height: 800, kb: 320, insets: { top: 0, bottom: 0 }, web: true }, s: ANSWER };

const PLANTS = {
  tall: { css: 'html[data-kf-keyboard] body { height: auto !important; overflow: visible !important; } html[data-kf-keyboard] [data-kf-shell] { min-height: 100vh !important; }', want: ['page'] },
  gap: { css: 'html[data-kf-keyboard] [data-kf-ask-col] { height: calc(100vh - 1rem - env(safe-area-inset-top) - var(--kf-keyboard) - 60px) !important; }', want: ['composer'] },
  tab: { css: 'html[data-kf-keyboard] .kf-tabbar { display: grid !important; }', want: ['tabgone'], phone: true },
  title: { css: 'html[data-kf-keyboard] [data-kf-ask-col] > h1.kf-title { display: block !important; margin-top: -20px !important; }', want: ['titlewhole'], phone: true },
  // Last: it leaves the conversation where the keyboard put it.
  nofix: { css: '', want: ['page', 'composer'] },
};
// What must be the same on a screen after the close as before it, and on the web with a keyboard as without the change.
const GEOMETRY = ['scrollTop', 'fixedTop', 'fixedBottom', 'titleTop', 'titleH', 'tabBottom', 'tabH', 'colTop', 'compTop', 'compBottom', 'threadTop', 'threadH', 'threadScroll'];

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/** The proof's own clock, in the top inset, outside <body>. */
function drawClock() {
  const p = document.createElement('div');
  p.style.cssText = 'position:fixed;top:0;left:0;padding-top:env(safe-area-inset-top);visibility:hidden';
  document.documentElement.appendChild(p);
  const top = parseFloat(getComputedStyle(p).paddingTop) || 0;
  p.remove();
  if (top < 16 || document.querySelector('[data-kf-proof-clock]')) return top;
  const c = document.createElement('div');
  c.setAttribute('data-kf-proof-clock', '');
  c.setAttribute('aria-hidden', 'true');
  c.dir = 'ltr';
  c.textContent = '9:41';
  c.style.cssText = `position:fixed;top:0;left:0;right:0;height:${top}px;z-index:2147483647;pointer-events:none;display:flex;align-items:flex-end;padding:0 0 ${Math.max(4, Math.round(top * 0.22))}px 34px;font:600 17px/1 system-ui,sans-serif;color:${getComputedStyle(document.body).color}`;
  document.documentElement.appendChild(c);
  return top;
}

/** Steps 1 to 3 of the header. `plant` 'nofix' takes the page's answer away again. */
async function keyboardUp({ kb, plant }) {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const t = document.querySelector('[data-kf-composer] textarea');
  if (!t) return { error: 'no composer textarea' };
  t.focus();
  const focused = document.activeElement === t;
  const vv = window.visualViewport;
  const H = window.innerHeight;
  Object.defineProperty(vv, 'height', { configurable: true, get: () => H - kb });
  vv.dispatchEvent(new Event('resize'));
  await frames();
  await new Promise((r) => setTimeout(r, 500));
  await frames();
  const answered = document.documentElement.hasAttribute('data-kf-keyboard');
  if (plant === 'nofix') { document.documentElement.removeAttribute('data-kf-keyboard'); await frames(); }
  // The page's height: <body>'s box, or the root's where that is taller.
  const pageH = Math.max(document.body.getBoundingClientRect().height, document.documentElement.getBoundingClientRect().height);
  const reveal = Math.max(0, Math.min(kb, Math.round(pageH - (H - kb))));
  if (reveal) document.body.style.transform = `translateY(${-reveal}px)`;
  const k = document.createElement('div');
  k.setAttribute('data-kf-proof-keyboard', '');
  k.setAttribute('aria-hidden', 'true');
  k.dir = 'ltr';
  k.textContent = `keyboard, drawn by the proof (${kb} pt)`;
  k.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${kb}px;z-index:2147483646;pointer-events:none;display:flex;align-items:center;justify-content:center;background:#cfd2d8;color:#3a3d44;border-top:1px solid #a9adb6;font:500 13px/1.2 system-ui,sans-serif`;
  document.documentElement.appendChild(k);
  await frames();
  return { focused, answered, reveal, pageH, visible: H - kb };
}

async function keyboardDown() {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const a = document.activeElement;
  if (a && a.blur) a.blur();
  delete window.visualViewport.height;
  window.visualViewport.dispatchEvent(new Event('resize'));
  document.body.style.transform = '';
  for (const e of document.querySelectorAll('[data-kf-proof-keyboard]')) e.remove();
  await frames();
  await new Promise((r) => setTimeout(r, 500));
  await frames();
}

const read = async (page) => {
  const raw = await page.evaluate(READ);
  try { return { raw, v: JSON.parse(raw) }; } catch { return { raw, v: { error: `unreadable: ${String(raw).slice(0, 80)}` } }; }
};
const differs = (x, y) => GEOMETRY.filter((k) => !(x[k] === y[k] || (typeof x[k] === 'number' && typeof y[k] === 'number' && Math.abs(x[k] - y[k]) <= 1)));

mkdirSync(out, { recursive: true });
const report = { engines: {}, screens: [] };
const cases = {};
const meta = {};
const findings = [];
const info = [];
const webUp = {};

for (const eng of ENGINES) {
  if (!pw[eng]) throw new Error(`unknown engine ${eng}`);
  const browser = await pw[eng].launch();
  report.engines[eng] = browser.version();
  for (const side of ['before', 'after']) {
    mkdirSync(join(out, eng, side), { recursive: true });
    for (const { locale, v, s } of [...SCREENS, WEB]) {
      const key = `${eng}/${side}/askkb-${s.key}-${locale}-${v.key}`;
      const file = (state) => join(out, eng, side, `askkb-${s.key}-${locale}-${v.key}-${state}.png`);
      const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: v.web ? IPHONE : APP2, locale: locale === 'ar' ? 'ar' : 'en-US', reducedMotion: 'reduce' });
      await ctx.addCookies([{ name: 'kf-theme', value: 'light', url: SIDES[side] }]);
      const page = await ctx.newPage();
      const entry = { key, engine: eng, side, viewport: `${v.width} x ${v.height}`, keyboard: v.kb };
      try {
        let insets = 'none (this engine has no safe areas)';
        if (eng === 'chromium' && (v.insets.top || v.insets.bottom)) {
          try {
            const cdp = await ctx.newCDPSession(page);
            await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: v.insets.top, topMax: v.insets.top, bottom: v.insets.bottom, bottomMax: v.insets.bottom, left: 0, leftMax: 0, right: 0, rightMax: 0 } });
            insets = `${v.insets.top}/${v.insets.bottom}`;
          } catch (e) { insets = `not emulated: ${String(e).slice(0, 120)}`; }
        }
        const q = new URLSearchParams({ platform: v.web ? 'web' : 'native', view: 'app', ...s.q, theme: 'light' }).toString();
        const url = `${SIDES[side]}/${locale}/preview/ask?${q}`;
        const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400);
        entry.url = url.replace(SIDES[side], '');
        entry.status = res ? res.status() : 0;
        entry.insets = insets;
        entry.insetTop = await page.evaluate(drawClock);
        await page.evaluate(frames);
        const b = await read(page);
        const down = await page.screenshot({ path: file('down') });
        const up = await page.evaluate(keyboardUp, { kb: v.kb, plant: null });
        const o = await read(page);
        await page.screenshot({ path: file('up') });
        await page.evaluate(keyboardDown);
        const a = await read(page);
        await page.waitForTimeout(500);
        const i = await read(page);
        const closed = await page.screenshot();
        const samePicture = Buffer.compare(down, closed) === 0;
        if (!samePicture) writeFileSync(file('closed'), closed);
        Object.assign(entry, { up, before: b.v, open: o.v, after: a.v, closedPictureIsBefore: samePicture });
        const by = (open) => ({ 'kb-before': { result: b.raw }, 'kb-focus': { result: up.focused ? 'focused true' : `focused ${up.focused} ${up.error || ''}` }, 'kb-open': { result: open }, 'kb-after': { result: a.raw }, 'kb-after-idle': { result: i.raw } });
        if (v.web) {
          // The web in a browser: the same keyboard, and the screen it leaves is main's.
          webUp[`${eng}/${side}`] = { open: o.v, marked: up.answered, reveal: up.reveal };
          if (side === 'after') {
            const main = webUp[`${eng}/before`];
            if (up.answered) findings.push(`${key}: the web was marked with the keyboard state; it is the app's alone`);
            if (!main) findings.push(`${key}: no BEFORE reading to hold the web to`);
            else if (differs(main.open, o.v).length || main.reveal !== up.reveal) findings.push(`${key}: the web under a keyboard is not main's: ${differs(main.open, o.v).join(', ') || 'reveal'} differ (reveal ${main.reveal} -> ${up.reveal})`);
            if (differs(b.v, i.v).length) findings.push(`${key}: after the close the web is not the screen before: ${differs(b.v, i.v).join(', ')}`);
          }
        } else {
          cases[key] = by(o.raw);
          meta[key] = { side, phone: v.width < 768 };
          if (side === 'after') {
            if (!up.answered) findings.push(`${key}: the page did not answer the keyboard (no data-kf-keyboard on <html>)`);
            const moved = differs(b.v, i.v);
            if (moved.length) findings.push(`${key}: after the close the screen is not the one before: ${moved.map((k) => `${k} ${b.v[k]} -> ${i.v[k]}`).join(', ')}`);
            if (!samePicture) info.push(`${key}: the picture after the close is not byte for byte the one before (kept as -closed.png); its readings are judged above`);
            for (const [name, plant] of Object.entries(PLANTS)) {
              if (plant.phone && v.width >= 768) continue;
              const tag = plant.css ? await page.addStyleTag({ content: plant.css }) : null;
              const pu = await page.evaluate(keyboardUp, { kb: v.kb, plant: name });
              const po = await read(page);
              await page.evaluate(keyboardDown);
              if (tag) await tag.evaluate((n) => n.remove());
              await page.evaluate(frames);
              cases[`${key}#${name}`] = by(po.raw);
              meta[`${key}#${name}`] = { side, plant: name, want: plant.want, reveal: pu.reveal };
            }
          }
        }
        console.log(`${key.padEnd(46)} ${entry.status} insets ${insets}; keyboard ${v.kb}: page ${up.pageH} in ${up.visible} visible, ${up.answered ? 'answered' : 'not answered'}, moved up ${up.reveal}; composer ends ${o.v.compBottom}, title ${o.v.titleTop}/${o.v.titleH}, tab bar ${o.v.tabH}, conversation ${o.v.threadH}`);
      } catch (e) {
        entry.error = String(e && e.stack ? e.stack : e).slice(0, 600);
        if (side === 'after') findings.push(`${key}: the screen could not be read: ${entry.error.split('\n')[0]}`);
        console.log(`${key.padEnd(46)} ERROR ${entry.error.split('\n')[0]}`);
      }
      report.screens.push(entry);
      await ctx.close();
    }
  }
  await browser.close();
}

// The judge: keyboard_proof.py's own checks.
writeFileSync(join(out, 'cases.json'), JSON.stringify(cases));
const verdicts = JSON.parse(py(['--judge', join(out, 'cases.json')]));
const beforeFlagged = {};
const forced = {};
let judged = 0;
for (const [key, list] of Object.entries(verdicts)) {
  const m = meta[key];
  const failed = list.filter((x) => !x[0]);
  if (m.plant) {
    const f = forced[m.plant] || (forced[m.plant] = { ran: 0, caught: 0 });
    f.ran++;
    const ids = new Set(failed.map((x) => x[2]));
    if (m.want.every((w) => ids.has(w))) f.caught++;
    else findings.push(`${key}: check 47 is blind: the forced case was not flagged as ${m.want.join(' and ')} (flagged: ${[...ids].join(', ') || 'nothing'})`);
  } else if (m.side === 'after') {
    judged++;
    for (const x of failed) findings.push(`${key}: ${x[1]}`);
  } else {
    for (const x of failed) beforeFlagged[x[2]] = (beforeFlagged[x[2]] || 0) + 1;
  }
}
const afterScreens = Object.values(meta).filter((m) => m.side === 'after' && !m.plant).length;
if (!judged || judged !== afterScreens) findings.push(`check 47 judged ${judged} of ${afterScreens} AFTER screen(s)`);
for (const name of Object.keys(PLANTS)) if (!forced[name] || !forced[name].ran) findings.push(`check 47: the forced case "${name}" never ran`);

report.verdicts = verdicts;
report.forced = forced;
report.beforeFlagged = beforeFlagged;
report.findings = findings;
report.info = info;
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(`\n${Object.entries(report.engines).map(([k, v]) => `${k} ${v}`).join('; ')}`);
console.log(`BEFORE (read, not judged): ${Object.entries(beforeFlagged).map(([k, n]) => `${k} on ${n} screen(s)`).join(', ') || 'nothing flagged'}`);
console.log(`forced cases on AFTER: ${Object.entries(forced).map(([k, f]) => `${k} ${f.caught}/${f.ran}`).join(', ')}`);
for (const x of info) console.log(`info  ${x}`);
console.log(`AFTER: ${findings.length} finding(s) on ${judged} screen(s)`);
for (const f of findings) console.log(`FAIL  ${f}`);
process.exit(findings.length ? 1 : 0);
