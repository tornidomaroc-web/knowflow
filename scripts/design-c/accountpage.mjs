/**
 * CHECKS 62 AND 63: THE ACCOUNT PAGE (Settings), in every plan state.
 *
 * WHAT IS DRIVEN: preview/settings (the real SettingsPanel, PlanCard and
 * accountPlan), ar and en, at 360, 390, 390 dark and (the web) 1280:
 *   the web      Free, Pro from Paddle, Paddle set to end, Pro from the App
 *                Store, both at once, Paddle that did not answer, one of two
 *                Paddle subscriptions set to end
 *   shell 2      the same seven
 *   build 8      Free and Pro
 *   Android      shell 2 with no StoreKit plugin (`?iap=live`), Free
 *   and the way back from a cancellation: its second step (`confirm`), and the
 *   states that must not offer it; both of its steps in all three shells too
 *
 * CHECK 62, on AFTER:
 *   (a) nothing wider than the screen, no text cut or outside its own cell or
 *       card, no figure or button label on two lines;
 *   (b) the plan card is the first card on the page, directly under the
 *       student's email; no card where there is none to show;
 *   (c) the card says what the state is: the figures of the code that enforces
 *       them (src/lib/limits.ts, src/lib/daily-caps.ts), the date line of that
 *       state and no other, the two-subscriptions line for `both` alone, the
 *       price and /pricing on the web alone, /dashboard/pro in shell 2 alone;
 *       and the subscription card its own line for `unknown` and `two` and for
 *       no other, with the cancel button in every Paddle state but "ends";
 *       the way back ([data-kf-resume]) in `cancelling` and `confirm` on the
 *       web, and NOWHERE in an app: a count, because the wording rule of (d)
 *       cannot see it (the card around it may say "subscription");
 *   (d) the app: no purchase word outside data-kf-iap, no purchase address and
 *       no price anywhere (kfPurchase, the rule the app's own probe runs).
 *       Build 8's Pro status is management wording, allowed by the owner
 *       (Step Wording-1): there, no mark, no offer, no price, no address.
 *
 * CHECK 63, THE iPHONE'S PLAN CARD MOVES NOTHING: `?iap=live` at shell 2 with
 * the KnowFlowStore stub (terms.mjs), every frame from the first in which the
 * card is parsed: no block of the page moves by more than half a pixel and the
 * card is drawn in all of them. Without the stub it is drawn in none.
 *
 * FORCED on AFTER, each on every case it fits, each of which must be flagged:
 *   wide, cut, moved, figure, date, note, resume, word, price   check 62
 *   late   check 63: the card held back until React has hydrated, which is how
 *          it arrived before this change
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { KF_WORDING_SRC, KF_PURCHASE_SRC } from '../lib/app-wording.mjs';
import { termsStubSrc } from './terms.mjs';

export const AP_KINDS = ['wide', 'cut', 'moved', 'figure', 'date', 'note', 'resume', 'word', 'price', 'late'];
const POOL = Number(process.env.KF_ACCOUNTPAGE_POOL || 4);
const ANDROID2 = 'Mozilla/5.0 (Linux; Android 15; Pixel 7 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 KnowFlowApp/2';
const V = {
  360: { key: '360', width: 360, height: 780, theme: 'light' },
  390: { key: '390', width: 390, height: 844, theme: 'light' },
  dark: { key: '390-dark', width: 390, height: 844, theme: 'dark' },
  desk: { key: '1280', width: 1280, height: 900, theme: 'light', desk: true },
};
/** What each state must show. `date`: the line's kind; `cancel`, `note`: the Paddle card and its extra line; the web's Free is the only one with a price. */
const STATES = {
  free: { q: '', card: 'offer', date: null, two: false },
  pro: { q: '&plan=pro', card: 'pro', date: 'renews', two: false, cancel: 'open' },
  cancelling: { q: '&plan=cancelling', card: 'pro', date: 'ends', two: false, cancel: 'scheduled', resume: 'offer' },
  confirm: { q: '&plan=confirm', card: 'pro', date: 'ends', two: false, cancel: 'scheduled', resume: 'confirm' },
  apple: { q: '&plan=apple', card: 'pro', date: null, two: false },
  both: { q: '&plan=both', card: 'pro', date: null, two: true, cancel: 'open' },
  unknown: { q: '&plan=unknown', card: 'pro', date: 'until', two: false, cancel: 'open', note: 'unknown' },
  two: { q: '&plan=two', card: 'pro', date: 'renews', two: false, cancel: 'open', note: 'one-ending' },
};
/** Set to end, and the way back is not offered: drawn on the web alone, at one width. */
const NO_WAY_BACK = Object.fromEntries(['too-late', 'past-due', 'both-ending', 'apple-unread'].map((k) => [k, { q: `&plan=${k}`, card: 'pro', date: k === 'both-ending' ? null : 'ends', two: false, cancel: 'scheduled' }]));

function cases(ua) {
  const out = [];
  const put = (surface, state, view, opts) => out.push({ surface, state, view, ...STATES[state], ...NO_WAY_BACK[state], ...opts });
  for (const state of Object.keys(STATES)) {
    for (const view of [V[360], V[390], V.dark, V.desk]) put('web', state, view, { ua: view.desk ? ua.DESK : ua.SAFARI, platform: 'web', shell: 0 });
    for (const view of [V[360], V[390], V.dark]) put('app2', state, view, { ua: ua.APP2, platform: 'native', shell: 2 });
  }
  for (const state of ['free', 'pro']) for (const view of [V[360], V[390], V.dark]) put('app1', state, view, { ua: ua.APP, platform: 'native', shell: 1, ...(state === 'free' ? { card: null } : {}) });
  for (const state of Object.keys(NO_WAY_BACK)) put('web', state, V[390], { ua: ua.SAFARI, platform: 'web', shell: 0 });
  for (const state of ['cancelling', 'confirm']) {
    put('app1', state, V[390], { ua: ua.APP, platform: 'native', shell: 1 });
    put('android', state, V[390], { ua: ANDROID2, platform: 'native', shell: 2 });
  }
  for (const view of [V[360], V.dark]) put('android', 'free', view, { ua: ANDROID2, platform: 'native', shell: 2, live: true, card: null });
  for (const view of [V[360], V[390]]) put('shift', 'free', view, { ua: ua.APP2, platform: 'native', shell: 2, live: true, stub: true });
  return ['ar', 'en'].flatMap((locale) => out.map((c) => ({ ...c, locale, name: `${locale}-account-${c.surface}-${c.state}-${c.view.key}` })));
}

/** One reading, IN THE PAGE. Self-contained but for kfPurchase, evaluated beside it. */
function read(shell) {
  const seen = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const name = (e) => `<${e.tagName.toLowerCase()}> "${(e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
  const email = document.querySelector('[data-kf-account-email]');
  if (!email) return { error: 'no email on the page' };
  const panel = email.closest('header').parentElement;
  const W = document.documentElement.clientWidth;
  const layout = [];
  if (document.documentElement.scrollWidth > W) layout.push(`the page is ${document.documentElement.scrollWidth} px wide on a ${W} px screen`);
  const walk = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement;
    if (!n.data.trim() || !seen(e) || e.closest('.sr-only')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0);
    if (!rects.length) continue;
    const box = { left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) };
    if (box.left < -0.5 || box.right > W + 0.5) layout.push(`text off the screen: ${name(e)}`);
    const cell = e.closest('td, th, li, a, button, .kf-card, .kf-ask');
    if (cell) {
      const b = cell.getBoundingClientRect();
      if (box.left < b.left - 0.5 || box.right > b.right + 0.5 || box.top < b.top - 1.5 || box.bottom > b.bottom + 1.5) layout.push(`text outside its own box: ${name(e)}`);
    }
    for (let p = e; p && p !== panel.parentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/hidden|clip/.test(cs.overflowX + cs.overflowY) && (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1)) { layout.push(`text cut by ${name(p)}`); break; }
    }
  }
  // Bands of text one under another: two sizes on one baseline (the price and its period) are one line.
  const lines = (e) => { const r = document.createRange(); r.selectNodeContents(e); let n = 0; let end = -Infinity; for (const x of [...r.getClientRects()].filter((y) => y.width > 0).sort((a, b) => a.top - b.top)) { if (x.top >= end - 2) n += 1; end = Math.max(end, x.bottom); } return n; };
  for (const e of panel.querySelectorAll('[data-kf-plan-now], [data-kf-plan-pro], [data-kf-plan-price], [data-kf-plan-action], [data-kf-resume] button')) if (seen(e) && lines(e) > 1) layout.push(`on ${lines(e)} lines: ${name(e)}`);
  const plans = [...panel.querySelectorAll('[data-kf-plan-card]')].filter(seen);
  const plan = plans[0] || null;
  const digits = (sel) => Object.fromEntries((plan ? [...plan.querySelectorAll(`[${sel}]`)] : []).map((e) => [e.getAttribute(sel), Number((/\d+/.exec(e.textContent) || [])[0])]));
  const above = plan ? [...panel.querySelectorAll('.kf-card')].filter((c) => seen(c) && c.getBoundingClientRect().top < plan.getBoundingClientRect().top).length : 0;
  const act = plan && plan.querySelector('[data-kf-plan-action]');
  const dates = plan ? [...plan.querySelectorAll('[data-kf-plan-date]')].map((e) => e.getAttribute('data-kf-plan-date')) : [];
  // eslint-disable-next-line no-undef
  const buy = kfPurchase(document, shell);
  return {
    layout: [...new Set(layout)].slice(0, 6),
    cards: plans.map((p) => p.getAttribute('data-kf-plan-card')),
    gap: plan ? Math.round(plan.getBoundingClientRect().top - email.getBoundingClientRect().bottom) : null,
    above,
    now: digits('data-kf-plan-now'), pro: digits('data-kf-plan-pro'),
    dates, year: plan ? /20\d\d/.test(plan.textContent) : false,
    cancel: [...panel.querySelectorAll('[data-kf-cancel-card]')].filter(seen).map((e) => e.getAttribute('data-kf-cancel-card')),
    exits: [...panel.querySelectorAll('[data-kf-cancel-card] button')].filter(seen).length,
    resume: [...document.querySelectorAll('[data-kf-resume]')].map((e) => e.getAttribute('data-kf-resume')),
    small: [...panel.querySelectorAll('[data-kf-resume] button')].filter((e) => seen(e) && e.getBoundingClientRect().height < 44).length,
    notes: [...panel.querySelectorAll('[data-kf-sub-note]')].filter(seen).map((e) => e.getAttribute('data-kf-sub-note')),
    two: plan ? plan.querySelectorAll('[data-kf-plan-two]').length : 0,
    freePill: [...panel.querySelectorAll('[data-kf-plan-free]')].filter(seen).length,
    prices: plan ? plan.querySelectorAll('[data-kf-plan-price]').length : 0,
    href: act ? new URL(act.href).pathname : null, actionHeight: act ? act.getBoundingClientRect().height : 0,
    money: /[$€£]\s?\d|\d\s?[$€£]/.test(panel.innerText),
    buy,
  };
}

/** The verdict on one reading. */
export function judge(r, c, figures) {
  if (r.error) return [r.error];
  const f = r.layout.map((x) => `layout: ${x}`);
  const web = c.surface === 'web';
  const plain = c.surface === 'app1';
  const want = c.card ? [c.card] : [];
  if (r.cards.join() !== want.join()) return [...f, `place: the plan cards drawn are [${r.cards}], want [${want}]`];
  if (c.card && (r.above > 0 || r.gap < 0 || r.gap > 48)) f.push(`place: the plan card is not the first card under the email (${r.above} card(s) above it, ${r.gap} px below the email)`);
  const rows = ['subjects', 'materials', 'questions', 'uploads', 'summaries', 'quizzes'];
  const figure = (got, tier, shown) => {
    const wanted = shown ? rows.map((k) => `${k} ${figures[tier][k]}`).join(', ') : '';
    const have = Object.entries(got).map(([k, n]) => `${k} ${n}`).join(', ');
    if (have !== wanted) f.push(`figures: ${tier} says "${have}", the code says "${wanted}"`);
  };
  if (c.card) { figure(r.now, 'free', c.card === 'offer'); figure(r.pro, 'pro', !plain); }
  if (r.dates.join() !== (c.date ?? '') || r.year !== !!c.date) f.push(`date: the card shows [${r.dates}]${r.year ? ' and a year' : ''}, want [${c.date ?? ''}]`);
  if (r.two !== (c.two && !plain ? 1 : 0)) f.push(`date: ${r.two} two-subscriptions line(s), want ${c.two ? 1 : 0}`);
  const back = web ? c.resume ?? '' : '';
  if (r.resume.join() !== back) f.push(`resume: the way back is [${r.resume}], want [${back}]${web ? '' : ': it must never be in the app'}`);
  if (r.small) f.push(`layout: ${r.small} button(s) of the way back under 44 px`);
  const exits = c.cancel === 'open' ? 1 : { offer: 1, confirm: 2 }[back] ?? 0;
  if (r.cancel.join() !== (c.cancel ?? '') || r.exits !== exits) f.push(`note: the subscription card is [${r.cancel}] with ${r.exits} button(s), want [${c.cancel ?? ''}]`);
  if (r.notes.join() !== (c.note ?? '')) f.push(`note: the subscription card adds [${r.notes}], want [${c.note ?? ''}]`);
  const free = c.state === 'free';
  if (r.freePill !== (web && free ? 1 : 0)) f.push(`words: ${r.freePill} "Free" label(s), want ${web && free ? 1 : 0}`);
  if (r.prices !== (web && free ? 1 : 0)) f.push(`words: ${r.prices} price(s) in the card, want ${web && free ? 1 : 0}`);
  const href = c.card !== 'offer' ? null : web ? `/${c.locale}/pricing` : `/${c.locale}/dashboard/pro`;
  if (r.href !== href) f.push(`words: the card's button leads to ${r.href}, want ${href}`);
  if (href && r.actionHeight < 44) f.push(`layout: the card's button is ${r.actionHeight} px tall`);
  if (!web) {
    if (r.money) f.push('words: a price in the app');
    if (r.buy.hrefs.length) f.push(`words: a purchase address in the app: ${r.buy.hrefs}`);
    if (r.buy.outside) f.push('words: a data-kf-iap mark outside shell 2');
    if (r.buy.words.length && !(plain && c.card)) f.push(`words: outside data-kf-iap: ${r.buy.words}`);
  }
  return f;
}

/** IN THE PAGE, from document start: every frame, where each block of the page is and whether the card is drawn. */
function recorder() {
  const s = (window.__kf63 = { frames: 0, judged: 0, max: 0, moves: [], min: null, high: 0, on: true });
  let last = null;
  const font = () => { let n = 0; document.fonts.forEach((x) => { if (x.status === 'loaded') n += 1; }); return `${document.fonts.status}:${n}`; };
  const tick = () => {
    if (!s.on) return;
    const panel = document.querySelector('[data-kf-account-email]')?.closest('header')?.parentElement;
    // From the first frame in which the parser is past the plan's place: the preferences' own control is there.
    if (panel && panel.querySelector('[role="radiogroup"]')) {
      s.frames += 1;
      const card = panel.querySelector('[data-kf-plan-card]');
      const high = card ? card.offsetHeight : 0;
      s.min = s.min === null ? high : Math.min(s.min, high);
      s.high = Math.max(s.high, high);
      const now = { font: font(), tops: new Map([...panel.children].filter((e) => e.offsetHeight > 0).map((e) => [e, e.offsetTop])) };
      if (last && last.font === now.font) {
        s.judged += 1;
        for (const [e, top] of now.tops) if (last.tops.has(e)) {
          const d = Math.abs(top - last.tops.get(e));
          if (d > s.max) s.max = d;
          if (d > 0.5 && s.moves.length < 4) s.moves.push(`<${e.tagName.toLowerCase()}> by ${d} px at frame ${s.frames}`);
        }
      }
      last = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
/** IN THE PAGE, from document start: the card held back until React has hydrated the page (the old timing). */
function holdBack() {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync('[data-kf-plan-offer]{display:none!important}');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const wait = () => {
    const e = document.querySelector('[data-kf-account-email]');
    if (!e || !Object.keys(e).some((k) => k.startsWith('__reactFiber$'))) return requestAnimationFrame(wait);
    setTimeout(() => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== sheet); }, 0);
  };
  requestAnimationFrame(wait);
}
const stopRecorder = (tab) => tab.evaluate(async () => { for (let i = 0; i < 3; i += 1) await new Promise((r) => requestAnimationFrame(r)); const s = window.__kf63; s.on = false; return { ...s }; });
export function shiftVerdict(s, drawn) {
  const f = [];
  if (!s || s.judged < 2) return [`shift: ${s ? s.judged : 0} pair(s) of frames judged, want at least 2`];
  if (s.max > 0.5) f.push(`shift: the page moved after its first frame, by up to ${s.max} px: ${s.moves.join('; ')}`);
  if (drawn && !(s.min > 0)) f.push('shift: the plan card was not drawn in some frame where the store plugin answers');
  if (!drawn && s.high > 0) f.push(`shift: the plan card was drawn (${s.high} px) where no store plugin answers`);
  return f;
}

const settle = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
async function open(browser, base, c, font, late) {
  const ctx = await browser.createBrowserContext();
  const tab = await ctx.newPage();
  const v = c.view;
  await tab.setUserAgent(c.ua);
  await tab.setViewport({ width: v.width, height: v.height, deviceScaleFactor: v.desk ? 1 : 2, isMobile: !v.desk, hasTouch: !v.desk });
  await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (c.stub) await tab.evaluateOnNewDocument(termsStubSrc());
  if (late) await tab.evaluateOnNewDocument(holdBack);
  if (c.live) await tab.evaluateOnNewDocument(recorder);
  await tab.setRequestInterception(true);
  tab.on('request', (r) => {
    if (!r.url().startsWith(font.FONT_HOST)) return r.continue();
    const body = font.fontFiles.get(r.url().slice(font.FONT_HOST.length));
    return body ? r.respond({ status: 200, contentType: 'font/woff2', body, headers: { 'access-control-allow-origin': '*' } }) : r.respond({ status: 404, body: '' });
  });
  const res = await tab.goto(`${base}/${c.locale}/preview/settings?platform=${c.platform}&theme=${v.theme}${c.q}${c.live ? '&iap=live' : ''}`, { waitUntil: 'networkidle0', timeout: 90000 });
  if (!res || res.status() !== 200) throw new Error(`the page answered ${res ? res.status() : 'nothing'}`);
  const shift = c.live ? await stopRecorder(tab) : null;
  await tab.addStyleTag({ content: font.PIN });
  await tab.evaluate(async (family, weights) => { await Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, 'اب ab'))); await document.fonts.ready; }, font.FAMILY, font.WEIGHTS);
  await settle(tab);
  return { ctx, tab, shift };
}

/** The faults, IN THE PAGE; each case is put back by the undo it leaves. */
const PLANT = {
  wide: { fits: (c) => c.card, re: /^layout/, on: () => { const e = document.querySelector('[data-kf-plan-card] h2, [data-kf-plan-card] p'); const was = e.style.cssText; e.style.cssText += ';min-width:1400px;white-space:nowrap'; window.__kfUndo = () => { e.style.cssText = was; }; } },
  cut: { fits: (c) => c.card, re: /^layout: text cut/, on: () => { const e = document.querySelector('[data-kf-plan-card] h2, [data-kf-plan-card] p'); const was = e.style.cssText; e.style.cssText += ';height:8px;overflow:hidden'; window.__kfUndo = () => { e.style.cssText = was; }; } },
  moved: { fits: (c) => c.card, re: /^place/, on: () => { const e = document.querySelector('[data-kf-plan-card]'); const next = e.nextSibling; const parent = e.parentNode; const cards = [...document.querySelectorAll('main .kf-card')]; cards[cards.length - 1].after(e); window.__kfUndo = () => parent.insertBefore(e, next); } },
  figure: { fits: (c) => c.card && c.surface !== 'app1', re: /^figures/, on: () => { const e = document.querySelector('[data-kf-plan-pro="questions"]'); const was = e.textContent; e.textContent = was.replace(/\d+/, '40'); window.__kfUndo = () => { e.textContent = was; }; } },
  // The date Paddle's line printed for a student whose Pro is Apple's, or both's.
  date: { fits: (c) => c.card === 'pro' && !c.date, re: /^date/, on: () => { const p = document.createElement('p'); p.setAttribute('data-kf-plan-date', 'renews'); p.textContent = 'Renews 1 Jan 2027'; document.querySelector('[data-kf-plan-card] p').after(p); window.__kfUndo = () => p.remove(); } },
  // The line that says what is not known, or which one ends, gone; and on every other Paddle card, one it must not have.
  note: { fits: (c) => c.cancel, re: /^note: the subscription card adds/, on: () => { const e = document.querySelector('[data-kf-sub-note]'); if (e) { const next = e.nextSibling; const parent = e.parentNode; e.remove(); window.__kfUndo = () => parent.insertBefore(e, next); } else { const p = document.createElement('p'); p.setAttribute('data-kf-sub-note', 'unknown'); p.textContent = 'x'; document.querySelector('[data-kf-cancel-card]').append(p); window.__kfUndo = () => p.remove(); } } },
  // Leaked into an app, or into a state that must not have it; and on the web where it belongs, gone.
  resume: { fits: (c) => c.cancel, re: /^resume/, on: () => { const e = document.querySelector('[data-kf-resume]'); if (e) { const next = e.nextSibling; const parent = e.parentNode; e.remove(); window.__kfUndo = () => parent.insertBefore(e, next); } else { const p = document.createElement('div'); p.setAttribute('data-kf-resume', 'offer'); document.querySelector('[data-kf-cancel-card]').append(p); window.__kfUndo = () => p.remove(); } } },
  word: { fits: (c) => c.surface !== 'web' && !(c.surface === 'app1' && c.card), re: /^words/, on: () => { const p = document.createElement('p'); p.textContent = 'Upgrade to Pro'; document.querySelector('main header').append(p); window.__kfUndo = () => p.remove(); } },
  price: { fits: (c) => c.surface !== 'web' && c.card, re: /^words/, on: () => { const p = document.createElement('p'); p.textContent = '$9.99'; document.querySelector('[data-kf-plan-card]').append(p); window.__kfUndo = () => p.remove(); } },
};

async function one(browser, sides, c, font, out, figures) {
  const row = { name: c.name, side: 'after', findings: [], forced: [], shift: null };
  const opened = [];
  try {
    const { ctx, tab, shift } = await open(browser, sides.after, c, font);
    opened.push(ctx);
    row.shift = shift;
    await tab.screenshot({ path: join(out, 'account-page', `${c.name}.png`), type: 'png', fullPage: true });
    const look = async () => judge(await tab.evaluate(`(function(){${KF_WORDING_SRC};${KF_PURCHASE_SRC};return (${read})(${c.shell});})()`), c, figures);
    row.findings.push(...(await look()));
    if (c.live) row.findings.push(...shiftVerdict(shift, !!c.stub));
    for (const [kind, p] of Object.entries(PLANT)) {
      if (!p.fits(c)) continue;
      await tab.evaluate(p.on);
      const said = (await look()).filter((x) => p.re.test(x));
      await tab.evaluate(() => window.__kfUndo());
      row.forced.push({ kind, caught: said.length > 0, said: said.join('; ').slice(0, 200) });
    }
    if (row.forced.length && (await look()).length !== row.findings.filter((x) => !x.startsWith('shift')).length) row.findings.push('a planted fault was not put back');
    if (c.stub) {
      const late = await open(browser, sides.after, c, font, true);
      opened.push(late.ctx);
      const said = shiftVerdict(late.shift, true);
      row.forced.push({ kind: 'late', caught: said.some((x) => /moved|not drawn/.test(x)), said: said.join('; ').slice(0, 200) });
    }
  } catch (e) {
    row.findings.push(`the case stopped: ${String(e && e.message ? e.message : e).slice(0, 300)}`);
  } finally {
    for (const x of opened) await x.close().catch(() => {});
  }
  return row;
}

/** Runs every case on AFTER. Returns { failures, rows, forced }; one line a case. */
export async function accountPageRun({ browser, sides, out, font, ua, figures }) {
  const list = cases(ua);
  mkdirSync(join(out, 'account-page'), { recursive: true });
  const forced = Object.fromEntries(AP_KINDS.map((k) => [k, { ran: 0, caught: 0 }]));
  const rows = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: POOL }, async () => { while (next < list.length) { const i = next++; rows[i] = await one(browser, sides, list[i], font, out, figures); } }));
  let failures = 0;
  for (const r of rows) {
    for (const x of r.forced) { forced[x.kind].ran++; if (x.caught) forced[x.kind].caught++; else console.log(`     check 62/63 ${r.name}: "${x.kind}" was not flagged`); }
    const moved = r.shift ? ` [${r.shift.frames} frames, moved ${r.shift.max} px, card ${r.shift.min} to ${r.shift.high} px]` : '';
    if (r.findings.length) { failures += r.findings.length; console.log(`FAIL check 62/63 after  ${r.name}: ${r.findings.join('; ')}${moved}`); }
    else console.log(`ok   check 62/63 after  ${r.name}${moved}`);
  }
  return { failures, rows, forced };
}
