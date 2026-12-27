/**
 * DESIGN-C CHECKS 70 TO 73: THE MOMENTS ON THE WAY TO PRO (globals.css, "THE
 * MOMENTS"; src/lib/make-room.ts), driven through the real controls on AFTER:
 *
 *   offer     the day's limit refuses a summary or a quiz, 700 ms after the
 *             press (later than the 500 ms in which a browser forgives a
 *             press its layout shifts), and the dark Pro card comes. Twice.
 *   quiz      answers picked, one changed, a check that fails and is sent
 *             again, then the marks.
 *   pro-app   the paywall says Pro is active.
 *   pro-web   /pricing after a payment: the plan is asked for and becomes
 *             Pro. And an account that was Pro all along: nothing plays.
 *
 *   70 rest      the page comes to rest as the picture it has with reduced
 *                motion, no ended animation holds on, nothing is left behind.
 *                (Check 22 holds those reduced pictures to main's.)
 *   71 less      reduced motion: none of it in any frame, no element is moved.
 *   72 room      offer: in the first frame that has the card, every button and
 *                file below it is where it was; layout shift after the press
 *                is 0; the page is not scrolled. pro: layout shift 0.
 *   73 once      exactly the movements each event should start, once each,
 *                transform and opacity alone; none for a failed check of the
 *                answers, a printer, or an account that was already Pro.
 *
 * Every case is also run with planted faults, each of which must be named.
 * Nothing leaves the machine: every /api answer is made here.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { sameCheck } from './camera.mjs';
import { REFUSALS } from './iap.mjs';

const POOL = 4;
/** On main as well, with reduced motion: a spinner (the state itself) and the press's own colours (.pressable). */
const STILL_THERE = ['spin', 'box-shadow', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LAND = 'section[data-kf-limit-offer], [data-kf-moment="pro"], [data-kf-paywall="success"] [data-kf-paywall-status], [data-kf-quiz] [data-kf-quiz-score]';
const ZZ = '@keyframes zz-fade { from { opacity: 0.2; } }';

/** The faults: a last word in the cascade, from the first frame. `says`: what each must be refused for. */
const PLANTS = {
  'p-holds': { css: `${LAND.split(', ').map((s) => `${s}`).join(', ')} { animation-fill-mode: both !important; }`, says: /^70 ended animations still hold/ },
  'p-stuck': { css: `@keyframes kf-land { from { opacity: 0; } to { transform: translateX(3px); } } ${LAND} { animation-fill-mode: both !important; }`, says: /^70 the page does not come to rest/ },
  'p-unguarded': { css: `${ZZ} section[data-kf-limit-offer], [data-kf-moment="pro"], [data-kf-paywall-status], [data-kf-quiz-score] { animation: zz-fade 500ms; }`, reduce: true, says: /^71 with reduced motion: .*zz-fade/ },
  'p-jump': { css: '[data-kf-room] { animation: none !important; }', says: /^72 .* jumped/ },
  'p-shift': { css: '@keyframes kf-land { from { margin-top: 40px; } }', says: /^72 layout shift/ },
  'p-loop': { css: `${LAND} { animation-iteration-count: 2 !important; }`, says: /^73 .*repeats/ },
  'p-paint': { css: '@keyframes kf-land { from { opacity: 0; letter-spacing: 1px; } }', says: /^73 .*letterSpacing/ },
  'p-again': { css: '[data-kf-quiz="submitting"] [data-kf-choice] > svg { animation: none !important; }', says: /^73 a failed check/ },
};
export const PM_KINDS = Object.keys(PLANTS);

const QUIZ = {
  ar: ['ما الذي يحدث للرابطة الثنائية؟', ['تنكسر', 'تبقى كما هي', 'تتحول', 'تنتقل']],
  en: ['What happens to the double bond?', ['It breaks', 'It stays', 'It becomes triple', 'It moves']],
};
const RESULTS = [
  { item_id: 'q1', selected_index: 0, is_correct: true, correct_index: 0 },
  { item_id: 'q2', selected_index: 1, is_correct: false, correct_index: 2 },
  { item_id: 'q3', selected_index: null, is_correct: false },
];
export const USER = '00000000-0000-4000-8000-000000000001';
/** A signed-in browser as @supabase/ssr keeps it: read locally, never sent anywhere but this machine's closed port. */
export function sessionCookie() {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 86400;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER, exp, role: 'authenticated', aud: 'authenticated' })}.c2ln`;
  return { name: 'sb-127-auth-token', value: `base64-${b64({ access_token: token, refresh_token: 'proof', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: { id: USER, aud: 'authenticated', email: 'student@example.com' } })}` };
}

/** IN THE PAGE, from document start: starts, repeats, animated properties, layout shifts, and where everything stands in each frame. */
export function momentsRecorder() {
  const R = window.pm = { starts: [], repeats: [], props: [], shifts: [], names: [], frames: [], watch: null, watching: false };
  const seen = (e) => { R.starts.push(e.animationName); for (const a of e.target.getAnimations()) if (a.animationName === e.animationName) for (const k of a.effect.getKeyframes()) for (const p of Object.keys(k)) if (!['offset', 'computedOffset', 'easing', 'composite', 'transform', 'opacity'].includes(p) && !R.props.includes(p)) R.props.push(p); };
  document.addEventListener('animationstart', seen, true);
  document.addEventListener('animationiteration', (e) => R.repeats.push(e.animationName), true);
  try { new PerformanceObserver((l) => { for (const x of l.getEntries()) if (!x.hadRecentInput) R.shifts.push(x.value); }).observe({ type: 'layout-shift', buffered: false }); } catch {}
  const tick = () => {
    if (R.watching) {
      for (const a of document.getAnimations()) { const n = a.animationName || a.transitionProperty || 'a script'; if (!R.names.includes(n)) R.names.push(n); }
      if (document.querySelector('[data-kf-room]') && !R.names.includes('a moved element')) R.names.push('a moved element');
      if (R.watch) R.frames.push({ card: !!document.querySelector('section[data-kf-limit-offer]'), y: scrollY, tops: R.watch.map((e) => e.getBoundingClientRect().top) });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const STUDY = (kind) => `[data-kf-actions]:has(> [data-kf-study="summary"]) > [data-kf-study="${kind}"]`;
/** The page of a case, ready before its event. `state.fail`: the next check of the answers fails. */
export async function openMoment(browser, base, c, font, { reduce = false, plant = null, delay = 700 } = {}) {
  const ctx = await browser.createBrowserContext();
  try {
    const tab = await ctx.newPage();
    const state = { fail: true, tier: c.moment === 'pro-already' ? 'pro' : 'free' };
    const desk = c.w > 700;
    await tab.setUserAgent(c.ua);
    await tab.setViewport({ width: c.w, height: desk ? 800 : 852, deviceScaleFactor: desk ? 1 : 2, isMobile: !desk, hasTouch: !desk });
    await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }]);
    await tab.setCookie({ name: 'kf-theme', value: c.theme, url: base });
    if (c.moment.startsWith('pro-') && c.moment !== 'pro-app') {
      await tab.setCookie({ ...sessionCookie(), url: base });
      if (c.moment === 'pro-web') await tab.evaluateOnNewDocument((u) => { try { localStorage.setItem('kf-paid', `${u} ${Date.now()} paid`); } catch {} }, USER);
    }
    await tab.setRequestInterception(true);
    tab.on('request', async (r) => {
      const u = new URL(r.url());
      const json = (status, body) => r.respond({ status, contentType: 'application/json', body: JSON.stringify(body) }).catch(() => {});
      if (r.url().startsWith(font.FONT_HOST)) {
        const body = font.fontFiles.get(r.url().slice(font.FONT_HOST.length));
        return body ? r.respond({ status: 200, contentType: 'font/woff2', body, headers: { 'access-control-allow-origin': '*' } }) : r.respond({ status: 404, body: '' });
      }
      if (u.pathname === '/api/entitlement') return json(200, { tier: state.tier });
      if (r.method() === 'POST' && (u.pathname === '/api/summarize' || (u.pathname === '/api/quiz/generate' && c.moment === 'offer'))) {
        await wait(delay);
        return json(429, { success: false, error: REFUSALS[c.locale][c.app ? 'native' : 'web'][c.kind], code: 'daily-limit' });
      }
      if (u.pathname === '/api/quiz/generate') return json(200, { quiz: { id: 'qz' }, is_partial: false, items: [1, 2, 3].map((i) => ({ id: `q${i}`, quiz_id: 'qz', question: QUIZ[c.locale][0], options: QUIZ[c.locale][1], position: i })) });
      if (u.pathname === '/api/quiz/submit') { if (state.fail) { state.fail = false; await wait(200); return json(500, {}); } return json(200, { results: RESULTS, score: 1, total: 3 }); }
      return u.origin === new URL(base).origin || u.protocol === 'data:' ? r.continue() : r.abort();
    });
    await tab.evaluateOnNewDocument(momentsRecorder);
    if (plant) await tab.evaluateOnNewDocument((css) => { const s = new CSSStyleSheet(); s.replaceSync(css); document.adoptedStyleSheets = [s]; }, PLANTS[plant].css);
    const path = c.moment === 'pro-app' ? 'preview/pro?state=success' : c.moment.startsWith('pro-') ? 'pricing' : `preview/subject?platform=${c.app ? 'native' : 'web'}${c.end ? '&view=sample' : ''}`;
    // The paywall draws its state with the page, so there the recorder watches from the start.
    if (c.moment === 'pro-app') await tab.evaluateOnNewDocument(() => { window.pm.watching = true; });
    const res = await tab.goto(`${base}/${c.locale}/${path}`, { waitUntil: 'load', timeout: 90000 });
    if (!res || res.status() !== 200) throw new Error(`the page answered ${res ? res.status() : 'nothing'}`);
    await tab.addStyleTag({ content: font.PIN });
    await tab.evaluate(async (family, weights) => { await Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, 'اب ab'))); await document.fonts.ready; }, font.FAMILY, font.WEIGHTS);
    if (c.moment === 'offer' || c.moment === 'quiz') await tab.waitForFunction((q) => { const b = document.querySelector(q); return b && Object.keys(b).some((k) => k.startsWith('__reactProps$')); }, { timeout: 20000 }, `${STUDY(c.kind || 'quiz')} button`);
    if (c.moment !== 'pro-app') { await settled(tab); await wait(250); }
    return { ctx, tab, state };
  } catch (e) { await ctx.close().catch(() => {}); throw e; }
}
/** Nothing finite is running, for three readings in a row (a delayed movement counts as running). */
export async function settled(tab) {
  let calm = 0;
  for (let i = 0; i < 80 && calm < 3; i++) { calm = await tab.evaluate(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity)) ? calm + 1 : 0; await wait(40); }
}
const clear = (tab) => tab.evaluate(() => { const R = window.pm; R.starts = []; R.repeats = []; R.shifts = []; R.names = []; R.frames = []; R.watching = true; });
const read = (tab) => tab.evaluate(() => { const { watch, ...R } = window.pm; return { ...R, watched: watch ? watch.length : 0 }; });
const count = (list, n) => list.filter((x) => x === n).length;

/** Presses the study button, and waits for the card. */
export async function refuse(tab, c) {
  await tab.evaluate((q, end) => {
    const block = document.querySelector(q);
    if (end) scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); else block.scrollIntoView({ block: 'center', behavior: 'instant' });
    window.pm.watch = [...document.querySelectorAll('main article, main button, main a')].filter((e) => (block.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) && !block.contains(e));
  }, STUDY(c.kind), !!c.end);
  await wait(120);
  await clear(tab);
  // A real tap or click, as the browser's own count of layout shifts asks for; the card of the last refusal goes first.
  const button = await tab.$(`${STUDY(c.kind)} button`);
  await (c.w > 700 ? button.click() : button.tap());
  await tab.waitForFunction(() => !document.querySelector('section[data-kf-limit-offer]'), { timeout: 5000 });
  await tab.waitForSelector('section[data-kf-limit-offer]', { timeout: 15000 });
}
export const quizStart = async (tab) => { await tab.evaluate((q) => { const b = document.querySelector(`${q} button`); b.scrollIntoView({ block: 'start', behavior: 'instant' }); b.click(); }, STUDY('quiz')); await tab.waitForFunction(() => document.querySelectorAll('[data-kf-quiz] [data-kf-question]').length === 3, { timeout: 10000 }); };
export const pick = (tab, q, o) => tab.evaluate((a, b) => document.querySelectorAll('[data-kf-quiz] [data-kf-question]')[a].querySelectorAll('label')[b].click(), q, o);
export const checkAnswers = (tab) => tab.evaluate(() => [...document.querySelectorAll('[data-kf-quiz] button')].pop().click());

/** One case, one way: the event driven, everything read. */
async function play(browser, base, c, font, file, { reduce, plant }) {
  const { ctx, tab, state } = await openMoment(browser, base, c, font, { reduce, plant });
  const f = [];
  const names = new Set(), props = new Set();
  const expect = async (what, want, say = `73 ${what}`) => {
    await settled(tab);
    const r = await read(tab);
    r.names.forEach((n) => names.add(n)); r.props.forEach((p) => props.add(p));
    if (!reduce) {
      for (const [n, k] of Object.entries(want)) if (count(r.starts, n) !== k) f.push(`${say}: ${n} started ${count(r.starts, n)} time(s), want ${k}`);
      const odd = r.starts.filter((n) => !(n in want) && n.startsWith('kf-') && n !== 'kf-room'); if (odd.length) f.push(`73 ${what}: ${odd[0]} started too`);
      if (r.repeats.some((n) => /^kf-(land|tick|beat|room)$/.test(n))) f.push(`73 ${what}: a movement repeats`);
    }
    return r;
  };
  let note = '';
  try {
    if (c.moment === 'offer') {
      for (const turn of ['the refusal', 'a second refusal']) {
        await refuse(tab, c);
        const r = await expect(turn, { 'kf-land': 1, 'kf-tick': 2 });
        if (reduce) continue;
        // From the last frame without the card (a second refusal starts with the first one's still there).
        const at = r.frames.findLastIndex((x) => !x.card), was = r.frames[at], first = r.frames[at + 1], last = r.frames.at(-1);
        const moves = last.tops.map((t, i) => t - was.tops[i]);
        const far = Math.max(...moves);
        if (!(far > 60)) f.push(`72 ${turn}: nothing below the card moved (${far} px): nothing was proved`);
        const jump = Math.max(...first.tops.map((t, i) => Math.abs(t - was.tops[i])));
        if (jump > 1) f.push(`72 ${turn}: what stands below jumped by ${jump.toFixed(1)} px in the card's first frame`);
        if (first.y !== was.y || last.y !== was.y) f.push(`72 ${turn}: the page was scrolled from ${was.y} to ${last.y}`);
        const shift = r.shifts.reduce((a, b) => a + b, 0);
        if (shift > 0) f.push(`72 layout shift after ${turn}: ${shift.toFixed(5)}`);
        note = `below went ${far.toFixed(0)} px, ${jump.toFixed(1)} px in the first frame, shift ${shift}`;
      }
    } else if (c.moment === 'quiz') {
      await quizStart(tab); await settled(tab); await tab.evaluate(() => { window.pm.watch = null; });
      for (const [q, o] of [[0, 0], [1, 2], [1, 1]]) { await clear(tab); await pick(tab, q, o); await wait(60); await expect(`answer ${q + 1}`, { 'kf-tick': 1, 'kf-land': 0 }); }
      await clear(tab); await checkAnswers(tab);
      await tab.waitForFunction(() => document.querySelector('[data-kf-quiz="taking"] .text-danger'), { timeout: 10000 }); await wait(60);
      await expect('a failed check of the answers', { 'kf-tick': 0, 'kf-land': 0 }, '73 a failed check of the answers');
      await clear(tab); await checkAnswers(tab);
      await tab.waitForSelector('[data-kf-quiz="result"]', { timeout: 10000 }); await wait(60);
      await expect('the marks', { 'kf-tick': 3, 'kf-land': 1 });
      note = 'three answers, a failed check, the marks';
    } else if (c.moment === 'pro-app') {
      await wait(60);
      await expect('Pro active', { 'kf-land': 1, 'kf-beat': 7, 'kf-tick': 0 });
    } else {
      const web = c.moment === 'pro-web';
      if (web) await tab.waitForSelector('button[data-kf-plan-button="pro"]:disabled', { timeout: 10000 });
      else await tab.waitForSelector('[data-kf-already-pro]', { timeout: 10000 });
      if (web) await tab.evaluate(() => document.querySelector('[data-kf-pro-checkout]').scrollIntoView({ block: 'center', behavior: 'instant' }));
      if (web) { await wait(120); await clear(tab); state.tier = 'pro'; await tab.waitForSelector('[data-kf-already-pro]', { timeout: 15000 }); await wait(60); }
      const r = await expect(web ? 'Pro active' : 'an account that was Pro already', { 'kf-land': web ? 1 : 0, 'kf-tick': 0 });
      const shift = r.shifts.reduce((a, b) => a + b, 0);
      if (web && shift > 0) f.push(`72 layout shift when Pro becomes active: ${shift.toFixed(5)}`);
      note = `shift ${web ? shift : 'not read'}`;
    }
    if (props.size) f.push(`73 more than transform and opacity moves: ${[...props].join(', ')}`);
    if (reduce) {
      const moved = [...names].filter((n) => !STILL_THERE.includes(n));
      if (moved.length) f.push(`71 with reduced motion: ${moved.join(', ')}`);
    } else {
      await clear(tab);
      await tab.emulateMediaType('print'); await wait(60); await tab.emulateMediaType('screen');
      await wait(60); await expect('a printer', { 'kf-land': 0, 'kf-tick': 0, 'kf-beat': 0, 'kf-room': 0 });
      const left = await tab.evaluate(() => ({ held: document.getAnimations().map((a) => a.animationName).filter((n) => /^kf-(land|tick|beat|room)$/.test(n)), room: document.querySelectorAll('[data-kf-room], [style*="--kf-room"]').length }));
      if (left.held.length) f.push(`70 ended animations still hold: ${[...new Set(left.held)].join(', ')}`);
      if (left.room) f.push(`70 ${left.room} element(s) keep the mark of the move`);
    }
    // Not this change's: other cards that rose in keep a layer of their own (.rise, `both`), which greys the text's edges, and a spinner turns.
    await tab.addStyleTag({ content: '.rise, .animate-spin { animation: none !important; }' });
    await tab.evaluate(() => { document.activeElement?.blur(); scrollTo({ top: 0, behavior: 'instant' }); }); await tab.mouse.move(0, 0); await wait(300);
    await tab.screenshot({ path: file, type: 'png', fullPage: true });
    return { f, note };
  } finally { await ctx.close().catch(() => {}); }
}

function cases(ua) {
  const list = [];
  const add = (moment, x, plants) => list.push({ moment, theme: 'light', ...x, name: [x.locale, moment, x.kind, x.app ? 'app' : 'web', x.w, x.end && 'end', x.theme === 'dark' && 'dark'].filter(Boolean).join('-'), ua: x.app ? ua.APP2 : x.w > 700 ? ua.DESK : ua.SAFARI, plants });
  for (const locale of ['ar', 'en']) {
    add('offer', { locale, kind: 'summary', w: 360 }, ['p-holds', 'p-unguarded', 'p-jump', 'p-shift', 'p-loop', 'p-paint']);
    add('offer', { locale, kind: 'quiz', w: 393, app: true }, ['p-stuck', 'p-jump']);
    add('offer', { locale, kind: 'summary', w: 1280 }, ['p-jump']);
    add('offer', { locale, kind: 'quiz', w: 360, end: true, theme: 'dark' }, []);
    add('quiz', { locale, w: 360 }, ['p-holds', 'p-unguarded', 'p-again']);
    add('quiz', { locale, w: 393, app: true, theme: 'dark' }, []);
    add('pro-app', { locale, w: 393, app: true }, ['p-stuck', 'p-unguarded', 'p-loop']);
    add('pro-app', { locale, w: 393, app: true, theme: 'dark' }, []);
    add('pro-web', { locale, w: 360 }, ['p-holds', 'p-unguarded']);
    add('pro-web', { locale, w: 1280 }, []);
    add('pro-already', { locale, w: 360 }, []);
  }
  return list;
}

/** Runs every case on AFTER. Returns { failures, rows, forced }; one line a case. */
export async function proMomentsRun({ browser, sides, out, font, ua }) {
  const dir = join(out, 'pro-moments');
  mkdirSync(dir, { recursive: true });
  const list = cases(ua), rows = new Array(list.length);
  const forced = Object.fromEntries(PM_KINDS.map((k) => [k, { ran: 0, caught: 0 }]));
  let next = 0, failures = 0;
  await Promise.all(Array.from({ length: POOL }, async () => {
    while (next < list.length) {
      const i = next++, c = list[i];
      const row = rows[i] = { name: c.name, side: 'after', findings: [], forced: [], measured: null };
      const once = async (o) => {
        const still = join(dir, `${c.name}-reduced.png`), file = o.reduce && !o.plant ? still : join(dir, `${c.name}-${o.plant || 'motion'}.png`);
        const { f, note } = await play(browser, sides.after, c, font, file, o);
        if (o.reduce) return { f, note };
        let same = await sameCheck(browser, still, file);
        // Chrome now and then draws the clay pictures' edges in a second way (1 of 88 readings, 14/255 at most, with or
        // without motion). Both pictures are taken again, twice at most; a page that rests elsewhere does so every time.
        for (let i = 0; !same.same && !o.plant && i < 2; i++) {
          console.log(`       ${c.name}: ${same.why}; both pictures taken again`);
          f.push(...(await play(browser, sides.after, c, font, still, { reduce: true })).f, ...(await play(browser, sides.after, c, font, file, o)).f);
          same = await sameCheck(browser, still, file);
        }
        if (!same.same) f.push(`70 the page does not come to rest as the still one: ${same.why}`);
        return { f, note };
      };
      try {
        row.findings.push(...(await once({ reduce: true })).f);
        const real = await once({ reduce: false });
        row.findings.push(...real.f); row.measured = real.note;
        for (const kind of c.plants) {
          const said = (await once({ reduce: !!PLANTS[kind].reduce, plant: kind })).f;
          const named = said.filter((x) => PLANTS[kind].says.test(x));
          row.forced.push({ kind, caught: named.length > 0, said: (named.length ? named : said).join('; ').slice(0, 300) });
        }
      } catch (e) { row.findings.push(`the case stopped: ${String(e && e.message ? e.message : e).slice(0, 300)}`); }
    }
  }));
  for (const r of rows) {
    for (const x of r.forced) { forced[x.kind].ran++; if (x.caught) forced[x.kind].caught++; else console.log(`     check 70 to 73 ${r.name}: "${x.kind}" was not flagged (${x.said || 'nothing said'})`); }
    failures += r.findings.length;
    console.log(r.findings.length ? `FAIL check 70 to 73 after  ${r.name}: ${r.findings.join('; ')}` : `ok   check 70 to 73 after  ${r.name}${r.measured ? ` [${r.measured}]` : ''}`);
  }
  return { failures, rows, forced };
}
