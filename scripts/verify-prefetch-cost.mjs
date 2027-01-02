/**
 * Executable proof: what the router asks for AHEAD of a tap costs the server as
 * little as it can, and nothing that guards a session is skipped (Vercel CPU,
 * 2027-01-02).
 *
 * 1. THE MATCHER, compiled and asked by NEXT'S OWN code (the build's
 *    `getMiddlewareMatchers`, the server's `getMiddlewareRouteMatcher`): a
 *    prefetch sent from a dashboard page to a dashboard page does not run the
 *    middleware. Everything else that ran it on main still does: a page load,
 *    a tap (the router's request without the prefetch header), a prefetch from
 *    outside the dashboard (its answer holds the dashboard's layout), the app's
 *    prefetch of /privacy and /login (they need the native twin), and a path
 *    the redirect owns. No dashboard request matches two entries.
 * 2. THE LINKS. A dashboard route with no `loading.tsx` sends a prefetch
 *    nothing to show, so every link to one says `prefetch={false}`. A route
 *    WITH one keeps its prefetch: that is the skeleton a tap shows at once.
 * 3. THE APP'S FIRST HOP. `/` in the app goes straight to the dashboard it
 *    always ended on; on the web it goes where it went.
 * 4. Each rule is broken on purpose, in memory, and the check must see it.
 *
 * Tier 0: no network, no credential, no database, no app.
 * Run: node --experimental-strip-types scripts/verify-prefetch-cost.mjs
 */
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolvePath(ROOT, 'package.json'));
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://prefetch.invalid';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'verify-only-not-a-key';
installTsxHooks(ROOT, { 'next/server': `export * from 'next/server.js';` });

let pass = 0;
const failures = [];
const check = (ok, name, detail = '') => {
  if (ok) pass += 1; else failures.push(name);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n        ${detail}`}`);
};

const { NextRequest } = await import('next/server.js');
const { middleware, config } = await import(pathToFileURL(resolvePath(ROOT, 'src/middleware.ts')).href);
const { getMiddlewareMatchers } = require('next/dist/build/analysis/get-page-static-info.js');
const { getMiddlewareRouteMatcher } = require('next/dist/shared/lib/router/utils/middleware-route-matcher.js');

// ---------------------------------------------------------------- 1. the matcher
console.log('1. which requests run the middleware');
const PRE = { rsc: '1', 'next-router-prefetch': '1' };
const from = (p) => ({ ...PRE, 'next-url': p });
/** [what, path, headers, runs] */
const TABLE = [
  ['a page load', '/ar/dashboard', {}, true],
  ['a page load of a screen', '/en/dashboard/settings', {}, true],
  ['a tap', '/ar/dashboard/agent', { rsc: '1' }, true],
  ['a tap, with the address it came from', '/ar/dashboard/agent', { rsc: '1', 'next-url': '/ar/dashboard' }, true],
  ['a tab prefetched on the home', '/ar/dashboard/agent', from('/ar/dashboard'), false],
  ['the home prefetched on a subject', '/en/dashboard', from('/en/dashboard/knowledge/0b0e5f0a-0000-4000-8000-000000000000'), false],
  ['a subject prefetched on the list', '/ar/dashboard/knowledge/0b0e5f0a-0000-4000-8000-000000000000', from('/ar/dashboard/knowledge'), false],
  ['the dashboard prefetched from the landing', '/ar/dashboard', from('/ar'), true],
  ['the dashboard prefetched from /pricing', '/en/dashboard', from('/en/pricing'), true],
  ['a prefetch that does not say where it is from', '/ar/dashboard/agent', PRE, true],
  ['a prefetch from a path that only looks like the dashboard', '/ar/dashboard', from('/ar/dashboards'), true],
  ['/privacy prefetched in Settings (the app needs its twin)', '/ar/privacy', from('/ar/dashboard/settings'), true],
  ['/login prefetched on sign-up', '/ar/login', from('/ar/signup'), true],
  ['the landing', '/', {}, true],
  ['a path without a language', '/dashboard', {}, true],
  ['a path that only starts like the dashboard', '/ar/dashboards', from('/ar/dashboard'), true],
  ['an API route', '/api/agent', {}, false],
  ['a file', '/ar/dashboard/picture.png', {}, false],
  ['a static asset', '/_next/static/chunks/main.js', {}, false],
];
const runs = (matcher, path, headers) => getMiddlewareRouteMatcher(getMiddlewareMatchers(matcher, {}))(path, { headers }, {});
const wrong = (matcher) => TABLE.filter(([, path, headers, want]) => runs(matcher, path, headers) !== want).map((r) => r[0]);
for (const [what, path, headers, want] of TABLE) check(runs(config.matcher, path, headers) === want, `${want ? 'runs' : 'does not run'}: ${what}`);
/** `/` has matched its own entry and the general one since before this file. */
const twice = (matcher) => TABLE.filter(([, path, headers]) => path !== '/' && matcher.filter((one) => runs([one], path, headers)).length > 1).map((r) => r[0]);
check(twice(config.matcher).length === 0, 'no request but `/` matches two entries', twice(config.matcher).join(', '));

const without = (n, change) => config.matcher.map((m, i) => (i === n ? change(m) : m));
const last = config.matcher.length - 1;
check(wrong(config.matcher.slice(0, last)).includes('the dashboard prefetched from the landing'), 'PLANT the second entry dropped: a prefetch of the layout would skip the session, and it is seen');
check(wrong(without(last - 1, ({ source }) => ({ source }))).includes('a tab prefetched on the home'), 'PLANT the prefetch header not asked about: seen');
check(twice(without(last, ({ has: _has, ...m }) => m)).includes('a page load'), 'PLANT the entries overlap: seen');

// ---------------------------------------------------------------- 2. the links
console.log('2. the links');
const DASH = 'src/app/[locale]/dashboard';
const walk = (d) => readdirSync(resolvePath(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const files = walk('src').filter((f) => f.endsWith('.tsx') && !f.includes('/preview/'));
const pages = files.filter((f) => f.startsWith(DASH) && f.endsWith('/page.tsx'));
const bare = pages.filter((f) => !existsSync(resolvePath(ROOT, f.replace(/page\.tsx$/, 'loading.tsx')))).map((f) => f.slice(DASH.length + 1, -'/page.tsx'.length)).sort();
check(bare.join() === 'knowledge/new,mistakes,practice/[id],pro', 'the routes with no loading screen are the four this file knows', `found: ${bare.join(', ')}`);

/** How a link names each kind of address in this code. A conditional prefetch is written out. */
const TO_BARE = /^(newHref|newSubjectHref|practiceHref|mistakes\.href|paywallHref\(.*\))$|\/dashboard\/(knowledge\/new|mistakes|practice|pro)\b/;
const TO_SCREEN = /^(item\.href|askHref|subjectsHref|settingsHref|continueCard\.href|s\.href|s\.askHref|uploadPath\.href|sourceHref\(c\)|`\$\{subjectsHref\}\/\$\{s\.id\}`)$/;
const linksOf = (file, text) => [...text.matchAll(/<(?:Link|OfferLink)\b((?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\}|=>)*)>/g)].map((m) => ({
  file,
  href: /\bhref=\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(m[1])?.[1] ?? '',
  prefetch: /\bprefetch=\{([^{}]*)\}/.exec(m[1])?.[1] ?? null,
}));
const sources = files.map((f) => [f, readFileSync(resolvePath(ROOT, f), 'utf8').replaceAll('\r\n', '\n')]);
const wasteful = (list) => list.flatMap(([f, t]) => linksOf(f, t)).filter((l) =>
  TO_BARE.test(l.href) || (l.href === 'href' && f0(l.file, 'PracticeEntry')) ? l.prefetch !== 'false'
  : l.href === 'href' && f0(l.file, 'ProOffer') ? l.prefetch !== 'web ? undefined : false'
  : l.href === 'step.href' ? l.prefetch !== "step.key === 'subject' ? false : undefined"
  : false);
function f0(file, name) { return file.endsWith(`/${name}.tsx`); }
const slowed = (list) => list.flatMap(([f, t]) => linksOf(f, t)).filter((l) => TO_SCREEN.test(l.href) && l.prefetch !== null);
const say = (l) => l.map((x) => `${x.file}: ${x.href} prefetch=${x.prefetch}`).join('; ');
const all = sources.flatMap(([f, t]) => linksOf(f, t));
const count = (p) => all.filter(p).length;
check(count((l) => TO_BARE.test(l.href)) === 8, 'the eight plain links to those routes are found', `found ${count((l) => TO_BARE.test(l.href))}: ${say(all.filter((l) => TO_BARE.test(l.href)))}`);
check(count((l) => l.href === 'href' && f0(l.file, 'ProOffer')) === 3 && count((l) => l.href === 'href' && f0(l.file, 'PracticeEntry')) === 1 && count((l) => l.href === 'step.href') === 1, 'and the five that name theirs in a variable');
check(wasteful(sources).length === 0, 'none of them is prefetched', say(wasteful(sources)));
check(count((l) => TO_SCREEN.test(l.href)) >= 10, 'the links to screens with a skeleton are found', `found ${count((l) => TO_SCREEN.test(l.href))}`);
check(slowed(sources).length === 0, 'every one of those is prefetched as before', say(slowed(sources)));
const planted = (name, a, b) => sources.map(([f, t]) => (f0(f, name) ? [f, t.replace(a, () => b)] : [f, t]));
check(wasteful(planted('SubjectsList', 'href={newHref} prefetch={false}', 'href={newHref}')).length === 1, 'PLANT a link to the new-subject form prefetched again: seen');
check(wasteful([...sources, ['src/components/New.tsx', '<Link href={`/${locale}/dashboard/knowledge/new`}>'], ['src/components/Other.tsx', '<Link href={paywallHref(iap.locale)}>']]).length === 2, 'PLANT new links that spell the address another way: seen');
check(slowed(planted('MobileNav', 'href={item.href}', 'href={item.href} prefetch={false}')).length === 1, 'PLANT a tab that no longer prefetches its skeleton: seen');

// ---------------------------------------------------------------- 3. the app's first hop
console.log("3. the app's first hop");
const APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/2';
const WEB = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const hop = async (path, ua, headers = {}) => {
  const r = await middleware(new NextRequest(`https://tryknowflow.com${path}`, { headers: { 'user-agent': ua, accept: 'text/html', 'sec-fetch-dest': 'document', ...headers } }));
  const to = r.headers.get('location');
  return `${r.status} ${to ? to.replace('https://tryknowflow.com', '') : ''} ${r.headers.getSetCookie().length}`;
};
const AR = { 'accept-language': 'ar-MA,ar;q=0.9' };
const KEPT = { ...AR, cookie: 'kf-locale=en' };
check((await hop('/', APP, AR)) === '307 /ar/dashboard 0', 'the app opens on / and is sent to its dashboard at once');
check((await hop('/?x=1', APP, KEPT)) === '307 /en/dashboard 0', 'in the language it remembers, without the query, as the two hops did');
check((await hop('/en?x=1', APP)) === '307 /en/dashboard 0', 'the second hop is still there for /en itself');
check((await hop('/?x=1', WEB, AR)) === '307 /ar?x=1 0', 'the web goes to its landing, query kept');
check((await hop('/pricing', APP, AR)) === '307 /ar/pricing 0', 'any other path without a language is unchanged in the app');

console.log(`\n${pass} passed, ${failures.length} failed`);
if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
