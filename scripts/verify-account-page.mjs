/**
 * Executable proof of THE ACCOUNT PAGE (Settings, the owner's design of
 * 2026-12-23): what it says in every plan state, whose date it prints, and
 * where a purchase word may stand.
 *
 *   A. accountPlan() (src/lib/plans/account-plan.ts) over the real
 *      sourcesFromRows(): Free, Pro from Paddle, set to end, from the App
 *      Store, both, both with Paddle set to end. A Paddle line never carries
 *      Apple's date; an unknown one says neither "Renews" nor "Ends on".
 *   B. The real SettingsPanel rendered in every state on the web, in shell 2,
 *      in build 8 and in the Android shell: the plan first after the email, the
 *      figures of the code that enforces them, the words and the links.
 *   C. The thirteen approved strings, by code point (docs/copy/ARABIC_STRINGS_app_v24.md to v26).
 *   D. What the source must keep: the iPhone's card in the server's markup and
 *      its CSS gate, the redraw after a full cancellation and after nothing else.
 *   E. PADDLE'S ANSWERS, one per subscription: the real reader, the real cancel
 *      and its real route with the real Paddle SDK, sent to a small server here:
 *      Paddle down (F1), accepting and never answering (F1b), one of two
 *      cancelled (F2, also when the other one's period is over), an old subscription that has ended (F3), a cancellation
 *      whose answers are lost (F4).
 *   F. TAKING A CANCELLATION BACK, on the web: the real route, session and all,
 *      against the same small server, which knows PATCH: done, repeated, lost,
 *      Paddle gone, over, locked, past due, another account's, another payer's.
 * NOT HERE: widths, clipping and movement (design-c checks 62 and 63), and the
 * redraw itself in a browser (verify-redraw.mjs, `cancel` and `resume`). That
 * the way back never reaches the app: verify-platform-gate.mjs, section 5.
 *
 * Tier 0: no network beyond this machine, no credential, no database.
 *
 * PLANTS: KF_ACCOUNT_PAGE_PLANT=<name> changes one line of the real source as
 * it is loaded (never on disk) and the proof must fail; `all` runs every one
 * and passes only if each is caught by the check it names.
 *
 * Usage: node --experimental-strip-types scripts/verify-account-page.mjs
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { createServer } from 'node:http';
import { createRequire, registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { kfPurchaseHtml, purchaseViolation } from './lib/app-wording.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const CARD = 'src/components/dashboard/PlanCard.tsx';
const STORE = 'src/components/dashboard/PlanCardStore.tsx';
const PANEL = 'src/components/dashboard/SettingsPanel.tsx';
const PLAN = 'src/lib/plans/account-plan.ts';
const CANCEL = 'src/components/dashboard/CancelSubscriptionCard.tsx';
const STATE = 'src/lib/subscription/state.ts';
const CANCEL_LIB = 'src/lib/subscription/cancel.ts';
const ROUTE = 'src/app/api/account/subscription/cancel/route.ts';
const BACK = 'src/components/dashboard/ResumeSubscription.tsx';
const BACK_LIB = 'src/lib/subscription/resume.ts';
const BACK_ROUTE = 'src/app/api/account/subscription/resume/route.ts';
/** name: [file, from, to, a word of the check that must catch it] */
const PLANTS = {
  'latest-date': ['src/lib/entitlement.ts', 'paddleEndsAt: paddle.expiresAt', 'paddleEndsAt: entitlementFromRows([...(paddleRows ?? []), ...(appleRows ?? []).map((r) => ({ status: r.status, current_period_end: r.expires_at }))]).expiresAt', "Paddle's own end"],
  'renews-while-ending': [PLAN, 'endsAt: last(ending) }', 'endsAt: last(ending), renewsAt: last(ending) }', 'set to end'],
  'apple-asked-twice': [PLAN, "if (paddleState === 'renews' && renewing.length + (sources.apple ? 1 : 0) > 1)", 'if (sources.apple || renewing.length > 1)', 'one of them ending'],
  'figure': [CARD, "const pro = planFigures('pro');", "const pro = { ...planFigures('pro'), questions: 40 };", 'figures'],
  'plan-below': [PANEL, '        <PlanCard\n', '        <Card>x</Card>\n        <PlanCard\n', 'first card'],
  'price-in-app': [CARD, '<LatinText text={iap.offerButton} />', '<LatinText text={iap.offerButton} /> {t.pricing.pro.price}', 'no price'],
  'build-8-card': [CARD, "const plain = surface === 'plain';", 'const plain = false;', 'build 8'],
  'free-label-in-app': [PANEL, '{!isPro && upgradeHref && (', '{!isPro && (', 'names no plan'],
  'android-shows-it': [STORE, 'data-kf-plan-offer-preview={iap.preview ? \'\' : undefined}', 'data-kf-plan-offer-preview=""', 'server markup'],
  'pricing-in-app': [STORE, 'href={paywallHref(locale)}', 'href={`/${locale}/pricing`}', 'paywall'],
  'old-arabic': ['src/lib/i18n/locales/ar.ts', 'renews: "\u064a', 'renews: "\u062a', 'code points'],
  'no-redraw': [CANCEL, '      redraw();\n      return;', '      return;', 'ask for the page again'],
  // F1 to F4, each put back as it was on main (2026-12-26).
  'lost-renews': [STATE, '          return unknown;\n        }', "          return { ...unknown, state: 'renews' };\n        }", 'F1:'],
  'silent': [STATE, '          console.error(`[subscription-state-unknown] user=${userId} subscription=${id} reason=${message(e)}`);\n', '', 'F1: the failed ask is logged'],
  'no-limit': [STATE, 'await withTimeout(paddle.subscriptions.get(id), ms)', 'await paddle.subscriptions.get(id)', 'F1b:'],
  'account-wide': [PLAN, "renewing.length ? 'renews' : 'ends'", "ending.length ? 'ends' : 'renews'", 'F2:'],
  'first-day': [PLAN, 'Date.parse(b) - Date.parse(a)', 'Date.parse(a) - Date.parse(b)', 'the LAST day'],
  'drop-the-one': [PLAN, "if (paddleState === 'renews' && renewing", "if (paddleState !== 'ends' && (sources.apple ? 1 : 0) + renewing", 'not told to drop'],
  'old-asked': [CANCEL_LIB, "    .filter((row) => row.status !== 'canceled')\n", '', 'F3:'],
  'ended-fails': [CANCEL_LIB, "      if (current.status === 'canceled') return { effectiveAt: null };\n", '', 'F3:'],
  'lost-failed': [CANCEL_LIB, '        unconfirmed: true,', '        unconfirmed: false,', 'F4:'],
  'late-failed': [CANCEL_LIB, 'unconfirmed: !paddleAnswered(cancelError)', 'unconfirmed: false', 'F4: a cancel that timed out'],
  'lapsed-dropped': [STATE, "!row.lapsed || (row.paddle_subscription_id && row.status !== 'canceled')", '!row.lapsed', 'F2: the other one is past_due'],
  'elsewhere-first': [ROUTE, 'result.unverifiable > 0 && result.failed === 0', 'result.unverifiable > 0', 'beside one Paddle refused'],
  'route-flat': [ROUTE, "result.unconfirmed > 0 ? ['CancelUnconfirmed', 'unconfirmed']", "result.unconfirmed < 0 ? ['CancelUnconfirmed', 'unconfirmed']", 'F4: the route'],
  'card-lost': [CANCEL, '      setError(labels.errorUnconfirmed);\n      setBusy(false);', '      setError(labels.errorFailed);\n      setBusy(false);', 'nothing was changed'],
  // The way back.
  'back-owner': [STATE, "?.user_id !== userId) return { bar: 'not-theirs' };", "?.user_id === '') return { bar: 'not-theirs' };", "another account's id"],
  'back-second-payer': [STATE, "    return only && 'renews' in only && only.renews ? only : { bar: 'another-renews' };", "    const e = lines.find((l) => l.state === 'ends'); if (e?.resume) return e.resume;\n    return only && 'renews' in only && only.renews ? only : { bar: 'another-renews' };", 'another one still renews'],
  'back-says-untouched': [BACK_LIB, "  'another-renews': 'unconfirmed',", "  'another-renews': 'refused',", 'and pressed again'],
  'back-apple': [STATE, "  if (!appleClear) return { bar: 'app-store' };\n", '', 'Apple still retries'],
  'back-apple-unread': ['src/lib/entitlement.ts', 'return rows !== null && rows.every(', 'return (rows ?? []).every(', 'could not be read'],
  'back-past-due': [STATE, "  if (sub.status === 'past_due') return { bar: 'past-due' };\n  if (sub.status !== 'active' &&", "  if (sub.status !== 'past_due' && sub.status !== 'active' &&", 'past_due'],
  'back-late': [STATE, 'RESUME_CUTOFF_MS = 35 * 60 * 1000', 'RESUME_CUTOFF_MS = 5 * 60 * 1000', '34 minutes'],
  'back-price': [STATE, "  if (!proPriceId || proItemsProblem(sub.items, proPriceId)) return { bar: 'not-the-pro-price' };\n", '', 'another price'],
  'back-lost': [BACK_LIB, "if (refused && now", "if (now", 'timed out may still arrive'],
  'back-broke': [BACK_LIB, "paddleAnswered(e) && (e as { type?: string }).type === 'request_error'", 'paddleAnswered(e)', 'broke down'],
  'back-believed': [BACK_LIB, "    if (verifiablyRenewing(answer)) return", "    return", 'the end state'],
  'back-unread-after': [BACK_LIB, "return { outcome: 'unconfirmed', reason: `${id}: resume (${first}), and", "return { outcome: 'refused', reason: `${id}: resume (${first}), and", 'Paddle gone'],
  'back-hammered': [BACK_ROUTE, "  if (tooSoon(user.id, Date.now())) return", "  if (false) return", 'within ten seconds'],
  'back-says-nothing-changed': [BACK, 'let said = messages.errorUnconfirmed', 'let said = messages.errorFailed', 'claims no more'],
  'back-silent-price': [BACK, "'{price}': offer.price", "'{price}': ''", 'names the day and the price'],
  'exit-gone': [CANCEL, "          {unknown && !resumed && <p", "          {unknown && false && <p", 'could not check'],
};
const WHICH = process.env.KF_ACCOUNT_PAGE_PLANT || '';
if (WHICH === 'all') {
  const run = (name) => new Promise((ok) => {
    let out = '';
    const p = spawn(process.execPath, ['--experimental-strip-types', fileURLToPath(import.meta.url)], { env: { ...process.env, KF_ACCOUNT_PAGE_PLANT: name }, stdio: ['ignore', 'pipe', 'pipe'] });
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('exit', (code) => {
      const said = out.split('\n').filter((l) => l.startsWith('  FAIL')).map((l) => l.slice(8));
      const caught = code === 1 && / passed, [1-9]\d* failed/.test(out) && said.some((l) => l.includes(PLANTS[name][3]));
      console.log(`  ${caught ? 'caught' : 'MISSED'}  ${name}: ${said[0] ?? out.slice(-300)}`);
      ok(caught);
    });
  });
  const names = Object.keys(PLANTS);
  const got = [];
  const lanes = Math.min(8, Math.max(4, availableParallelism() - 2));
  await Promise.all(Array.from({ length: lanes }, async (_, k) => { for (let i = k; i < names.length; i += lanes) got.push(await run(names[i])); }));
  const all = got.length === names.length && got.every(Boolean);
  console.log(`${got.filter(Boolean).length} of ${names.length} planted faults caught by the check each names`);
  process.exit(all ? 0 : 1);
}
if (WHICH && !PLANTS[WHICH]) throw new Error(`unknown KF_ACCOUNT_PAGE_PLANT=${WHICH}`);
const planted = (file, text) => {
  if (!WHICH || PLANTS[WHICH][0] !== file) return text;
  const [, from, to] = PLANTS[WHICH];
  if (text.split(from).length !== 2) throw new Error(`the ${WHICH} plant does not fit ${file}`);
  return text.replace(from, () => to);
};
const read = (file) => planted(file, readFileSync(resolvePath(ROOT, file), 'utf8').replaceAll('\r\n', '\n'));

// The route's request, session and clients come from section E; nothing else here makes one.
installTsxHooks(ROOT, {
  'next/server': 'export const NextResponse = { json: (body, init) => Response.json(body, init) };',
  '@/lib/supabase/server': 'export async function createClient() { return globalThis.__kfAccount.session; }',
  '@supabase/supabase-js': 'export function createClient() { return globalThis.__kfAccount.admin; }',
  '@/lib/paddle': 'export const paddleClient = { get subscriptions() { return globalThis.__kfAccount.paddle.subscriptions; } };',
});
if (WHICH) {
  const ts = createRequire(pathToFileURL(resolvePath(ROOT, 'package.json')).href)('typescript');
  const url = pathToFileURL(resolvePath(ROOT, PLANTS[WHICH][0])).href;
  registerHooks({
    load(u, ctx, next) {
      if (u !== url) return next(u, ctx);
      const { outputText } = ts.transpileModule(read(PLANTS[WHICH][0]), { fileName: fileURLToPath(u), compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } });
      return { format: 'module', source: outputText, shortCircuit: true };
    },
  });
}
const load = (file) => import(pathToFileURL(resolvePath(ROOT, file)).href);
const { createElement: h } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');

let pass = 0;
const failures = [];
const check = (ok, name, detail) => {
  if (ok) pass += 1; else failures.push(name);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail !== undefined ? `  -- ${JSON.stringify(detail).slice(0, 300)}` : ''}`);
};
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const tight = (s) => s.replace(/\s+/g, '');

console.log('\nA. The state, and whose date');
const { sourcesFromRows } = await load('src/lib/entitlement.ts');
const { accountPlan } = await load(PLAN);
const at = (days) => new Date(Date.now() + days * 864e5).toISOString();
const PADDLE_END = at(9);
const APPLE_END = at(40);
const paddle = [{ status: 'active', current_period_end: PADDLE_END }];
const apple = [{ status: 'active', expires_at: APPLE_END }];
const LATER = at(24);
/** `lines`: what Paddle says of each subscription, as [state, day]. */
const plan = (p, a, ...lines) => {
  const sources = sourcesFromRows(p, a);
  return accountPlan({ tier: sources.paddle || sources.apple ? 'pro' : 'free', sources, paddle: lines.map(([state, paidUntil]) => ({ state, paidUntil })) });
};
const twoRows = [...paddle, { status: 'active', current_period_end: LATER }];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NONE = { isPro: true, appleOnly: false, twoSubscriptions: false, renewsAt: null, endsAt: null, untilAt: null, paddleUntil: null, paddleState: null, oneEndsAt: null, resumeAt: null };
const S = {
  free: plan([], []), pro: plan(paddle, [], ['renews', PADDLE_END]), cancelling: plan(paddle, [], ['ends', PADDLE_END]),
  apple: plan([], apple), both: plan(paddle, apple, ['renews', PADDLE_END]), bothEnding: plan(paddle, apple, ['ends', PADDLE_END]),
  unknown: plan(paddle, [], ['unknown', PADDLE_END]), bothUnknown: plan(paddle, apple, ['unknown', PADDLE_END]),
  oneEnding: plan(twoRows, [], ['ends', PADDLE_END], ['renews', LATER]), twoRenew: plan(twoRows, [], ['renews', PADDLE_END], ['renews', LATER]), twoEnd: plan(twoRows, [], ['ends', LATER], ['ends', PADDLE_END]),
};
check(same(S.free, { ...NONE, isPro: false }), 'Free: no plan, no date', S.free);
check(same(plan([{ status: 'active', current_period_end: at(-3) }], []), { ...NONE, isPro: false }), 'a Paddle period that is over: Free, and its old date is not printed');
check(same(S.pro, { ...NONE, renewsAt: PADDLE_END, paddleUntil: PADDLE_END, paddleState: 'renews' }), "Pro from Paddle: renews on Paddle's own end", S.pro);
check(same(S.cancelling, { ...NONE, endsAt: PADDLE_END, paddleUntil: PADDLE_END, paddleState: 'ends' }), 'Paddle set to end: ends, and does not also renew', S.cancelling);
check(same(S.apple, { ...NONE, appleOnly: true }), 'Pro from the App Store alone: no date at all, no Paddle line', S.apple);
check(same(S.both, { ...NONE, twoSubscriptions: true, paddleUntil: PADDLE_END, paddleState: 'renews' }), "both: two subscriptions, no date in the plan card, and the Paddle card says Paddle's own end, not Apple's later one", S.both);
check(same(S.bothEnding, { ...NONE, paddleUntil: PADDLE_END, paddleState: 'ends' }), 'both, one of them ending: the line that one is enough goes', S.bothEnding);
check(same(S.unknown, { ...NONE, untilAt: PADDLE_END, paddleUntil: PADDLE_END, paddleState: 'unknown' }), 'Paddle unknown: Pro until its end, neither "renews" nor "ends"', S.unknown);
check(same(plan(paddle, []), S.unknown), 'no answer at all (our own table could not be read): the same as unknown');
check(same(S.bothUnknown, { ...NONE, paddleUntil: PADDLE_END, paddleState: 'unknown' }), 'App Store plus an unknown Paddle: not told to drop one of them, it may be the only one that renews', S.bothUnknown);
check(same(S.oneEnding, { ...NONE, renewsAt: LATER, paddleUntil: LATER, paddleState: 'renews', oneEndsAt: PADDLE_END }), "two from Paddle, one ending: the plan renews on the OTHER one's day, and the ending one is named", S.oneEnding);
check(same(S.twoRenew, { ...NONE, twoSubscriptions: true, paddleUntil: LATER, paddleState: 'renews' }), 'two from Paddle, both renewing: the line that one is enough, no date', S.twoRenew);
check(same(S.twoEnd, { ...NONE, endsAt: LATER, paddleUntil: LATER, paddleState: 'ends' }), 'two from Paddle, both ending: Pro ends on the LAST day', S.twoEnd);
{
  const mixed = plan(twoRows, [], ['ends', PADDLE_END], ['unknown', LATER]);
  check(same(mixed, { ...NONE, untilAt: LATER, paddleUntil: LATER, paddleState: 'unknown' }), 'one ending, the other unknown: unknown as a whole, until the later day', mixed);
  const three = plan([...twoRows, { status: 'active', current_period_end: at(30) }], [], ['ends', PADDLE_END], ['ends', at(30)], ['renews', LATER]);
  check(three.renewsAt === LATER && three.oneEndsAt === null && plan(twoRows, apple, ['ends', PADDLE_END], ['renews', LATER]).oneEndsAt === null, '"one of your two subscriptions" is not said of three', three);
}
const twoPaddle = sourcesFromRows([...paddle, { status: 'canceled', current_period_end: at(90) }], []);
check(twoPaddle.paddleEndsAt === PADDLE_END, "a cancelled Paddle row's date is not the renewal date", twoPaddle);

console.log('\nB. The page, in every state');
const PP = await load('src/components/platform/PlatformProvider.tsx');
const IP = await load('src/components/iap/IapProvider.tsx');
const { SettingsPanel } = await load(PANEL);
const i18n = await load('src/lib/i18n/index.ts');
const { planFigures } = await load('src/lib/plans/plan-figures.ts');
const limits = await load('src/lib/limits.ts');
const { DAILY_CAPS } = await load('src/lib/rate-limit.ts');
globalThis.__tsxHooksPathname = '/en/dashboard/settings';
const FIG = { free: [limits.FREE_LIMITS.knowledge_bases, limits.FREE_LIMITS.documents, DAILY_CAPS.free.query, DAILY_CAPS.free.upload, DAILY_CAPS.free.summary, DAILY_CAPS.free.quiz], pro: [limits.PRO_LIMITS.knowledge_bases, limits.PRO_LIMITS.documents, DAILY_CAPS.pro.query, DAILY_CAPS.pro.upload, DAILY_CAPS.pro.summary, DAILY_CAPS.pro.quiz] };
check(planFigures('pro').subjects === FIG.pro[0], 'planFigures reads the limits code');
const DAY = '25 Oct 2026';
for (const locale of ['en', 'ar']) {
  const t = i18n.useTranslation(locale);
  const s = t.dashboard.settings;
  const iap = t.dashboard.iap;
  const labels = { title: s.title, free: s.free, preferences: s.preferences, language: s.language, appearance: t.nav.appearance, themeDark: t.nav.themeDark, themeLight: t.nav.themeLight, helpLegal: s.helpLegal, privacyPolicy: s.privacyPolicy, terms: s.terms, support: s.support, supportDesc: s.supportDesc };
  const page = (state, surface, { preview = true } = {}) => {
    const v = S[state];
    const web = surface === 'web';
    const el = h(SettingsPanel, {
      email: 'student@example.com', isPro: v.isPro, renewsOn: v.renewsAt && DAY, cancelsOn: v.endsAt && DAY, untilOn: v.untilAt && DAY, twoSubscriptions: v.twoSubscriptions,
      upgradeHref: web ? `/${locale}/pricing` : null, iapMarked: surface === 'app2', locale, pathname: `/${locale}/dashboard/settings`, privacyHref: `/${locale}/privacy`, termsHref: `/${locale}/terms`,
      supportEmail: 'support@example.com', labels, subscriptionCard: v.isPro ? h('div', { id: 'subscription' }) : null, deleteCard: h('div', { id: 'delete' }), signOutRow: h('div', { id: 'out' }),
    });
    const inner = surface === 'app2' ? h(IP.IapProvider, { userId: '00000000-0000-4000-8000-000000000001', offer: !v.isPro, locale, offerLabel: iap.offerButton, preview }, el) : el;
    return renderToStaticMarkup(h(PP.PlatformProvider, web ? { platform: 'web' } : { platform: 'native', shell: surface === 'app2' ? 2 : 1 }, inner));
  };
  const cut = (html) => /<section data-kf-plan-card[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
  const numbers = (html, attr) => [...html.matchAll(new RegExp(`${attr}="(\\w+)"[^>]*>([^<]*)<`, 'g'))].map((m) => Number(/\d+/.exec(m[2])[0]));
  for (const surface of ['web', 'app2', 'app1']) for (const state of Object.keys(S)) {
    const html = page(state, surface);
    const card = cut(html);
    const words = tight(text(card));
    const has = (x) => words.includes(tight(x));
    const v = S[state];
    const id = `${locale}, ${surface === 'app1' ? 'build 8' : surface === 'app2' ? 'shell 2' : 'the web'}, ${state}`;
    const plain = surface === 'app1';
    if (!v.isPro && plain) {
      check(card === '' && !purchaseViolation(kfPurchaseHtml(html, 1)), `${id}: build 8 names no plan and no purchase`, kfPurchaseHtml(html, 1).words);
      continue;
    }
    const email = html.indexOf('data-kf-account-email');
    const at0 = html.indexOf('data-kf-plan-card');
    check(email > 0 && at0 > email && !html.slice(email, at0).includes('kf-card') && (html.match(/data-kf-plan-card/g) || []).length === 1, `${id}: the plan is the first card under the email, once`);
    const rest = ['id="subscription"', 'role="radiogroup"', `/${locale}/privacy`, 'id="out"', 'id="delete"'].filter((x) => v.isPro || x !== 'id="subscription"').map((x) => html.indexOf(x));
    check(rest.every((x, i) => x > (i ? rest[i - 1] : at0)), `${id}: then the subscription, the preferences, help, sign-out and deletion, in this order`, rest);
    check(same(numbers(card, 'data-kf-plan-pro'), plain ? [] : FIG.pro) && same(numbers(card, 'data-kf-plan-now'), v.isPro ? [] : FIG.free), `${id}: the figures are the limits code's own`, [numbers(card, 'data-kf-plan-now'), numbers(card, 'data-kf-plan-pro')]);
    if (v.isPro) {
      const line = v.endsAt ? `${s.cancels} ${DAY}` : v.renewsAt ? `${s.renews} ${DAY}` : v.untilAt ? `${s.cancelSubscription.keepsAccess} ${DAY}` : null;
      check(has(iap.active) && (line ? has(line) : !card.includes('data-kf-plan-date') && !has(DAY)) && has(s.twoSubscriptions) === (v.twoSubscriptions && !plain) && !has(s.upgrade) && !card.includes('<a '), `${id}: that Pro is on, ${line ? `"${line}"` : 'no date'}${v.twoSubscriptions && !plain ? ', and that one subscription is enough' : ''}; nothing to buy`, text(card));
    } else {
      const href = surface === 'web' ? `/${locale}/pricing` : `/${locale}/dashboard/pro`;
      check(same([...card.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), [href]) && has(surface === 'web' ? s.upgrade : iap.offerButton) && has(s.now) && has(iap.givesHeading), `${id}: one button, to the ${surface === 'web' ? 'plans page' : 'paywall inside the app'}, under "${s.now}" and "${iap.givesHeading}"`);
      check(has(iap.lead.split('{n}').join(String(Math.min(...FIG.pro.slice(3))))) && !/[{}]/.test(text(card)), `${id}: the lead is drawn with the smallest of Pro's uploads, summaries and quizzes`);
      check(has(t.pricing.pro.price) === (surface === 'web'), `${id}: ${surface === 'web' ? "the price, the pricing page's own" : 'no price'}`);
    }
    check(html.includes('data-kf-plan-free') === (surface === 'web' && !v.isPro), `${id}: "${s.free}" beside the email ${surface === 'web' && !v.isPro ? 'is there' : 'is not (the app names no plan)'}`);
    if (surface === 'app2') check(!purchaseViolation(kfPurchaseHtml(html, 2)), `${id}: no purchase word outside data-kf-iap, no purchase address`, kfPurchaseHtml(html, 2));
    else check(!html.includes('data-kf-iap'), `${id}: no data-kf-iap mark`);
  }
  // The card under the plan: what it adds, and that the way out is there in every state but "ends".
  const { CancelSubscriptionCard } = await load(CANCEL);
  const c = s.cancelSubscription;
  for (const surface of ['web', 'app2', 'app1']) for (const state of Object.keys(S).filter((k) => S[k].paddleState)) {
    const v = S[state];
    const card = h(CancelSubscriptionCard, { labels: c, accessUntil: DAY, alreadyScheduled: v.paddleState === 'ends', unknown: v.paddleState === 'unknown', oneEndsOn: v.oneEndsAt && '10 Oct 2026' });
    const html = renderToStaticMarkup(h(PP.PlatformProvider, surface === 'web' ? { platform: 'web' } : { platform: 'native', shell: surface === 'app2' ? 2 : 1 }, surface === 'app2' ? h('div', { 'data-kf-iap': 'subscription' }, card) : card));
    const has = (x) => tight(text(html)).includes(tight(x));
    const want = v.paddleState === 'unknown' ? 'that Paddle could not check it' : v.oneEndsAt ? 'which day the other one ends' : 'no more than before';
    check(has(c.unknownState) === (v.paddleState === 'unknown') && has(c.oneEnding.replace('{date}', '10 Oct 2026')) === !!v.oneEndsAt && !html.includes('{date}') && has(c.openButton) === (v.paddleState !== 'ends') && has(c.done) === (v.paddleState === 'ends') && (surface !== 'app2' || !purchaseViolation(kfPurchaseHtml(html, 2))), `${locale}, ${surface}, ${state}: the subscription card says ${want}, ${v.paddleState === 'ends' ? 'and has no button' : 'and keeps the cancel button'}${v.paddleState === 'unknown' ? ' ("we could not check")' : ''}`, text(html));
  }
  const server = page('free', 'app2', { preview: false });
  check(/<div data-kf-iap="plan" data-kf-plan-offer="">/.test(server) && !server.includes('data-kf-plan-offer-preview'), `${locale}: the server markup at shell 2 holds the card under the gate, not as a preview: hidden in the Android shell`);
}

console.log('\nC. The seven strings');
{
  const { ar } = await load('src/lib/i18n/locales/ar.ts');
  const { en } = await load('src/lib/i18n/locales/en.ts');
  const hex = (str) => [...str].map((c) => c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(' ');
  const WANT = {
    now: ['Now', '0627 0644 0622 0646'],
    twoSubscriptions: ['You have two Pro subscriptions. You only need one.', '0644 062F 064A 0643 0020 0627 0634 062A 0631 0627 0643 0627 0646 0020 0641 064A 0020 0627 0644 0627 062D 062A 0631 0627 0641 064A 060C 0020 0648 064A 0643 0641 064A 0643 0020 0648 0627 062D 062F 0020 0645 0646 0647 0645 0627 002E'],
    cancels: ['Ends on', '064A 0646 062A 0647 064A 0020 0641 064A'],
    renews: ['Renews', '064A 062A 062C 062F 062F 0020 0641 064A'],
  };
  const { createHash } = await import('node:crypto');
  const md5 = (str) => createHash('md5').update([...str].map((x) => `U+${x.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ')).digest('hex');
  // Approved 2026-12-26 (docs/copy/ARABIC_STRINGS_app_v25.md): the md5 of the Arabic's code points, "U+062A U+0639 ...".
  const WANT25 = {
    unknownState: ['We could not check your subscription just now. If you already cancelled it, it stays cancelled.', 'c401565168a602006765360ae21798f5'],
    oneEnding: ['One of your two subscriptions ends on {date}. The other one still renews.', 'e2e2ec8795c89d442960e25de54be5be'],
    errorUnconfirmed: ['We could not confirm the change. Reload the page in a moment to see your subscription.', 'db58058b53b9d895fbb5ab547e682389'],
  };
  // Approved 2026-12-26 (docs/copy/ARABIC_STRINGS_app_v26.md), read the same way.
  const WANT26 = {
    openButton: ['Resume subscription', 'a5b2ce3216dc18ed0d7d64865659308d'],
    confirmPrompt: ['Resume your subscription? It will renew on {date}, and you will pay {price} a month until you cancel it.', '35173f39729f17952488837c23edefd8'],
    confirmButton: ['Yes, resume it', 'cbe2ff0d92a76aa1a7576f35a699b660'],
    keepButton: ['Not now', '1a8972e5d9532881e6a60dbb2b2c05c2'],
    working: ['Resuming\u2026', '9264e62cb3eec92a6268d35a5cd930f0'],
    done: ['Your subscription is back. It will renew automatically.', '28c76e37dcdf7a3b3b3512ccd4fcdbc3'],
  };
  check(same(Object.keys(en.dashboard.settings.resumeSubscription), Object.keys(WANT26)), 'resumeSubscription holds the six approved keys and no other');
  for (const [k, [e, a]] of Object.entries(WANT26)) check(en.dashboard.settings.resumeSubscription[k] === e && md5(ar.dashboard.settings.resumeSubscription[k]) === a, `dashboard.settings.resumeSubscription.${k}: the approved English, and the approved Arabic by code points`, md5(ar.dashboard.settings.resumeSubscription[k]));
  for (const [k, [e, a]] of Object.entries(WANT25)) check(en.dashboard.settings.cancelSubscription[k] === e && md5(ar.dashboard.settings.cancelSubscription[k]) === a, `dashboard.settings.cancelSubscription.${k}: the approved English, and the approved Arabic by code points`, md5(ar.dashboard.settings.cancelSubscription[k]));
  for (const [k, [e, a]] of Object.entries(WANT)) check(en.dashboard.settings[k] === e && hex(ar.dashboard.settings[k]) === a, `dashboard.settings.${k}: the approved English, and the approved Arabic by code points`, [en.dashboard.settings[k], hex(ar.dashboard.settings[k])]);
}

console.log('\nD. The source');
{
  const css = read('src/app/globals.css').replace(/\/\*[\s\S]*?\*\//g, '');
  check(/(^|\n)html:not\(\[data-kf-store\]\) \[data-kf-plan-offer\]:not\(\[data-kf-plan-offer-preview\]\) \{\n  display: none;\n\}/.test(css), "globals.css hides the iPhone's card until the store plugin has answered (html[data-kf-store], the head's boot script)");
  const store = read(STORE);
  check(/if \(!iap \|\| !iap\.offer\) return null;\n  if \(ready && !call && !iap\.preview\) return null;/.test(store) && /onClick=\{\(\) => noteIapSource\('settings'\)\}/.test(store), 'it goes where no plugin answered, and for a student who has just paid; its link notes "settings"');
  check(!/^'use client'/m.test(read(CARD)), 'the card itself is drawn on the server');
  const cancel = read(CANCEL);
  const ok = cancel.slice(cancel.indexOf('if (response.ok) {'), cancel.indexOf('// A PARTIAL CANCELLATION'));
  check(/const redraw = useRedraw\(\);/.test(cancel) && (cancel.match(/\bredraw\(\)/g) || []).length === 2 && /setDone\(true\);[\s\S]*redraw\(\);\n      return;/.test(ok) && /function onResumed\(\) \{[^}]*redraw\(\);\n  \}/.test(cancel), 'a full cancellation, and one taken back, ask for the page again (useRedraw), and nothing else does: a partial one keeps its error and its second try');
  const back = read(BACK);
  check((back.match(/messages\.errorFailed/g) || []).length === 1 && /let said = messages\.errorUnconfirmed;/.test(back) && /if \(body\.error === 'ResumeRefused' \|\| body\.error === 'ResumeNotHere' \|\| body\.error === 'Unauthorized'\) said = messages\.errorFailed;/.test(back), 'the way back claims no more than it knows: "nothing was changed" for a refusal alone, "could not confirm" for anything lost, unreadable or unnamed');
  const page = read('src/app/[locale]/dashboard/settings/page.tsx');
  check(/const plan = accountPlan\(\{ tier, sources, paddle, appleClear \}\)/.test(page) && /untilOn=\{written\(plan\.untilAt\)\}/.test(page) && /alreadyScheduled=\{plan\.paddleState === 'ends'\}\s+unknown=\{plan\.paddleState === 'unknown'\}\s+oneEndsOn=\{written\(plan\.oneEndsAt\)\}/.test(page) && /renewsOn=\{written\(plan\.renewsAt\)\}/.test(page) && /cancelsOn=\{written\(plan\.endsAt\)\}/.test(page) && /accessUntil=\{written\(plan\.paddleUntil\)\}/.test(page) && !/expiresAt/.test(page), "the page prints accountPlan's dates and never the entitlement's latest one");
  const said = cancel.slice(cancel.indexOf('async function confirmUnguarded'), cancel.indexOf('const scheduled ='));
  check((said.match(/labels\.errorFailed/g) || []).length === 1 && /body\.error === 'CancelFailed' \|\| body\.error === 'Unauthorized'\) \{[^}]*setError\(labels\.errorFailed\)/.test(said) && (said.match(/setError\(labels\.errorUnconfirmed\)/g) || []).length === 2, 'the card says "nothing was changed" only when the route says so: a lost or unreadable answer is "could not confirm"');
  check(/iapMarked=\{iap\}/.test(page) && /upgradeHref=\{purchaseLinksAllowed\(await currentPlatform\(\)\)/.test(page), 'the real page passes the shell and the gate the request names');
}

console.log("\nE. Paddle's answers, one per subscription");
{
  const { Paddle } = await import(pathToFileURL(resolvePath(ROOT, 'node_modules/@paddle/paddle-node-sdk/dist/esm/index.esm.node.js')).href);
  const { readEntitlementDetail } = await load('src/lib/entitlement.ts');
  const { readPaddleLines, PADDLE_TIMEOUT_MS } = await load(STATE);
  const { scheduleSubscriptionCancellation } = await load(CANCEL_LIB);
  const UID = '00000000-0000-4000-8000-000000000001';
  const LIMIT = 400;
  // PADDLE: `subs` is what it holds; `fault(id, asked)` is how it fails, `asked` "cancel" or "get":
  //   'down' the connection drops; 'hang' it accepts and never answers; 'lost' it does what was asked, then drops;
  //   'refuse' the API key is not accepted.
  let subs = {};
  let fault = () => null;
  let asked = [];
  const PRO = 'pri_pro_stub';
  process.env.PADDLE_PRO_PRICE_ID = PRO;
  let owner = UID;
  const paddleServer = createServer(async (req, res) => {
    let sent = '';
    for await (const d of req) sent += d;
    const [, , id, action] = req.url.split('/');
    const what = action === 'cancel' ? 'cancel' : req.method === 'PATCH' ? 'patch' : 'get';
    asked.push(`${what} ${id}`);
    const f = fault(id, what, asked);
    const say = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ...body, meta: { request_id: 'stub' } })); };
    const refuse = (status, code) => say(status, { error: { type: 'request_error', code, detail: `stub: ${code}` } });
    if (f === 'hang') return;
    if (f === 'down') return req.socket.destroy();
    if (f === 'refuse') return refuse(403, 'forbidden');
    const s = subs[id];
    if (!s) return refuse(404, 'not_found');
    if (what === 'cancel') {
      if (s.status === 'canceled') return refuse(400, 'subscription_is_canceled_action_invalid');
      if (s.locked) return refuse(400, 'subscription_locked_renewal');
      s.scheduled_change = { action: 'cancel', effective_at: s.end, resume_at: null };
    }
    if (what === 'patch') {
      if (sent !== '{"scheduled_change":null}') return refuse(400, `stub_unexpected_body ${sent}`);
      if (s.status === 'canceled') return refuse(400, 'subscription_update_when_canceled');
      if (s.locked) return refuse(409, 'subscription_locked_renewal');
      if (f !== 'ignored' && f !== 'broke') { s.scheduled_change = null; s.next_billed_at = s.end; }
      if (f === 'broke') return say(500, { error: { type: 'api_error', code: 'internal_error', detail: 'stub: broke down' } });
    }
    if (f === 'lost') return req.socket.destroy();
    say(200, { data: { id, custom_data: { user_id: owner }, next_billed_at: s.scheduled_change ? null : s.end, items: [{ status: 'active', quantity: 1, recurring: true, price: { id: PRO, unit_price: { amount: '999', currency_code: 'USD' }, quantity: { minimum: 1, maximum: 1 } }, product: { id: 'pro_stub', name: 'stub' } }], billing_cycle: { interval: 'month', frequency: 1 }, ...s } });
  });
  await new Promise((ok) => paddleServer.listen(0, '127.0.0.1', ok));
  const client = new Paddle('stub-key-not-real', { environment: `http://127.0.0.1:${paddleServer.address().port}`, logLevel: 'none' });
  const db = (rows, appleRows = [], error = null) => ({ from: (t) => ({ select: () => ({ eq: () => Promise.resolve(error ? { data: null, error } : { data: t === 'subscriptions' ? rows : appleRows, error: null }) }) }) });
  const row = (id, end, status = 'active') => ({ paddle_subscription_id: id, status, current_period_end: end });
  const sub = (end, ending = false, more = {}) => ({ status: 'active', end, scheduled_change: ending ? { action: 'cancel', effective_at: end, resume_at: null } : null, ...more });
  const logs = [];
  const realError = console.error;
  console.error = (...a) => { logs.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
  const reset = (s, f = () => null) => { subs = s; fault = f; asked = []; logs.length = 0; };
  /** Settings' own steps: the entitlement, Paddle, the plan. */
  const visit = async (rows, appleRows = []) => {
    const { entitlement: { tier }, sources } = await readEntitlementDetail(db(rows, appleRows), UID);
    const lines = await readPaddleLines(db(rows), client, UID, LIMIT);
    return accountPlan({ tier, sources, paddle: lines });
  };
  /** The answer, or 'still waiting' long after the limit. */
  const within = (work) => Promise.race([work, new Promise((ok) => setTimeout(() => ok('still waiting'), LIMIT * 8))]);
  const A = at(9);
  const B = at(24);
  const one = [row('sub_a', A)];
  const two = [row('sub_a', A), row('sub_b', B)];
  const neither = (v) => v.renewsAt === null && v.endsAt === null && v.untilAt === A && v.paddleState === 'unknown';

  reset({ sub_a: sub(A) });
  let v = await visit(one);
  check(v.renewsAt === A && v.endsAt === null, 'control: Paddle answers, it renews', v);
  reset({ sub_a: sub(A, true) });
  v = await visit(one);
  check(v.endsAt === A && v.renewsAt === null && logs.length === 0, 'control: Paddle answers, it is cancelled, nothing is logged', v);

  reset({ sub_a: sub(A, true) }, () => 'down');
  v = await visit(one);
  check(neither(v), 'F1: cancelled, and Paddle is down: the page does not say "Renews" (nor "Ends on")', v);
  check(logs.length === 1 && logs[0].includes('[subscription-state-unknown]') && logs[0].includes('sub_a') && !logs[0].includes('stub-key'), 'F1: the failed ask is logged, once, with no key in it', logs);
  reset({ sub_a: sub(A, true) }, () => 'refuse');
  v = await visit(one);
  check(neither(v) && logs.length === 1, 'F1: the same when Paddle refuses the API key', [v, logs]);
  reset({ sub_a: sub(A, true) }, () => 'hang');
  const from = Date.now();
  v = await within(visit(one));
  check(v !== 'still waiting' && neither(v) && Date.now() - from < LIMIT * 4 && PADDLE_TIMEOUT_MS === 4000, 'F1b: Paddle accepts and never answers: the page is drawn after the limit (4 s for a student), saying the same', [v, Date.now() - from]);

  reset({ sub_a: sub(A, true), sub_b: sub(B) });
  v = await visit(two);
  check(v.renewsAt === B && v.endsAt === null && v.paddleState === 'renews' && v.oneEndsAt === A, 'F2: one of two is cancelled: the plan renews with the other, which can still be cancelled', v);
  reset({ sub_a: sub(A, true), sub_b: sub(B) }, (id) => (id === 'sub_b' ? 'hang' : null));
  v = await within(visit(two));
  check(v.untilAt === B && v.paddleState === 'unknown' && v.renewsAt === null && v.endsAt === null, 'F2: and when only the other one could not be read, unknown until the later day', v);
  // The other one went past_due, its period is over (it grants nothing), and Paddle may still charge it.
  const owing = [row('sub_a', A), row('sub_b', at(-2), 'past_due')];
  reset({ sub_a: sub(A, true), sub_b: sub(at(-2), false, { status: 'past_due' }) });
  v = await visit(owing);
  check(v.paddleState === 'renews' && v.untilAt === A && v.oneEndsAt === A && !v.renewsAt && !v.endsAt, 'F2: the other one is past_due and its period is over: it keeps the cancel button, and its past day is not printed', v);
  reset({ sub_a: sub(A, true), sub_b: sub(at(-2)) }, (id) => (id === 'sub_b' ? 'down' : null));
  v = await visit(owing);
  check(v.paddleState === 'unknown' && v.untilAt === A && logs.length === 1, 'F2: the same when Paddle could not be asked about it', v);
  reset({ sub_a: sub(A, true), sub_b: { ...sub(at(-2)), status: 'canceled' } });
  v = await visit(owing);
  check(v.paddleState === 'ends' && v.endsAt === A, 'F2: and once Paddle has ended it, the plan ends', v);
  reset({ sub_a: sub(A) });
  v = await visit([row('sub_a', A), row('sub_old', at(-30), 'canceled')]);
  check(v.renewsAt === A && same(asked, ['get sub_a']), 'an old cancelled row costs no request', [v, asked]);
  reset({ sub_a: sub(A, true), sub_b: sub(B, true) });
  v = await visit(two);
  check(v.endsAt === B && v.paddleState === 'ends', 'two ending: Pro ends on the LAST day', v);
  reset({}, () => 'down');
  v = await visit(one, [{ status: 'active', expires_at: at(40) }]);
  check(v.twoSubscriptions === false && v.paddleState === 'unknown' && !v.renewsAt && !v.endsAt && !v.untilAt, 'the App Store and an unknown Paddle: the student is not told to drop one', v);
  reset({ sub_a: { ...sub(A), status: 'canceled' } });
  v = await visit(one);
  check(v.endsAt === A, 'ended at Paddle before our row says so: ends', v);
  reset({ sub_a: sub(A, false, { scheduled_change: { action: 'pause', effective_at: A, resume_at: null } }) });
  v = await visit(one);
  check(neither(v), 'a scheduled pause is neither a renewal nor an end', v);
  reset({});
  const unread = await readPaddleLines(db([], [], { message: 'stub: unreadable' }), client, UID, LIMIT);
  check(same(unread, []) && logs.length === 1 && asked.length === 0, 'our own table unreadable: no answer, logged, Paddle not asked', [unread, logs]);

  /** The route itself, on the same rows. */
  const { POST } = await load(ROUTE);
  const press = async (rows) => {
    globalThis.__kfAccount = { session: { auth: { getUser: async () => ({ data: { user: { id: UID } } }) } }, admin: db(rows), paddle: client };
    const r = await POST();
    return { status: r.status, ...(await r.json()) };
  };
  const cancel = (rows) => scheduleSubscriptionCancellation(db(rows), client, UID, LIMIT);
  const back = [row('sub_old', null, 'canceled'), row('sub_new', B)];
  const ended = { ...sub(at(-30)), status: 'canceled' };
  let r;
  reset({ sub_old: ended, sub_new: sub(B) });
  r = await cancel(back);
  check(r.ok && r.scheduled === 1 && same(asked, ['cancel sub_new']), 'F3: a student who left and came back cancels: done, and the old subscription is not asked about', [r, asked]);
  reset({ sub_old: ended, sub_new: sub(B) });
  r = await press(back);
  check(r.status === 200 && r.canceled === true, 'F3: the route answers done, not that something "is still billing"', r);
  reset({ sub_a: ended, sub_b: sub(B) });
  r = await cancel(two);
  check(r.ok && r.scheduled === 2 && r.effectiveAt === B, 'F3: and one our row still calls active but Paddle has ended counts as done', r);

  reset({ sub_a: sub(A) }, (id, what) => (what === 'cancel' ? 'lost' : 'down'));
  r = await cancel(one);
  check(!r.ok && r.unconfirmed === 1 && r.failed === 0 && r.scheduled === 0 && subs.sub_a.scheduled_change?.action === 'cancel', 'F4: Paddle holds the cancellation and both answers are lost: unconfirmed, not failed', r);
  reset({ sub_a: sub(A) }, (id, what) => (what === 'cancel' ? 'lost' : 'down'));
  r = await press(one);
  check(r.status === 500 && r.error === 'CancelUnconfirmed' && /^KF-/.test(r.reference) && logs.length === 1 && logs[0].includes('[subscription-cancel-unconfirmed]') && !JSON.stringify(r).includes('sub_a'), 'F4: the route says "could not confirm", with a reference and no subscription id, and logs it', [r, logs]);
  reset({ sub_a: sub(A) }, (id, what) => (what === 'cancel' ? 'lost' : null));
  r = await cancel(one);
  check(r.ok && r.effectiveAt === A, 'F4: only the first answer lost: the read finds the cancellation, done', r);
  reset({ sub_a: sub(A) }, (id, what) => (what === 'cancel' ? 'hang' : null));
  r = await within(cancel(one));
  check(r !== 'still waiting' && !r.ok && r.unconfirmed === 1 && r.failed === 0, 'F4: a cancel that timed out may still arrive: a read that shows nothing yet does not make it "failed"', r);
  reset({ sub_a: sub(A, false, { locked: true }) });
  r = await press(one);
  check(r.status === 500 && r.error === 'CancelFailed' && r.failed === 1, 'Paddle refused, and a read shows nothing pending: failed, "nothing was changed"', r);
  reset({ sub_a: sub(A), sub_b: sub(B, false, { locked: true }) });
  r = await press(two);
  check(r.error === 'CancelPartial' && r.scheduled === 1 && r.failed === 1 && r.total === 2, 'one done, one refused: still partial, with its counts', r);
  reset({ sub_a: sub(A), sub_b: sub(B) }, (id) => (id === 'sub_b' ? 'down' : null));
  r = await press(two);
  check(r.error === 'CancelUnconfirmed' && r.scheduled === 1 && r.failed === 0, 'one done, one not known: "could not confirm", never that it "is still billing"', r);
  reset({});
  r = await press([row(null, A)]);
  check(r.status === 409 && r.error === 'CancelElsewhere' && asked.length === 0, 'Pro with no Paddle id: still "elsewhere"', r);
  const mixed = [row(null, B), row('sub_a', A)];
  reset({ sub_a: sub(A) });
  r = await press(mixed);
  check(r.error === 'CancelElsewhere' && r.scheduled === 1, 'no Paddle id beside one that was cancelled: "elsewhere", what could be is set to end', r);
  reset({ sub_a: sub(A) }, () => 'down');
  r = await press(mixed);
  check(r.error === 'CancelUnconfirmed', 'F4: beside one whose answer was lost: "could not confirm", not that it "has already been set to end"', r);
  reset({ sub_a: sub(A, false, { locked: true }) });
  r = await press(mixed);
  check(r.error === 'CancelFailed', 'beside one Paddle refused: failed, not that it "has already been set to end"', r);

  console.log('\nF. Taking a cancellation back');
  const { POST: RESUME } = await load(BACK_ROUTE);
  const { resumeSubscription } = await load(BACK_LIB);
  const { RESUME_CUTOFF_MS } = await load(STATE);
  const realLog = console.log;
  const notes = [];
  let n = 0;
  let agent = '';
  /** The route as a browser calls it: a new student each time (the limit is theirs), unless `again`. */
  const back1 = async (rows, { apple: appleRows = [], appleError = null, again = false, signedIn = true, body } = {}) => {
    if (!again) owner = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    const mine = owner;
    const seen = [];
    globalThis.__kfAccount = {
      session: { auth: { getUser: async () => ({ data: { user: signedIn ? { id: mine } : null } }) }, from: (t) => ({ select: () => ({ eq: (col, v) => { seen.push(`${t}.${col}=${v === mine}`); return Promise.resolve(t === 'subscriptions' ? { data: rows, error: null } : { data: appleError ? null : appleRows, error: appleError }); } }) }) },
      get admin() { throw new Error('the way back must not use the service role'); },
      paddle: client,
    };
    notes.length = 0;
    console.log = (...a) => notes.push(a.join(' '));
    const res = await RESUME(new Request('http://stub.invalid/api/account/subscription/resume', { method: 'POST', body, headers: agent ? { 'user-agent': agent } : {} })).finally(() => { console.log = realLog; });
    return { status: res.status, ...(await res.json()), seen };
  };
  const patches = () => asked.filter((x) => x.startsWith('patch'));
  const ending = () => ({ sub_a: sub(A, true) });
  const refused = (x) => x.status === 409 && x.error === 'ResumeRefused' && /^KF-/.test(x.reference) && patches().length === 0 && !JSON.stringify(x).includes('sub_');
  const offered = async (rows, appleRows, appleError) => {
    const d = db(rows, appleRows);
    const from = d.from;
    d.from = (t) => (t === 'apple_subscriptions' && appleError ? { select: () => ({ eq: () => Promise.resolve({ data: null, error: appleError }) }) } : from(t));
    const { entitlement: { tier }, sources, appleClear } = await readEntitlementDetail(d, owner);
    return accountPlan({ tier, sources, appleClear, paddle: await readPaddleLines(d, client, owner, LIMIT) }).resumeAt;
  };

  reset(ending());
  owner = UID;
  check((await offered(one)) === A && patches().length === 0, 'one subscription, set to end: the page offers the way back, with the day it would renew', asked);
  reset(ending());
  r = await back1(one);
  check(r.status === 200 && r.resumed === true && same(asked, ['get sub_a', 'patch sub_a']) && subs.sub_a.scheduled_change === null && notes.some((x) => x.startsWith('[subscription-resume-resumed]')), 'resume: Paddle is asked once to drop the scheduled change, and it renews', [r, asked, logs]);
  check(r.seen.length === 3 && r.seen.every((x) => x.endsWith('user_id=true')), "only the session's own rows are read, with the student's own client", r.seen);
  r = await back1(one, { again: true });
  check(r.status === 429 && r.error === 'ResumeTooSoon' && asked.length === 2, 'the same student within ten seconds: refused, and Paddle is not asked', [r, asked]);
  reset({ sub_a: sub(A) });
  r = await back1(one);
  check(r.status === 200 && r.resumed === true && patches().length === 0, 'a repeat, later or in a second tab: it renews already, nothing is sent', [r, asked]);
  reset(ending());
  r = await back1(one, { body: JSON.stringify({ subscriptionId: 'sub_other', user_id: 'x' }) });
  check(r.status === 200 && same(patches(), ['patch sub_a']), 'an id in the body is not read', [r, asked]);

  reset(ending(), (id, what) => (what === 'patch' ? 'lost' : null));
  r = await back1(one);
  check(r.status === 200 && r.resumed === true && same(asked, ['get sub_a', 'patch sub_a', 'get sub_a']), 'the answer is lost and Paddle took it: one read finds it, done, and no second change is sent', [r, asked]);
  reset(ending(), (id, what, all) => (what === 'patch' ? 'lost' : all.length > 1 ? 'down' : null));
  r = await back1(one);
  check(r.status === 500 && r.error === 'ResumeUnconfirmed' && logs.length === 1 && logs[0].includes('[subscription-resume-unconfirmed]') && logs[0].includes(r.reference) && !JSON.stringify(r).includes('sub_a') && !logs[0].includes('stub-key'), 'the answer is lost and then Paddle gone: "could not confirm", with a reference, logged, no id in the answer', [r, logs]);
  reset(ending(), (id, what) => (what === 'patch' ? 'hang' : null));
  owner = UID;
  r = await within(resumeSubscription(db(one), client, UID, true, LIMIT));
  check(r.outcome === 'unconfirmed' && patches().length === 1, 'a change that timed out may still arrive: a read that shows the cancellation does not make it "nothing was changed"', r);
  reset(ending(), (id, what) => (what === 'patch' ? 'broke' : null));
  r = await back1(one);
  check(r.error === 'ResumeUnconfirmed', 'Paddle itself broke down on it: "could not confirm"', r);
  reset(ending(), (id, what) => (what === 'patch' ? 'ignored' : null));
  r = await back1(one);
  check(r.error === 'ResumeUnconfirmed', 'Paddle answers yes and the change is still there: the end state is the test, not the answer', r);

  reset(ending(), () => 'down');
  r = await back1(one);
  check(r.status === 503 && r.error === 'ResumeUnread' && patches().length === 0 && (await offered(one)) === null, 'Paddle gone before anything was sent: "could not check", nothing sent, and not offered', [r, asked]);
  reset({ sub_a: { ...sub(A), status: 'canceled' } });
  r = await back1(one);
  check(r.status === 409 && r.error === 'ResumeEnded' && patches().length === 0 && (await offered(one)) === null, 'already ended at Paddle: only a new subscription, nothing sent, not offered', [r, asked]);
  reset(ending(), (id, what) => { if (what === 'patch') { subs.sub_a.status = 'canceled'; subs.sub_a.scheduled_change = null; } return null; });
  r = await back1(one);
  check(r.error === 'ResumeEnded', 'it ended between the read and the change: the same', r);
  reset({ sub_a: sub(A, true, { locked: true }) });
  r = await back1(one);
  check(r.status === 409 && r.error === 'ResumeRefused' && patches().length === 1, 'locked by Paddle, and a read shows it still set to end: refused, nothing changed', r);

  const minutes = (m) => new Date(Date.now() + m * 60e3).toISOString();
  for (const [m, open] of [[34, false], [36, true]]) {
    const end = minutes(m);
    reset({ sub_a: sub(end, true) });
    r = await back1([row('sub_a', end)]);
    const page = (reset({ sub_a: sub(end, true) }), await offered([row('sub_a', end)]));
    check(RESUME_CUTOFF_MS === 35 * 60e3 && (open ? r.resumed === true && page === end : r.error === 'ResumeRefused' && page === null), `${m} minutes before the end: ${open ? 'offered and taken' : 'neither offered nor taken'}`, [r, page]);
  }
  /** Refused by the route with nothing sent, and not offered by the page. */
  const never = async (why, state, rows, opts = {}) => {
    reset(state());
    const x = await back1(rows, opts);
    const ok = refused(x);
    reset(state());
    const page = await offered(rows, opts.apple, opts.appleError);
    check(ok && page === null, `${why}: refused, nothing sent, not offered`, [x, page]);
  };
  await never('past_due', () => ({ sub_a: sub(A, true, { status: 'past_due' }) }), [row('sub_a', A, 'past_due')]);
  await never("another account's id in Paddle's custom_data", () => ({ sub_a: sub(A, true, { custom_data: { user_id: '00000000-0000-4000-8000-0000000000ff' } }) }), one);
  await never('no owner in custom_data', () => ({ sub_a: sub(A, true, { custom_data: null }) }), one);
  reset({ sub_a: sub(A, true), sub_b: sub(B) });
  r = await back1(two);
  check(r.status === 500 && r.error === 'ResumeUnconfirmed' && patches().length === 0 && (await offered(two)) === null, 'another one still renews: nothing sent, not offered, and not "nothing was changed"', [r, asked]);
  reset({ sub_a: sub(A, true), sub_b: sub(B, true) }, (id, what, all) => (what === 'patch' ? 'lost' : all.some((x) => x.startsWith('patch')) ? 'down' : null));
  r = await back1(two);
  reset({ sub_a: sub(A, true), sub_b: subs.sub_b });
  const again = await back1(two);
  check(r.error === 'ResumeUnconfirmed' && again.error === 'ResumeUnconfirmed' && patches().length === 0, 'two set to end, the answer lost though Paddle took it, and pressed again: never "nothing was changed"', [r, again, asked]);
  await never('another one is past_due, its period over, and set to end', () => ({ sub_a: sub(A, true), sub_b: sub(at(-2), true, { status: 'past_due' }) }), [row('sub_a', A), row('sub_b', at(-2), 'past_due')]);
  await never('an App Store subscription is live', ending, one, { apple: [{ status: 'active', expires_at: at(40) }] });
  await never('its period is over and Apple still retries the charge', ending, one, { apple: [{ status: 'billing_retry', expires_at: at(-3) }] });
  await never('an App Store status this code does not know', ending, one, { apple: [{ status: 'paused', expires_at: at(-3) }] });
  await never('the App Store table could not be read', ending, one, { appleError: { code: 'X', message: 'stub: unreadable' } });
  await never('a subscription at another price', () => ({ sub_a: sub(A, true, { items: [{ status: 'active', quantity: 1, recurring: true, price: { id: 'pri_old', unit_price: { amount: '499', currency_code: 'USD' }, quantity: { minimum: 1, maximum: 1 } }, product: { id: 'pro_stub', name: 'stub' } }] }) }), one);
  const paused = () => ({ sub_a: sub(A, true, { scheduled_change: { action: 'pause', effective_at: A, resume_at: null } }) });
  reset(paused());
  r = await back1(one);
  check(r.status === 503 && r.error === 'ResumeUnread' && patches().length === 0 && (await offered(one)) === null, 'a pause is scheduled, not an end: not known, nothing sent, not offered', [r, asked]);

  reset(ending());
  r = await back1(one, { apple: [{ status: 'expired', expires_at: at(-3) }, { status: 'refunded', expires_at: at(3) }] });
  check(r.resumed === true, 'App Store subscriptions that are over do not stand in the way', r);
  reset({ sub_a: sub(A, true), sub_b: sub(B, true) });
  r = await back1(two);
  check(r.resumed === true && same(patches(), ['patch sub_b']), 'two set to end: only the one that ends last', [r, asked]);
  reset({ sub_a: sub(A, true), sub_b: sub(B) }, (id) => (id === 'sub_b' ? 'down' : null));
  r = await back1(two);
  check(r.error === 'ResumeUnread' && patches().length === 0, 'another one Paddle could not tell us about: nothing sent', [r, asked]);
  reset(ending());
  r = await back1(one, { signedIn: false });
  check(r.status === 401 && asked.length === 0 && r.seen.length === 0, 'no session: 401, nothing read, nothing asked', r);
  agent = 'Mozilla/5.0 (iPhone) KnowFlowApp/2';
  r = await back1(one);
  check(r.status === 403 && asked.length === 0 && r.seen.length === 0, 'from the app: 403, nothing read, nothing asked', r);
  console.error = realError;

  // The card's second step, and what it hands over.
  const { ResumeSubscription } = await load(BACK);
  const all = await load('src/lib/i18n/index.ts');
  for (const loc of ['en', 'ar']) {
    const t = all.useTranslation(loc);
    const s = t.dashboard.settings;
    const offer = { labels: s.resumeSubscription, renewsOn: DAY, price: t.pricing.pro.price };
    const draw = (previewOpen) => renderToStaticMarkup(h(ResumeSubscription, { offer, messages: s.cancelSubscription, onResumed() {}, previewOpen }));
    check(tight(text(draw(false))) === tight(s.resumeSubscription.openButton), `${loc}: the first step is one button and no more`, text(draw(false)));
    const said = draw(true);
    check(tight(text(said)).includes(tight(s.resumeSubscription.confirmPrompt.replace('{date}', DAY).replace('{price}', t.pricing.pro.price))) && said.includes(`<bdi dir="ltr" class="whitespace-nowrap">${t.pricing.pro.price}</bdi>`), `${loc}: the second step names the day and the price, the pricing page's own`, text(said));
  }
}

console.log(`\n${pass} passed, ${failures.length} failed${WHICH ? `  PLANT=${WHICH}` : ''}`);
if (failures.length) { console.log('FAIL'); for (const f of failures.slice(0, 20)) console.log(`  ! ${f}`); }
process.exit(failures.length ? 1 : 0);
