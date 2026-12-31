/**
 * THE STEPS BEFORE A PURCHASE, the code's half. The SQL's half is
 * scripts/verify-funnel-records-db.mjs, and a real browser on the production
 * build is in scripts/verify-redraw.mjs (scenarios `seen-*`).
 *
 *   A. The paywall: Subscribe stands alone after the price; Restore Purchases is
 *      at the foot, after the approved question, in every state that had it; in
 *      `verify-failed`, whose line names it, it is the card's one large button
 *      and there is no question. Apple's terms stay on the screen.
 *   B. Where an account was made: who says so, for how long, and when nobody
 *      may (an old account, an email account whose page said nothing).
 *   C. The three places that carry it: the sign-up page, the callback's two
 *      ways in (run here), the dashboard's layout.
 *   D. An offer is SEEN after a second on the screen, half of it, uncovered, in
 *      front; not when drawn, hidden or scrolled past. Once per page.
 *   E. The two routes: the account is the session's, the platform the request's;
 *      a view of /pricing asks for no session and refuses robots.
 *   F. FIRE AND FORGET: with the table missing, the database down, no key or no
 *      request scope, the student gets the same answer, at once.
 *   G. Every way to Pro on the dashboard is watched, and the lists agree.
 *
 * Tier 0: no network, no credential, no database.
 * Usage: node --experimental-strip-types scripts/verify-funnel.mjs
 *        … --plants   runs it once per planted fault; each must be caught.
 */
import { mock } from 'node:test';
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { installPlant, runPlants } from './lib/plant.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PAYWALL = 'src/components/iap/Paywall.tsx';
const FUNNEL = 'src/lib/funnel.ts';
const SERVER = 'src/lib/funnel-server.ts';
const REPORT = 'src/lib/funnel-report.ts';
const CALLBACK = 'src/app/api/auth/callback/route.ts';
const PLANTS = {
  'restore-lost': { file: PAYWALL, from: "{CAN_RESTORE.includes(state) && state !== 'verify-failed' && (", to: "{state === 'ready' && (", want: 'restore-none: Restore' },
  'restore-twice': { file: PAYWALL, from: "{CAN_RESTORE.includes(state) && state !== 'verify-failed' && (", to: '{CAN_RESTORE.includes(state) && (', want: 'verify-failed: Restore is the one large button' },
  'restore-hidden-when-paid': { file: PAYWALL, from: "          {state === 'verify-failed' && (", to: '          {false && (', want: 'verify-failed: Restore is the one large button' },
  'no-question': { file: PAYWALL, from: '<span data-kf-paywall-restore-ask="">{labels.restoreAsk}</span>', to: '', want: 'after the approved question' },
  'small-target': { file: PAYWALL, from: 'inline-flex min-h-11 items-center font-medium text-foreground', to: 'inline-flex items-center font-medium text-foreground', want: '44 px' },
  'terms-gone': { file: PAYWALL, from: '          {price && (\n            <p className="mt-4 text-xs', to: "          {price && state !== 'restore-none' && (\n            <p className=\"mt-4 text-xs", want: "Apple's terms" },
  'android-is-app': { file: FUNNEL, from: "/\\bAndroid\\b/i.test(get('user-agent') ?? '') ? 'android' : 'app'", to: "'app'", want: 'the Android shell' },
  'mail-guessed': { file: FUNNEL, from: "(provider === 'google' || provider === 'apple') &&", to: 'provider &&', want: 'an email account whose page said nothing' },
  'old-guessed': { file: FUNNEL, from: '&& age < SAME_VISIT_MS ?', to: '?', want: 'a Google account of yesterday' },
  'hint-ignored': { file: FUNNEL, from: 'return told as FunnelPlatform;', to: '{}', want: 'made in the app, confirmed in Safari' },
  'old-hint': { file: FUNNEL, from: 'if (!(age < TOLD_MS)) return null;', to: '', want: 'an account of last month' },
  'page-silent': { file: 'src/app/[locale]/signup/page.tsx', from: '...signupPlatformHere(platform), ', to: '', want: 'the sign-up page says where it is' },
  'google-lost': { file: CALLBACK, from: '  if (data.user) noteSignupPlatform(', to: '  if (false) noteSignupPlatform(', want: 'Google' },
  'link-lost': { file: CALLBACK, from: '    if (data?.user) noteSignupPlatform(', to: '    if (false) noteSignupPlatform(', want: 'a confirmation link' },
  'drawn-is-seen': { file: REPORT, from: 'inside = entries[entries.length - 1].intersectionRatio >= 0.5;', to: 'inside = true;', want: 'below the fold' },
  'covered-is-seen': { file: REPORT, from: 'if (!top || !(el.contains(top) || top.contains(el))) return wait();', to: '', want: 'covered' },
  'back-tab-seen': { file: REPORT, from: "inside && document.visibilityState === 'visible' ?", to: 'inside ?', want: 'a tab in the back' },
  'one-day-only': { file: REPORT, from: '    seen();\n  };', to: "    document.removeEventListener('visibilitychange', wait);\n    seen();\n  };", want: 'the next day: seen again' },
  'press-lost': { file: REPORT, from: "  el.addEventListener('click', seen);\n", to: '', want: 'pressed in its first second' },
  'lost-for-good': { file: REPORT, from: ', () => told.delete(key));', to: ');', want: 'did not arrive' },
  'taken-over': { file: FUNNEL, from: '> IDENTITY_AGE_GAP_MS', to: '> Infinity', want: 'taken over by Google' },
  'told-again': { file: REPORT, from: 'if (told.has(key)) return;', to: '', want: 'asked for once' },
  'who-read-it': { file: REPORT, from: "send(PLANS_VIEW_PATH, { credentials: 'omit' }, fetcher);", to: "send(PLANS_VIEW_PATH, { credentials: 'same-origin' }, fetcher);", want: 'without a cookie' },
  'robots-count': { file: FUNNEL, from: '|| BOT.test(agent) ||', to: '||', want: 'Googlebot' },
  'any-site': { file: FUNNEL, from: "return new URL(get('origin') ?? '').host === get('host');", to: 'return true;', want: 'another site' },
  'body-says-who': { file: 'src/app/api/offer-seen/route.ts', from: 'recordOfferSeen(user.id, place, platform)', to: 'recordOfferSeen((body as { user?: string }).user ?? user.id, place, platform)', want: "the session's account" },
  'waits': { file: 'src/app/api/offer-seen/route.ts', from: 'after(() => recordOfferSeen(user.id, place, platform));', to: 'await recordOfferSeen(user.id, place, platform);', want: 'before the row is written' },
  'throws': { file: SERVER, from: "    why = e instanceof Error ? e.name : 'threw';", to: '    throw e;', want: 'the database is down' },
  'scope-throws': { file: SERVER, from: '  } catch {\n    // Not worth a sign-in.\n  }', to: '  } catch (e) {\n    throw e;\n  }', want: 'no request scope' },
  'overwrites': { file: SERVER, from: "{ onConflict: 'user_id', ignoreDuplicates: true }", to: "{ onConflict: 'user_id' }", want: 'never overwritten' },
  'unwatched': { file: 'src/components/iap/ProOffer.tsx', from: 'place="home"', to: '', want: 'are watched' },
};
const SELF = fileURLToPath(import.meta.url);
if (process.argv.includes('--plants')) runPlants(SELF, 'KF_FUNNEL_PLANT', PLANTS, /\d+ passed, \d+ failed/);

installTsxHooks(ROOT, {
  'next/server': `import server from 'next/server.js'; export const NextResponse = server.NextResponse; export function after(f) { globalThis.__kfF.after(f); }`,
  '@/lib/supabase/server': `export async function createClient() { return { auth: { getUser: async () => { globalThis.__kfF.sessions += 1; return { data: { user: globalThis.__kfF.user } }; } } }; }`,
  '@/lib/supabase/route': `export function createRouteClient() { const s = globalThis.__kfF; return { supabase: { auth: { verifyOtp: async () => ({ data: { user: s.user }, error: null }), exchangeCodeForSession: async () => ({ data: { user: s.user, session: { access_token: 'x.e30.x' } }, error: null }) } }, applyCookies: (r) => r }; }`,
  '@supabase/supabase-js': `export function createClient() { return globalThis.__kfF.admin(); }`,
});
const read = installPlant(ROOT, PLANTS, process.env.KF_FUNNEL_PLANT);
const failures = [];
let passed = 0;
const check = (ok, msg, detail = '') => { if (ok) { passed += 1; console.log(`  OK    ${msg}`); } else { failures.push(msg); console.log(`  FAIL  ${msg}${detail ? `  [${String(detail).slice(0, 200)}]` : ''}`); } };
const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const realError = console.error;
const said = [];
console.error = (...a) => { const l = a.join(' '); if (l.includes('kf-funnel')) said.push(l); };
console.log = ((log) => (...a) => { if (!String(a[0]).startsWith('[auth/callback]')) log(...a); })(console.log);

/** What the stubs share: the student, the writes that ran, and how the database behaves. */
const world = (over = {}) => {
  const w = { user: null, sessions: 0, wrote: [], later: [], answer: { error: null }, ...over };
  w.after = w.after ?? ((f) => w.later.push(f));
  w.admin = w.admin ?? (() => ({
    from: (table) => ({ upsert: async (row, options) => { if (w.down) throw new TypeError('fetch failed'); w.wrote.push([table, row, options]); return w.answer; } }),
    rpc: async (fn) => { if (w.down) throw new TypeError('fetch failed'); w.wrote.push([fn]); return w.answer; },
  }));
  w.settle = async () => { for (const f of w.later.splice(0)) await f(); };
  globalThis.__kfF = w;
  return w;
};
world();
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://stub.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'stub';

const F = await load(FUNNEL);
const S = await load(SERVER);
const R = await load(REPORT);
const E = await load('src/lib/iap/events.ts');
const UA = {
  web: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
  pixel: 'Mozilla/5.0 (Linux; Android 16; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  app: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/2',
  android: 'Mozilla/5.0 (Linux; Android 16; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 KnowFlowApp/2',
};
const get = (ua, more = {}) => (name) => ({ 'user-agent': ua, ...more })[name] ?? null;

// ── A ─────────────────────────────────────────────────────────────────────
console.log('\nA. The paywall: Subscribe alone, Restore at the foot');
{
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const PW = await load(PAYWALL);
  const FIG = await load('src/lib/iap/figures.ts');
  const { en } = await load('src/lib/i18n/locales/en.ts');
  const { ar } = await load('src/lib/i18n/locales/ar.ts');
  const MD5 = { en: '232b4543a6b0dfe607edc9ce69f77235', ar: '4922b9b84b41fcaf3dae4a1334aa6f8c' };
  const states = ['ready', 'unavailable', 'failed', 'purchase-unknown', 'verify-failed', 'restore-none', 'restore-failed', 'pending', 'other-account', 'not-this-account'];
  for (const [locale, dict] of [['en', en], ['ar', ar]]) {
    const ask = dict.dashboard.iap.restoreAsk;
    check(createHash('md5').update(ask, 'utf8').digest('hex') === MD5[locale], `${locale}: the question is the approved one, byte for byte`);
    const draw = (state) => renderToStaticMarkup(React.createElement(PW.Paywall, { labels: FIG.paywallLabels(locale), figures: { subjects: 1, materials: 2, questions: 3, uploads: 4, summaries: 5, quizzes: 6, fullFiles: 7 }, userId: 'u', pro: null, termsHref: '/t', privacyHref: '/p', preview: { state, price: state === 'unavailable' ? null : '$9.99' } }));
    for (const state of states) {
      const html = draw(state);
      const at = (s) => html.indexOf(s);
      const n = html.split('data-kf-paywall-restore=""').length - 1;
      const tag = html.slice(html.lastIndexOf('<button', at('data-kf-paywall-restore=""')), html.indexOf('>', at('data-kf-paywall-restore=""')));
      if (state === 'verify-failed') {
        check(n === 1 && at('data-kf-paywall-message') < at('data-kf-paywall-restore=""') && at('data-kf-paywall-restore=""') < at('data-kf-paywall-disclosure') && /w-full/.test(tag) && !html.includes(ask), `${locale} verify-failed: Restore is the one large button, under the line that names it, and no question`, `${n} ${tag}`);
      } else {
        check(n === 1 && at('data-kf-paywall-restore=""') > at('data-kf-paywall-legal') && !/w-full/.test(tag), `${locale} ${state}: Restore is there once, at the foot, small`, `${n} ${tag}`);
        check(at(ask) > at('data-kf-paywall-legal') && at(ask) < at('data-kf-paywall-restore=""'), `${locale} ${state}: after the approved question`);
        check(/min-h-11/.test(tag), `${locale} ${state}: still 44 px tall`);
      }
      if (html.includes('data-kf-paywall-buy')) {
        const card = html.slice(at('data-kf-paywall-price'), at('data-kf-paywall-disclosure'));
        check((card.match(/<button/g) || []).length === 1 && at('data-kf-paywall-price') < at('data-kf-paywall-buy'), `${locale} ${state}: Subscribe is the only button between the price and Apple's terms`);
      }
      if (state !== 'unavailable') check(html.includes('data-kf-paywall-disclosure') && html.includes('href="/t"') && html.includes('href="/p"'), `${locale} ${state}: Apple's terms, Terms and Privacy are on the screen (3.1.2)`);
    }
    check(!draw('purchasing').includes('data-kf-paywall-restore') && !draw('restoring').includes('data-kf-paywall-restore'), `${locale}: no Restore while a purchase or a restore runs`);
  }
}

// ── B ─────────────────────────────────────────────────────────────────────
console.log('\nB. Where an account was made');
{
  for (const [name, ua, want] of [['a computer', UA.web, 'web'], ['Safari on an iPhone', UA.safari, 'web'], ['Chrome on Android', UA.pixel, 'web'], ['the iPhone app', UA.app, 'app'], ['the Android shell', UA.android, 'android'], ['no user agent', null, 'web']]) check(F.funnelPlatform(get(ua)) === want, `${name} is ${want}`, F.funnelPlatform(get(ua)));
  const now = Date.parse('2026-12-31T12:00:00Z');
  const ago = (min) => new Date(now - min * 60_000).toISOString();
  const DAY = 24 * 60;
  const who = (min, provider, told) => ({ created_at: ago(min), app_metadata: { provider }, user_metadata: told ? { signup_platform: told } : {} });
  for (const [name, user, ua, want] of [
    ['made in the app, confirmed in Safari an hour later: app', who(60, 'email', 'app'), UA.safari, 'app'],
    ['made in the Android shell, confirmed on a computer: android', who(3 * DAY, 'email', 'android'), UA.web, 'android'],
    ['a Google account made just now on the web: web', who(0, 'google'), UA.web, 'web'],
    ['an Apple account made just now in the app: app', who(1, 'apple'), UA.app, 'app'],
    ['an email account whose page said nothing: unknown, not guessed', who(1, 'email'), UA.app, null],
    ['an email account made in the app, taken over by Google three minutes later: unknown, not guessed', { ...who(3, 'google'), identities: [{ created_at: ago(0) }] }, UA.web, null],
    ['a Google account and its own identity, made together: web', { ...who(1, 'google'), identities: [{ created_at: ago(1) }] }, UA.web, 'web'],
    ['a Google account of yesterday: unknown, not guessed', who(DAY, 'google'), UA.web, null],
    ['an account of last month, whatever it says: unknown', who(40 * DAY, 'email', 'web'), UA.web, null],
    ['a made-up platform: unknown', who(1, 'email', 'windows'), UA.web, null],
    ['no date at all: unknown', { app_metadata: { provider: 'google' } }, UA.web, null],
  ]) check(F.signupPlatform(user, get(ua), now) === want, name, F.signupPlatform(user, get(ua), now));
}

// ── C ─────────────────────────────────────────────────────────────────────
console.log('\nC. The places that carry it');
{
  check(/const platform = usePlatform\(\);/.test(read('src/app/[locale]/signup/page.tsx')) && /data: \{ full_name: fullName, locale, \.\.\.signupPlatformHere\(platform\), /.test(read('src/app/[locale]/signup/page.tsx')), 'the sign-up page says where it is, in the account it makes');
  for (const [name, platform, system, want] of [['the web', 'web', null, 'web'], ['the iPhone app', 'native', 'ios', 'app'], ['the Android shell', 'native', 'android', 'android'], ['a shell that does not say which', 'native', null, undefined], ['a shell whose bridge fails', 'native', 'broken', undefined]]) {
    if (system) globalThis.Capacitor = { getPlatform: () => { if (system === 'broken') throw new Error('bridge'); return system; } };
    check(F.signupPlatformHere(platform).signup_platform === want, `an email sign-up in ${name}: ${want ?? 'nothing said'}`);
    delete globalThis.Capacitor;
  }
  const layout = read('src/app/[locale]/dashboard/layout.tsx');
  check(/const asked = await headers\(\);\n  noteSignupPlatform\(user, \(name\) => asked\.get\(name\)\);/.test(layout) && layout.indexOf('noteSignupPlatform(user') > layout.indexOf('user = claim?.user ?? user;'), 'the dashboard notes it, after the account is known to be the one signed in');
  const { NextRequest } = (await import('next/server.js')).default;
  const { GET } = await load(CALLBACK);
  const come = async (id, query, provider, told) => {
    const w = world({ user: { id, email: 'x@example.invalid', created_at: new Date().toISOString(), app_metadata: { provider }, identities: [], user_metadata: told ? { signup_platform: told } : {} } });
    const res = await GET(new NextRequest(`https://kf.test/api/auth/callback?${query}`, { headers: { 'user-agent': UA.safari } }));
    const before = w.wrote.length;
    await w.settle();
    return { res, before, wrote: w.wrote };
  };
  for (const [name, id, query, provider, told, want] of [['Google, back from its page', 'g1', 'code=abc', 'google', null, 'web'], ['a confirmation link opened in another browser', 'm1', 'token_hash=abc&type=signup', 'email', 'app', 'app'], ['a confirmation link on the device that signed up', 'm2', 'code=abc', 'email', 'app', 'app']]) {
    const r = await come(id, query, provider, told);
    check(r.res.status === 307 && r.before === 0 && JSON.stringify(r.wrote[0]?.slice(0, 2)) === JSON.stringify(['signup_platforms', { user_id: id, platform: want }]) && r.wrote.length === 1, `${name}: ${want}, written after the answer`, JSON.stringify([r.res.status, r.before, r.wrote]));
  }
  world();
  await S.recordSignupPlatform('u', 'web');
  await S.recordOfferSeen('u', 'home', 'web');
  check(globalThis.__kfF.wrote.every(([, , o]) => o.ignoreDuplicates === true) && globalThis.__kfF.wrote[0][2].onConflict === 'user_id' && globalThis.__kfF.wrote[1][2].onConflict === 'user_id,place,day', 'never overwritten: a row that is there is left as it is');
}

// ── D ─────────────────────────────────────────────────────────────────────
console.log('\nD. Seen, not drawn');
{
  mock.timers.enable({ apis: ['setTimeout'] });
  const screen = () => {
    const s = { on: {}, el: {}, top: null, stopped: 0, seen: 0 };
    globalThis.document = { visibilityState: 'visible', addEventListener: (k, f) => { s.on[k] = f; }, removeEventListener: (k) => { delete s.on[k]; }, elementFromPoint: () => s.top };
    globalThis.IntersectionObserver = class { constructor(cb) { s.move = (r) => cb([{ intersectionRatio: r }]); } observe() {} disconnect() { s.stopped += 1; } };
    const el = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 44 }), contains: (x) => x === el || x?.inside === el, addEventListener: (k, f) => { s.el[k] = f; }, removeEventListener: (k) => { delete s.el[k]; } };
    s.top = { inside: el, contains: () => false };
    s.stop = R.onSeen(el, () => { s.seen += 1; });
    return s;
  };
  let s = screen(); s.move(0); mock.timers.tick(5000);
  check(s.seen === 0, 'below the fold, or hidden: never seen');
  s.move(0.3); mock.timers.tick(5000); check(s.seen === 0, 'less than half of it: not seen');
  s.move(1); mock.timers.tick(900); check(s.seen === 0, 'not before a second');
  s.move(0); mock.timers.tick(5000); check(s.seen === 0, 'scrolled past in less than a second: not seen');
  s.move(1); mock.timers.tick(1000); mock.timers.tick(9000); check(s.seen === 1, 'a second on the screen: seen, once');
  globalThis.document.visibilityState = 'hidden'; s.on.visibilitychange?.(); mock.timers.tick(5000); globalThis.document.visibilityState = 'visible'; s.on.visibilitychange?.(); mock.timers.tick(1000);
  check(s.seen === 2, 'the app comes back to the same screen the next day: seen again');
  s.stop(); check(s.stopped === 1 && !s.on.visibilitychange && !s.el.click, 'and once the screen is left, nothing is watched');
  s = screen(); s.el.click?.(); check(s.seen === 1, 'pressed in its first second: seen');
  s = screen(); s.top = { contains: () => false }; s.move(1); mock.timers.tick(3000);
  check(s.seen === 0, 'covered by a sheet or the tab bar: not seen');
  s.top = null; mock.timers.tick(1000); s.top = { contains: () => true }; mock.timers.tick(1000); check(s.seen === 1, 'and seen a second after it is uncovered');
  s = screen(); globalThis.document.visibilityState = 'hidden'; s.move(1); mock.timers.tick(5000);
  check(s.seen === 0, 'a tab in the back: not seen');
  globalThis.document.visibilityState = 'visible'; s.on.visibilitychange?.(); mock.timers.tick(1000); check(s.seen === 1, 'and seen a second after it comes to the front');
  s = screen(); s.move(1); s.stop(); mock.timers.tick(5000); check(s.seen === 0, 'the student leaves the screen first: not seen');
  delete globalThis.IntersectionObserver;
  check(typeof R.onSeen({ addEventListener() {}, removeEventListener() {} }, () => { throw new Error('seen'); }) === 'function', 'a browser that cannot watch: nothing recorded, nothing broken');
  mock.timers.reset();

  const calls = [];
  const net = (url, init) => { calls.push([url, init]); return Promise.reject(new Error('offline')); };
  R.reportOfferSeen('a', 'home', net); R.reportOfferSeen('a', 'home', net); R.reportOfferSeen('a', 'settings', net); R.reportOfferSeen('b', 'home', net);
  check(calls.length === 3, 'asked for once per account and place in a page', calls.length);
  {
    const answers = [() => Promise.reject(new Error('offline')), () => Promise.resolve({ ok: false, status: 401 }), () => Promise.resolve({ ok: true, status: 204 })];
    let n = 0;
    for (let i = 0; i < 5; i += 1) { R.reportOfferSeen('weak', 'home', () => { n += 1; return answers[Math.min(n, 3) - 1](); }); await new Promise((ok) => setImmediate(ok)); }
    check(n === 3, 'one that did not arrive, or was refused, is sent at the next sighting; one that did is not', n);
  }
  check(calls.every(([u, i]) => u === '/api/offer-seen' && i.method === 'POST' && i.keepalive && Object.keys(JSON.parse(i.body)).join() === 'place'), 'the place is all that is sent');
  calls.length = 0;
  R.reportPricingView(net);
  check(calls.length === 1 && calls[0][1].credentials === 'omit' && calls[0][1].body === undefined && calls[0][1].headers === undefined, 'a view of /pricing is sent without a cookie, a body or a header of ours');
  R.reportPricingView(() => { throw new Error('blocked'); });
  await new Promise((ok) => setImmediate(ok));
  check(true, 'offline or blocked: nothing thrown, nothing left unhandled');
  Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
  R.reportPricingView(net); R.reportOfferSeen('c', 'home', net);
  check(calls.length === 1, 'a browser driven by a program sends nothing');
  delete navigator.webdriver;
  delete globalThis.document;
  const page = read('src/components/plans/PricingViewCount.tsx');
  check(!/localStorage|sessionStorage|document\.cookie|getSession|getUser/.test(page) && read('src/app/[locale]/(site)/pricing/page.tsx').includes('<PricingViewCount />'), '/pricing carries the count, which stores and reads nothing about its reader');
}

// ── E ─────────────────────────────────────────────────────────────────────
console.log('\nE. The two routes');
const post = (path, headers = {}, body) => new Request(`https://kf.test${path}`, { method: 'POST', headers: { host: 'kf.test', ...headers }, body });
const Offer = await load('src/app/api/offer-seen/route.ts');
const Pricing = await load('src/app/api/plans-view/route.ts');
{
  const seen = (body, over = {}, ua = UA.app) => { const w = world({ user: { id: 'me' }, ...over }); return Offer.POST(post('/api/offer-seen', { 'user-agent': ua }, body)).then((res) => ({ res, w })); };
  let { res, w } = await seen('{"place":"home","user":"someone-else","platform":"web"}');
  check(res.status === 204 && w.wrote.length === 0 && w.later.length === 1, 'an offer: answered 204 before the row is written', `${res.status} ${w.wrote.length} ${w.later.length}`);
  await w.settle();
  check(JSON.stringify(w.wrote[0]?.slice(0, 2)) === JSON.stringify(['offer_views', { user_id: 'me', place: 'home', platform: 'app' }]), "the session's account and the request's platform, whatever the body says", JSON.stringify(w.wrote));
  for (const [name, body, want] of [['no such place', '{"place":"direct"}', 400], ['a place inherited, not listed', '{"place":"constructor"}', 400], ['not JSON', 'x', 400], ['null', 'null', 400], ['300 bytes', JSON.stringify({ place: 'home', x: 'x'.repeat(300) }), 413]]) {
    ({ res, w } = await seen(body));
    check(res.status === want && w.later.length === 0, `${name}: ${want}, nothing written`, res.status);
  }
  ({ res, w } = await seen('{"place":"home"}', { user: null }));
  check(res.status === 401 && w.later.length === 0, 'signed out: 401, nothing written');

  const view = async (headers) => { const v = world({ user: { id: 'me' } }); const r = await Pricing.POST(post('/api/plans-view', headers)); const before = v.wrote.length; await v.settle(); return { status: r.status, before, wrote: v.wrote, sessions: v.sessions }; };
  const own = { 'user-agent': UA.web, origin: 'https://kf.test', 'sec-fetch-site': 'same-origin' };
  const v = await view(own);
  check(v.status === 204 && v.before === 0 && JSON.stringify(v.wrote) === '[["kf_pricing_view"]]', 'a view of /pricing: one more in the number, after the answer', JSON.stringify(v));
  check(v.sessions === 0 && !/supabase\/server|cookies|x-forwarded-for|x-real-ip|getUser/.test(read('src/app/api/plans-view/route.ts')), 'it asks for no session, no cookie and no address');
  for (const [name, ua] of Object.entries({ 'Safari on an iPhone': UA.safari, 'Chrome on Android': UA.pixel, 'a Cubot phone': 'Mozilla/5.0 (Linux; Android 14; CUBOT X70) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' })) check((await view({ ...own, 'user-agent': ua })).wrote.length === 1, `${name} counts`);
  check((await view({ 'user-agent': UA.safari, origin: 'https://kf.test' })).wrote.length === 1, 'an older browser, with no Sec-Fetch-Site, counts');
  for (const [name, headers] of Object.entries({
    Googlebot: { ...own, 'user-agent': 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
    'a headless browser': { ...own, 'user-agent': UA.web.replace('Chrome/', 'HeadlessChrome/') },
    curl: { ...own, 'user-agent': 'curl/8.9.1' },
    'no user agent': { origin: 'https://kf.test' },
    'another site': { ...own, origin: 'https://evil.test', 'sec-fetch-site': 'cross-site' },
    'another site that sends no Sec-Fetch-Site': { 'user-agent': UA.web, origin: 'https://evil.test' },
    'no origin': { 'user-agent': UA.web },
    'the iPhone app': { ...own, 'user-agent': UA.app },
  })) { const r = await view(headers); check(r.status === 204 && r.wrote.length === 0, `${name}: the same 204, and not counted`, JSON.stringify(r)); }
}

// ── F ─────────────────────────────────────────────────────────────────────
console.log('\nF. Nothing here can cost a student anything');
{
  const user = { id: 'n1', created_at: new Date().toISOString(), app_metadata: { provider: 'google' }, user_metadata: {} };
  for (const [name, over] of [['the table is missing', { answer: { error: { code: 'PGRST205', message: 'secret detail n1' } } }], ['the database is down', { down: true }]]) {
    said.length = 0;
    const w = world(over);
    let threw = null;
    try { S.noteSignupPlatform(user, get(UA.web)); await w.settle(); await S.recordOfferSeen('n1', 'home', 'web'); await S.recordPricingView(); } catch (e) { threw = e; }
    check(!threw && said.length === 3 && said.every((l) => JSON.parse(l).tag === 'kf-funnel-lost' && !/n1|secret/.test(l)), `${name}: nothing thrown, one line each, naming nobody`, threw ?? said.join());
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  world();
  check((await S.recordOfferSeen('n1', 'home', 'web')) === false && globalThis.__kfF.wrote.length === 0, 'no key: nothing written, nothing thrown');
  process.env.SUPABASE_SERVICE_ROLE_KEY = key;
  world({ after: () => { throw new Error('`after` was called outside a request scope'); } });
  let threw = false;
  try { S.noteSignupPlatform({ ...user, id: 'n2' }, get(UA.web)); S.noteSignupPlatform({ id: 'n3' }, () => { throw new Error('no headers'); }); } catch { threw = true; }
  check(!threw, 'no request scope, or no headers: the page and the sign-in go on');
  let w = world();
  S.noteSignupPlatform({ ...user, id: 'n4' }, get(UA.web)); await w.settle();
  S.noteSignupPlatform({ ...user, id: 'n4' }, get(UA.web));
  check(w.wrote.length === 1 && w.later.length === 0, 'an account already written is not asked about again by this server');
  w = world({ down: true });
  S.noteSignupPlatform({ ...user, id: 'n5' }, get(UA.web)); await w.settle().catch(() => {}); w.down = false;
  S.noteSignupPlatform({ ...user, id: 'n5' }, get(UA.web)); await w.settle();
  check(w.wrote.length === 1, 'and one that failed is tried again on the next screen');
}

// ── G ─────────────────────────────────────────────────────────────────────
console.log('\nG. Every way to Pro is watched');
{
  check(JSON.stringify([...E.IAP_SOURCES.filter((x) => x !== 'direct'), 'pricing'].sort()) === JSON.stringify([...F.OFFER_PLACES].sort()), "the places are the paywall's own, and /pricing");
  const files = readdirSync(resolvePath(ROOT, 'src'), { recursive: true }).map((f) => `src/${String(f).replaceAll('\\', '/')}`).filter((f) => /^src\/(components|app)\/.*\.tsx$/.test(f) && !f.includes('/preview/'));
  const ways = [];
  const bare = [];
  for (const f of files) {
    for (const m of read(f).matchAll(/<([A-Z]\w*|a)\b((?:=>|[^<>])*?href=\{(?:upgradeHref|href|paywallHref\([^)]*\))\}(?:=>|[^<>])*)/g)) {
      if (!/upgradeHref|paywallHref|noteIapSource/.test(m[2])) continue;
      ways.push(f);
      if (m[1] !== 'OfferLink' || !/\bplace=/.test(m[2])) bare.push(`${f}: <${m[1]}`);
    }
  }
  check(ways.length === 7 && bare.length === 0, `the seven buttons that lead to Pro from the dashboard are watched (${ways.length})`, bare.join(' ; '));
  const co = read('src/components/plans/ProCheckout.tsx');
  check(/useOfferSeen\(button, 'pricing', reader\);/.test(co) && /ref=\{button\}\n\s+data-kf-plan-button="pro"/.test(co) && /else setReader\(data\.session\.user\.id\);/.test(co), 'on /pricing, the Pro button of a student who is signed in and not Pro is watched');
  const link = read('src/components/iap/OfferLink.tsx');
  check(/web \? web\.userId : iap\?\.offer && !iap\.preview \? iap\.userId : undefined/.test(link), 'a design preview and a Pro student note nothing');
}

console.error = realError;
console.log(`\n${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  ! ${f}`);
process.exit(failures.length ? 1 : 0);
