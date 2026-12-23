/**
 * Executable proof of THE ACCOUNT PAGE (Settings, the owner's design of
 * 2026-12-23): what it says in every plan state, whose date it prints, and
 * where a purchase word may stand.
 *
 *   A. accountPlan() (src/lib/plans/account-plan.ts) over the real
 *      sourcesFromRows(): Free, Pro from Paddle, set to end, from the App
 *      Store, both, both with Paddle set to end. A Paddle line never carries
 *      Apple's date.
 *   B. The real SettingsPanel rendered in every state on the web, in shell 2,
 *      in build 8 and in the Android shell: the plan first after the email, the
 *      figures of the code that enforces them, the words and the links.
 *   C. The four approved strings, by code point (docs/copy/ARABIC_STRINGS_app_v24.md).
 *   D. What the source must keep: the iPhone's card in the server's markup and
 *      its CSS gate, the redraw after a full cancellation and after nothing else.
 * NOT HERE: widths, clipping and movement (design-c checks 62 and 63), and the
 * redraw itself in a browser (verify-redraw.mjs, `cancel`).
 *
 * Tier 0: no network, no credential, no database.
 *
 * PLANTS: KF_ACCOUNT_PAGE_PLANT=<name> changes one line of the real source as
 * it is loaded (never on disk) and the proof must fail; `all` runs every one
 * and passes only if each is caught by the check it names.
 *
 * Usage: node --experimental-strip-types scripts/verify-account-page.mjs
 */
import { spawn } from 'node:child_process';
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
/** name: [file, from, to, a word of the check that must catch it] */
const PLANTS = {
  'latest-date': ['src/lib/entitlement.ts', 'paddleEndsAt: paddle.expiresAt', 'paddleEndsAt: entitlementFromRows([...(paddleRows ?? []), ...(appleRows ?? []).map((r) => ({ status: r.status, current_period_end: r.expires_at }))]).expiresAt', "Paddle's own end"],
  'renews-while-ending': [PLAN, 'renewsAt: cancelsAt ? null : sources.paddleEndsAt', 'renewsAt: sources.paddleEndsAt', 'set to end'],
  'apple-asked-twice': [PLAN, 'twoSubscriptions: !cancelsAt', 'twoSubscriptions: true', 'one of them ending'],
  'figure': [CARD, "const pro = planFigures('pro');", "const pro = { ...planFigures('pro'), questions: 40 };", 'figures'],
  'plan-below': [PANEL, '        <PlanCard\n', '        <Card>x</Card>\n        <PlanCard\n', 'first card'],
  'price-in-app': [CARD, '<LatinText text={iap.offerButton} />', '<LatinText text={iap.offerButton} /> {t.pricing.pro.price}', 'no price'],
  'build-8-card': [CARD, "const plain = surface === 'plain';", 'const plain = false;', 'build 8'],
  'free-label-in-app': [PANEL, '{!isPro && upgradeHref && (', '{!isPro && (', 'names no plan'],
  'android-shows-it': [STORE, 'data-kf-plan-offer-preview={iap.preview ? \'\' : undefined}', 'data-kf-plan-offer-preview=""', 'server markup'],
  'pricing-in-app': [STORE, 'href={paywallHref(locale)}', 'href={`/${locale}/pricing`}', 'paywall'],
  'old-arabic': ['src/lib/i18n/locales/ar.ts', 'renews: "\u064a', 'renews: "\u062a', 'code points'],
  'no-redraw': [CANCEL, '      redraw();\n      return;', '      return;', 'asks for the page again'],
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
  await Promise.all(Array.from({ length: 4 }, async (_, k) => { for (let i = k; i < names.length; i += 4) got.push(await run(names[i])); }));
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

installTsxHooks(ROOT);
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
const plan = (p, a, cancelsAt = null) => {
  const sources = sourcesFromRows(p, a);
  return accountPlan({ tier: sources.paddle || sources.apple ? 'pro' : 'free', sources, cancelsAt });
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NONE = { isPro: true, appleOnly: false, twoSubscriptions: false, renewsAt: null, endsAt: null, paddleUntil: null };
const S = {
  free: plan([], []), pro: plan(paddle, []), cancelling: plan(paddle, [], PADDLE_END),
  apple: plan([], apple), both: plan(paddle, apple), bothEnding: plan(paddle, apple, PADDLE_END),
};
check(same(S.free, { ...NONE, isPro: false }), 'Free: no plan, no date', S.free);
check(same(plan([{ status: 'active', current_period_end: at(-3) }], []), { ...NONE, isPro: false }), 'a Paddle period that is over: Free, and its old date is not printed');
check(same(S.pro, { ...NONE, renewsAt: PADDLE_END, paddleUntil: PADDLE_END }), "Pro from Paddle: renews on Paddle's own end", S.pro);
check(same(S.cancelling, { ...NONE, endsAt: PADDLE_END, paddleUntil: PADDLE_END }), 'Paddle set to end: ends, and does not also renew', S.cancelling);
check(same(S.apple, { ...NONE, appleOnly: true }), 'Pro from the App Store alone: no date at all, no Paddle line', S.apple);
check(same(S.both, { ...NONE, twoSubscriptions: true, paddleUntil: PADDLE_END }), "both: two subscriptions, no date in the plan card, and the Paddle card says Paddle's own end, not Apple's later one", S.both);
check(same(S.bothEnding, { ...NONE, paddleUntil: PADDLE_END }), 'both, one of them ending: the line that one is enough goes', S.bothEnding);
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
const FIG = { free: [limits.FREE_LIMITS.knowledge_bases, limits.FREE_LIMITS.documents, DAILY_CAPS.free.query, DAILY_CAPS.free.upload], pro: [limits.PRO_LIMITS.knowledge_bases, limits.PRO_LIMITS.documents, DAILY_CAPS.pro.query, DAILY_CAPS.pro.upload] };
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
      email: 'student@example.com', isPro: v.isPro, renewsOn: v.renewsAt && DAY, cancelsOn: v.endsAt && DAY, twoSubscriptions: v.twoSubscriptions,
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
      const line = v.endsAt ? `${s.cancels} ${DAY}` : v.renewsAt ? `${s.renews} ${DAY}` : null;
      check(has(iap.active) && (line ? has(line) : !card.includes('data-kf-plan-date') && !has(DAY)) && has(s.twoSubscriptions) === (v.twoSubscriptions && !plain) && !has(s.upgrade) && !card.includes('<a '), `${id}: that Pro is on, ${line ? `"${line}"` : 'no date'}${v.twoSubscriptions && !plain ? ', and that one subscription is enough' : ''}; nothing to buy`, text(card));
    } else {
      const href = surface === 'web' ? `/${locale}/pricing` : `/${locale}/dashboard/pro`;
      check(same([...card.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), [href]) && has(surface === 'web' ? s.upgrade : iap.offerButton) && has(s.now) && has(iap.givesHeading), `${id}: one button, to the ${surface === 'web' ? 'plans page' : 'paywall inside the app'}, under "${s.now}" and "${iap.givesHeading}"`);
      check(has(t.pricing.pro.price) === (surface === 'web'), `${id}: ${surface === 'web' ? "the price, the pricing page's own" : 'no price'}`);
    }
    check(html.includes('data-kf-plan-free') === (surface === 'web' && !v.isPro), `${id}: "${s.free}" beside the email ${surface === 'web' && !v.isPro ? 'is there' : 'is not (the app names no plan)'}`);
    if (surface === 'app2') check(!purchaseViolation(kfPurchaseHtml(html, 2)), `${id}: no purchase word outside data-kf-iap, no purchase address`, kfPurchaseHtml(html, 2));
    else check(!html.includes('data-kf-iap'), `${id}: no data-kf-iap mark`);
  }
  const server = page('free', 'app2', { preview: false });
  check(/<div data-kf-iap="plan" data-kf-plan-offer="">/.test(server) && !server.includes('data-kf-plan-offer-preview'), `${locale}: the server markup at shell 2 holds the card under the gate, not as a preview: hidden in the Android shell`);
}

console.log('\nC. The four strings');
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
  check(/const redraw = useRedraw\(\);/.test(cancel) && (cancel.match(/\bredraw\(\)/g) || []).length === 1 && /setDone\(true\);[\s\S]*redraw\(\);\n      return;/.test(ok), 'a full cancellation asks for the page again (useRedraw), and nothing else does: a partial one keeps its error and its second try');
  const page = read('src/app/[locale]/dashboard/settings/page.tsx');
  check(/const plan = accountPlan\(\{ tier, sources, cancelsAt \}\)/.test(page) && /renewsOn=\{written\(plan\.renewsAt\)\}/.test(page) && /cancelsOn=\{written\(plan\.endsAt\)\}/.test(page) && /accessUntil=\{written\(plan\.paddleUntil\)\}/.test(page) && !/expiresAt/.test(page), "the page prints accountPlan's dates and never the entitlement's latest one");
  check(/iapMarked=\{iap\}/.test(page) && /upgradeHref=\{purchaseLinksAllowed\(await currentPlatform\(\)\)/.test(page), 'the real page passes the shell and the gate the request names');
}

console.log(`\n${pass} passed, ${failures.length} failed${WHICH ? `  PLANT=${WHICH}` : ''}`);
if (failures.length) { console.log('FAIL'); for (const f of failures.slice(0, 20)) console.log(`  ! ${f}`); }
process.exit(failures.length ? 1 : 0);
