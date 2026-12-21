/**
 * CHECK 48: THE AI PERMISSION SHEET IS ANSWERED BY ITS BUTTONS ONLY, AND ITS
 * "SIGNED OUT" STATE (design-c; the consent PR, commercial gap step 3).
 *
 * WHY. Until this PR a tap on the dimmed area around the AI permission sheet
 * (the scrim, src/components/ui/Sheet.tsx) closed it, and closing it is
 * "Not now": a student who touched the page beside the panel had declined
 * without reading a word. Now only the two buttons answer it; Escape stays
 * "Not now" (a keyboard user's way out). The scrim of every sheet carries
 * data-kf-sheet-scrim, and the consent sheet's alone data-kf-scrim-closes=
 * "false". And when "I agree" cannot save because the session is gone, the
 * sheet no longer offers an endless "try again": it says the student is
 * signed out and gives a link to sign in (preview: ?state=signed-out).
 * No picture of the existing consent screens changes (they stay held by
 * check 22 to main's picture); what changes is behaviour, which a picture
 * cannot show, so this check drives it.
 *
 * WHAT THIS DOES, on /<locale>/preview/ai-consent (the real AiConsentProvider
 * and Sheet over the Settings card, in preview mode: nothing is saved, every
 * /api/ request is answered 204 in the browser and counted, none reaches a
 * server route), at 390 x 844 in the app shell (KnowFlowApp/1) and in
 * Safari, ar and en, light and dark:
 *   (a) on the sheet as it first opens (`open`) and on the signed-out sheet
 *       (`signed-out`, AFTER only: main has no such state): the point 20 px
 *       down the screen at its middle must hit the scrim (AFTER:
 *       [data-kf-sheet-scrim]; main has no such mark, so on BEFORE: anything
 *       outside the dialog), then a REAL mouse click there and a REAL touch
 *       tap there, each followed by 300 ms: [data-kf-consent-sheet=open] must
 *       still be in the page both times. Then Escape: the sheet must be gone.
 *   (b) on the signed-out sheet, before (a)'s Escape (consentSignedOutRead):
 *       the alert paragraph [data-kf-consent-signed-out] with role="alert",
 *       visible inside the sheet, its text not the old saveFailed line; the
 *       link a[data-kf-consent="sign-in"], its path /<locale>/login, its text
 *       the locale's nav.signIn, at least 44 px tall, as wide as "Not now"
 *       (one column, full width on a phone), drawn with the same fill and
 *       text colour as "I agree" on the open sheet of the same locale, theme
 *       and shell; no [data-kf-consent=accept]; "Not now" there; Anthropic
 *       and Voyage AI both named; no element holding the saveFailed line
 *       (read from src/lib/i18n/locales/{ar,en}.ts, dashboard.aiConsent);
 *       neither the alert nor the link clipped (scrollWidth <= clientWidth
 *       + 1, scrollHeight <= clientHeight + 1).
 *
 * AFTER is judged: a finding fails the run. BEFORE is the witness, run on the
 * `open` cases only, reported and never judged: main's scrim closes the
 * sheet, so (a) fails there; once main has this PR it passes.
 *
 * So that the check cannot go blind once BEFORE passes, two cases are forced
 * on every AFTER case, each undone or thrown away:
 *   "scrim":      the page is loaded again and a click listener is planted on
 *                 the scrim that presses "Not now" (a scrim that closes the
 *                 sheet, which is main's behaviour); the same real click must
 *                 then be reported as "closed by a tap on the scrim";
 *   "signed-out": (signed-out cases) the alert is set on one unbroken line
 *                 with its overflow hidden, the link's href pointed elsewhere
 *                 and an "I agree" button planted in the sheet; the read must
 *                 report the clipped alert, the wrong link and the accept
 *                 button, all three; everything is then undone and the read
 *                 must be clean again.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const CS_KINDS = ['scrim', 'signed-out'];

/**
 * The two new screens of the list, `consent-signed-out-app` and
 * `consent-signed-out-web`, beside pr4.mjs's `consent-app` and `consent-web`
 * (same route, same user agents, same 390 x 844; render.mjs's JOBS give them
 * ar and en, light and dark). Called AFTER every module that marks check 22,
 * and each released by key (same: false): main draws no signed-out state (it
 * ignores ?state=signed-out and draws the first-ask sheet), so there is no
 * main picture to hold them to. Not tagged pr4: 'consent', whose device-run
 * rule wants the accept button the signed-out state no longer has; check 48
 * (b) reads them instead. `consent-app` and `consent-web` are NOT released:
 * nothing visible changes on them, and check 22 keeps them to main's picture.
 * Returns the keys released, for render.mjs's log line.
 */
export function consentScreens(add, { APP, SAFARI }, screens) {
  for (const [p, ua] of [['app', APP], ['web', SAFARI]]) add(`consent-signed-out-${p}`, 'preview/ai-consent', { state: 'signed-out' }, ua, { same: false });
  const released = [];
  for (const s of screens) if (/^consent-signed-out-(app|web)$/.test(s.key)) { s.same = false; released.push(s.key); }
  return released;
}

/** The strings check 48 needs, read from the dictionaries (never typed here): nav.signIn and dashboard.aiConsent.saveFailed. */
export function consentStrings(root) {
  const out = {};
  const unq = (s) => s.replace(/\\(['"\\])/g, '$1');
  for (const l of ['ar', 'en']) {
    const src = readFileSync(join(root, 'src', 'lib', 'i18n', 'locales', `${l}.ts`), 'utf8');
    const nav = /\bnav:\s*\{[\s\S]*?\bsignIn:\s*(['"])((?:\\.|(?!\1).)*)\1/.exec(src);
    const at = src.search(/\baiConsent:\s*\{/);
    const failed = at < 0 ? null : /\bsaveFailed:\s*(['"])((?:\\.|(?!\1).)*)\1/.exec(src.slice(at));
    if (!nav) throw new Error(`check 48: no nav.signIn in ${l}.ts`);
    if (!failed) throw new Error(`check 48: no dashboard.aiConsent.saveFailed in ${l}.ts`);
    out[l] = { signIn: unq(nav[2]), saveFailed: unq(failed[2]) };
  }
  return out;
}

/** Where (a)'s finger goes and what it would touch, IN THE PAGE. Self-contained (passed to evaluate as source). */
export function consentScrimPoint() {
  const x = Math.round(window.innerWidth / 2);
  const y = 20;
  const hit = document.elementFromPoint(x, y);
  const dialog = [...document.querySelectorAll('[role="dialog"]')].find((d) => d.querySelector('[data-kf-consent-sheet]'));
  const name = (n) => (n ? `${n.tagName.toLowerCase()}${[...n.classList].slice(0, 3).map((c) => `.${c}`).join('')}` : 'nothing');
  return {
    x, y,
    hit: name(hit),
    scrim: !!(hit && hit.matches('[data-kf-sheet-scrim]')),
    closes: hit ? hit.getAttribute('data-kf-scrim-closes') : null,
    outside: !!hit && !!dialog && !dialog.contains(hit),
    open: !!document.querySelector('[data-kf-consent-sheet=open]'),
  };
}

/**
 * (b), IN THE PAGE. Self-contained. `want`: { locale, signIn, saveFailed, primary }
 * (`primary`: "I agree"'s fill and text colour on the open sheet of the same
 * locale, theme and shell, or null when that case did not read it).
 */
export function consentSignedOutRead(want) {
  const f = [];
  const m = {};
  const T = 'check 48 (b)';
  const norm = (s) => (s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const r1 = (n) => Math.round(n * 10) / 10;
  const sheet = document.querySelector('[data-kf-consent-sheet=open]');
  if (!sheet) return { finding: `${T}: the sheet is not open`, findings: [`${T}: the sheet is not open`], measured: m };
  const W = window.innerWidth;
  const H = window.innerHeight;
  const shown = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0; };
  const clipped = (el, what) => {
    m[`${what}Box`] = { sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight };
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) f.push(`${T}: the ${what} is clipped (scroll ${el.scrollWidth} x ${el.scrollHeight} in ${el.clientWidth} x ${el.clientHeight})`);
  };
  // In the first view, uncovered: the point at its centre is it, or inside it. Reported; judged only after scrolling it in.
  const reach = (el, what) => {
    const at = () => { const b = el.getBoundingClientRect(); const cx = (b.left + b.right) / 2; const cy = (b.top + b.bottom) / 2; const hit = cx >= 0 && cy >= 0 && cx <= W && cy <= H ? document.elementFromPoint(cx, cy) : null; return !!hit && (hit === el || el.contains(hit)); };
    m[`${what}InFirstView`] = at();
    if (!m[`${what}InFirstView`]) {
      el.scrollIntoView({ block: 'nearest' });
      if (!at()) f.push(`${T}: the ${what} cannot be reached: covered or outside the screen even scrolled into view`);
    }
  };
  // The alert.
  const alert = sheet.querySelector('[data-kf-consent-signed-out]');
  if (!alert) f.push(`${T}: no [data-kf-consent-signed-out] in the sheet`);
  else {
    m.alertText = norm(alert.innerText);
    if (alert.getAttribute('role') !== 'alert') f.push(`${T}: the signed-out line is not role="alert" (${alert.getAttribute('role')})`);
    if (!shown(alert)) f.push(`${T}: the signed-out line is not visible`);
    if (!m.alertText) f.push(`${T}: the signed-out line is empty`);
    if (m.alertText && m.alertText === norm(want.saveFailed)) f.push(`${T}: the signed-out line is the old saveFailed line`);
    clipped(alert, 'signed-out line');
    reach(alert, 'signed-out line');
  }
  // The link.
  const links = [...sheet.querySelectorAll('a[data-kf-consent="sign-in"]')];
  m.signInLinks = links.length;
  const notNow = sheet.querySelector('[data-kf-consent=not-now]');
  if (links.length !== 1) f.push(`${T}: ${links.length} sign-in link(s) in the sheet, want 1`);
  const a = links[0];
  if (a) {
    let path = null;
    try { path = new URL(a.href, location.href).pathname; } catch {}
    m.signInPath = path;
    if (path !== `/${want.locale}/login`) f.push(`${T}: the sign-in link goes to ${path || a.getAttribute('href')}, want /${want.locale}/login`);
    m.signInText = norm(a.innerText);
    if (m.signInText !== norm(want.signIn)) f.push(`${T}: the sign-in link reads "${m.signInText}", want "${want.signIn}"`);
    const b = a.getBoundingClientRect();
    m.signInBox = { width: r1(b.width), height: r1(b.height) };
    if (!(b.height >= 44 - 0.01)) f.push(`${T}: the sign-in link is ${r1(b.height)} px tall, want at least 44`);
    if (!shown(a)) f.push(`${T}: the sign-in link is not visible`);
    if (notNow) {
      const nb = notNow.getBoundingClientRect();
      m.notNowWidth = r1(nb.width);
      if (Math.abs(nb.width - b.width) > 1) f.push(`${T}: the sign-in link is ${r1(b.width)} px wide and "Not now" ${r1(nb.width)}: not one full-width column`);
    }
    const cs = getComputedStyle(a);
    m.signInPaint = { bg: cs.backgroundColor, color: cs.color };
    if (want.primary && (cs.backgroundColor !== want.primary.bg || cs.color !== want.primary.color)) f.push(`${T}: the sign-in link is drawn ${cs.backgroundColor} on ${cs.color}, not as "I agree" (${want.primary.bg} on ${want.primary.color})`);
    clipped(a, 'sign-in link');
    reach(a, 'sign-in link');
  }
  // What must and must not be there.
  m.accept = !!sheet.querySelector('[data-kf-consent=accept]');
  if (m.accept) f.push(`${T}: the signed-out sheet still has [data-kf-consent=accept]`);
  m.notNow = !!notNow;
  if (!notNow) f.push(`${T}: no "Not now" ([data-kf-consent=not-now]) on the signed-out sheet`);
  const text = norm(sheet.innerText);
  m.names = ['Anthropic', 'Voyage AI'].filter((n) => text.includes(n));
  if (m.names.length !== 2) f.push(`${T}: the sheet names ${m.names.join(' and ') || 'neither company'}, want Anthropic and Voyage AI`);
  const old = norm(want.saveFailed);
  if (old && norm(document.body.innerText).includes(old)) f.push(`${T}: the old saveFailed line ("${want.saveFailed.slice(0, 40)}") is on the page`);
  if (want.locale === 'en' && /could not be saved/i.test(document.body.innerText)) f.push(`${T}: "could not be saved" is on the page`);
  return { finding: f.length ? f.join('; ') : null, findings: f, measured: m };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const isOpen = (tab) => tab.evaluate(() => !!document.querySelector('[data-kf-consent-sheet=open]'));

async function load(tab, base, c, font) {
  const q = new URLSearchParams({ ...(c.state === 'signed-out' ? { state: 'signed-out' } : {}), theme: c.theme }).toString();
  const res = await tab.goto(`${base}/${c.locale}/preview/ai-consent?${q}`, { waitUntil: 'networkidle0', timeout: 90000 });
  if (!res || res.status() !== 200) throw new Error(`preview/ai-consent answered ${res ? res.status() : 'nothing'}`);
  if (font) {
    await tab.addStyleTag({ content: font.PIN });
    await tab.evaluate(async (family, weights) => {
      await Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, 'اب ab')));
      await document.fonts.ready;
    }, font.FAMILY, font.WEIGHTS);
  }
  await tab.waitForSelector('[data-kf-consent-sheet=open]', { timeout: 10000 });
  await sleep(300);
  await frames(tab);
}

/** (a)'s gestures: the point read, a real mouse click, 300 ms, a real touch tap, 300 ms. Returns what stayed open. */
async function scrimGestures(tab, judged) {
  const pt = await tab.evaluate(consentScrimPoint);
  const f = [];
  if (judged && !pt.scrim) f.push(`check 48 (a): the point ${pt.x}, ${pt.y} hits ${pt.hit}, not the scrim [data-kf-sheet-scrim]`);
  if (!judged && !pt.outside) f.push(`check 48 (a): the point ${pt.x}, ${pt.y} hits ${pt.hit}, not outside the dialog`);
  await tab.mouse.click(pt.x, pt.y);
  await sleep(300);
  await frames(tab);
  const afterClick = await isOpen(tab);
  if (!afterClick) f.push('check 48 (a): the sheet was closed by a mouse click on the scrim');
  let afterTap = null;
  if (afterClick) {
    await tab.touchscreen.tap(pt.x, pt.y);
    await sleep(300);
    await frames(tab);
    afterTap = await isOpen(tab);
    if (!afterTap) f.push('check 48 (a): the sheet was closed by a touch tap on the scrim');
  }
  return { point: pt, afterClick, afterTap, findings: f };
}

async function one(browser, base, c, font, strings, primary) {
  const findings = [];
  const measured = {};
  const forced = [];
  const ctx = await browser.createBrowserContext();
  const tab = await ctx.newPage();
  let png = null;
  try {
    await tab.setUserAgent(c.ua);
    await tab.setViewport(c.view);
    await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    // Every /api/ request answered here (204) and counted: in preview mode none should leave, and none may reach a route.
    measured.api = [];
    await tab.setRequestInterception(true);
    tab.on('request', (r) => {
      const u = r.url();
      if (font && u.startsWith(font.FONT_HOST)) {
        const body = font.fontFiles.get(u.slice(font.FONT_HOST.length));
        return body ? r.respond({ status: 200, contentType: 'font/woff2', body, headers: { 'access-control-allow-origin': '*' } }) : r.respond({ status: 404, body: '' });
      }
      if (new URL(u).pathname.startsWith('/api/')) { measured.api.push(`${r.method()} ${new URL(u).pathname}`); return r.respond({ status: 204, body: '' }); }
      return r.continue();
    });
    await load(tab, base, c, font);
    const judged = c.side === 'after';
    // "I agree"'s paint on the open sheet, for the signed-out case's link (b).
    if (c.state === 'open') measured.primary = await tab.evaluate(() => { const b = document.querySelector('[data-kf-consent-sheet=open] [data-kf-consent=accept]'); if (!b) return null; const cs = getComputedStyle(b); return { bg: cs.backgroundColor, color: cs.color }; });
    // (a) the scrim.
    const g = await scrimGestures(tab, judged);
    measured.point = g.point;
    measured.openAfterClick = g.afterClick;
    measured.openAfterTap = g.afterTap;
    findings.push(...g.findings);
    // (b) the signed-out sheet, still open, and its forced case.
    if (c.state === 'signed-out' && g.afterClick && g.afterTap) {
      const want = { locale: c.locale, ...strings[c.locale], primary };
      await tab.evaluate(`window.consentSignedOutRead = ${consentSignedOutRead.toString()};`);
      const read = await tab.evaluate((w) => window.consentSignedOutRead(w), want);
      Object.assign(measured, read.measured);
      findings.push(...read.findings);
      if (c.png) { png = c.png; await tab.screenshot({ path: png, type: 'png' }); }
      if (c.force) {
        const said = await tab.evaluate((w) => {
          const sheet = document.querySelector('[data-kf-consent-sheet=open]');
          const alert = sheet.querySelector('[data-kf-consent-signed-out]');
          const a = sheet.querySelector('a[data-kf-consent="sign-in"]');
          const style = alert ? alert.getAttribute('style') : null;
          const href = a ? a.getAttribute('href') : null;
          const fake = document.createElement('button');
          fake.setAttribute('data-kf-consent', 'accept');
          fake.textContent = 'I agree';
          if (alert) { alert.style.whiteSpace = 'nowrap'; alert.style.overflow = 'hidden'; }
          if (a) a.setAttribute('href', '/x/elsewhere');
          sheet.appendChild(fake);
          try { return window.consentSignedOutRead(w).finding || ''; } finally {
            fake.remove();
            if (a) a.setAttribute('href', href);
            if (alert) { if (style === null) alert.removeAttribute('style'); else alert.setAttribute('style', style); }
          }
        }, want);
        forced.push({ kind: 'signed-out', caught: /signed-out line is clipped/.test(said) && /sign-in link goes to \/x\/elsewhere/.test(said) && /still has \[data-kf-consent=accept\]/.test(said), said: said.slice(0, 400) });
        const again = await tab.evaluate((w) => window.consentSignedOutRead(w).finding, want);
        if (again) findings.push(`check 48: after the forced case was undone the read says: ${again}`);
      }
    } else if (c.png && g.afterClick !== false) { png = c.png; await tab.screenshot({ path: png, type: 'png' }); }
    // (a) Escape answers "Not now": the sheet is gone.
    if (await isOpen(tab)) {
      await tab.keyboard.press('Escape');
      measured.escapeClosed = await tab.waitForFunction(() => !document.querySelector('[data-kf-consent-sheet=open]'), { timeout: 5000 }).then(() => true, () => false);
      if (!measured.escapeClosed) findings.push('check 48 (a): Escape did not close the sheet');
    } else measured.escapeClosed = null;
    // The forced "scrim" case (AFTER): the page loaded again, a scrim that presses "Not now" planted, the same click.
    if (c.force) {
      await load(tab, base, c, font);
      const planted = await tab.evaluate(() => {
        const x = Math.round(window.innerWidth / 2);
        const hit = document.elementFromPoint(x, 20);
        if (!hit) return false;
        hit.addEventListener('click', () => { const b = document.querySelector('[data-kf-consent=not-now]'); if (b) b.click(); }, { once: true });
        return true;
      });
      const pg = planted ? await scrimGestures(tab, true) : { findings: [] };
      forced.push({ kind: 'scrim', caught: planted && pg.findings.some((x) => /closed by a mouse click on the scrim/.test(x)), said: (pg.findings || []).join('; ').slice(0, 400) });
    }
    if (measured.api.length) findings.push(`check 48: the preview sent ${measured.api.length} request(s) to /api/ (${[...new Set(measured.api)].join(', ')}); in preview mode nothing may leave`);
  } catch (e) {
    findings.push(`check 48: the case stopped: ${String(e && e.message ? e.message : e).slice(0, 300)}`);
  } finally {
    await ctx.close().catch(() => {});
  }
  return { name: c.name, findings, measured, forced, png };
}

/**
 * Runs the cases: on AFTER the `open` and `signed-out` sheets (judged, forced
 * cases, pictures of the signed-out sheet after the taps), on BEFORE the
 * `open` sheet only (the witness). Returns { failures, rows, forced }; prints
 * one line a case.
 */
export async function consentScrimRun({ browser, sides, out, font, ua, views, strings, only }) {
  const dir = join(out, 'consent-scrim');
  const cases = [];
  for (const locale of ['ar', 'en']) {
    for (const theme of ['light', 'dark']) {
      for (const [shell, agent] of [['app', ua.APP], ['web', ua.SAFARI]]) {
        for (const state of ['open', 'signed-out']) cases.push({ name: `${locale}-${theme}-consent-scrim-${state}-${shell}`, key: `${locale}-${theme}-${shell}`, locale, theme, state, view: views.PHONE, ua: agent });
      }
    }
  }
  const rows = [];
  const forced = Object.fromEntries(CS_KINDS.map((k) => [k, { ran: 0, caught: 0 }]));
  const primary = {};
  let failures = 0;
  for (const side of ['before', 'after']) {
    mkdirSync(join(dir, side), { recursive: true });
    for (const c of cases) {
      if (only && !only.test(c.name)) continue;
      // main has no signed-out state: BEFORE runs the first-ask sheet only.
      if (side === 'before' && c.state !== 'open') continue;
      const r = await one(browser, sides[side], { ...c, side, force: side === 'after', png: join(dir, side, `${c.name}.png`) }, font, strings, side === 'after' ? primary[c.key] || null : null);
      if (side === 'after' && c.state === 'open' && r.measured.primary) primary[c.key] = r.measured.primary;
      rows.push({ side, ...r, png: r.png ? `consent-scrim/${side}/${c.name}.png` : null });
      const m = r.measured;
      const facts = `point ${m.point ? `${m.point.x},${m.point.y} hits ${m.point.hit}${m.point.scrim ? ' [data-kf-sheet-scrim]' : ''}${m.point.closes !== null && m.point.closes !== undefined ? ` closes=${m.point.closes}` : ''}` : 'not read'}; open after click ${m.openAfterClick ?? '?'}, after tap ${m.openAfterTap ?? '?'}; Escape closed ${m.escapeClosed ?? '?'}${c.state === 'signed-out' ? `; sign-in ${m.signInPath ?? '?'} "${m.signInText ?? '?'}" ${m.signInBox ? `${m.signInBox.width}x${m.signInBox.height}` : '?'}; alert "${(m.alertText || '').slice(0, 60)}"` : ''}; /api/ ${m.api ? m.api.length : '?'}`;
      if (side === 'after') {
        for (const x of r.forced) { forced[x.kind].ran++; if (x.caught) forced[x.kind].caught++; }
        if (r.findings.length) { failures += r.findings.length; console.log(`FAIL check 48 after  ${c.name}: ${r.findings.join('; ')} [${facts}]`); }
        else console.log(`ok   check 48 after  ${c.name}: ${facts}`);
      } else {
        console.log(`${r.findings.length ? 'witness (not judged), check 48 FAILS on before' : 'witness (not judged), check 48 passes on before'} ${c.name}: ${r.findings.join('; ') || 'no finding'} [${facts}]`);
      }
    }
  }
  return { failures, rows, forced };
}
