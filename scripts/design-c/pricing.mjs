/**
 * /pricing IN DESIGN "C" (big item 8), web only.
 *
 * WHAT IS DRAWN, ar and en, light and dark:
 *   - /pricing on the web at 390 x 844, 360 x 800 and 1280 x 800 (the two
 *     cards stacked on a phone, side by side on a desk);
 *   - /preview/pricing?checkout=misconfigured at the same three sizes: the Pro
 *     button's error state with the approved sentence and a reference (a 404
 *     on production; main has no such route, so BEFORE reports HTTP 404);
 *   - the app's request for /pricing (build 8's marker): the middleware sends
 *     it to the dashboard and on to the sign-in page, so it must land on
 *     /login and, as every app render, carry no plan, price or free word.
 * Every one is new (main's /pricing is the old page): none is held to main's
 * picture (check 22). Paddle's script (cdn.paddle.com) is refused in the
 * page on both sides, so no render depends on a third party.
 *
 * CHECK 40 (pricingCheck, every web pricing render, AFTER):
 *   - exactly two plan cards, Free then Pro, with the same rows in the same
 *     order, and the figures the code grants (read from src/lib/limits.ts and
 *     src/lib/rate-limit.ts here, in Node, not from the page);
 *   - ONE STRUCTURE: the name, the price and every row at the same offset
 *     from its card's top, and the button at the same distance from its
 *     card's foot, within 1 px; side by side, the cards' tops and heights
 *     equal too, so names, prices, rows and buttons each share one y;
 *   - the name, the price line, every row's label and figure and every
 *     button's label on one line;
 *   - no phrase of KEEP_TOGETHER_PRICING (src/lib/keep-together.ts) split
 *     across two lines in the note (design-c 48838521765: the Arabic note
 *     broke "الحد / الأقصى" at 1280);
 *   - no em or en dash and no vague word ("generous", "many more", "high
 *     daily", and the Arabic of the old lines) in the page's text;
 *   - on the error preview: the sentence is the dictionary's
 *     pricing.checkout.misconfigured exactly, the reference follows it, and
 *     the message sits above the button (the button stays at the foot).
 * pricingPlant() then forces, on every AFTER web pricing render, before the
 * shot (at the screen's own size; each case put back): the Free card's name
 * made to wrap; one of Pro's rows taken out; the Free button lifted 12 px;
 * a figure that is not the code's; the note narrowed to 3em, so each phrase
 * it holds would split (its no-break spaces made plain); on the error
 * preview, the message moved below the button. Check 40 must flag every one that applies, or the run
 * fails.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { A360 } from './android360.mjs';

export const PRICING_KINDS = ['name-wrap', 'row-dropped', 'button-lifted', 'figure-wrong', 'phrase-split', 'error-below'];

/** The figures the code grants, read from the files that enforce them. */
export function pricingData(root) {
  const limits = readFileSync(join(root, 'src/lib/limits.ts'), 'utf8');
  const rate = readFileSync(join(root, 'src/lib/rate-limit.ts'), 'utf8');
  const block = (name) => {
    const m = new RegExp(`export const ${name} = \\{([\\s\\S]*?)\\}`).exec(limits);
    if (!m) throw new Error(`check 40: no ${name} in src/lib/limits.ts`);
    const n = (k) => Number(new RegExp(`${k}:\\s*(\\d+)`).exec(m[1])?.[1]);
    return { subjects: n('knowledge_bases'), materials: n('documents') };
  };
  const caps = (tier) => {
    const m = new RegExp(`${tier}:\\s*\\{\\s*query:\\s*(\\d+),\\s*upload:\\s*(\\d+),\\s*summary:\\s*(\\d+),\\s*quiz:\\s*(\\d+)\\s*\\}`).exec(rate);
    if (!m) throw new Error(`check 40: no DAILY_CAPS.${tier} in src/lib/rate-limit.ts`);
    return { questions: +m[1], uploads: +m[2], summaries: +m[3], quizzes: +m[4] };
  };
  const figures = { free: { ...block('FREE_LIMITS'), ...caps('free') }, pro: { ...block('PRO_LIMITS'), ...caps('pro') } };
  for (const tier of ['free', 'pro']) for (const [k, v] of Object.entries(figures[tier])) if (!Number.isInteger(v)) throw new Error(`check 40: ${tier}.${k} not read`);
  // The approved checkout sentence, read from the dictionaries (one line each, a plain string literal).
  const misconfigured = {};
  for (const loc of ['en', 'ar']) {
    const src = readFileSync(join(root, `src/lib/i18n/locales/${loc}.ts`), 'utf8');
    const m = /checkout:\s*\{[\s\S]*?misconfigured:\s*"([^"]+)"/.exec(src);
    if (!m) throw new Error(`check 40: no pricing.checkout.misconfigured in ${loc}.ts`);
    misconfigured[loc] = m[1];
  }
  // The phrases the note keeps on one line, read from the source the page calls.
  const keep = readFileSync(join(root, 'src/lib/keep-together.ts'), 'utf8');
  const kb = /KEEP_TOGETHER_PRICING = \[([^\]]*)\]/.exec(keep)?.[1] || '';
  const phrases = [...kb.matchAll(/'([^']+)'/g)].map((x) => x[1]);
  if (!phrases.length) throw new Error('check 40: no KEEP_TOGETHER_PRICING list in src/lib/keep-together.ts');
  return { figures, misconfigured, phrases, rows: ['subjects', 'materials', 'questions', 'uploads', 'summaries', 'quizzes'] };
}

export function pricingScreens(add, { APP, SAFARI, DESK, DESKTOP }) {
  const web = (key, path, q, opts) => add(key, path, q, SAFARI, { pricing: { error: null }, same: false, ...opts });
  web('pricing-web', 'pricing', {});
  web('pricing-web-360', 'pricing', {}, { view: A360 });
  add('pricing-desk', 'pricing', {}, DESK, { view: DESKTOP, targets: false, pricing: { error: null }, same: false });
  const err = { checkout: 'misconfigured' };
  web('pricing-error', 'preview/pricing', err, { pricing: { error: 'checkout_misconfigured' } });
  web('pricing-error-360', 'preview/pricing', err, { view: A360, pricing: { error: 'checkout_misconfigured' } });
  add('pricing-error-desk', 'preview/pricing', err, DESK, { view: DESKTOP, targets: false, pricing: { error: 'checkout_misconfigured' }, same: false });
  // The app's request: redirected to the dashboard, then to sign-in. No check 40 (no pricing page is drawn).
  add('pricing-app', 'pricing', {}, APP, { lands: 'login', same: false, pricingApp: true });
}

/** Paddle's script refused in the page, both sides: no render depends on a third party. */
export function pricingBlock(job, r) {
  if (!(job.s.pricing || job.s.pricingApp)) return false;
  if (!/^https:\/\/([a-z0-9-]+\.)*paddle\.com\//i.test(r.url())) return false;
  r.abort().catch(() => {});
  return true;
}

export function pricingExpect(job, data) {
  return { error: job.s.pricing.error, figures: data.figures, rows: data.rows, phrases: data.phrases, misconfigured: data.misconfigured[job.locale] };
}

/** CHECK 40, in the page. Self-contained (passed to evaluate as source). */
export function pricingCheck(expect) {
  const f = [];
  const m = {};
  const box = (el) => (el ? el.getBoundingClientRect() : null);
  // The number of lines an element's text occupies: its text boxes grouped by
  // vertical overlap (a box shares a line when it overlaps that line by half
  // of the smaller height), so a big price and its small period on one
  // baseline are one line.
  const lines = (el) => {
    if (!el) return 0;
    const out = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent.trim()) continue;
      const r = document.createRange();
      r.selectNodeContents(n);
      for (const b of r.getClientRects()) {
        if (b.width < 1 || b.height < 1) continue;
        const hit = out.find((l) => Math.min(l.bottom, b.bottom) - Math.max(l.top, b.top) >= Math.min(l.bottom - l.top, b.height) / 2);
        if (hit) { hit.top = Math.min(hit.top, b.top); hit.bottom = Math.max(hit.bottom, b.bottom); } else out.push({ top: b.top, bottom: b.bottom });
      }
    }
    return out.length;
  };
  const cards = [...document.querySelectorAll('[data-kf-plan]')];
  m.cards = cards.map((c) => c.getAttribute('data-kf-plan'));
  if (m.cards.join(',') !== 'free,pro') f.push(`check 40: the plan cards are [${m.cards.join(', ')}], want [free, pro]`);
  const read = (c) => {
    const card = box(c);
    const name = c.querySelector('[data-kf-plan-name]');
    const price = c.querySelector('[data-kf-plan-price]');
    const button = c.querySelector('[data-kf-plan-button]');
    const rows = [...c.querySelectorAll('[data-kf-plan-row]')].filter((li) => li.getClientRects().length);
    return {
      tier: c.getAttribute('data-kf-plan'),
      top: card.top, height: card.height, bottom: card.bottom,
      name: name ? box(name).top - card.top : null, nameLines: lines(name),
      price: price ? box(price).top - card.top : null, priceLines: lines(price),
      rows: rows.map((li) => ({
        key: li.getAttribute('data-kf-plan-row'),
        at: Math.round((box(li).top - card.top) * 10) / 10,
        h: Math.round(box(li).height * 10) / 10,
        label: lines(li.firstElementChild),
        figure: Number(li.lastElementChild?.getAttribute('data-kf-plan-figure')),
        figureText: (li.lastElementChild?.textContent || '').trim(),
        figureLines: lines(li.lastElementChild),
      })),
      button: button ? card.bottom - box(button).bottom : null, buttonLines: lines(button),
    };
  };
  const P = cards.map(read);
  m.plans = P;
  for (const p of P) {
    if (p.nameLines !== 1) f.push(`check 40: the ${p.tier} card's name is on ${p.nameLines} lines`);
    if (p.priceLines !== 1) f.push(`check 40: the ${p.tier} card's price is on ${p.priceLines} lines`);
    if (p.buttonLines !== 1) f.push(`check 40: the ${p.tier} card's button label is on ${p.buttonLines} lines`);
    const keys = p.rows.map((r) => r.key).join(',');
    if (keys !== expect.rows.join(',')) f.push(`check 40: the ${p.tier} card's rows are [${keys}], want [${expect.rows.join(', ')}]`);
    for (const r of p.rows) {
      if (r.label !== 1 || r.figureLines !== 1) f.push(`check 40: the ${p.tier} row "${r.key}" wraps (label ${r.label} line(s), figure ${r.figureLines})`);
      const want = expect.figures[p.tier]?.[r.key];
      if (r.figure !== want || !r.figureText.includes(String(want))) f.push(`check 40: the ${p.tier} row "${r.key}" shows ${r.figureText} (${r.figure}); the code grants ${want}`);
    }
  }
  if (P.length === 2) {
    const [a, b] = P;
    const near = (x, y) => x !== null && y !== null && Math.abs(x - y) <= 1;
    if (!near(a.name, b.name)) f.push(`check 40: the names sit ${a.name} and ${b.name} px below their cards' tops`);
    if (!near(a.price, b.price)) f.push(`check 40: the prices sit ${a.price} and ${b.price} px below their cards' tops`);
    const n = Math.min(a.rows.length, b.rows.length);
    for (let i = 0; i < n; i++) if (!near(a.rows[i].at, b.rows[i].at)) { f.push(`check 40: row ${i + 1} sits ${a.rows[i].at} and ${b.rows[i].at} px below the cards' tops`); break; }
    if (!near(a.button, b.button)) f.push(`check 40: the buttons end ${a.button} and ${b.button} px above their cards' feet`);
    m.sideBySide = Math.abs(a.top - b.top) <= 1;
    if (m.sideBySide && !near(a.height, b.height)) f.push(`check 40: side by side, the cards are ${Math.round(a.height)} and ${Math.round(b.height)} px tall`);
  }
  const root = document.querySelector('[data-kf-pricing]');
  const text = root ? root.innerText || '' : '';
  if (!root) f.push('check 40: no [data-kf-pricing] page');
  if (/[\u2014\u2013]/.test(text)) f.push('check 40: an em or en dash in the page');
  const vague = /generous|many more|high daily|unlimited|سخية|أكثر بكثير|عالية/i.exec(text);
  if (vague) f.push(`check 40: a vague word in the page: "${vague[0]}"`);
  // The note's phrases: each one present must sit on one line. Its characters
  // are found across the note's text nodes (no-break spaces read as spaces)
  // and their boxes grouped into lines as above.
  const note = document.querySelector('[data-kf-pricing-note]');
  if (!note) f.push('check 40: no [data-kf-pricing-note]');
  else {
    const nodes = [];
    let flat = '';
    const walk = document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { nodes.push({ n, at: flat.length }); flat += n.textContent; }
    flat = flat.replace(/\u00a0/g, ' ');
    m.phrases = [];
    for (const ph of expect.phrases || []) {
      const at = flat.indexOf(ph);
      if (at < 0) continue;
      const out = [];
      for (const { n, at: s0 } of nodes) {
        const a = Math.max(at, s0), b = Math.min(at + ph.length, s0 + n.textContent.length);
        if (a >= b) continue;
        const r = document.createRange();
        r.setStart(n, a - s0); r.setEnd(n, b - s0);
        for (const bx of r.getClientRects()) {
          if (bx.width < 1 || bx.height < 1) continue;
          const hit = out.find((l) => Math.min(l.bottom, bx.bottom) - Math.max(l.top, bx.top) >= Math.min(l.bottom - l.top, bx.height) / 2);
          if (hit) { hit.top = Math.min(hit.top, bx.top); hit.bottom = Math.max(hit.bottom, bx.bottom); } else out.push({ top: bx.top, bottom: bx.bottom });
        }
      }
      m.phrases.push({ ph, lines: out.length });
      if (out.length !== 1) f.push(`check 40: the phrase "${ph}" in the note is on ${out.length} lines`);
    }
  }
  const err = document.querySelector('[data-kf-checkout-error]');
  const pro = document.querySelector('[data-kf-plan-button="pro"]');
  if (expect.error === null) {
    if (err) f.push('check 40: a checkout error on the idle page');
  } else {
    if (!err) f.push('check 40: no checkout error on the error preview');
    else {
      const ref = err.querySelector('[data-kf-checkout-reference]');
      const msg = (err.firstChild && err.firstChild.nodeType === 3 ? err.firstChild.textContent : '').trim();
      m.error = { msg, ref: ref ? ref.textContent.trim() : null };
      if (msg !== expect.misconfigured) f.push(`check 40: the error reads "${msg}", want the dictionary's "${expect.misconfigured}"`);
      if (!ref || !/KF-[0-9a-f]{8}/.test(ref.textContent)) f.push('check 40: no reference under the error');
      if (pro && !(box(err).bottom <= box(pro).top + 0.5)) f.push('check 40: the error is not above the Pro button');
    }
  }
  return { finding: f.length ? f.join('; ') : null, measured: m };
}

/** Check 40's forced cases, before the shot (the screen's own size), on AFTER. Self-contained; needs window.pricingCheck. */
export function pricingPlant(expect) {
  const rows = [];
  const flagged = () => !!window.pricingCheck(expect).finding;
  const free = document.querySelector('[data-kf-plan="free"]');
  const pro = document.querySelector('[data-kf-plan="pro"]');
  if (!free || !pro) return rows;
  {
    const name = free.querySelector('[data-kf-plan-name]');
    const was = name.textContent;
    name.textContent = `${was} ${'wrapping '.repeat(12)}`;
    try { rows.push({ kind: 'name-wrap', caught: flagged() }); } finally { name.textContent = was; }
  }
  {
    const li = pro.querySelector('[data-kf-plan-row]:last-child');
    const was = li.style.display;
    li.style.display = 'none';
    try { rows.push({ kind: 'row-dropped', caught: flagged() }); } finally { li.style.display = was; }
  }
  {
    const act = free.querySelector('[data-kf-plan-action]');
    const was = act.style.marginBottom;
    act.style.marginBottom = '12px';
    try { rows.push({ kind: 'button-lifted', caught: flagged() }); } finally { act.style.marginBottom = was; }
  }
  {
    const fig = pro.querySelector('[data-kf-plan-row="questions"] [data-kf-plan-figure]');
    const was = [fig.getAttribute('data-kf-plan-figure'), fig.textContent];
    fig.setAttribute('data-kf-plan-figure', '999');
    fig.textContent = fig.textContent.replace(/\d+/, '999');
    try { rows.push({ kind: 'figure-wrong', caught: flagged() }); } finally { fig.setAttribute('data-kf-plan-figure', was[0]); fig.textContent = was[1]; }
  }
  {
    const note = document.querySelector('[data-kf-pricing-note]');
    const walk = note && document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let n = walk && walk.nextNode(); n; n = walk.nextNode()) nodes.push([n, n.textContent]);
    const flat = nodes.map(([, t]) => t).join('').replace(/\u00a0/g, ' ');
    if (note && (expect.phrases || []).some((ph) => flat.includes(ph))) {
      const was = note.style.width;
      for (const [n, t] of nodes) n.textContent = t.replace(/\u00a0/g, ' ');
      note.style.width = '3em';
      try { rows.push({ kind: 'phrase-split', caught: flagged() }); } finally { note.style.width = was; for (const [n, t] of nodes) n.textContent = t; }
    }
  }
  if (expect.error !== null) {
    const err = document.querySelector('[data-kf-checkout-error]');
    const wrap = err?.parentElement;
    if (err && wrap) {
      const next = err.nextSibling;
      wrap.appendChild(err);
      try { rows.push({ kind: 'error-below', caught: flagged() }); } finally { wrap.insertBefore(err, next); }
    }
  }
  return rows;
}
