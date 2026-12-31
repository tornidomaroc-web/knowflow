/**
 * /privacy AND /refund FROM BUILD 9 (item 4j, store step 2) in design-c.
 *
 * WHO SEES WHAT. The App Store pieces of the two pages
 * (src/components/legal/AppStoreOnly.tsx, each `data-kf-app-store-legal`):
 * /privacy has "privacy-offers" and "privacy-events" (what is recorded about
 * the Pro offers and the Pro screen), "privacy-processor" (Apple's App Store in the processor list)
 * and "privacy-delete" (deletion does not cancel an App Store subscription);
 * /refund has "refund" (refunds by Apple, cancelling in the Apple Account
 * settings). On the web they are in the server markup, unmarked; in the app
 * only where the KnowFlowStore plugin answers (build 9), after mount, each
 * marked `data-kf-iap="<its mark>"`; never in build 8, never in the Android
 * shell. A runner has no native shell, so the plugin is terms.mjs's stub.
 *
 * WHAT IS DRAWN, ar and en, light and dark, for each page:
 *   - the web at 390 x 844, 360 x 800 and 1280 x 800: the pieces, plain;
 *   - shell 2 with the stub at 390 and 360: the pieces, marked;
 *   - shell 2 WITHOUT the stub (the Android shell, or iOS before the plugin
 *     answers) at 390, and shell 1 (build 8) at 390 and 360: no piece.
 * The two pages are the screens this change is about, so none is held to
 * main's picture; every other screen still is (check 22).
 *
 * CHECK 35 (legalCheck, every legal screen, AFTER):
 *   - exactly the expected pieces, in order, where expected; none elsewhere;
 *   - each marked with its own name in the app, under no data-kf-iap on the
 *     web (the web and build 8 may hold no marked element, check 24);
 *   - THE FORCED BUILD 8 / ANDROID RULE: where no piece may be, the whole
 *     page's text carries no purchase word (the wording rule, strict) and no
 *     element is marked; in build 9 no purchase word outside the marks;
 *   - no piece the app draws names another way to pay (3.1.1), and none on
 *     either side types a price figure; the refund piece links Apple's refund
 *     address;
 *   - privacy-offers has two approved texts, the web's (which says that the
 *     website's pricing page is counted) and the app's: each side draws its
 *     own, byte for byte (docs/copy-drafts/funnel_records.md), and the words
 *     only the other says are nowhere in what the page was sent, its scripts
 *     included. In build 8 and Android too, where neither is drawn.
 * legalPlant() then forces, on every AFTER legal render, before the shot
 * (each case put back): a piece's mark taken off (build 9); a piece planted
 * where none may be, and a purchase word planted in the page (build 8 and
 * Android); a piece wrapped in a mark on the web; a purchase word planted
 * outside the marks (build 9); and for privacy-offers the web's text drawn in
 * the app, the app's on the web, either text changed by one byte, and the web's
 * words sent to a shell and not drawn. Check 35 must flag every one that applies, or
 * the run fails.
 */
import { readFileSync } from 'node:fs';
import { A360 } from './android360.mjs';

export const LEGAL_MARKS = { privacy: ['privacy-offers', 'privacy-events', 'privacy-processor', 'privacy-delete'], refund: ['refund'] };
export const APPLE_REFUND = 'https://reportaproblem.apple.com/';
export const LEGAL_KINDS = ['unmarked', 'planted', 'word', 'web-marked', 'leak', 'web-text', 'app-text', 'one-byte', 'web-sent'];
/** The record's two texts of privacy-offers (its md5s: scripts/verify-legal-iap.mjs), and what only one of them says. */
const RECORD = readFileSync(new URL('../../docs/copy-drafts/funnel_records.md', import.meta.url), 'utf8').split(/\r?\n/);
const approved = (row) => { const l = RECORD.find((x) => x.startsWith(`| ${row} |`)); if (!l) throw new Error(`funnel_records.md has no row "${row}"`); return l.replace(/\s*\|\s*$/, '').split(' | ').pop(); };
const OFFERS = { web: approved('2 web'), app: approved('2 app'), onlyWeb: ['whether it was on the website or in an app', 'how often the pricing page is opened each day'], onlyApp: ['the day, and where you saw it'] };
for (const [own, other, words] of [[OFFERS.web, OFFERS.app, OFFERS.onlyWeb], [OFFERS.app, OFFERS.web, OFFERS.onlyApp]]) if (!words.every((w) => own.includes(w) && !other.includes(w))) throw new Error('check 35: the words that tell the two texts of privacy-offers apart no longer do');

export function legalScreens(add, { APP, SAFARI, DESK, DESKTOP }) {
  const APP2 = APP.replace(/KnowFlowApp\/1$/, 'KnowFlowApp/2');
  for (const page of Object.keys(LEGAL_MARKS)) {
    const c = (key, ua, opts) => add(`${page}-${key}`, page, {}, ua, { native: ua === APP || ua === APP2, ...opts, legal: { page, ...opts.legal } });
    c('web', SAFARI, { legal: { mode: 'plain', stub: false } });
    c('web-360', SAFARI, { view: A360, legal: { mode: 'plain', stub: false } });
    c('desk', DESK, { view: DESKTOP, targets: false, legal: { mode: 'plain', stub: false } });
    c('app2', APP2, { legal: { mode: 'marked', stub: true } });
    c('app2-360', APP2, { view: A360, legal: { mode: 'marked', stub: true } });
    c('app2-nostub', APP2, { legal: { mode: null, stub: false } });
    c('app1', APP, { legal: { mode: null, stub: false } });
    c('app1-360', APP, { view: A360, legal: { mode: null, stub: false } });
  }
}

export function legalExpect(job) {
  return { page: job.s.legal.page, mode: job.s.legal.mode, marks: LEGAL_MARKS[job.s.legal.page], refund: APPLE_REFUND, offers: job.s.legal.page === 'privacy' ? OFFERS : null };
}

/** CHECK 35, in the page. Self-contained (passed to evaluate as source). Needs window.kfWording and window.kfPurchase. */
export function legalCheck(expect) {
  const f = [];
  const pieces = [...document.querySelectorAll('[data-kf-app-store-legal]')];
  const got = pieces.map((p) => p.getAttribute('data-kf-app-store-legal'));
  const m = { pieces: got };
  if (expect.offers) {
    const sent = document.documentElement.innerHTML;
    const foreign = (expect.mode === 'plain' ? expect.offers.onlyApp : expect.offers.onlyWeb).filter((w) => sent.includes(w));
    if (foreign.length) f.push(`check 35: the ${expect.mode === 'plain' ? "app's words were sent to the web" : "web's words were sent to a shell"}: ${JSON.stringify(foreign)}`);
  }
  if (expect.mode === null) {
    if (pieces.length) f.push(`check 35: ${pieces.length} App Store piece(s) where none may be (${JSON.stringify(got)})`);
    if (document.querySelector('[data-kf-iap]')) f.push('check 35: a data-kf-iap element on a legal page that may show no purchase surface');
    const words = window.kfWording((document.body && document.body.innerText) || '');
    m.words = words;
    if (words.length) f.push(`check 35: purchase words where build 8 and Android read the page: ${JSON.stringify(words)}`);
  } else {
    if (JSON.stringify(got) !== JSON.stringify(expect.marks)) f.push(`check 35: App Store pieces ${JSON.stringify(got)}, want ${JSON.stringify(expect.marks)}`);
    for (const p of pieces) {
      const name = p.getAttribute('data-kf-app-store-legal');
      const mark = p.closest('[data-kf-iap]');
      const at = mark ? mark.getAttribute('data-kf-iap') : null;
      if (expect.mode === 'marked' && (mark !== p || at !== name)) f.push(`check 35: the app's piece "${name}" is not itself marked data-kf-iap="${name}" (got ${at})`);
      if (expect.mode === 'plain' && mark) f.push(`check 35: the web's piece "${name}" sits inside data-kf-iap="${at}"`);
      const t = p.innerText || '';
      // The web's own privacy-offers may name the website; whatever the app draws may not.
      if (name === 'privacy-offers' && p.textContent !== (expect.mode === 'plain' ? expect.offers.web : expect.offers.app)) f.push(`check 35: privacy-offers is not the text approved for ${expect.mode === 'plain' ? 'the web' : 'the app'}`);
      if ((expect.mode === 'marked' || name !== 'privacy-offers') && /paddle|pricing|website|\bweb\b|browser|checkout|tryknowflow/i.test(t)) f.push(`check 35: the piece "${name}" names another way to pay (3.1.1)`);
      if (window.kfWording(t).includes('currency')) f.push(`check 35: a price figure in the piece "${name}"`);
      if (name === 'refund' && ![...p.querySelectorAll('a[href]')].some((a) => a.getAttribute('href') === expect.refund)) f.push(`check 35: the refund piece does not link ${expect.refund}`);
    }
    if (expect.mode === 'marked') {
      const r = window.kfPurchase(document, 2);
      m.outside = r.words;
      if (r.words.length) f.push(`check 35: build 9 shows purchase words outside data-kf-iap: ${JSON.stringify(r.words)}`);
    }
  }
  return { finding: f.length ? f.join('; ') : null, measured: m };
}

/** Check 35's forced cases, before the shot, on AFTER. Self-contained; needs window.legalCheck. */
export function legalPlant(expect) {
  const rows = [];
  const flagged = (e, by = '') => (window.legalCheck(e).finding || '').split('; ').some((x) => x && x.includes(by));
  const first = document.querySelector('[data-kf-app-store-legal]');
  if (expect.mode === 'marked' && first) {
    const was = first.getAttribute('data-kf-iap');
    first.removeAttribute('data-kf-iap');
    try { rows.push({ kind: 'unmarked', caught: flagged(expect) }); } finally { if (was !== null) first.setAttribute('data-kf-iap', was); }
  }
  if (expect.mode === null) {
    const p = document.createElement('p');
    p.setAttribute('data-kf-app-store-legal', expect.marks[0]);
    p.textContent = 'Refunds for App Store purchases are requested from Apple.';
    document.body.appendChild(p);
    try { rows.push({ kind: 'planted', caught: flagged(expect) }); } finally { p.remove(); }
    // The forced build 8 / Android case: one purchase word, unmarked, in the page's own text.
    const w = document.createElement('p');
    w.textContent = 'Your subscription renews each month.';
    (document.querySelector('main') || document.body).appendChild(w);
    try { rows.push({ kind: 'word', caught: flagged(expect) }); } finally { w.remove(); }
  }
  if (expect.mode === 'plain' && first) {
    first.setAttribute('data-kf-iap', 'legal');
    try { rows.push({ kind: 'web-marked', caught: flagged(expect) }); } finally { first.removeAttribute('data-kf-iap'); }
  }
  if (expect.mode === 'marked' && first) {
    const w = document.createElement('p');
    w.textContent = 'KnowFlow Pro renews each month.';
    (document.querySelector('main') || document.body).appendChild(w);
    try { rows.push({ kind: 'leak', caught: flagged(expect) }); } finally { w.remove(); }
  }
  const offers = expect.offers && document.querySelector('[data-kf-app-store-legal="privacy-offers"]');
  if (offers) {
    // React's own text node goes back as it was.
    const own = [...offers.childNodes];
    const say = (kind, t, by) => { offers.replaceChildren(t); try { rows.push({ kind, caught: flagged(expect, by) }); } finally { offers.replaceChildren(...own); } };
    const inApp = expect.mode === 'marked';
    if (inApp) say('web-text', expect.offers.web, 'names another way to pay'); else say('app-text', expect.offers.app, "app's words were sent to the web");
    say('one-byte', (inApp ? expect.offers.app : expect.offers.web).replace(/\.$/, ','), 'is not the text approved');
  }
  if (expect.offers && expect.mode !== 'plain') {
    const s = document.createElement('script');
    s.type = 'text/plain';
    s.textContent = expect.offers.web;
    document.body.appendChild(s);
    try { rows.push({ kind: 'web-sent', caught: flagged(expect, "web's words were sent to a shell") }); } finally { s.remove(); }
  }
  return rows;
}
