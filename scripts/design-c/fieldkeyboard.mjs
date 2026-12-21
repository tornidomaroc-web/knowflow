/**
 * CHECK 51, THE APP'S OTHER TEXT FIELDS WITH THE KEYBOARD UP (big item 10, B3;
 * src/lib/field-keyboard.ts). Check 47's way (askkeyboard.mjs, its header says
 * what is drawn and why), on every other screen that opens a keyboard:
 *   login, signup, forgot, reset   the real pages, the app's user agent
 *   new                            preview/new-subject, the real form
 *   sheet                          preview/subject, the subject settings sheet
 *   delete                         preview/settings, the delete card opened
 *   rename                         preview/subject, a file's rename panel
 * Arabic and English, 390 x 844, 375 x 667 and 440 x 956, Chromium (with the
 * iPhone's safe areas) and WebKit (without), main and this commit.
 *
 * THE DRAWN MOVE. iOS puts the focused field in the middle of what the
 * keyboard leaves, as far as the page can go: the two readings of a real
 * keyboard on main agree (ios-smoke 50539912109: a field at 778 to 826 of a
 * 1017 pt page, 543 visible, moved 474 = 1017 - 543; ios-signed-in
 * 50442251283, Ask, 844 - 441 = 403). So <body> is moved up by the field's
 * middle less the room's middle, from 0 to the page's end. It is a drawing: a
 * real keyboard, and iOS's own choice for a field already in sight, are the
 * simulator's to prove (keyboard_proof.py's login, signup, new and sheet
 * cycles in ios-signed-in).
 *
 * THE JUDGE is keyboard_proof.py's `field_checks` (--judge-fields) on its own
 * reading and its own selectors (--field-js), the simulator's assertions.
 * AFTER is judged; BEFORE is read and logged, and at least one screen of each
 * kind fixed must be flagged on it while it lacks the fix. Forced cases on
 * AFTER, each of which must be flagged under its own name:
 *   nofix   the state taken away       page, button or tabgone
 *   gap     60 px short of the keyboard  nogap
 *   button  the button pushed down     button
 *   clock   the top edge let go        statusbar
 *   title   the title drawn too high   titlewhole
 *   tab     the tab bar drawn          tabgone
 * Two web screens (a browser): the same keyboard leaves them as on main.
 *
 * Usage: node scripts/design-c/fieldkeyboard.mjs --out <dir>
 *   env PW_DIR, BEFORE, AFTER, KF_ENGINES, PYTHON as askkeyboard.mjs;
 *   KF_KINDS (default all), KF_POOL (screens at once, default 4).
 * Writes report.json, cases.json and <engine>/<side>/<screen>-{down,up,up2}.png.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { appleStubSrc } from './apple.mjs';

const out = process.argv[process.argv.indexOf('--out') + 1];
if (!out || out.startsWith('--')) throw new Error('usage: fieldkeyboard.mjs --out <dir>');
const pw = await import(process.env.PW_DIR ? pathToFileURL(join(process.env.PW_DIR, 'node_modules', 'playwright', 'index.mjs')).href : 'playwright');
const PROOF = join('scripts', 'ios', 'keyboard_proof.py');
const py = (args) => {
  const r = spawnSync(process.env.PYTHON || 'python3', [PROOF, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new Error(`${PROOF} ${args[0]} failed: ${r.error || r.stderr || r.stdout}`);
  return r.stdout.trim();
};
const READ = py(['--read-js']);
const FIELD_JS = JSON.parse(py(['--field-js']));

const SIDES = { before: process.env.BEFORE || 'http://127.0.0.1:3001', after: process.env.AFTER || 'http://127.0.0.1:3000' };
const ENGINES = (process.env.KF_ENGINES || 'chromium,webkit').split(',').map((s) => s.trim()).filter(Boolean);
const POOL = Number(process.env.KF_POOL || 4);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const VIEWS = [
  { key: '390', width: 390, height: 844, kb: 403, top: 47, bottom: 34 },
  { key: '375', width: 375, height: 667, kb: 304, top: 20, bottom: 0 },
  { key: '440', width: 440, height: 956, kb: 413, top: 62, bottom: 34 },
];
const app = (p) => ({ path: p, q: { platform: 'native', theme: 'light' } });
const KINDS = {
  login: { path: 'login' },
  signup: { path: 'signup' },
  forgot: { path: 'forgot-password' },
  reset: { path: 'reset-password', session: true },
  new: app('preview/new-subject'),
  sheet: { path: 'preview/subject', q: { platform: 'native', theme: 'light', view: 'empty', sheet: 'open' } },
  // Both sit far down a long page: opened, then scrolled to as a student does.
  delete: { ...app('preview/settings'), open: '[data-kf-delete-card] button', field: '#confirm-email' },
  rename: { ...app('preview/subject'), field: '[data-rename-row] input' },
};
const kinds = (process.env.KF_KINDS || Object.keys(KINDS).join(',')).split(',');
const TITLED = ['login', 'signup', 'forgot', 'reset', 'new'];
const SHELL = ['new', 'delete', 'rename'];

const PLANTS = {
  gap: { want: ['nogap'], css: (k) => (k === 'sheet' ? '[role="dialog"][data-kf-kb-on] { bottom: calc(var(--kf-keyboard) + 60px) !important; }' : 'html[data-kf-keyboard] [data-kf-kb-page] { height: calc(100vh - env(safe-area-inset-top) - var(--kf-keyboard) - 60px) !important; }') },
  button: { want: ['button'], css: () => '[data-kf-proof-button] { position: relative !important; top: 420px !important; bottom: auto !important; }' },
  clock: {
    // Without an inset (WebKit here) only the sheet's own top edge can be lost.
    on: (k, top) => k === 'sheet' || top > 0,
    want: ['statusbar'],
    css: (k) => (k === 'sheet' ? '[data-kf-kb-on] > [data-kf-kb-sheet] { max-height: none !important; }' : SHELL.includes(k) ? '.kf-topfade { display: none !important; }' : 'html[data-kf-keyboard] [data-kf-kb-page] { margin-top: 0 !important; }'),
  },
  title: { on: (k) => TITLED.includes(k), want: ['titlewhole'], css: () => 'html[data-kf-keyboard] [data-kf-kb-title] { position: static !important; visibility: visible !important; height: auto !important; flex-shrink: 0 !important; transform: translateY(-160px) !important; }' },
  tab: { on: (k) => SHELL.includes(k), want: ['tabgone'], css: () => 'html[data-kf-keyboard] .kf-tabbar { display: grid !important; }' },
  // tabgone: the new-subject form fits a 440 x 956 screen as it is; there the tab bar alone was wrong.
  nofix: { want: ['page', 'button', 'tabgone'], any: true, css: () => '' },
};

/** Reset draws its form only with a session: one the browser holds, valid for an hour, sent nowhere. */
function sessionStub() {
  const b = (o) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: '00000000-0000-4000-8000-000000000000', aud: 'authenticated', email: 'student@example.com' };
  const s = { access_token: `${b({ alg: 'none' })}.${b({ sub: user.id, exp })}.x`, refresh_token: 'none', token_type: 'bearer', expires_in: 3600, expires_at: exp, user };
  document.cookie = `sb-127-auth-token=base64-${b(s)}; path=/`;
}

/** The keyboard: what the page can know (the visual viewport), then iOS's move and the grey block. */
async function draw({ kb, nofix }) {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const vv = window.visualViewport;
  const H = window.innerHeight;
  document.body.style.transform = '';
  Object.defineProperty(vv, 'height', { configurable: true, get: () => H - kb });
  vv.dispatchEvent(new Event('resize'));
  await new Promise((r) => setTimeout(r, 500));
  await frames();
  const root = document.documentElement;
  const on = document.querySelector('[data-kf-kb-on]');
  const answered = !!on;
  if (nofix && on) {
    const y = window.scrollY;
    on.removeAttribute('data-kf-kb-on');
    for (const a of ['data-kf-keyboard', 'data-kf-kb-tight', 'data-kf-kb-stick']) root.removeAttribute(a);
    window.scrollTo(0, y);
    await frames();
  }
  const pageH = Math.max(document.body.getBoundingClientRect().height, root.getBoundingClientRect().height);
  const f = document.activeElement.getBoundingClientRect();
  const vis = H - kb;
  const reveal = Math.max(0, Math.min(Math.round(f.top + f.height / 2 - vis / 2), Math.round(pageH - window.scrollY - vis)));
  if (reveal) document.body.style.transform = `translateY(${-reveal}px)`;
  if (!document.querySelector('[data-kf-proof-keyboard]')) {
    const k = document.createElement('div');
    k.setAttribute('data-kf-proof-keyboard', '');
    k.setAttribute('aria-hidden', 'true');
    k.textContent = `keyboard, drawn by the proof (${kb} pt)`;
    k.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${kb}px;z-index:2147483646;pointer-events:none;display:flex;align-items:center;justify-content:center;background:#cfd2d8;color:#3a3d44;font:500 13px/1.2 system-ui,sans-serif`;
    root.appendChild(k);
  }
  await frames();
  return { answered, reveal, pageH, tight: root.hasAttribute('data-kf-kb-tight') };
}

async function undraw() {
  document.activeElement?.blur?.();
  delete window.visualViewport.height;
  window.visualViewport.dispatchEvent(new Event('resize'));
  document.body.style.transform = '';
  document.querySelector('[data-kf-proof-keyboard]')?.remove();
  await new Promise((r) => setTimeout(r, 550));
}

function clock(top) {
  if (top < 16) return;
  const c = document.createElement('div');
  c.setAttribute('aria-hidden', 'true');
  c.dir = 'ltr';
  c.textContent = '9:41';
  c.style.cssText = `position:fixed;top:0;left:0;right:0;height:${top}px;z-index:2147483647;pointer-events:none;display:flex;align-items:flex-end;padding:0 0 4px 34px;font:600 17px/1 system-ui,sans-serif`;
  document.documentElement.appendChild(c);
}

const cases = {};
const meta = {};
const screens = [];
const findings = [];
const web = {};

/** One open and close; the readings under the names the judge reads. */
async function cycle(page, kind, kb, { nofix = false, shot } = {}) {
  const js = FIELD_JS[kind];
  const by = {};
  const read = async (n) => { by[`kb-${n}`] = { result: await page.evaluate(READ) }; };
  await read('before');
  by['kb-focus'] = { result: await page.evaluate(js.focus) };
  const up = await page.evaluate(draw, { kb, nofix });
  await read('open');
  if (shot) await shot('up');
  if (js.focus2) {
    by['kb-focus2'] = { result: await page.evaluate(js.focus2) };
    up.second = await page.evaluate(draw, { kb, nofix });
    await read('open2');
    if (shot) await shot('up2');
  }
  await page.evaluate(undraw);
  await read('after');
  await read('after-idle');
  return { by, up };
}

async function screen(browser, eng, side, kind, locale, v, isWeb) {
  const k = KINDS[kind];
  const name = `fieldkb-${kind}-${locale}-${isWeb ? 'web' : v.key}`;
  const key = `${eng}/${side}/${name}`;
  const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: isWeb ? IPHONE : `${IPHONE} KnowFlowApp/2`, locale: locale === 'ar' ? 'ar' : 'en-US', reducedMotion: 'reduce' });
  try {
    await ctx.addCookies([{ name: 'kf-theme', value: 'light', url: SIDES[side] }]);
    const page = await ctx.newPage();
    // The shell as the page sees it: Capacitor says ios, and Apple's button is drawn.
    if (!isWeb) await page.addInitScript(appleStubSrc());
    // Shell 2 as the head's boot script sees it (data-kf-store): login and sign-up clear the top inset only under it.
    if (!isWeb && !k.q) await page.addInitScript(() => { const p = window.Capacitor; window.Capacitor = { ...p, isPluginAvailable: (n) => n === 'KnowFlowStore' || p.isPluginAvailable(n) }; });
    if (k.session) await page.addInitScript(sessionStub);
    const top = eng === 'chromium' && !isWeb ? v.top : 0;
    if (top) {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom: v.bottom, bottomMax: v.bottom, left: 0, leftMax: 0, right: 0, rightMax: 0 } });
    }
    const q = k.q ? `?${new URLSearchParams(isWeb ? { ...k.q, platform: 'web' } : k.q)}` : '';
    const res = await page.goto(`${SIDES[side]}/${locale}/${k.path}${q}`, { waitUntil: 'networkidle', timeout: 60000 });
    if (!res || res.status() !== 200) throw new Error(`HTTP ${res && res.status()} on ${k.path}`);
    await page.evaluate(() => document.fonts.ready);
    if (k.open) await page.locator(k.open).first().click();
    if (k.field) await page.locator(k.field).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.evaluate(clock, top);
    await page.waitForTimeout(300);
    const picked = await page.evaluate(FIELD_JS[kind].pick);
    if (!/^picked [1-9]/.test(picked)) throw new Error(`the screen's fields: ${picked}`);
    const shot = (state) => page.screenshot({ path: join(out, eng, side, `${name}-${state}.png`) });
    await shot('down');
    const { by, up } = await cycle(page, kind, v.kb, { shot });
    screens.push({ key, up, by });
    if (isWeb) {
      // Without what this commit adds by design: the title's mark, and React's own id of the field.
      const { titleKept: _k, active: _a, ...rest } = JSON.parse(by['kb-open'].result);
      web[key] = JSON.stringify(rest);
      if (up.answered) findings.push(`${key}: the web was given the app's keyboard state`);
      return;
    }
    cases[key] = { kind, by };
    meta[key] = { side, kind };
    if (side === 'after') {
      if (!up.answered) findings.push(`${key}: the page did not answer the keyboard`);
      for (const [plant, p] of Object.entries(PLANTS)) {
        if (p.on && !p.on(kind, top)) continue;
        const css = p.css(kind);
        const tag = css ? await page.addStyleTag({ content: css }) : null;
        const c = await cycle(page, kind, v.kb, { nofix: plant === 'nofix' });
        if (tag) await tag.evaluate((n) => n.remove());
        cases[`${key}#${plant}`] = { kind, by: c.by };
        meta[`${key}#${plant}`] = { side, kind, plant };
      }
    }
    const o = JSON.parse(by['kb-open'].result);
    console.log(`${key.padEnd(44)} moved ${up.reveal}${up.second ? `/${up.second.reveal}` : ''}${up.tight ? ', title gone' : ''}; field ${o.fldTop}-${o.fldBottom}, button ${o.btnTop}-${o.btnBottom} of ${o.vvH}`);
  } catch (e) {
    findings.push(`${key}: the screen could not be read: ${String(e).split('\n')[0]}`);
    console.log(`${key.padEnd(44)} ERROR ${String(e).split('\n')[0]}`);
  } finally {
    await ctx.close();
  }
}

const browsers = {};
const jobs = [];
for (const eng of ENGINES) {
  browsers[eng] = await pw[eng].launch();
  for (const side of ['before', 'after']) {
    mkdirSync(join(out, eng, side), { recursive: true });
    for (const kind of kinds) for (const locale of ['en', 'ar']) for (const v of VIEWS) jobs.push([eng, side, kind, locale, v, false]);
    for (const kind of ['login', 'new'].filter((k) => kinds.includes(k))) jobs.push([eng, side, kind, 'en', { width: 360, height: 800, kb: 320, top: 0 }, true]);
  }
}
let next = 0;
await Promise.all(Array.from({ length: POOL }, async () => {
  while (next < jobs.length) { const j = jobs[next++]; await screen(browsers[j[0]], ...j); }
}));
await Promise.all(Object.values(browsers).map((b) => b.close()));

for (const [key, now] of Object.entries(web)) {
  if (!key.includes('/after/')) continue;
  const main = web[key.replace('/after/', '/before/')];
  if (main !== now) findings.push(`${key}: the web under a keyboard is not main's: ${main} -> ${now}`);
}

writeFileSync(join(out, 'cases.json'), JSON.stringify(cases));
const verdicts = JSON.parse(py(['--judge-fields', join(out, 'cases.json')]));
const forced = {};
const before = {};
let judged = 0;
for (const [key, list] of Object.entries(verdicts)) {
  const m = meta[key];
  const failed = new Set(list.filter((x) => !x[0]).map((x) => x[2]));
  if (m.plant) {
    const p = PLANTS[m.plant];
    const f = (forced[m.plant] ||= { ran: 0, caught: 0 });
    f.ran++;
    if (p.any ? p.want.some((w) => failed.has(w)) : p.want.every((w) => failed.has(w))) f.caught++;
    else findings.push(`${key}: check 51 is blind: not flagged as ${p.want.join(p.any ? ' or ' : ' and ')} (flagged: ${[...failed].join(', ') || 'nothing'})`);
  } else if (m.side === 'after') {
    judged++;
    for (const x of list) if (!x[0]) findings.push(`${key}: ${x[1]}`);
  } else {
    // nogap and cleared read the fix's own marker: on main only the picture counts.
    const seen = (before[m.kind] ||= {});
    for (const id of failed) if (id !== 'nogap') seen[id] = (seen[id] || 0) + 1;
  }
}
const want = kinds.length * 2 * VIEWS.length * ENGINES.length;
if (judged !== want) findings.push(`check 51 judged ${judged} of ${want} AFTER screens`);
for (const p of Object.keys(PLANTS)) if (!forced[p]?.ran && kinds.some((k) => !PLANTS[p].on || PLANTS[p].on(k, 47))) findings.push(`check 51: the forced case "${p}" never ran`);

writeFileSync(join(out, 'report.json'), JSON.stringify({ screens, verdicts, forced, before, findings }, null, 1));
console.log('\nBEFORE (read, not judged), screens flagged of ' + 2 * VIEWS.length * ENGINES.length + ' each:');
for (const k of kinds) console.log(`  ${k.padEnd(8)} ${Object.entries(before[k] || {}).map(([i, n]) => `${i} ${n}`).join(', ') || 'nothing'}`);
console.log(`forced cases on AFTER: ${Object.entries(forced).map(([k, f]) => `${k} ${f.caught}/${f.ran}`).join(', ')}`);
console.log(`AFTER: ${findings.length} finding(s) on ${judged} screen(s)`);
for (const f of findings) console.log(`FAIL  ${f}`);
process.exit(findings.length ? 1 : 0);
