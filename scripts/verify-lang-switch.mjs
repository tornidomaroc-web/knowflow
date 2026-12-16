/**
 * THE LANGUAGE SWITCH LANDS ON THE PAGE'S OWN TWIN (2026-12-15, HANDOFF 056 E).
 *
 * The public header's switch is `switchLocaleHref(locale, usePathname())`
 * (`src/components/layout/SiteHeader.tsx`). For every page under
 * `src/app/[locale]/(site)/`, read from the file system so a new page is held
 * too, the switch from `/<l><page>` must be `/<other><page>`.
 *
 * And `/app`, the Meta campaign's destination, which has no locale in its
 * address: the middleware rewrites it to `/ar/app` (step 0), so its Arabic
 * reader sees `/app` in the bar. From `/app` the switch must be `/en/app`, the
 * English campaign page with the same App Store button, never the `/en`
 * landing. On 9f113ed `switchLocaleHref('ar', '/app')` returned `/en`;
 * production was right only because Next 15.5 hands `usePathname()` the
 * rewritten `/ar/app` (measured in WebKit and Chrome after hydration). Every
 * address the middleware answers this way is read from `src/middleware.ts`
 * itself, so a second one cannot be added without the switch knowing it.
 *
 * The other direction stays `/en/app` -> `/ar/app`: the same Arabic page, and a
 * page load the middleware remembers as a choice (`kf-locale=ar`), which `/app`
 * by design does not write.
 *
 * Tier 0: no network, no credential, no build, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-lang-switch.mjs
 */
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve as resolvePath, sep } from 'node:path';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const withTs = (base) => {
  if (/\.[a-z]+$/i.test(base)) return base;
  if (existsSync(base + '.ts')) return base + '.ts';
  return resolvePath(base, 'index.ts');
};
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('@/')) return { url: pathToFileURL(withTs(resolvePath(ROOT, 'src', spec.slice(2)))).href, shortCircuit: true };
    if (spec.startsWith('.') && ctx.parentURL && ctx.parentURL.startsWith('file:')) {
      return { url: pathToFileURL(withTs(resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec))).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

const { switchLocaleHref, otherLocale, locales } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/i18n/index.ts')).href);

const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };
let checks = 0;
const expectHref = (locale, from, want) => {
  checks++;
  const got = switchLocaleHref(locale, from);
  check(got === want, `switch on ${from} (${locale}) goes to ${got}, want ${want}`);
};

// 1. Every public page, both languages: its twin.
const SITE = resolvePath(ROOT, 'src/app/[locale]/(site)');
const pages = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name === 'page.tsx') {
      const seg = relative(SITE, dirname(p)).split(sep).filter(Boolean).filter((s) => !/^\(.*\)$/.test(s));
      check(!seg.some((s) => s.startsWith('[')), `dynamic segment under (site): ${relative(ROOT, p)}; this check needs a sample path for it`);
      pages.push(seg.length ? '/' + seg.join('/') : '');
    }
  }
})(SITE);
check(pages.includes('') && pages.includes('/app') && pages.includes('/pricing'), `(site) pages read as ${JSON.stringify(pages)}`);
for (const page of pages) {
  for (const l of locales) expectHref(l, `/${l}${page}`, `/${otherLocale(l)}${page}`);
}

// 2. The addresses without a locale that the middleware answers as a page.
const mw = readFileSync(resolvePath(ROOT, 'src/middleware.ts'), 'utf8');
const unprefixed = [...mw.matchAll(/if \(pathname === '(\/[\w-]+)'\) \{[\s\S]*?url\.pathname = '\/(en|ar)\1';\s*return NextResponse\.rewrite\(url\);/g)]
  .map((m) => ({ path: m[1], locale: m[2] }));
check(unprefixed.some((u) => u.path === '/app' && u.locale === 'ar'), `src/middleware.ts no longer reads as rewriting /app to /ar/app (found ${JSON.stringify(unprefixed)}); re-read this check`);
for (const { path, locale } of unprefixed) {
  check(pages.includes(path), `the middleware answers ${path} as /${locale}${path}, which is not a (site) page`);
  expectHref(locale, path, `/${otherLocale(locale)}${path}`);
}

// 3. The campaign page, spelled out: the ad's Arabic reader, and back.
expectHref('ar', '/app', '/en/app');
expectHref('ar', '/ar/app', '/en/app');
expectHref('en', '/en/app', '/ar/app');

// 4. Unchanged: a path with no locale that is not such a page still goes to the landing.
expectHref('ar', '/not-a-page', '/en');

// 5. The header builds both of its switches (bar and menu) from this function and the current path.
const header = readFileSync(resolvePath(ROOT, 'src/components/layout/SiteHeader.tsx'), 'utf8');
check(/const switchHref = switchLocaleHref\(locale, pathname\);/.test(header) && /const pathname = usePathname\(\);/.test(header), 'SiteHeader no longer builds the switch from switchLocaleHref(locale, usePathname())');
check((header.match(/href=\{switchHref\}/g) || []).length === 2, 'SiteHeader does not carry exactly two switches built from switchHref');

if (failures.length) {
  console.error(`verify-lang-switch: ${failures.length} failure(s) of ${checks} switch checks:`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log(`verify-lang-switch: ${checks} switch checks pass over ${pages.length} pages and ${unprefixed.length} unprefixed address(es) (${unprefixed.map((u) => u.path).join(', ')}).`);
