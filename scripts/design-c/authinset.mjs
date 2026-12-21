/**
 * CHECK 52: THE SIGN-IN PAGES CLEAR THE STATUS BAR AND THE DYNAMIC ISLAND IN
 * THE iOS APP (design-c).
 *
 * WHY. The app's page runs under the status bar (viewport-fit=cover; the shell
 * adds no inset, capacitor.config.ts contentInset 'never'), so each page
 * clears the top inset itself. Login and sign-up did not: their form started
 * 40 px from the top on every phone, and the app icon stood under the clock
 * and the Dynamic Island. globals.css now starts them 0.5rem under the inset,
 * in shell 2 on iOS only (html[data-kf-store], set by the head's boot script).
 *
 * WHAT IS DRIVEN: the real login, signup, forgot-password and reset-password,
 * ar and en, at AI_PHONES (iPhone sizes from the SE to the Pro Max and the Air),
 * the inset set through CDP so env(safe-area-inset-top) is real, the shell
 * stubbed (Capacitor says ios, KnowFlowStore and KnowFlowApple answer; no
 * call leaves the page). The keyboard is what the page can know of one: the
 * visual viewport shorter by the keyboard, as check 51 draws it. A real
 * keyboard is the simulator's to prove (ios-signed-in's kbl and kbs cycles).
 *
 * JUDGED ON AFTER:
 *   (a) keyboard down: the icon (login, signup) or the wordmark (forgot,
 *       reset), the title, and the highest thing drawn on the page, all start
 *       at or under the inset;
 *   (b) keyboard up on the first field: the page answered it; its scroller
 *       starts at or under the inset; what is drawn of the icon and the title
 *       is under it too;
 *   (c) keyboard closed: the icon and the title are back where they were;
 *   (d) login does not scroll at rest on the phones where it never did (844
 *       and taller): clearing the inset may not cost that;
 *   (e) SCOPE, at the largest inset: the web (Safari), the Android shell and
 *       an iOS shell without the store plugin keep the 40 px, inset or not.
 * BEFORE is the witness: read and printed, never judged.
 *
 * FORCED on AFTER, each of which must be flagged:
 *   no-inset     the mark taken off <html> (main's page): login and signup,
 *                wherever the inset is over 40 px
 *   under-clock  the head moved up to end 12 px into the inset: every screen
 *   kb-no-inset  the keyboard-up scroller let up to the screen's top
 *   scope        the padding given to the web as well
 *   taller       300 px added under login, on the phones of (d)
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { appleStubSrc } from './apple.mjs';

export const AI_KINDS = ['no-inset', 'under-clock', 'kb-no-inset', 'scope', 'taller'];

/** Portrait points. `top`: the safe area's top inset; `kb`: a keyboard with its bar. */
export const AI_PHONES = [
  { key: 'se', name: 'iPhone SE (2, 3)', width: 375, height: 667, top: 20, bottom: 0, kb: 304 },
  { key: 'x', name: 'iPhone X, XS, 11 Pro', width: 375, height: 812, top: 44, bottom: 34, kb: 380 },
  { key: '14', name: 'iPhone 12, 13, 14', width: 390, height: 844, top: 47, bottom: 34, kb: 403 },
  { key: 'xr', name: 'iPhone XR, 11', width: 414, height: 896, top: 48, bottom: 34, kb: 409 },
  { key: 'mini', name: 'iPhone 12, 13 mini', width: 375, height: 812, top: 50, bottom: 34, kb: 380 },
  { key: '16', name: 'iPhone 15, 16 (Island)', width: 393, height: 852, top: 59, bottom: 34, kb: 403 },
  { key: '17', name: 'iPhone 16 Pro, 17, 17 Pro (Island)', width: 402, height: 874, top: 62, bottom: 34, kb: 403 },
  { key: 'air', name: 'iPhone Air (Island, the deepest inset)', width: 420, height: 912, top: 68, bottom: 34, kb: 408 },
  { key: 'max', name: 'iPhone 16 and 17 Pro Max (Island, the largest)', width: 440, height: 956, top: 62, bottom: 34, kb: 413 },
];
const SCREENS = [['login', 'login'], ['signup', 'signup'], ['forgot', 'forgot-password'], ['reset', 'reset-password']];
const BIG = AI_PHONES.reduce((a, b) => (b.top > a.top ? b : a));
const SCOPES = ['web', 'android', 'ios-no-store'];
/** The padding the page has where nothing is added (Tailwind pt-10). */
const BASE = 40;
const TOL = 0.5;
/** Cases at once: each has its own browser context and is told it has the focus. */
const POOL = Number(process.env.KF_AUTHINSET_POOL || 4);

/** Shell 2 as the head's boot script and the pages see it. */
function shellSrc(scope) {
  const store = `(function(){var p=window.Capacitor;window.Capacitor=Object.assign({},p,{isPluginAvailable:function(n){return n==='KnowFlowStore'||p.isPluginAvailable(n)}})})();`;
  if (scope === 'web') return '';
  if (scope === 'ios-no-store') return appleStubSrc();
  if (scope === 'android') return `${appleStubSrc()}${store}window.Capacitor.getPlatform=function(){return 'android'};`;
  return `${appleStubSrc()}${store}`;
}

/** Reset draws its form only with a session: one the browser holds, valid for an hour, sent nowhere (as check 51). */
function sessionStub() {
  const b = (o) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: '00000000-0000-4000-8000-000000000000', aud: 'authenticated', email: 'student@example.com' };
  const s = { access_token: `${b({ alg: 'none' })}.${b({ sub: user.id, exp })}.x`, refresh_token: 'none', token_type: 'bearer', expires_in: 3600, expires_at: exp, user };
  document.cookie = `sb-127-auth-token=base64-${b(s)}; path=/`;
}

/** One reading, IN THE PAGE. Self-contained. Tops are screen points; null: not drawn. */
export function authInsetRead() {
  const r1 = (n) => Math.round(n * 10) / 10;
  const drawn = (el) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0 ? b : null;
  };
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;width:1px;box-sizing:content-box;padding-top:env(safe-area-inset-top);visibility:hidden';
  document.body.appendChild(probe);
  const inset = parseFloat(getComputedStyle(probe).paddingTop);
  probe.remove();
  const page = document.querySelector('[data-kf-kb-page]');
  const form = document.querySelector('form');
  const icon = document.querySelector('form img') || document.querySelector('form h1 a');
  const title = document.querySelector('form [data-kf-kb-title]') || document.querySelector('form h2') || document.querySelector('form h1');
  const field = document.querySelector('form input');
  const action = document.querySelector('form button[type=submit]');
  // The highest text, image or control drawn in the form.
  let first = null;
  for (const el of form ? form.querySelectorAll('*') : []) {
    const own = /^(IMG|SVG|INPUT|BUTTON)$/i.test(el.tagName) || [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
    const b = own && drawn(el);
    if (b && (!first || b.top < first.top)) first = { top: b.top, what: `${el.tagName.toLowerCase()} "${(el.textContent || '').trim().slice(0, 20)}"` };
  }
  const top = (el) => { const b = drawn(el); return b ? r1(b.top) : null; };
  const up = document.documentElement.getAttribute('data-kf-keyboard');
  const last = document.querySelector('[data-kf-create-account]');
  return {
    inset, icon: top(icon), title: top(title), first: first && { top: r1(first.top), what: first.what }, field: top(field), action: action ? r1(action.getBoundingClientRect().bottom) : null,
    scroller: up === 'fields' && page ? r1(page.getBoundingClientRect().top) : null, up, scrollY: r1(window.scrollY), pageH: r1(document.documentElement.scrollHeight), screenH: window.innerHeight,
    create: last ? r1(last.getBoundingClientRect().bottom) : null, mark: document.documentElement.hasAttribute('data-kf-store'),
  };
}

/** The rules (a), (b) and (d) on one reading. Returns what is wrong. */
export function authInsetJudge(r, phone, { up = false, fits = false } = {}) {
  const f = [];
  const at = up ? 'keyboard up' : 'keyboard down';
  if (r.inset !== phone.top) return [`${at}: the page reads an inset of ${r.inset}, want ${phone.top}: nothing can be judged`];
  const under = (n, what) => { if (n < r.inset - TOL) f.push(`${at}: the ${what} starts at ${n}, ${Math.round((r.inset - n) * 10) / 10} px under the status bar (inset ${r.inset})`); };
  if (!up) {
    if (r.scrollY !== 0) f.push(`${at}: the page opened scrolled by ${r.scrollY}`);
    if (r.icon === null) f.push(`${at}: no icon or wordmark drawn`);
    if (r.title === null) f.push(`${at}: no title drawn`);
    if (!r.first) f.push(`${at}: nothing drawn`);
    if (fits && r.pageH > r.screenH) f.push(`${at}: the page is ${r.pageH} tall on a ${r.screenH} screen: it fits on main and now scrolls`);
  } else if (r.up !== 'fields' || r.scroller === null) f.push(`${at}: the page did not answer the keyboard (${r.up})`);
  else under(r.scroller, 'scroller');
  if (r.icon !== null) under(r.icon, 'icon');
  if (r.title !== null) under(r.title, 'title');
  if (!up && r.first) under(r.first.top, `highest thing drawn (${r.first.what})`);
  return f;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function keyboard(tab, kb) {
  await tab.evaluate((h) => {
    const vv = window.visualViewport;
    if (h) {
      document.querySelector('form input').focus();
      const full = window.innerHeight;
      Object.defineProperty(vv, 'height', { configurable: true, get: () => full - h });
    } else { document.activeElement?.blur?.(); delete vv.height; }
    vv.dispatchEvent(new Event('resize'));
  }, kb);
  // field-keyboard.ts reads again 400 ms after a focus and after a blur.
  await sleep(450);
  await frames(tab);
}

/** The clock and the keyboard, drawn on the pictures only. */
function paint({ top, kb, island }) {
  document.querySelectorAll('[data-kf-check52]').forEach((n) => n.remove());
  const put = (css, text) => { const d = document.createElement('div'); d.setAttribute('data-kf-check52', ''); d.setAttribute('aria-hidden', 'true'); d.dir = 'ltr'; d.textContent = text || ''; d.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;${css}`; document.documentElement.appendChild(d); };
  put(`top:0;left:0;right:0;height:${top}px;border-bottom:1px dashed #c0392b;box-sizing:border-box`);
  if (island) put('top:14px;left:50%;width:125px;height:37px;margin-left:-62.5px;border-radius:19px;background:#000');
  if (top > 20) put(`top:${Math.round(top / 2) - 9}px;left:34px;font:600 17px/1 system-ui,sans-serif;color:#000`, '9:41');
  if (kb) put(`left:0;right:0;bottom:0;height:${kb}px;display:flex;align-items:center;justify-content:center;background:#cfd2d8;color:#3a3d44;font:500 13px/1.2 system-ui,sans-serif`, `keyboard, drawn by the check (${kb} pt)`);
}

async function one(browser, base, c, font, dir) {
  const findings = [];
  const forced = [];
  const m = {};
  const ctx = await browser.createBrowserContext();
  try {
    const tab = await ctx.newPage();
    await tab.setUserAgent(c.scope === 'web' ? c.ua.SAFARI : c.ua.APP2);
    await tab.setViewport({ width: c.phone.width, height: c.phone.height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const cdp = await tab.createCDPSession();
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const { top, bottom } = c.phone;
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom, bottomMax: bottom, left: 0, leftMax: 0, right: 0, rightMax: 0 } });
    const stub = shellSrc(c.scope);
    if (stub) await tab.evaluateOnNewDocument(stub);
    if (c.screen === 'reset') await tab.evaluateOnNewDocument(sessionStub);
    if (font) {
      await tab.setRequestInterception(true);
      tab.on('request', (r) => {
        if (!r.url().startsWith(font.FONT_HOST)) return r.continue();
        const body = font.fontFiles.get(r.url().slice(font.FONT_HOST.length));
        return body ? r.respond({ status: 200, contentType: 'font/woff2', body, headers: { 'access-control-allow-origin': '*' } }) : r.respond({ status: 404, body: '' });
      });
    }
    const res = await tab.goto(`${base}/${c.locale}/${c.path}`, { waitUntil: 'networkidle0', timeout: 90000 });
    if (!res || res.status() !== 200) throw new Error(`${c.path} answered ${res ? res.status() : 'nothing'}`);
    if (font) {
      await tab.addStyleTag({ content: font.PIN });
      await tab.evaluate(async (family, weights) => { await Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, 'اب ab'))); await document.fonts.ready; }, font.FAMILY, font.WEIGHTS);
    }
    await tab.waitForSelector('form input', { timeout: 10000 });
    // Apple's button comes after mount and is 118 px of the form: a reading before it is of another page.
    if (c.kf) await tab.waitForSelector('[data-kf-apple-signin]', { timeout: 10000 });
    await frames(tab);
    const read = () => tab.evaluate(authInsetRead);
    const force = async (kind, on, off, judge) => {
      await tab.evaluate(on);
      await frames(tab);
      const said = judge(await read());
      await tab.evaluate(off);
      await frames(tab);
      forced.push({ kind, caught: said.length > 0, said: said.join('; ').slice(0, 300) });
    };
    const shot = async (state, kb) => {
      if (!dir) return;
      await tab.evaluate(paint, { top, kb, island: top >= 59 });
      await tab.screenshot({ path: join(dir, `${c.name}-${state}.png`), type: 'png' });
      await tab.evaluate(() => document.querySelectorAll('[data-kf-check52]').forEach((n) => n.remove()));
    };
    m.down = await read();
    if (c.scope !== 'ios') {
      const judge = (r) => (r.inset !== top ? [`${c.scope}: the page reads an inset of ${r.inset}, want ${top}`] : r.mark ? [`${c.scope}: data-kf-store is on <html>`] : r.icon !== BASE ? [`${c.scope}: the icon starts at ${r.icon}, want ${BASE}: only the iOS app's page may move`] : []);
      findings.push(...judge(m.down));
      if (c.force && c.scope === 'web') await force('scope', () => { document.querySelector('form').style.paddingTop = 'calc(env(safe-area-inset-top) + 0.5rem)'; }, () => { document.querySelector('form').style.paddingTop = ''; }, judge);
      return { name: c.name, findings, forced, measured: m };
    }
    if (!m.down.mark) findings.push('data-kf-store is not on <html>: the stub is not shell 2');
    const fits = c.screen === 'login' && c.phone.height >= 844;
    findings.push(...authInsetJudge(m.down, c.phone, { fits }));
    await shot('down', 0);
    if (c.force) {
      if (c.kf && top > BASE) await force('no-inset', () => document.documentElement.removeAttribute('data-kf-store'), () => document.documentElement.setAttribute('data-kf-store', ''), (r) => authInsetJudge(r, c.phone).filter((x) => /the icon starts at 40,/.test(x)));
      if (fits) await force('taller', () => { document.querySelector('form').style.marginBottom = '300px'; }, () => { document.querySelector('form').style.marginBottom = ''; }, (r) => authInsetJudge(r, c.phone, { fits }).filter((x) => /now scrolls/.test(x)));
      await force('under-clock', `(() => { const f = document.querySelector('form'); const i = f.querySelector('img') || f.querySelector('h1 a'); f.style.transform = 'translateY(' + (${top - 12} - i.getBoundingClientRect().top) + 'px)'; })()`, () => { document.querySelector('form').style.transform = ''; }, (r) => authInsetJudge(r, c.phone).filter((x) => /the icon starts at/.test(x)));
    }
    await keyboard(tab, c.phone.kb);
    m.up = await read();
    findings.push(...authInsetJudge(m.up, c.phone, { up: true }));
    await shot('up', c.phone.kb);
    if (c.force) await force('kb-no-inset', () => { document.querySelector('[data-kf-kb-page]').style.marginTop = '0'; }, () => { document.querySelector('[data-kf-kb-page]').style.marginTop = ''; }, (r) => authInsetJudge(r, c.phone, { up: true }).filter((x) => /the scroller starts at/.test(x)));
    await keyboard(tab, 0);
    m.closed = await read();
    for (const k of ['icon', 'title', 'scrollY']) if (m.closed[k] !== m.down[k]) findings.push(`keyboard closed: ${k} ${m.closed[k]}, it was ${m.down[k]}`);
    if (m.closed.up !== null) findings.push(`keyboard closed: the keyboard state is still on (${m.closed.up})`);
  } catch (e) {
    findings.push(`the case stopped: ${String(e && e.message ? e.message : e).slice(0, 300)}`);
  } finally {
    await ctx.close().catch(() => {});
  }
  return { name: c.name, findings, forced, measured: m };
}

/** Runs the cases on BEFORE (the witness) and AFTER (judged). Returns { failures, rows, forced }; one line a case. */
export async function authInsetRun({ browser, sides, out, font, ua }) {
  const cases = [];
  for (const phone of AI_PHONES) for (const [screen, path] of SCREENS) for (const locale of ['ar', 'en']) cases.push({ name: `${locale}-auth-inset-${screen}-${phone.key}`, phone, screen, path, locale, scope: 'ios', kf: screen === 'login' || screen === 'signup' });
  for (const scope of SCOPES) for (const screen of ['login', 'signup']) cases.push({ name: `en-auth-inset-${screen}-${BIG.key}-${scope}`, phone: BIG, screen, path: screen, locale: 'en', scope });
  const forced = Object.fromEntries(AI_KINDS.map((k) => [k, { ran: 0, caught: 0 }]));
  const jobs = [];
  for (const side of ['before', 'after']) {
    const dir = join(out, 'auth-inset', side);
    mkdirSync(dir, { recursive: true });
    for (const c of cases) jobs.push({ side, dir, c: { ...c, ua, force: side === 'after' } });
  }
  const rows = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: POOL }, async () => {
    while (next < jobs.length) { const i = next++; const j = jobs[i]; rows[i] = { side: j.side, ...(await one(browser, sides[j.side], j.c, font, j.dir)) }; }
  }));
  let failures = 0;
  for (const r of rows) {
    const { down: d, up: u } = r.measured;
    const facts = d ? `inset ${d.inset}; icon ${d.icon}, title ${d.title}${u ? `; keyboard up: scroller ${u.scroller}, title ${u.title ?? 'not drawn'}` : ''}; page ${d.pageH} of ${d.screenH}` : 'not read';
    if (r.side === 'before') { console.log(`witness (not judged), check 52 ${r.findings.length ? 'FAILS' : 'passes'} on before ${r.name}: ${r.findings.join('; ') || 'no finding'} [${facts}]`); continue; }
    for (const x of r.forced) { forced[x.kind].ran++; if (x.caught) forced[x.kind].caught++; }
    if (r.findings.length) { failures += r.findings.length; console.log(`FAIL check 52 after  ${r.name}: ${r.findings.join('; ')} [${facts}]`); }
    else console.log(`ok   check 52 after  ${r.name}: ${facts}`);
  }
  return { failures, rows, forced };
}
