/**
 * THE WEB'S WAY TO PRO AT A LIMIT, AND BACK TO /pricing AFTER SIGNING IN.
 *
 *   A. On the web a free student who meets a limit Pro raises (questions,
 *      uploads, summaries, quizzes, the AI allowance; subjects, files in a subject) is shown the
 *      approved offer with a link to /<locale>/pricing. A Pro student is not,
 *      and neither the Settings card nor the home's row appears on the web.
 *      The dashboard hands the offer to the web only.
 *   B. A day's refusal names Pro on the web exactly where Pro raises that cap
 *      (DAILY_CAPS, read here): today all four kinds.
 *   C. Where signing in returns is a KEY of a closed list, never an address:
 *      anything else is dropped, and a shell never has one.
 *   D. The real login and sign-up pages: the password, the links between the
 *      two pages, the account's metadata, and Google's short cookie carry it;
 *      without one nothing changes and nothing is written.
 *   E. The real auth callback: Google returns to /pricing from the cookie, the
 *      confirmation link from the account's metadata (another device too); a
 *      reset link always goes to the reset form; a cancelled or failed return
 *      keeps it; the cookie is cleared; nothing leaves this origin.
 *   F. The header's sign-in links on /pricing carry it, and nowhere else.
 *   G. The Pro button: an account already Pro reads the approved line, from
 *      the page's own question or from the checkout's 409, and is never sent to
 *      Paddle; after a completed payment the button stays off until the plan
 *      says Pro; an error keeps the button.
 *
 * scripts/verify-platform-gate.mjs holds the shells; scripts/verify-checkout-
 * route.mjs holds the route. Tier 0: no network, no credential, no database.
 *
 * Usage: node --experimental-strip-types scripts/verify-web-limit-offer.mjs
 *        … --plants   runs it once per planted fault; each must be caught.
 */
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { installPlant, runPlants } from './lib/plant.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PLANTS = {
  'offer-gone': { file: 'src/components/iap/WebOffer.tsx', from: 'return web && web.offer ? web : null;', to: 'return null;', want: 'the refusal button links to /en/pricing' },
  'offer-to-pro': { file: 'src/components/iap/WebOffer.tsx', from: 'return web && web.offer ? web : null;', to: 'return web;', want: 'a Pro student is shown no offer' },
  'card-lost': { file: 'src/components/dashboard/PlanCard.tsx', from: "const web = surface === 'web' && upgradeHref;", to: 'const web = false;', want: "Settings' plan card leads to" },
  'pro-line-gone': { file: 'src/lib/limit-messages.ts', from: 'proRaisesDay(kind) ?', to: "proRaisesDay(kind) && kind !== 'summary' ?", want: 'the summary refusal names Pro, which raises it' },
  'false-pro-line': { file: 'src/lib/daily-caps.ts', from: 'summary: 20, quiz: 20', to: 'summary: 20, quiz: 5', want: 'the quiz refusal says what the plans give' },
  'study-offer-wrong': { file: 'src/components/iap/ProOffer.tsx', from: 'const figure = DAILY_CAPS.pro[kind];', to: 'const figure = DAILY_CAPS.free[kind];', want: "the quiz limit: Pro's 20" },
  'open-redirect': { file: 'src/lib/auth/next-path.ts', from: "return value === 'pricing' && purchaseLinksAllowed(platform) ? value : null;", to: 'return (value || null) as NextKey | null;', want: 'is dropped' },
  'next-in-app': { file: 'src/lib/auth/next-path.ts', from: "value === 'pricing' && purchaseLinksAllowed(platform)", to: "value === 'pricing'", want: 'inside a shell there is no return target' },
  'login-forgets': { file: 'src/app/[locale]/login/page.tsx', from: 'const home = `/${locale}${nextPath(next)}`;', to: 'const home = `/${locale}/dashboard`;', want: 'the password sign-in returns to /en/pricing' },
  'signup-forgets': { file: 'src/app/[locale]/signup/page.tsx', from: '...(next ? { next } : {})', to: '', want: 'the account carries the return key' },
  'recovery-loses': { file: 'src/app/api/auth/callback/route.ts', from: "const path = resolved === '/dashboard' ? nextPath(next) : resolved;", to: 'const path = next ? nextPath(next) : resolved;', want: 'a reset link still goes to the reset form' },
  'cookie-stays': { file: 'src/app/api/auth/callback/route.ts', from: "if (request.cookies.has(NEXT_COOKIE)) response.cookies.set(NEXT_COOKIE, '', { path: '/', maxAge: 0 });", to: '', want: 'the cookie is cleared' },
  'header-everywhere': { file: 'src/lib/auth/next-path.ts', from: 'pathname === `/${locale}${TARGETS.pricing}`', to: 'pathname.length > 0', want: 'elsewhere are bare' },
  'pro-pays-again': { file: 'src/components/plans/ProCheckout.tsx', from: "if (data.error === 'already_pro') {", to: "if (data.error === 'never') {", want: "the checkout's 409 draws the line" },
  'paid-reload': { file: 'src/components/plans/ProCheckout.tsx', from: "else if (paidLately(data.session.user.id)) setStatus('paid');", to: '', want: 'a reload after paying does not sell again' },
  'header-dead-end': { file: 'src/components/layout/SiteHeader.tsx', from: 'if (live) setSignedIn(!!data.session);', to: '', want: 'signed in on /pricing: the way to the dashboard' },
  'pro-note-holds': { file: 'src/lib/paid-note.ts', from: "write(userId, 'pro')", to: "write(userId, 'paid')", want: 'that Pro has ended since' },
  'paid-twice': { file: 'src/components/plans/ProCheckout.tsx', from: "if (String(event.name) === 'checkout.completed') setStatus('paid');", to: '', want: 'after a completed payment the button is off' },
};
const SELF = fileURLToPath(import.meta.url);
if (process.argv.includes('--plants')) runPlants(SELF, 'KF_WEB_OFFER_PLANT', PLANTS, /\d+ passed, \d+ failed/);

installTsxHooks(ROOT, {
  'next/server': `export * from 'next/server.js';`,
  'next/navigation': `export function useRouter() { return { push(h) { globalThis.__kfW.pushed.push(h); }, refresh() { globalThis.__kfW.refreshed = true; }, replace() {} }; } export function usePathname() { return globalThis.__tsxHooksPathname ?? '/'; } export function useParams() { return { locale: 'en' }; } export function notFound() { throw new Error('notFound'); } export function redirect() { throw new Error('redirect'); }`,
  '@paddle/paddle-js': `export async function initializePaddle(o) { globalThis.__kfW.paddle = o; return globalThis.__kfW.noPaddle ? undefined : { Checkout: { open: (x) => globalThis.__kfW.opened.push(x) } }; }`,
  '@/lib/use-redraw': `export function useRedraw() { return () => { globalThis.__kfW.redrawn = true; }; }`,
  '@/lib/supabase/client': `
export function createClient() {
  const w = globalThis.__kfW;
  return {
    auth: {
      async signInWithPassword() { return { error: null }; },
      async signUp(a) { w.signUps.push(a); return w.signUpAnswer; },
      async signInWithOAuth(a) { w.oauth.push(a); return { error: null }; },
      async getUser() { return { data: { user: w.user } }; },
      async getSession() { return { data: { session: w.user ? { user: w.user } : null } }; },
    },
    from() { return { async upsert() { return { error: null }; } }; },
  };
}`,
  '@/lib/supabase/route': `
export function createRouteClient() {
  const s = globalThis.__kfAuth;
  return { supabase: { auth: { verifyOtp: async () => s.verify, exchangeCodeForSession: async () => s.exchange } }, applyCookies: (r) => r };
}`,
});
// The pages and the two buttons run on a tiny hook runtime (state kept between
// two calls, effects run by hand): their REAL handlers are pressed here.
const RUNTIME = ['/src/components/iap/OfferLink.tsx', '/src/app/[locale]/login/page.tsx', '/src/app/[locale]/signup/page.tsx', '/src/components/auth/GoogleButton.tsx', '/src/components/auth/AppleButton.tsx', '/src/components/plans/ProCheckout.tsx', '/src/components/layout/SiteHeader.tsx'];
// Without a runtime (a plain static render) React's own hooks answer.
const REACT = `export * from 'react';
import * as Real from 'react';
const R = () => globalThis.__kfRt;
export function useState(v) { if (!R()) return Real.useState(v); const r = R(), k = r.i++; if (!(k in r.slots)) r.slots[k] = typeof v === 'function' ? v() : v; return [r.slots[k], (n) => { r.slots[k] = typeof n === 'function' ? n(r.slots[k]) : n; }]; }
export function useRef(v) { if (!R()) return Real.useRef(v); const r = R(), k = r.i++; if (!(k in r.slots)) r.slots[k] = { current: v }; return r.slots[k]; }
export function useEffect(f) { if (!R()) return; R().effects.push(f); }
export function use(p) { return p; }`;
registerHooks({
  resolve(spec, ctx, next) {
    const from = ctx.parentURL ? decodeURIComponent(ctx.parentURL) : '';
    if (RUNTIME.some((p) => from.endsWith(p))) {
      if (spec === 'react') return { url: 'data:text/javascript,' + encodeURIComponent(REACT), shortCircuit: true };
      if (spec === '@/components/platform/PlatformProvider') return { url: 'data:text/javascript,' + encodeURIComponent('export function usePlatform() { return globalThis.__kfPlatform; } export function useShellVersion() { return globalThis.__kfPlatform === "web" ? 0 : 2; }'), shortCircuit: true };
    }
    return next(spec, ctx);
  },
});
const read = installPlant(ROOT, PLANTS, process.env.KF_WEB_OFFER_PLANT);

const failures = [];
let passed = 0;
const check = (ok, msg) => { if (ok) { passed += 1; console.log(`  OK    ${msg}`); } else { failures.push(msg); console.log(`  FAIL  ${msg}`); } };
const load = async (p) => {
  try { return await import(pathToFileURL(resolvePath(ROOT, p)).href); } catch (e) { check(false, `${p} loads (${String(e.message).split('\n')[0]})`); return null; }
};
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ').trim();
const reset = (more = {}) => { globalThis.__kfW = { pushed: [], signUps: [], oauth: [], opened: [], user: null, signUpAnswer: { data: { user: { id: 'u' }, session: null }, error: null }, ...more }; };
reset();

const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const h = React.createElement;
const { en } = await load('src/lib/i18n/locales/en.ts');
const { ar } = await load('src/lib/i18n/locales/ar.ts');
const DICT = { en, ar };
const PP = await load('src/components/platform/PlatformProvider.tsx');

// ── A. The offer on the web ────────────────────────────────────────────────
console.log('\nA. A limit on the web leads to /pricing');
const WO = await load('src/components/iap/WebOffer.tsx');
const PO = await load('src/components/iap/ProOffer.tsx');
const PC = await load('src/components/dashboard/PlanCard.tsx');
const web = (el, { locale = 'en', offer = true } = {}) =>
  renderToStaticMarkup(h(PP.PlatformProvider, { platform: 'web' }, WO ? h(WO.WebOfferProvider, { web: { offer, locale, label: DICT[locale].dashboard.iap.offerButton } }, el) : el));
for (const locale of ['en', 'ar']) {
  const L = DICT[locale].dashboard.iap;
  const one = (html, mark) => (html.match(/<a\b/g) || []).length === 1 && html.includes(`href="/${locale}/pricing"`) && html.includes(`data-kf-web-offer="${mark}"`) && !/data-kf-iap|dashboard\/pro/.test(html);
  const btn = web(h(PO.ProOfferButton, { from: 'refusal-ask' }), { locale });
  check(one(btn, 'offer') && text(btn) === text(L.offerButton), `${locale}: the refusal button links to /${locale}/pricing, says "${L.offerButton}", and is not the app's (${btn.slice(0, 90)})`);
  for (const [kind, figure, row] of [['subjects', 50, L.rowSubjects], ['files', 200, L.rowMaterials]]) {
    const lim = web(h(PO.ProLimitOffer, { kind }), { locale });
    check(one(lim, `limit-${kind}`) && lim.includes(`data-kf-limit-figure="${figure}"`) && [L.givesHeading, row, L.offerButton].every((s) => text(lim).includes(text(s))), `${locale}: the ${kind} limit: Pro's ${figure}, approved strings only, one link to /${locale}/pricing`);
  }
  for (const [kind, row] of [['summary', DICT[locale].pricing.rowSummaries], ['quiz', DICT[locale].pricing.rowQuizzes]]) {
    const lim = web(h(PO.StudyLimitOffer, { kind, refusal: 'daily-limit' }), { locale });
    check(one(lim, `limit-${kind}`) && lim.startsWith('<section ') && lim.includes('data-kf-limit-figure="20"') && text(lim).replace(/\s+/g, '') === [L.givesHeading, row, L.upTo.replace('{n}', '20'), L.offerButton].join('').replace(/\s+/g, ''), `${locale}: the ${kind} limit: Pro's 20, approved strings only, one link to /${locale}/pricing, in a <section>`);
    check(one(web(h(PO.StudyLimitOffer, { kind, refusal: 'ai-allowance-used' }), { locale }), 'offer') && web(h(PO.StudyLimitOffer, { kind, refusal: null }), { locale }) === '' && web(h(PO.StudyLimitOffer, { kind, refusal: 'ai-consent-required' }), { locale }) === '', `${locale}: the ${kind} under the AI allowance keeps the plain button; any other refusal gets nothing`);
  }
  const none = [h(PO.ProOfferButton, { from: 'refusal-ask' }), h(PO.ProLimitOffer, { kind: 'subjects' }), h(PO.ProLimitOffer, { kind: 'files' }), ...['summary', 'quiz'].flatMap((kind) => ['daily-limit', 'ai-allowance-used'].map((refusal) => h(PO.StudyLimitOffer, { kind, refusal })))].map((el) => web(el, { locale, offer: false })).join('');
  check(none === '', `${locale}: a Pro student is shown no offer (${none.length} chars)`);
  const card = web(h(PC.PlanCard, { locale, surface: 'web', isPro: false, renewsOn: null, cancelsOn: null, twoSubscriptions: false, upgradeHref: `/${locale}/pricing` }), { locale });
  const home = web(h(PO.HomeProOffer, { title: L.title, body: L.offerBody, button: L.offerButton }), { locale });
  check((card.match(/<a\b/g) || []).length === 1 && card.includes(`href="/${locale}/pricing"`) && !/data-kf-iap|data-kf-web-offer|dashboard\/pro/.test(card), `${locale}: Settings' plan card leads to /${locale}/pricing once, by its own Upgrade`);
  check(home === '', `${locale}: no home row on the web (the home has its own Upgrade)`);
}
{
  const layout = read('src/app/[locale]/dashboard/layout.tsx');
  check(/<WebOfferProvider web=\{purchaseLinksAllowed\(platform\) \? \{ offer: !isPro, locale: safeLocale, label: t\.dashboard\.iap\.offerButton, userId: user\.id \} : null\}>/.test(layout), 'the dashboard hands the offer to the web only, and to a student who is not Pro');
}

// ── B. The day's summaries and quizzes ─────────────────────────────────────
console.log('\nB. A refusal names Pro where Pro raises the cap');
{
  const lm = await load('src/lib/limit-messages.ts');
  const caps = /free:\s*\{([^}]*)\},\s*pro:\s*\{([^}]*)\}/.exec(read('src/lib/daily-caps.ts').slice(read('src/lib/daily-caps.ts').indexOf('export const DAILY_CAPS')));
  const cap = (block, k) => Number(new RegExp(`${k}:\\s*(\\d+)`).exec(block)?.[1]);
  const now = new Date('2026-12-23T19:00:00Z');
  for (const locale of ['en', 'ar']) for (const kind of ['query', 'upload', 'summary', 'quiz']) {
    const free = cap(caps[1], kind), pro = cap(caps[2], kind);
    const said = (platform) => lm.dailyLimitMessage(locale, kind, free, 'free', lm.nextDailyReset(now), now, platform);
    const names = /\bPro\b|الاحترافي/.test(said('web'));
    check(names === (pro > free), `${locale}: the ${kind} refusal names ${pro > free ? 'Pro, which raises it' : 'no plan'} (${free} and ${pro} a day): ${said('web')}`);
    // Today Pro raises all four, so all four name it; a kind it stops raising must lose the sentence AND this line must be re-decided.
    check(pro > free, `${locale}: the ${kind} refusal says what the plans give: ${free} and ${pro} a day`);
    if (pro === free) check(said('web') === said('native'), `${locale}: the ${kind} refusal on the web is the app's approved sentence`);
  }
}

// ── C. The key ─────────────────────────────────────────────────────────────
console.log('\nC. A return target is a key of a closed list');
const NP = await load('src/lib/auth/next-path.ts');
const HOSTILE = ['https://evil.test', '//evil.test', '/pricing', '/pricing/../dashboard', '\\\\evil.test', 'javascript:alert(1)', 'pricing ', 'PRICING', '%2F%2Fevil.test', '__proto__', 'constructor', 'toString', '', null, undefined, ['pricing'], { toString: () => 'pricing' }, 'dashboard/settings'];
if (NP) {
  check(NP.readNext('pricing', 'web') === 'pricing' && NP.nextPath('pricing') === '/pricing' && NP.nextPath(null) === '/dashboard', "'pricing' is /pricing; none is the dashboard");
  for (const v of HOSTILE) check(NP.readNext(v, 'web') === null, `${JSON.stringify(v) ?? 'undefined'} is dropped`);
  check(NP.readNext('pricing', 'native') === null, 'inside a shell there is no return target');
  check(NP.withNext('/en/login', 'pricing') === '/en/login?next=pricing' && NP.withNext('/en/login', null) === '/en/login', 'a link carries the key, or is bare');
}

// ── D. The pages ───────────────────────────────────────────────────────────
console.log('\nD. The login and sign-up pages');
const writes = [];
let jar = '';
globalThis.document = { get cookie() { return jar; }, set cookie(v) { writes.push(v); } };
const find = (node, ok, out = []) => {
  if (node == null || typeof node !== 'object') return out;
  if (Array.isArray(node)) { for (const n of node) find(n, ok, out); return out; }
  if (ok(node)) out.push(node);
  return find(node.props?.children, ok, out);
};
const at = (search) => { globalThis.window = { location: { origin: 'https://kf.test', protocol: 'https:', pathname: '/en/login', search, hash: '', href: '' }, history: { state: null, replaceState() {} } }; };
/** Renders, runs the effects, renders again: what the student sees once the page is alive. */
function alive(Component, props) {
  const rt = { slots: [], i: 0, effects: [] };
  const draw = () => { globalThis.__kfRt = rt; rt.i = 0; rt.effects = []; return Component(props); };
  draw();
  for (const f of rt.effects) f();
  return { tree: draw(), draw, rt };
}
const { default: Login } = (await load('src/app/[locale]/login/page.tsx')) ?? {};
const { default: Signup } = (await load('src/app/[locale]/signup/page.tsx')) ?? {};
const { GoogleButton } = (await load('src/components/auth/GoogleButton.tsx')) ?? {};
const submit = async (tree) => { await find(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} }); };
const linkTo = (tree, page) => find(tree, (n) => typeof n.props?.href === 'string' && n.props.href.split('?')[0].endsWith(page)).map((n) => n.props.href);
for (const [platform, search, want] of [['web', '?next=pricing', '/pricing'], ['web', '?notice=signin_required&next=pricing', '/pricing'], ['web', '', '/dashboard'], ['web', '?next=https://evil.test', '/dashboard'], ['web', '?next=/pricing', '/dashboard'], ['native', '?next=pricing', '/dashboard']]) {
  const carried = want === '/pricing' ? '?next=pricing' : '';
  globalThis.__kfPlatform = platform;
  at(search);
  reset(); writes.length = 0;
  const login = alive(Login, { params: { locale: 'en' } });
  await submit(login.tree);
  check(JSON.stringify(globalThis.__kfW.pushed) === JSON.stringify([`/en${want}`]), `${platform} /login${search}: the password sign-in returns to /en${want} (${JSON.stringify(globalThis.__kfW.pushed)})`);
  check(JSON.stringify(linkTo(login.tree, '/signup')) === JSON.stringify([`/en/signup${carried}`]), `${platform} /login${search}: the link to sign-up is /en/signup${carried}`);
  reset({ signUpAnswer: { data: { user: { id: 'u' }, session: { access_token: 'x' } }, error: null } });
  const signup = alive(Signup, { params: { locale: 'en' } });
  await submit(signup.tree);
  const data = globalThis.__kfW.signUps[0]?.options?.data ?? {};
  check(globalThis.__kfW.pushed[0] === `/en${want}`, `${platform} /signup${search}: a sign-up with a session returns to /en${want} (${globalThis.__kfW.pushed[0]})`);
  check(data.next === (carried ? 'pricing' : undefined) && 'next' in data === !!carried && data.locale === 'en', `${platform} /signup${search}: ${carried ? 'the account carries the return key, for the confirmation link' : 'the metadata is what it was'} (${JSON.stringify(data)})`);
  check(data.signup_platform === (platform === 'web' ? 'web' : undefined), `${platform} /signup${search}: the account says it was made on the web, and a shell that does not name its system says nothing (${data.signup_platform})`);
  check(globalThis.__kfW.signUps[0]?.options?.emailRedirectTo === 'https://kf.test/api/auth/callback', `${platform} /signup${search}: the mail link's address is unchanged`);
  check(JSON.stringify(linkTo(signup.tree, '/login')) === JSON.stringify([`/en/login${carried}`]), `${platform} /signup${search}: the link to login is /en/login${carried}`);
  check(writes.length === 0, `${platform}${search}: no cookie written by either form`);
  // Google: the real button, with what the page handed it.
  for (const [name, tree] of [['login', login.tree], ['signup', signup.tree]]) {
    const el = find(tree, (n) => n.type === GoogleButton)[0];
    reset(); writes.length = 0; jar = '';
    const g = alive(GoogleButton, el.props).tree;
    if (platform === 'native') { check(g === null, `native /${name}: still no Google button`); continue; }
    await find(g, (n) => n.type === 'button')[0].props.onClick();
    check(globalThis.__kfW.oauth[0]?.options?.redirectTo === 'https://kf.test/api/auth/callback', `/${name}${search}: Google's return address is unchanged (it is on an allow list)`);
    if (carried) check(writes.length === 1 && /^kf-next=pricing; path=\/; max-age=600; samesite=lax; secure$/i.test(writes[0]), `/${name}${search}: Google's way back is one short cookie holding the key (${JSON.stringify(writes)})`);
    else {
      check(writes.length === 0, `/${name}${search}: Google without a target writes nothing`);
      jar = 'kf-locale=en; kf-next=pricing';
      const again = alive(GoogleButton, el.props).tree;
      await find(again, (n) => n.type === 'button')[0].props.onClick();
      check(writes.length === 1 && /^kf-next=; path=\/; max-age=0/i.test(writes[0]), `/${name}${search}: a target left by an earlier attempt is dropped (${JSON.stringify(writes)})`);
      jar = '';
    }
  }
}
delete globalThis.window;

// ── E. The callback ────────────────────────────────────────────────────────
console.log('\nE. The auth callback');
{
  const { NextRequest } = await import('next/server.js');
  const { GET } = await load('src/app/api/auth/callback/route.ts');
  const keep = [console.log, console.error];
  process.env.SITE_ORIGIN = 'https://kf.test'; // the callback answers at the configured address (src/lib/site-origin.ts)
  const APP = 'Mozilla/5.0 (iPhone) Mobile/15E148 KnowFlowApp/2';
  const ok = (meta, more = {}) => ({ data: { user: { id: 'u1', identities: [], created_at: '2026-09-01T00:00:00Z', user_metadata: meta, ...more } }, error: null });
  const REFUSED = { data: {}, error: { name: 'AuthApiError', message: 'invalid', status: 403 } };
  const go = async (query, { verify = ok({}), exchange = ok({}), cookie, ua = 'Safari' } = {}) => {
    globalThis.__kfAuth = { verify, exchange };
    console.log = () => {}; console.error = () => {};
    try {
      const res = await GET(new NextRequest(`https://kf.test/api/auth/callback${query}`, { headers: { 'user-agent': ua, ...(cookie ? { cookie } : {}) } }));
      const u = new URL(res.headers.get('location'));
      return { to: u.pathname + u.search, origin: u.origin, set: res.headers.getSetCookie() };
    } finally { [console.log, console.error] = keep; }
  };
  const cleared = (r) => r.set.some((c) => /^kf-next=;/.test(c) && /max-age=0/i.test(c));
  const C = 'kf-locale=ar; kf-next=pricing';
  const cases = [
    ['Google, from /pricing', '?code=x', { cookie: C }, '/ar/pricing'],
    ['Google, with no target', '?code=x', { cookie: 'kf-locale=ar' }, '/ar/dashboard'],
    ['Google, a hand-written cookie', '?code=x', { cookie: 'kf-locale=ar; kf-next=https://evil.test' }, '/ar/dashboard'],
    ['Google cancelled', '?error=access_denied', { cookie: C }, '/ar/login?next=pricing'],
    ['Google cancelled, no target', '?error=access_denied', { cookie: 'kf-locale=ar' }, '/ar/login'],
    ['an exchange that failed', '?code=x', { cookie: C, exchange: REFUSED }, '/ar/login?notice=signin_required&next=pricing'],
    ['the confirmation link, another device', '?token_hash=a&type=signup', { verify: ok({ locale: 'ar', next: 'pricing' }) }, '/ar/pricing'],
    ['the confirmation link, no target', '?token_hash=a&type=signup', { verify: ok({ locale: 'ar' }) }, '/ar/dashboard'],
    ['the confirmation link, hostile metadata', '?token_hash=a&type=signup', { verify: ok({ locale: 'ar', next: '//evil.test' }) }, '/ar/dashboard'],
    ['a magic link does not read the sign-up key', '?token_hash=a&type=magiclink', { verify: ok({ locale: 'ar', next: 'pricing' }) }, '/ar/dashboard'],
    ['a later Google sign-in does not read the sign-up key', '?code=x', { exchange: ok({ locale: 'ar', next: 'pricing' }) }, '/ar/dashboard'],
    ['a reset link still goes to the reset form', '?token_hash=a&type=recovery', { cookie: C, verify: ok({ locale: 'ar', next: 'pricing' }) }, '/ar/reset-password'],
    ['a reset link still goes to the reset form (same device, by its cookie)', '?code=x', { cookie: `${C}; kf_recovery=1` }, '/ar/reset-password'],
    ['the app', '?code=x', { cookie: C, ua: APP }, '/ar/dashboard'],
    ['the app, the confirmation link', '?token_hash=a&type=signup', { verify: ok({ locale: 'ar', next: 'pricing' }), ua: APP }, '/ar/dashboard'],
  ];
  for (const [name, query, opts, want] of cases) {
    const r = await go(query, opts);
    check(r.to === want && r.origin === 'https://kf.test', `${name}: ${r.to}, want ${want}`);
    const had = /kf-next=/.test(opts.cookie ?? '');
    check(cleared(r) === had && r.set.filter((c) => /^kf-next=/.test(c)).length === (had ? 1 : 0), `${name}: ${had ? 'the cookie is cleared' : 'no such cookie is set'}`);
  }
  // Google took over an unconfirmed password account: the notice about the password is on the dashboard, and it matters more.
  const taken = ok({}, { created_at: '2026-09-01T00:00:00Z', identities: [{ provider: 'google', created_at: '2026-12-01T00:00:00Z' }] });
  const { detectPasswordReplaced } = await load('src/lib/auth/password-replaced.ts');
  if (detectPasswordReplaced(taken.data.user)) {
    const r = await go('?code=x', { cookie: C, exchange: taken });
    check(r.to === '/ar/dashboard' && cleared(r), `a password just replaced by Google: the dashboard, where the notice is (${r.to})`);
  } else check(false, 'the password-replaced case was not built');
}

// ── F. The header ──────────────────────────────────────────────────────────
console.log("\nF. The header's sign-in links");
{
  const { SiteHeader } = await load('src/components/layout/SiteHeader.tsx');
  const labels = Object.fromEntries(['home', 'howItWorks', 'pricing', 'about', 'signIn', 'getStarted', 'dashboard', 'menu', 'appearance', 'themeDark', 'themeLight'].map((k) => [k, k]));
  const auth = (path, showPricing) => {
    globalThis.__tsxHooksPathname = path;
    globalThis.__kfRt = null;
    return [...renderToStaticMarkup(h(SiteHeader, { locale: 'ar', labels, showPricing })).matchAll(/href="(\/ar\/(?:login|signup)[^"]*)"/g)].map((m) => m[1]);
  };
  const on = auth('/ar/pricing', true);
  check(on.length === 4 && on.every((x) => /\?next=pricing$/.test(x)), `on /pricing all four carry the key: ${JSON.stringify(on)}`);
  for (const [path, show] of [['/ar', true], ['/ar/about', true], ['/ar/pricing', false]]) {
    const x = auth(path, show);
    check(x.length === 4 && x.every((y) => !y.includes('?')), `${path}${show ? '' : ' in the app'}: elsewhere are bare: ${JSON.stringify(x)}`);
  }
  // Signed in, on /pricing: the way on to the dashboard in place of the sign-in links, which would lead back here.
  const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };
  const alone = async (path, user) => {
    reset({ user });
    globalThis.__tsxHooksPathname = path;
    at('');
    const c = alive(SiteHeader, { locale: 'ar', labels, showPricing: true });
    await settle();
    const links = find(c.draw(), (n) => typeof n.props?.href === 'string').map((n) => n.props.href);
    delete globalThis.window;
    return { dash: links.filter((x) => x === '/ar/dashboard').length, sign: links.filter((x) => /login|signup/.test(x)).length };
  };
  let w = await alone('/ar/pricing', { id: 'u' });
  check(w.dash === 2 && w.sign === 0, `signed in on /pricing: the way to the dashboard, and no way to sign in again (${JSON.stringify(w)})`);
  w = await alone('/ar/pricing', null);
  check(w.dash === 0 && w.sign === 4, `signed out on /pricing: as before (${JSON.stringify(w)})`);
  w = await alone('/ar/about', { id: 'u' });
  check(w.dash === 0 && w.sign === 4, `on another page the session is not asked for (${JSON.stringify(w)})`);
}

// ── G. The Pro button ──────────────────────────────────────────────────────
console.log('\nG. The Pro button');
{
  const { ProCheckout } = (await load('src/components/plans/ProCheckout.tsx')) ?? {};
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
  const labels = { button: 'BUY', processing: 'WAIT', unavailable: 'UNAVAILABLE', misconfigured: 'MIS', failed: 'FAILED', reference: 'Ref', active: 'ACTIVE' };
  const requests = [];
  const timers = [];
  const realTimeout = globalThis.setTimeout;
  /** tier: what /api/entitlement answers ('throw', a status number, or a tier); checkout: the route's [status, body]. */
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { if (store.refuses) throw new Error('refused'); store.set(k, v); } } });
  const run = async ({ user = { id: 'u' }, tier = 'free', checkout = [200, { transactionId: 'txn_1' }], noPaddle = false, keep = false } = {}) => {
    if (!keep) store.clear();
    reset({ user, noPaddle });
    requests.length = 0; timers.length = 0;
    at('');
    process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN = '';
    const world = { tier };
    globalThis.fetch = async (url, init) => {
      requests.push(`${init?.method ?? 'GET'} ${url}`);
      if (url === '/api/entitlement') {
        if (world.tier === 'throw') throw new Error('offline');
        if (typeof world.tier === 'number') return new Response('{}', { status: world.tier });
        return Response.json({ tier: world.tier });
      }
      return Response.json(checkout[1], { status: checkout[0] });
    };
    const c = alive(ProCheckout, { locale: 'en', labels });
    await settle();
    const drawn = () => {
      const t = c.draw();
      const el = find(t, (n) => n.props?.['data-kf-plan-button'] === 'pro')[0];
      return { el, isButton: el?.type === 'button', words: text(renderToStaticMarkup(t)), pro: find(t, (n) => 'data-kf-already-pro' in (n.props ?? {})).length === 1 };
    };
    const press = async () => { await drawn().el.props.onClick(); await settle(); };
    return { drawn, press, c, world };
  };

  let r = await run({ tier: 'pro' });
  check(r.drawn().pro && !r.drawn().isButton && r.drawn().words === 'ACTIVE', `an account that is Pro reads the line, with no button (${r.drawn().words})`);
  r = await run({ user: null });
  check(r.drawn().isButton && requests.length === 0, `signed out: the button, and no question asked (${JSON.stringify(requests)})`);
  await r.press();
  check(globalThis.window.location.href === '/en/login?next=pricing' && requests.length === 0, `signed out: the button leads to login and back (${globalThis.window.location.href})`);
  for (const tier of ['free', 'throw', 500, 401]) {
    r = await run({ tier });
    check(r.drawn().isButton && r.drawn().words === 'BUY', `the plan reads ${tier}: the button stays, so a Free student can pay`);
  }
  r = await run({ checkout: [401, { error: 'unauthorized' }] });
  await r.press();
  check(globalThis.window.location.href === '/en/login?next=pricing', 'a session that lapsed: login, and back');
  r = await run({ tier: 500, checkout: [409, { error: 'already_pro' }] });
  await r.press();
  check(r.drawn().pro && globalThis.__kfW.opened.length === 0, `the checkout's 409 draws the line and opens nothing (${r.drawn().words})`);
  r = await run({});
  await r.press();
  check(globalThis.__kfW.opened[0]?.transactionId === 'txn_1' && r.drawn().isButton && !r.drawn().el.props.disabled, 'a Free student: Paddle opens with the transaction');
  globalThis.__kfW.paddle.eventCallback?.({ name: 'checkout.closed' });
  check(!r.drawn().el.props.disabled, 'the overlay closed without paying: the button is there again');
  globalThis.__kfW.paddle.eventCallback?.({ name: 'checkout.completed' });
  check(r.drawn().el.props.disabled === true && r.drawn().words === 'WAIT', `after a completed payment the button is off, so it cannot be paid twice (${r.drawn().words})`);
  const paid = r;
  // The same browser before the webhook has landed: a reload, a second tab, another account, and a note that is old.
  const note = store.get('kf-paid');
  let again = await run({ keep: true });
  check(again.drawn().el.props.disabled === true && again.drawn().words === 'WAIT', `a reload after paying does not sell again (${again.drawn().words})`);
  store.delete('kf-paid');
  again = await run({ keep: true });
  store.set('kf-paid', note);
  await again.press();
  check(globalThis.__kfW.opened.length === 0 && !requests.includes('POST /api/paddle/checkout') && again.drawn().words === 'WAIT', 'paid in another tab since: the press opens nothing');
  again = await run({ keep: true, user: { id: 'someone-else' } });
  check(again.drawn().words === 'BUY' && !again.drawn().el.props.disabled, 'another account in the same browser can pay');
  store.set('kf-paid', `u ${Date.now() - 11 * 60 * 1000}`);
  again = await run({ keep: true });
  check(again.drawn().words === 'BUY' && !again.drawn().el.props.disabled, 'after ten minutes the note no longer holds the button');
  store.clear();
  again = await run({ keep: true, tier: 'pro' });
  store.set('kf-paid', note);
  again = await run({ keep: true, tier: 'pro' });
  check(again.drawn().pro, 'the note never hides that the account is Pro');
  store.clear();
  // Pro found, not paid for: the note tells the dashboard, and never holds the button once that Pro has ended.
  await run({ tier: 'pro' });
  check(/^u \d+ pro$/.test(store.get('kf-paid') ?? ''), `an account found Pro leaves the dashboard its note (${store.get('kf-paid')})`);
  again = await run({ keep: true });
  check(again.drawn().words === 'BUY' && !again.drawn().el.props.disabled, `that Pro has ended since: the student can buy again (${again.drawn().words})`);
  store.clear();
  r = paid;
  globalThis.fetch = async () => Response.json({ tier: r.world.tier });
  globalThis.setTimeout = (f) => { timers.push(f); return timers.length; };
  for (const f of r.c.rt.effects) f();
  // Past the first minute the plan is still asked for: a webhook that is late is not missed.
  for (let i = 0; i < 25 && timers.length; i++) { await timers.shift()(); await settle(); }
  check(timers.length === 1 && r.drawn().words === 'WAIT', `after 25 questions with no answer it is still asking (${timers.length} timer(s))`);
  r.world.tier = 'pro';
  for (let i = 0; i < 3 && timers.length; i++) { await timers.shift()(); await settle(); }
  globalThis.setTimeout = realTimeout;
  check(r.drawn().pro, 'and once the plan says Pro, the line is drawn');
  check(globalThis.__kfW.redrawn === true && !globalThis.__kfW.refreshed, 'and the screens kept from before are drawn again, so no offer is left under a Pro limit');
  r = await run({ noPaddle: true });
  await r.press();
  check(r.drawn().words.startsWith('UNAVAILABLE') && !r.drawn().el.props.disabled, `Paddle's script did not load: the student is told, not left with a button that does nothing (${r.drawn().words})`);
  delete globalThis.window;

  const pv = read('src/components/plans/PricingView.tsx');
  check(/active: iap\.active,/.test(pv) && DICT.en.dashboard.iap.active && DICT.ar.dashboard.iap.active, `the line is the approved "${DICT.en.dashboard.iap.active}" / "${DICT.ar.dashboard.iap.active}"`);
}

console.log(`\n${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`FAIL ${f}`);
process.exit(failures.length ? 1 : 0);
