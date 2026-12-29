/**
 * CHECK 76: THE HUMAN CHECK ON SIGN-UP (design-c; src/components/auth/HumanCheck.tsx).
 *
 * CLOUDFLARE IS NEVER CONTACTED. The workflow builds with Cloudflare's public
 * test site key, so the real code runs; Chrome is started unable to resolve
 * challenges.cloudflare.com (CF_UNREACHABLE), and these screens answer its script
 * themselves. On every other sign-up screen of the run the script therefore
 * fails to load, and check 22 holding them to main's picture is the proof that a
 * student sees no difference until a tick is needed.
 *
 * New screens, ar and en, light and dark, in the app (shell 2) and on the web, at
 * 360 and at 393:
 *   hc-box      Cloudflare asks for a tick after the button was pressed;
 *   hc-refused  the auth server's hook refused the account (its 403);
 *   hc-blocked  the same, and Cloudflare's script never loaded.
 *
 * JUDGED ON AFTER. hc-box: the dictionary's line above the box; the box inside
 * the card, whole, the compact one where the card leaves less than 300 px, and
 * inside the screen; asked for in the page's language and theme; no field
 * holding the keyboard up. hc-refused draws a box Cloudflare left behind after its
 * tick, which must cover no field. hc-refused, hc-blocked: each its own sentence, never the
 * auth server's words, the button ready again, the form still filled.
 *
 * FORCED on AFTER, each of which must be flagged (HC_KINDS): box-noline, box-wide,
 * refused-gone, refused-covered, blocked-wrong.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const HC_KINDS = ['box-noline', 'box-wide', 'refused-gone', 'refused-covered', 'blocked-wrong'];
export const CF_UNREACHABLE = '--host-resolver-rules=MAP challenges.cloudflare.com ~NOTFOUND';

export function signupCheckScreens(add, { SAFARI, PHONE, A360 }) {
  for (const hc of ['box', 'refused', 'blocked']) {
    for (const [w, view] of [[360, A360], [393, { ...PHONE, width: 393, height: 852 }]]) {
      add(`hc-${hc}-app2-${w}`, 'signup', {}, `${SAFARI} KnowFlowApp/2`, { same: false, native: true, hc, view });
      add(`hc-${hc}-web-${w}`, 'signup', {}, SAFARI, { same: false, hc, view });
    }
  }
}

/** The dictionaries' own words, per locale. */
export function signupCheckWords(root) {
  return Object.fromEntries(['ar', 'en'].map((l) => {
    const s = readFileSync(join(root, `src/lib/i18n/locales/${l}.ts`), 'utf8');
    const get = (k) => { const m = new RegExp(`^\\s*${k}: "([^"]+)",\\r?$`, 'm').exec(s); if (!m) throw new Error(`check 76: no ${k} in ${l}.ts`); return m[1]; };
    return [l, { box: get('checkBox'), refused: get('check'), blocked: get('checkBlocked') }];
  }));
}

/** Cloudflare's script, answered in the page. True when this request was one. */
export function turnstileMock(job, r) {
  if (!job.s.hc || !r.url().startsWith('https://challenges.cloudflare.com/')) return false;
  if (job.s.hc === 'blocked') { r.abort('blockedbyclient'); return true; }
  const tick = job.s.hc === 'box';
  const body = `window.turnstile = { render: function (el, o) {
    window.__kfHc = { language: o.language, theme: o.theme, size: o.size };
    ${tick ? `var b = document.createElement('div'); b.setAttribute('data-kf-hc-stub', '');
    b.style.cssText = 'box-sizing:border-box;display:inline-block;border:1px solid ' + (o.theme === 'dark' ? '#797979' : '#8a8a8a') + ';background:' + (o.theme === 'dark' ? '#232323' : '#fafafa') + ';' + (o.size === 'compact' ? 'width:150px;height:140px' : 'width:100%;min-width:300px;height:65px');
    setTimeout(function () { el.appendChild(b); o['before-interactive-callback'](); }, 60);` : `var left = document.createElement('div'); left.style.cssText = 'width:300px;height:65px;background:#c00'; el.appendChild(left);
    setTimeout(function () { o.callback('stub'); }, 20);`}
    return 'w'; }, reset: function () {}, remove: function () {} };`;
  r.respond({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body });
  return true;
}

/** Before the page loads: the hook's refusal, as the auth server passes it on. */
export async function hcPrepare(tab, job) {
  if (!job.s.hc) return;
  await tab.evaluateOnNewDocument(() => {
    const real = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input && input.url ? input.url : String(input);
      if (!/\/auth\/v1\/signup(\?|$)/.test(url)) return real(input, init);
      return Promise.resolve(new Response(JSON.stringify({ code: 403, error_code: 'unknown', msg: 'signup_check_required' }), { status: 403, headers: { 'content-type': 'application/json' } }));
    };
  });
}

/** The real form, filled and sent, the last field still holding the focus. */
export async function hcAct(tab, job, side) {
  await tab.evaluate(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const [name, v] of [['name', 'Student'], ['email', 'student@example.com'], ['password', 'a-long-password-1'], ['confirm-password', 'a-long-password-1']]) {
      const el = document.querySelector(`form input[name="${name}"]`);
      el.focus({ preventScroll: true });
      set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    document.querySelector('form button[type="submit"]').click();
  });
  if (side === 'after' && job.s.hc === 'box') await tab.waitForSelector('[data-kf-human-check="box"] [data-kf-hc-stub]', { timeout: 15000 });
  else await tab.waitForSelector('form .border-danger-border', { timeout: 15000 });
  return { act: `hc-${job.s.hc}` };
}

/** CHECK 76. Self-contained: serialised into the page. */
export function signupCheckCheck(kind, words, locale, theme) {
  const f = [];
  const box = (e) => e.getBoundingClientRect();
  const submit = document.querySelector('form button[type="submit"]');
  if (kind === 'box') {
    const place = document.querySelector('[data-kf-human-check="box"]');
    const b = place && place.querySelector('[data-kf-hc-stub]');
    if (!b) return 'check 76: the box is not shown';
    const line = place.querySelector('p');
    const card = place.parentElement;
    const cs = getComputedStyle(card);
    const inner = card.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (!line || line.textContent !== words.box || !line.getClientRects().length) f.push('the line above the box is missing');
    else if (box(line).bottom > box(b).top) f.push('the line is not above the box');
    if (box(b).left < box(card).left + parseFloat(cs.paddingLeft) - 0.5 || box(b).right > box(card).right - parseFloat(cs.paddingRight) + 0.5) f.push(`the box (${box(b).width.toFixed(0)} px) does not fit the card (${inner.toFixed(0)})`);
    const o = window.__kfHc || {};
    if (o.size !== (inner >= 300 ? 'flexible' : 'compact')) f.push(`asked for the ${o.size} box in ${inner.toFixed(0)} px`);
    if (o.language !== locale || o.theme !== theme) f.push(`asked for ${o.language}, ${o.theme} on a ${locale}, ${theme} page`);
    if (box(b).top < 0 || box(b).bottom > window.innerHeight) f.push(`the box is off the screen (${box(b).top.toFixed(0)} to ${box(b).bottom.toFixed(0)} of ${window.innerHeight})`);
    if (/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) f.push('a field still holds the keyboard up');
    if (box(place).bottom > box(submit).top) f.push('the box runs into the button');
  } else {
    const err = document.querySelector('form .border-danger-border');
    if (!err || !err.getClientRects().length) return 'check 76: no message after a refused sign-up';
    if (err.textContent !== words[kind]) f.push(`the message is "${err.textContent}"`);
    if (document.body.textContent.includes('signup_check_required')) f.push('the auth server\'s words are shown');
    for (const el of document.querySelectorAll('form input:not([type="hidden"]), form label')) {
      const r = box(el);
      if (!r.width || r.top < 0 || r.bottom > window.innerHeight) continue;
      const place = document.querySelector('[data-kf-human-check]');
      for (const x of [0.1, 0.5, 0.9]) if (place && document.elementsFromPoint(r.left + r.width * x, r.top + r.height / 2).some((e) => e !== place && place.contains(e))) { f.push(`the box left behind covers "${el.name || el.textContent}"`); break; }
    }
    if (submit.disabled) f.push('the button stays off');
    if (document.querySelector('form input[name="email"]').value !== 'student@example.com') f.push('the form was emptied');
    if (document.querySelector('[data-kf-human-check="box"]')) f.push('the place of the box is open');
  }
  return f.length ? `check 76: ${f.join('; ')}` : null;
}

/** Check 76's forced cases, each undone after its reading. */
export function signupCheckPlant(kind, words, locale, theme) {
  const line = document.querySelector('[data-kf-human-check="box"] p');
  const b = document.querySelector('[data-kf-hc-stub]');
  const err = document.querySelector('form .border-danger-border');
  const plants = kind === 'box' && line && b ? {
    'box-noline': () => { line.style.display = 'none'; return () => line.style.removeProperty('display'); },
    'box-wide': () => { const was = b.style.width; b.style.width = '340px'; return () => { b.style.width = was; }; },
  } : kind === 'refused' && err ? {
    'refused-covered': () => { const p = document.querySelector('[data-kf-human-check]'); const was = p.className; p.className = 'absolute'; return () => { p.className = was; }; },
    'refused-gone': () => { err.style.display = 'none'; return () => err.style.removeProperty('display'); },
  } : kind === 'blocked' && err ? {
    'blocked-wrong': () => { const t = err.firstChild; const was = t.data; t.data = words.refused; return () => { t.data = was; }; },
  } : {};
  return Object.entries(plants).map(([k, plant]) => {
    const undo = plant();
    try { return { kind: k, caught: !!window.signupCheckCheck(kind, words, locale, theme) }; } finally { undo(); }
  });
}
