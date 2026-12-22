/**
 * CHECK 53: CAMERA FIRST ON THE EMPTY HOME OF THE iOS APP (design-c).
 *
 * WHAT IS DRIVEN: preview/student-home (the real StudentHome and ScanFirst; the
 * server decides from the request's user agent, as the real home does), ar and
 * en, at CF_PHONES, with the iPhone's safe areas emulated.
 *
 * JUDGED ON AFTER:
 *   (a) the iOS app with no subject: ONE scan card, the first card under the
 *       greeting, its title on one line, its text inside it and no line of one
 *       word, at least 44 px tall, wholly in the first view above the tab bar;
 *   (b) one tap opens the phone's camera (the capture input, clicked in the
 *       tap) and the camera screen, whose scrim covers the whole view; no
 *       request goes out and the address stays;
 *   (c) SCOPE: the iOS app with a subject, build 8, the Android app (it sends
 *       shell 2 as well), Android and iPhone browsers and a computer have no
 *       scan card. While BEFORE has no camera-first home (the pull request that
 *       brought it), each is also the very home BEFORE has, every box and word;
 *       after that a home may change on purpose and only the card is judged.
 * BEFORE is the witness for (a): its count is printed, never judged.
 *
 * FORCED on AFTER, each of which must be flagged:
 *   gone        the card taken away
 *   second      the card moved under the next one
 *   below       the card pushed 900 px down
 *   dead        a tap that reaches nothing
 *   strip       the open screen pushed 18 px down (what the home's column gap did)
 *   leak        the scan card planted in a home of (c)
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const CF_KINDS = ['gone', 'second', 'below', 'dead', 'strip', 'leak'];
/** Portrait points, the safe areas and the user agent's shell. */
export const CF_PHONES = [
  { key: '360', width: 360, height: 780, top: 0, bottom: 0 },
  { key: 'se', width: 375, height: 667, top: 20, bottom: 0 },
  { key: '390', width: 390, height: 844, top: 47, bottom: 34 },
  { key: '393', width: 393, height: 852, top: 59, bottom: 34 },
  { key: 'max', width: 440, height: 956, top: 62, bottom: 34 },
];
const MID = CF_PHONES[2];
const DESK = { key: 'desk', width: 1280, height: 900, top: 0, bottom: 0, desk: true };
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 7 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36';
const POOL = Number(process.env.KF_CAMERAFIRST_POOL || 4);

const scopes = (ua) => [
  { key: 'app2-subject', q: 'platform=native&state=one', ua: ua.APP2 },
  { key: 'app2-full', q: 'platform=native&state=full', ua: ua.APP2 },
  { key: 'app1', q: 'platform=native', ua: ua.APP },
  { key: 'android-app2', q: 'platform=native', ua: `${ANDROID} KnowFlowApp/2` },
  { key: 'android-web', q: 'platform=web', ua: ANDROID },
  { key: 'web', q: 'platform=web', ua: ua.SAFARI },
  { key: 'desk', q: 'platform=web', ua: ua.DESK, phone: DESK },
];

/** One reading, IN THE PAGE. Self-contained. */
export function cameraFirstRead() {
  window.scrollTo(0, 0);
  const H = window.innerHeight, W = window.innerWidth;
  const home = document.querySelector('[data-kf-home]');
  const cards = [...document.querySelectorAll('[data-kf-scan-first]')];
  const el = cards[0];
  // The card may sit in the grid itself; what follows the greeting is read in document order.
  const kids = home ? [...home.children].filter((c) => c.getBoundingClientRect().height > 0) : [];
  const at = el ? kids.findIndex((c) => c === el || c.contains(el)) : -1;
  let limit = H;
  for (const n of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(n);
    if (cs.position !== 'fixed' || cs.pointerEvents === 'none') continue;
    const b = n.getBoundingClientRect();
    if (b.width < 1 || b.height < 1 || b.top < H / 2 || b.top >= H) continue;
    limit = Math.min(limit, b.top);
  }
  const linesOf = (node) => {
    const rows = new Map();
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) for (const m of n.data.matchAll(/\S+/g)) {
      const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length);
      const t = Math.round(g.getBoundingClientRect().top);
      const k = [...rows.keys()].find((x) => Math.abs(x - t) <= 3) ?? t;
      rows.set(k, [...(rows.get(k) || []), m[0]]);
    }
    return [...rows.values()].map((r) => r.join(' '));
  };
  const box = (n) => { const b = n.getBoundingClientRect(); return { top: Math.round(b.top * 10) / 10, bottom: Math.round(b.bottom * 10) / 10, left: b.left, right: b.right, height: b.height, width: b.width }; };
  const title = el?.querySelector('[data-kf-scan-title]');
  const desc = el?.querySelector('[data-kf-scan-desc]');
  return {
    home: !!home, count: cards.length, at, firstTag: kids[0]?.tagName ?? null, limit: Math.round(limit), W, H,
    card: el ? box(el) : null, title: title ? { ...box(title), lines: linesOf(title), over: title.scrollWidth - title.clientWidth } : null,
    desc: desc ? { ...box(desc), lines: linesOf(desc) } : null,
  };
}

/** Rules (a) on one reading. Returns what is wrong. */
export function cameraFirstJudge(r) {
  if (!r.home) return ['no home'];
  if (r.count !== 1) return [`${r.count} scan cards, want 1`];
  const f = [];
  if (r.firstTag !== 'HEADER' || r.at !== 1) f.push(`the scan card is block ${r.at} of the home, want 1 (right under the greeting)`);
  if (r.card.height < 44) f.push(`the card is ${r.card.height} px tall`);
  if (r.card.top < 0 || r.card.bottom > r.limit + 0.5 || r.card.left < -0.5 || r.card.right > r.W + 0.5) f.push(`the card (${r.card.top} to ${r.card.bottom}) is not wholly in the first view (usable bottom ${r.limit})`);
  if (!r.title || r.title.lines.length !== 1 || r.title.over > 0) f.push(`the title is not on one line (${r.title ? r.title.lines.join(' / ') : 'none'})`);
  if (!r.desc || (r.desc.lines.length > 1 && r.desc.lines.some((l) => !/\s/.test(l)))) f.push(`the line under it holds one word alone (${r.desc ? r.desc.lines.join(' / ') : 'none'})`);
  for (const [k, b] of [['title', r.title], ['line', r.desc]]) if (b && (b.left < r.card.left - 0.5 || b.right > r.card.right + 0.5 || b.top < r.card.top - 0.5 || b.bottom > r.card.bottom + 0.5)) f.push(`the ${k} leaves the card`);
  return f;
}

/** Every box and word of the page, for (c). Next's own scripts and ids are not read. */
export function homePicture() {
  window.scrollTo(0, 0);
  const r1 = (n) => Math.round(n * 10) / 10;
  return [...document.querySelectorAll('body *')].filter((e) => !/^(SCRIPT|STYLE|TEMPLATE|NEXT-ROUTE-ANNOUNCER)$/.test(e.tagName)).map((e) => {
    const b = e.getBoundingClientRect();
    if (!b.width || !b.height) return null;
    const cs = getComputedStyle(e);
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).join('');
    return `${e.tagName} ${r1(b.left)},${r1(b.top)} ${r1(b.width)}x${r1(b.height)} ${cs.color} ${cs.backgroundColor} ${cs.fontSize} ${own}`;
  }).filter(Boolean);
}
const differs = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return `item ${i}: before "${(a[i] ?? 'nothing').slice(0, 120)}", after "${(b[i] ?? 'nothing').slice(0, 120)}"`; return null; };
const scopeJudge = (r, picture, before, compare = true) => [
  ...(r.home ? [] : ['no home']),
  ...(r.count === 0 ? [] : [`${r.count} scan card(s) where the home must be as it was`]),
  ...(!compare ? [] : before ? [differs(before, picture)].filter(Boolean).map((d) => `not the home before: ${d}`) : ['no home of BEFORE to compare with']),
];

/** Counts what a tap did: file inputs clicked, requests made. In the page, before its scripts. */
function tapSpy() {
  const t = (window.__kfTap = { inputs: [], requests: [] });
  HTMLInputElement.prototype.click = function () { t.inputs.push({ type: this.type, capture: this.getAttribute('capture'), active: navigator.userActivation?.isActive ?? null }); };
  const f = window.fetch;
  window.fetch = function (u, o) { t.requests.push(`${(o && o.method) || 'GET'} ${String((u && u.url) || u)}`); return f.apply(this, arguments); };
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(browser, base, c, font) {
  const ctx = await browser.createBrowserContext();
  const tab = await ctx.newPage();
  await tab.setUserAgent(c.ua);
  await tab.setViewport({ width: c.phone.width, height: c.phone.height, deviceScaleFactor: 2, isMobile: !c.phone.desk, hasTouch: !c.phone.desk });
  await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const cdp = await tab.createCDPSession();
  const { top, bottom } = c.phone;
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom, bottomMax: bottom, left: 0, leftMax: 0, right: 0, rightMax: 0 } });
  await tab.evaluateOnNewDocument(tapSpy);
  if (font) {
    await tab.setRequestInterception(true);
    tab.on('request', (r) => {
      if (!r.url().startsWith(font.FONT_HOST)) return r.continue();
      const body = font.fontFiles.get(r.url().slice(font.FONT_HOST.length));
      return body ? r.respond({ status: 200, contentType: 'font/woff2', body, headers: { 'access-control-allow-origin': '*' } }) : r.respond({ status: 404, body: '' });
    });
  }
  const res = await tab.goto(`${base}/${c.locale}/preview/student-home?${c.q}`, { waitUntil: 'networkidle0', timeout: 90000 });
  if (!res || res.status() !== 200) throw new Error(`the home answered ${res ? res.status() : 'nothing'}`);
  if (font) {
    await tab.addStyleTag({ content: font.PIN });
    await tab.evaluate(async (family, weights) => { await Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, 'اب ab'))); await document.fonts.ready; }, font.FAMILY, font.WEIGHTS);
  }
  await frames(tab);
  return { ctx, tab };
}

/** IN THE PAGE: the open camera screen's own box against the view. */
function scrimRead() {
  const root = document.querySelector('[data-kf-camera-sheet="open"]')?.closest('.fixed.inset-0');
  if (!root) return ['the camera screen has no scrim'];
  const b = root.getBoundingClientRect();
  return Math.abs(b.top) > 0.5 || Math.abs(b.left) > 0.5 || Math.abs(b.bottom - window.innerHeight) > 0.5 || Math.abs(b.right - window.innerWidth) > 0.5
    ? [`the camera screen's scrim covers ${b.left},${b.top} to ${b.right},${b.bottom} of ${window.innerWidth}x${window.innerHeight}`] : [];
}

/** (b): the tap. Returns what is wrong. */
async function tapJudge(tab) {
  const url = tab.url();
  await tab.evaluate(() => { window.__kfTap.inputs.length = 0; window.__kfTap.requests.length = 0; });
  const b = await tab.evaluate(() => { const r = document.querySelector('[data-kf-scan-first]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await tab.touchscreen.tap(b.x, b.y);
  await tab.waitForSelector('[data-kf-camera-sheet="open"]', { timeout: 3000 }).catch(() => {});
  await frames(tab);
  const r = await tab.evaluate(() => ({ ...window.__kfTap, sheet: document.querySelectorAll('[data-kf-camera-sheet="open"]').length }));
  const f = [];
  if (r.sheet !== 1) f.push('one tap did not open the camera screen');
  else f.push(...(await tab.evaluate(scrimRead)));
  if (r.inputs.length !== 1 || r.inputs[0].type !== 'file' || r.inputs[0].capture !== 'environment' || r.inputs[0].active !== true) f.push(`one tap did not open the phone's camera in the tap (${JSON.stringify(r.inputs)})`);
  // The preview's consent provider records its own steps; nothing may write a subject or a page.
  const wrote = r.requests.filter((x) => /knowledge|page-read|rest\/v1|storage\/v1/.test(x));
  if (wrote.length) f.push(`the tap sent ${wrote.join(', ')}`);
  if (tab.url() !== url) f.push(`the tap left the home for ${tab.url()}`);
  return f;
}

async function one(browser, sides, c, font, out, compare) {
  const row = { name: c.name, side: 'after', findings: [], forced: [], witness: null, measured: null };
  const opened = [];
  try {
    const before = await open(browser, sides.before, c, font); opened.push(before.ctx);
    const after = await open(browser, sides.after, c, font); opened.push(after.ctx);
    const shot = (tab, side) => tab.screenshot({ path: join(out, 'camera-first', side, `${c.name}.png`), type: 'png' });
    await shot(before.tab, 'before');
    await shot(after.tab, 'after');
    const tab = after.tab;
    const r = (row.measured = await tab.evaluate(cameraFirstRead));
    const was = await before.tab.evaluate(cameraFirstRead);
    row.witness = was.count;
    const force = async (kind, on, off, judge) => {
      await tab.evaluate(on); await frames(tab);
      const said = await judge();
      if (off) { await tab.evaluate(off); await frames(tab); }
      row.forced.push({ kind, caught: said.length > 0, said: said.join('; ').slice(0, 300) });
    };
    if (c.scope) {
      const pic = await before.tab.evaluate(homePicture);
      row.findings.push(...scopeJudge(r, await tab.evaluate(homePicture), pic, compare));
      await force('leak', () => { const b = document.createElement('button'); b.setAttribute('data-kf-scan-first', ''); b.textContent = 'x'; document.querySelector('[data-kf-home] header').after(b); }, null,
        async () => scopeJudge(await tab.evaluate(cameraFirstRead), await tab.evaluate(homePicture), pic).filter((x) => /scan card/.test(x)));
      return row;
    }
    row.findings.push(...cameraFirstJudge(r));
    if (r.count !== 1) return row;
    const read = async (re) => cameraFirstJudge(await tab.evaluate(cameraFirstRead)).filter((x) => re.test(x));
    await force('gone', () => { document.querySelector('[data-kf-scan-first]').style.display = 'none'; }, () => { document.querySelector('[data-kf-scan-first]').style.display = ''; }, () => read(/want 1 \(right under|px tall/));
    await force('below', () => { document.querySelector('[data-kf-scan-first]').style.marginTop = '900px'; }, () => { document.querySelector('[data-kf-scan-first]').style.marginTop = ''; }, () => read(/first view/));
    // The whole block (the card's own box in the home's column) goes under the next drawn one.
    await force('second', () => { let e = document.querySelector('[data-kf-scan-first]'); while (!e.parentElement.hasAttribute('data-kf-home')) e = e.parentElement; e.setAttribute('data-kf-moved', ''); window.__kfNext = e.nextSibling; let n = e.nextElementSibling; while (n && n.getBoundingClientRect().height === 0) n = n.nextElementSibling; n.after(e); }, () => { const e = document.querySelector('[data-kf-moved]'); e.removeAttribute('data-kf-moved'); e.parentNode.insertBefore(e, window.__kfNext); }, () => read(/want 1 \(right under/));
    await force('dead', () => { document.querySelector('[data-kf-scan-first]').style.pointerEvents = 'none'; }, () => { document.querySelector('[data-kf-scan-first]').style.pointerEvents = ''; }, async () => (await tapJudge(tab)).filter((x) => /did not open/.test(x)));
    row.findings.push(...(await tapJudge(tab)));
    await tab.screenshot({ path: join(out, 'camera-first', 'after', `${c.name}-tapped.png`), type: 'png' });
    await force('strip', () => { document.querySelector('[data-kf-camera-sheet="open"]').closest('.fixed.inset-0').style.marginTop = '18px'; }, null, () => tab.evaluate(scrimRead));
  } catch (e) {
    row.findings.push(`the case stopped: ${String(e && e.message ? e.message : e).slice(0, 300)}`);
  } finally {
    for (const x of opened) await x.close().catch(() => {});
  }
  return row;
}

/** Runs every case on both sides. Returns { failures, rows, forced }; one line a case. */
export async function cameraFirstRun({ browser, sides, out, font, ua }) {
  const cases = [];
  for (const locale of ['ar', 'en']) {
    for (const phone of CF_PHONES) cases.push({ name: `${locale}-camera-first-${phone.key}`, locale, phone, q: 'platform=native', ua: ua.APP2 });
    for (const s of scopes(ua)) cases.push({ name: `${locale}-camera-first-scope-${s.key}`, locale, phone: s.phone || MID, q: s.q, ua: s.ua, scope: s.key });
  }
  for (const side of ['before', 'after']) mkdirSync(join(out, 'camera-first', side), { recursive: true });
  const forced = Object.fromEntries(CF_KINDS.map((k) => [k, { ran: 0, caught: 0 }]));
  const rows = new Array(cases.length);
  let next = 0;
  // Does BEFORE lead with the camera already? Then its other homes are no rule for AFTER's.
  const probe = await open(browser, sides.before, { ...cases[0] }, font);
  const compare = (await probe.tab.evaluate(cameraFirstRead)).count === 0;
  await probe.ctx.close().catch(() => {});
  console.log(`check 53: BEFORE ${compare ? 'has no camera-first home: every other home is held to it, box for box' : 'leads with the camera already: the other homes are judged on the scan card alone'}`);
  await Promise.all(Array.from({ length: POOL }, async () => { while (next < cases.length) { const i = next++; rows[i] = await one(browser, sides, cases[i], font, out, compare); } }));
  let failures = 0;
  for (const r of rows) {
    for (const x of r.forced) { forced[x.kind].ran++; if (x.caught) forced[x.kind].caught++; }
    const facts = r.measured ? `${r.measured.count} scan card(s)${r.measured.card ? `, ${r.measured.card.top} to ${r.measured.card.bottom} of ${r.measured.limit}` : ''}; before ${r.witness}` : 'not read';
    if (r.findings.length) { failures += r.findings.length; console.log(`FAIL check 53 after  ${r.name}: ${r.findings.join('; ')} [${facts}]`); }
    else console.log(`ok   check 53 after  ${r.name}: ${facts}`);
  }
  return { failures, rows, forced };
}
