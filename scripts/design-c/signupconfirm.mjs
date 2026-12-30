/**
 * CHECK 75: SIGN-UP WITH "CONFIRM EMAIL" ON AND OFF, IN ONE BUILD (design-c).
 *
 * New screens, ar and en, light and dark, in the app (shell 2) at 393 x 852 and
 * on the web at 360 x 800:
 *   su-hint     a mistyped domain, and "Did you mean gmail.com?" under the field;
 *   su-exists   the address already has an account, as the auth server says it
 *               with the setting ON: a user with no identities, no error and no
 *               mail (scripts/verify-signup-confirm.mjs measures that). The OFF
 *               answer, a code, is auth-signup-exists-* (auth-errors.mjs);
 *   su-inbox    a real new sign-up with the setting ON;
 *   su-expired  sign-in after a used or expired confirmation link;
 *   su-claimed  the home after the first password was turned off
 *               (PasswordReplacedNotice, drawn by preview/student-home?notice=claimed);
 *   su-privacy  /privacy, whose Resend line no longer names a sign-up mail;
 * and THE SECOND PRESS, each in the app and on the web (su-typing: the app), at 360 and at 393:
 *   su-again    the button pressed again at the foot of the page, the mail sent;
 *   su-reload   the first press after a reload, which the auth server refuses
 *               because the mail has just left (scripts/verify-signup-check.mjs
 *               reads those very words from the real server);
 *   su-kb       the second press with the keyboard up, once it has gone;
 *   su-typing   then a field again, to correct the address: the keyboard up
 *               (drawn, as check 51 draws it) and the notice still on the page.
 *
 * JUDGED ON AFTER. su-hint: one hint, naming gmail.com, at least 44 px high,
 * directly under the email field, the submit button still enabled; pressing it
 * corrects the address and the hint goes. su-exists: the box says the
 * dictionary's words and carries the two ways in, sign-in and reset, each at
 * least 44 px high; no "check your inbox". su-claimed: the notice, its words and
 * its two controls. su-inbox: its words. Contrast, line ends and targets are
 * the generic checks'. The second press: "check your inbox", whole on the screen
 * and holding the focus, no error, the button ready, and one request in all
 * (su-typing: the field clear of the keyboard).
 *
 * FORCED on AFTER, each of which must be flagged (SU_KINDS): hint-gone,
 * hint-small, exists-nolink, exists-inbox, claimed-gone, again-gone (no notice),
 * again-off (the page left where the button is), again-error (today's error).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appleStubSrc } from './apple.mjs';

export const SU_KINDS = ['hint-gone', 'hint-small', 'exists-nolink', 'exists-inbox', 'claimed-gone', 'again-gone', 'again-off', 'again-error'];
/** The second press's screens. In the app the shell is stubbed (Capacitor says ios): its keyboard-up layout runs, and Apple's button is drawn. */
const PRESS = ['again', 'reload', 'kb', 'typing'];
const KEYBOARD = { 800: 320, 852: 403 };

export function signupConfirmScreens(add, { SAFARI, PHONE, A360 }) {
  const PAGES = {
    hint: ['signup', {}], exists: ['signup', {}], inbox: ['signup', {}],
    expired: ['login', { notice: 'link_expired' }],
    claimed: ['preview/student-home', { state: 'full', notice: 'claimed' }],
    privacy: ['privacy', {}],
  };
  for (const [kind, [path, q]] of Object.entries(PAGES)) {
    const pf = (platform) => (path.startsWith('preview/') ? { platform } : {});
    const o = { same: false, su: kind };
    add(`su-${kind}-app2-393`, path, { ...pf('native'), ...q }, `${SAFARI} KnowFlowApp/2`, { ...o, native: true, view: { ...PHONE, width: 393, height: 852 } });
    add(`su-${kind}-web-360`, path, { ...pf('web'), ...q }, SAFARI, { ...o, view: A360 });
  }
  for (const kind of PRESS) for (const [w, view] of [[360, A360], [393, { ...PHONE, width: 393, height: 852 }]]) {
    add(`su-${kind}-app2-${w}`, 'signup', {}, `${SAFARI} KnowFlowApp/2`, { same: false, su: kind, native: true, view, shell: 'ios', ...(kind === 'typing' ? { lineScope: '[data-kf-told]' } : {}) });
    // The keyboard-up layout is the app's; on the web the keyboard is the browser's own to place.
    if (kind !== 'typing') add(`su-${kind}-web-${w}`, 'signup', {}, SAFARI, { same: false, su: kind, view });
  }
}

/** The dictionaries' own words, per locale. */
export function signupConfirmWords(root) {
  return Object.fromEntries(['ar', 'en'].map((l) => {
    const s = readFileSync(join(root, `src/lib/i18n/locales/${l}.ts`), 'utf8');
    const get = (k) => { const m = new RegExp(`^\\s*${k}: "([^"]+)",\\r?$`, 'm').exec(s); if (!m) throw new Error(`check 75: no ${k} in ${l}.ts`); return m[1]; };
    return [l, { exists: get('accountExists'), hint: get('emailHint'), inbox: get('checkInboxBody'), limit: get('emailRateLimit'), claimed: (/passwordReplaced: \{[^}]*?title: "([^"]+)"/.exec(s) || [])[1] }];
  }));
}

/** Before the page loads: the auth server's answer to a sign-up, given in the page. Nothing leaves the browser. */
export async function suPrepare(tab, job) {
  if (job.s.su !== 'exists' && job.s.su !== 'inbox' && !PRESS.includes(job.s.su)) return;
  if (PRESS.includes(job.s.su) && job.s.native) await tab.evaluateOnNewDocument(appleStubSrc());
  await tab.evaluateOnNewDocument((known, reload) => {
    window.__kfAsked = 0;
    const real = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input && input.url ? input.url : String(input);
      if (!/\/auth\/v1\/signup(\?|$)/.test(url)) return real(input, init);
      window.__kfAsked += 1;
      if (reload || window.__kfAsked > 1) return Promise.resolve(new Response(JSON.stringify({ code: 429, error_code: 'over_email_send_rate_limit', msg: 'For security purposes, you can only request this after 41 seconds.' }), { status: 429, headers: { 'content-type': 'application/json' } }));
      const id = '00000000-0000-4000-8000-000000000075';
      return Promise.resolve(new Response(JSON.stringify({
        id, aud: 'authenticated', role: '', email: 'student@example.com', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {},
        identities: known ? [] : [{ id, identity_id: id, user_id: id, provider: 'email', identity_data: { email: 'student@example.com', email_verified: false } }],
        created_at: '2026-12-29T00:00:00Z', updated_at: '2026-12-29T00:00:00Z',
      }), { status: 200, headers: { 'content-type': 'application/json' } }));
    };
  }, job.s.su === 'exists', job.s.su === 'reload');
}

/** The real form, typed into (and sent). */
export async function suAct(tab, job, side) {
  const kind = job.s.su;
  if (PRESS.includes(kind)) return pressAct(tab, kind, job.s.view.height, side);
  if (!['hint', 'exists', 'inbox'].includes(kind)) return null;
  await tab.evaluate((k) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    const fill = (name, v) => { const el = document.querySelector(`form input[name="${name}"]`); set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    fill('name', 'Student');
    fill('email', k === 'hint' ? 'student@gmial.com' : 'student@example.com');
    if (k === 'hint') return;
    fill('password', 'a-long-password-1');
    fill('confirm-password', 'a-long-password-1');
    document.querySelector('form button[type="submit"]').click();
  }, kind);
  if (side === 'after') {
    const want = kind === 'hint' ? '[data-kf-email-hint]' : kind === 'exists' ? '[data-kf-account-exists]' : 'form .border-primary-border p + p';
    await tab.waitForSelector(want, { timeout: 15000 });
  } else await new Promise((r) => setTimeout(r, 1500));
  return { act: `su-${kind}` };
}

/** The form filled, then the button pressed as a student presses it: the page at its foot, and with the keyboard up where one is. */
async function pressAct(tab, kind, height, side) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await tab.evaluate(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const [name, v] of [['name', 'Student'], ['email', 'student@example.com'], ['password', 'a-long-password-1'], ['confirm-password', 'a-long-password-1']]) {
      const el = document.querySelector(`form input[name="${name}"]`); set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  const foot = () => tab.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const press = () => tab.evaluate(() => document.querySelector('form button[type="submit"]').click());
  const keyboard = (kb, field) => tab.evaluate((h, name) => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => window.innerHeight - h });
    if (name) document.querySelector(`form input[name="${name}"]`).focus();
    window.visualViewport.dispatchEvent(new Event('resize'));
  }, kb, field);
  await foot();
  await press();
  await wait(700); // both sides: main shows its notice, or its error, by then
  if (kind === 'reload') return { act: 'su-reload' };
  await foot();
  if (kind !== 'again') { await keyboard(KEYBOARD[height], 'confirm-password'); await wait(500); }
  await press();
  await wait(700);
  if (kind !== 'again') { await keyboard(0); await wait(600); }
  if (kind === 'typing') {
    await keyboard(KEYBOARD[height], 'email');
    await wait(500);
    await tab.evaluate((kb) => {
      const k = document.createElement('div');
      k.setAttribute('data-kf-proof-keyboard', String(kb)); k.setAttribute('aria-hidden', 'true');
      k.textContent = `keyboard, drawn by the proof (${kb} pt)`;
      k.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${kb}px;z-index:2147483646;pointer-events:none;display:flex;align-items:center;justify-content:center;background:#cfd2d8;color:#3a3d44;font:500 13px/1.2 system-ui,sans-serif`;
      document.documentElement.appendChild(k);
    }, KEYBOARD[height]);
  }
  return { act: `su-${kind}${side === 'before' ? ' (main asks again)' : ''}` };
}

/** CHECK 75. Self-contained: serialised into the page. */
export function signupConfirmCheck(kind, words) {
  const f = [];
  const box = (e) => e.getBoundingClientRect();
  if (kind === 'hint') {
    const hint = document.querySelector('[data-kf-email-hint]');
    const email = document.querySelector('form input[name="email"]');
    if (!hint || !hint.getClientRects().length) return 'check 75: a mistyped domain shows no hint';
    if (hint.textContent !== words.hint.replace('{domain}', 'gmail.com')) f.push(`the hint reads "${hint.textContent}"`);
    if (box(hint).height < 43.5) f.push(`the hint is ${box(hint).height.toFixed(1)} px high`);
    const gap = box(hint).top - box(email).bottom;
    if (gap < -8 || gap > 24) f.push(`the hint is ${gap.toFixed(1)} px from the field`);
    if (document.querySelector('form button[type="submit"]').disabled) f.push('the hint blocks the form');
  }
  if (kind === 'exists') {
    const err = document.querySelector('form .border-danger-border');
    if (!err || !err.textContent.includes(words.exists)) return 'check 75: an address with an account is not told so';
    for (const to of ['/login', '/forgot-password']) {
      const a = [...err.querySelectorAll('a')].find((x) => new URL(x.href).pathname.endsWith(to));
      if (!a) f.push(`no way to ${to}`);
      else if (box(a).height < 43.5) f.push(`the way to ${to} is ${box(a).height.toFixed(1)} px high`);
    }
    if (document.body.textContent.includes(words.inbox)) f.push('it also says a mail was sent');
  }
  if (kind === 'inbox' && (!document.body.textContent.includes(words.inbox) || document.querySelector('[data-kf-account-exists]'))) f.push('a new sign-up is not told to check the inbox');
  if (['again', 'reload', 'kb', 'typing'].includes(kind)) {
    const told = document.querySelector('[data-kf-told]');
    if (!told || !told.getClientRects().length || !told.textContent.includes(words.inbox)) return 'check 75: a press after the mail was sent does not say "check your inbox"';
    if (document.querySelector('form .border-danger-border')) f.push('it shows an error too');
    if (window.__kfAsked !== 1) f.push(`${window.__kfAsked} requests were sent`);
    if (document.querySelector('form button[type="submit"]').disabled) f.push('the button stays off');
    if (kind === 'typing') {
      const at = document.activeElement;
      const top = window.innerHeight - Number((document.querySelector('[data-kf-proof-keyboard]') || { getAttribute: () => 0 }).getAttribute('data-kf-proof-keyboard'));
      if (!document.documentElement.hasAttribute('data-kf-keyboard') || at.name !== 'email' || box(at).top < 0 || box(at).bottom > top) f.push('the field being corrected is not clear of the keyboard');
    } else {
      if (box(told).top < 0 || box(told).bottom > window.innerHeight) f.push(`the notice is off the screen (${box(told).top.toFixed(0)} to ${box(told).bottom.toFixed(0)} of ${window.innerHeight})`);
      if (document.activeElement !== told) f.push('the notice does not have the focus: a screen reader is not told, and the keyboard stays');
    }
  }
  if (kind === 'claimed') {
    const set = document.querySelector('a[href$="/reset-password"]');
    const note = set && set.closest('.border-primary-border');
    if (!note || !note.getClientRects().length || !words.claimed || !note.textContent.includes(words.claimed)) return 'check 75: the notice about the old password is not shown';
    for (const c of [set, note.querySelector('button')]) if (!c || box(c).height < 43.5) f.push('a control of the notice is under 44 px');
  }
  return f.length ? `check 75: ${f.join('; ')}` : null;
}

/** Check 75's forced cases, each undone after its reading. */
export function signupConfirmPlant(kind, words) {
  const hint = document.querySelector('[data-kf-email-hint]');
  const err = document.querySelector('form .border-danger-border');
  const links = document.querySelector('[data-kf-account-exists]');
  const told = document.querySelector('[data-kf-told]');
  const note = document.querySelector('a[href$="/reset-password"]')?.closest('.border-primary-border');
  const plants = kind === 'hint' && hint ? {
    'hint-gone': () => { hint.style.display = 'none'; return () => hint.style.removeProperty('display'); },
    'hint-small': () => { hint.style.minHeight = '0'; return () => hint.style.removeProperty('min-height'); },
  } : kind === 'exists' && err && links ? {
    'exists-nolink': () => { const at = links.parentNode; links.remove(); return () => at.appendChild(links); },
    'exists-inbox': () => { const s = document.createElement('p'); s.textContent = words.inbox; err.after(s); return () => s.remove(); },
  } : kind === 'again' && told ? {
    'again-gone': () => { told.style.display = 'none'; return () => told.style.removeProperty('display'); },
    'again-off': () => { const form = told.closest('form'); form.style.transform = 'translateY(-100vh)'; return () => form.style.removeProperty('transform'); },
    'again-error': () => { const e = document.createElement('div'); e.className = 'border-danger-border'; e.textContent = words.limit; told.after(e); return () => e.remove(); },
  } : kind === 'claimed' && note ? {
    'claimed-gone': () => { note.style.display = 'none'; return () => note.style.removeProperty('display'); },
  } : {};
  return Object.entries(plants).map(([k, plant]) => {
    const undo = plant();
    try { return { kind: k, caught: !!window.signupConfirmCheck(kind, words) }; } finally { undo(); }
  });
}

/** After the picture: pressing the hint corrects the address, and the hint goes. */
export async function suTakeHint(tab) {
  await tab.evaluate(() => document.querySelector('[data-kf-email-hint]')?.click());
  await new Promise((r) => setTimeout(r, 900));
  return tab.evaluate(() => {
    const v = document.querySelector('form input[name="email"]').value;
    const left = document.querySelector('[data-kf-email-hint]');
    return v === 'student@gmail.com' && !left ? null : `check 75: pressing the hint leaves "${v}"${left ? ' and the hint' : ''}`;
  });
}
