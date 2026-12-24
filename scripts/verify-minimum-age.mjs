/**
 * THE MINIMUM AGE ON /terms AND /privacy (approved by the owner 2026-12-24;
 * docs/copy/ARABIC_STRINGS_public_v9.md is the record): the proof.
 *
 *   1. THE DICTIONARIES, read back as the app loads them. The Arabic line is
 *      the approved list of code points, one by one, and the md5 of its
 *      "U+XXXX" list is the approved one; the English line is the approved
 *      bytes. The approved text is written HERE, not read from the record, so
 *      the dictionary and the record cannot drift together unnoticed.
 *   2. THE PAGES. On each page, in each language, on the web and in the app,
 *      the line is drawn exactly once, whole, as a plain body paragraph of the
 *      page, under its own heading ("Use of Service", "Information We
 *      Collect"), and the other language's line is not drawn.
 *
 * PLANTED RUNS: KF_AGE_PLANT=ar changes one code point of the Arabic line and
 * KF_AGE_PLANT=en one byte of the English line, in the loaded dictionary (not
 * on disk). Each must FAIL (typecheck.yml).
 *
 * Tier 0: no network, no credential, no app.
 * Usage: node --experimental-strip-types scripts/verify-minimum-age.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { createHash } from 'node:crypto';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const EN = 'KnowFlow is for students aged 13 and over. If you are under 18, use it with the permission of your parent or guardian.';
const AR = '4B 6E 6F 77 46 6C 6F 77 20 645 62E 635 635 20 644 644 637 644 627 628 20 627 644 630 64A 646 20 623 62A 645 648 627 20 31 33 20 633 646 629 20 641 623 643 62B 631 2E 20 625 646 20 643 627 646 20 639 645 631 643 20 623 642 644 20 645 646 20 31 38 20 633 646 629 60C 20 641 627 633 62A 62E 62F 645 647 20 628 625 630 646 20 648 644 64A 651 20 623 645 631 643 2E'
  .split(' ').map((x) => parseInt(x, 16));
const AR_MD5 = '46ce53b8cd2b5e3527898aeb2d3e399c';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PLANT = process.env.KF_AGE_PLANT ?? '';
if (!['', 'ar', 'en'].includes(PLANT)) throw new Error(`KF_AGE_PLANT is ar or en, not "${PLANT}"`);
installTsxHooks(ROOT);
const failures = [];
let passed = 0;
const check = (ok, msg, why = '') => {
  if (ok) { passed += 1; console.log(`  OK    ${msg}`); } else { failures.push(msg); console.log(`  FAIL  ${msg}${why ? ` (${why})` : ''}`); }
};
const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const codePoints = (s) => [...s].map((c) => c.codePointAt(0));
const u = (c) => (c === undefined ? 'nothing' : `U+${c.toString(16).toUpperCase().padStart(4, '0')}`);
const md5 = (cps) => createHash('md5').update(cps.map(u).join(' '), 'utf8').digest('hex');

const { ar } = await load('src/lib/i18n/locales/ar.ts');
const { en } = await load('src/lib/i18n/locales/en.ts');
// One character changed: the Arabic comma becomes a Latin one, "over" becomes "ever".
if (PLANT === 'ar') ar.legal.minimumAge = ar.legal.minimumAge.replace('\u060C', ',');
if (PLANT === 'en') en.legal.minimumAge = en.legal.minimumAge.replace('over', 'ever');

console.log('\n1. The dictionaries, read back');
{
  const got = codePoints(ar.legal?.minimumAge ?? '');
  console.log(`  ar.legal.minimumAge, ${got.length} code points: ${got.map(u).join(' ')}`);
  console.log(`  md5 of that list: ${md5(got)}`);
  check(AR.length === 98 && md5(AR) === AR_MD5, 'the approved list in this file is whole (98 code points, its md5)');
  const at = Array.from({ length: Math.max(got.length, AR.length) }, (_, i) => i).find((i) => got[i] !== AR[i]);
  check(at === undefined, "ar: the dictionary's line is the approved one, code point by code point", at === undefined ? '' : `code point ${at + 1} is ${u(got[at])}, approved ${u(AR[at])}`);
  check(md5(got) === AR_MD5, `ar: the md5 of the code point list is ${AR_MD5}`, md5(got));
  const bytes = Buffer.from(en.legal?.minimumAge ?? '', 'utf8');
  check(bytes.equals(Buffer.from(EN, 'utf8')), "en: the dictionary's line is the approved one, byte for byte", JSON.stringify(en.legal?.minimumAge));
}

console.log('\n2. The pages');
{
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { PlatformProvider } = await load('src/components/platform/PlatformProvider.tsx');
  const LINE = { en: EN, ar: String.fromCodePoint(...AR) };
  for (const [page, heading] of [['terms', 'Use of Service'], ['privacy', 'Information We Collect']]) {
    const Page = (await load(`src/app/[locale]/(site)/${page}/page.tsx`)).default;
    for (const locale of ['en', 'ar']) {
      for (const platform of ['web', 'native']) {
        const html = renderToStaticMarkup(React.createElement(PlatformProvider, { platform }, await Page({ params: Promise.resolve({ locale }) })));
        const name = `/${locale}/${page} ${platform}`;
        const other = locale === 'en' ? 'ar' : 'en';
        check(html.split(LINE[locale]).length === 2 && !html.includes(LINE[other]), `${name}: the ${locale} line is drawn once, and the ${other} line is not`);
        const section = html.split('<h2 ').find((s) => s.includes(`>${heading}</h2>`)) ?? '';
        check(section.includes(`<p class="mb-6">${LINE[locale]}</p>`), `${name}: a plain body paragraph under "${heading}"`);
      }
    }
  }
}

console.log(`\n${passed} passed, ${failures.length} failed${PLANT ? ` (PLANTED run "${PLANT}": this must fail)` : ''}`);
if (failures.length) {
  for (const f of failures) console.log(`  ! ${f}`);
  process.exit(1);
}
console.log('PASS: the minimum age line is the approved one in both languages, once on /terms and once on /privacy, on the web and in the app.');
