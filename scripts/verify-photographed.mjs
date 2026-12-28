/**
 * Executable proof for THE PHOTOGRAPHED MATERIAL'S LINE (src/lib/photographed.ts).
 *
 *  1. WHICH MATERIALS. The real `pagesMarkdown` output, in both languages and
 *     whatever page came first, is a scan; an uploaded file is not, even one
 *     that has the heading further down or in another format.
 *  2. WHERE. The subject page asks the rule for every card; the card draws the
 *     line for a ready material with text, directly above its actions; the
 *     camera screen marks the material it has just made.
 *  3. THE WORDS. The dictionaries hold the two lines the owner approved
 *     (docs/copy/ARABIC_STRINGS_app_v27.md), and neither sells, scares nor
 *     names a price.
 *
 * PLANTS (KF_PHOTOGRAPHED_PLANT, each must fail): `heading` changes the heading
 * the route writes; `any` takes every .md file for a scan; `unwired` drops the
 * rule from the subject page.
 *
 * Tier 0: no network, no credential, no database, no app.
 * Usage: node --experimental-strip-types scripts/verify-photographed.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PLANT = process.env.KF_PHOTOGRAPHED_PLANT || '';
if (PLANT && !['heading', 'any', 'unwired'].includes(PLANT)) throw new Error(`unknown plant ${PLANT}`);
installTsxHooks(ROOT, {});
const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const read = (p) => readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0;
const failures = [];
const check = (ok, name) => { if (ok) pass++; else failures.push(name); console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}`); };

const P = await load('src/lib/photographed.ts');
const { pagesMarkdown } = await load('src/lib/page-reader.ts');
const scan = PLANT === 'any' ? (d) => d.file_type === 'md' || !!d.photographed : P.isPhotographed;
const made = (pages, l) => (PLANT === 'heading' ? pagesMarkdown(pages, l).replace('## ', '# ') : pagesMarkdown(pages, l));

console.log('1. which materials');
for (const l of ['ar', 'en']) {
  for (const n of [1, 3, 10]) check(scan({ file_type: 'md', markdown_content: made([{ n, text: 'س² + ٣ = 12' }], l) }), `${l}: a scan whose first page read is ${n}`);
  check(scan({ file_type: 'md', markdown_content: made([{ n: 1, text: 'a' }, { n: 2, text: 'b' }], l).replace(/\n/g, '\r\n') }), `${l}: the same with CRLF line ends`);
  check(!scan({ file_type: 'pdf', markdown_content: made([{ n: 1, text: 'a' }], l) }), `${l}: the heading in a PDF's text is not a scan`);
  check(!scan({ file_type: 'md', markdown_content: `My notes\n\n${pagesMarkdown([{ n: 1, text: 'a' }], l)}` }), `${l}: a student's .md file with the heading further down is not`);
}
check(scan({ file_type: 'md', markdown_content: null, photographed: true }), 'the material the camera screen has just made, before its text is read back');
for (const [what, md] of [['no text', null], ['an empty text', ''], ['plain notes', '# Chapter 1\n\nPage 1'], ['a heading that goes on', '## Page 1 of my notes\n'], ['a page over two digits', '## Page 100\n']])
  check(!scan({ file_type: 'md', markdown_content: md }), `an uploaded .md file with ${what} is not a scan`);
check(!/\(\?<[=!]/.test(read('src/lib/photographed.ts')), 'no regex lookbehind (iOS 15)');

console.log('2. where');
{
  let page = read('src/app/[locale]/dashboard/knowledge/[id]/page.tsx');
  if (PLANT === 'unwired') page = page.replace('photographed={isPhotographed(doc)}', '');
  check((page.match(/photographed=\{isPhotographed\(doc\)\}/g) || []).length === 1 && page.includes('photographedLine: sd.photographedLine'), 'the subject page asks the rule for every card');
  check(/from\('documents'\)\s*\.select\('\*'\)/.test(page), 'and reads the stored text the rule needs');
  const card = read('src/components/materials/MaterialCard.tsx');
  check(/\{status === 'ready' && !empty && photographed && \(\s*<p data-kf-photographed=""[^>]*>\{labels\.photographedLine\}<\/p>\s*\)\}\s*\{\/\* THE ACTION GROUP/.test(card), 'the card draws it for a ready material with text, directly above its actions');
  check((read('src/components/upload/CameraPages.tsx').match(/photographed: true/g) || []).length === 1, 'the camera screen marks the material it made');
}

console.log('3. the words');
{
  const batch = read('docs/copy/ARABIC_STRINGS_app_v27.md');
  const KEY = '`dashboard.subjectDetail.photographedLine`';
  const rows = {
    en: batch.split('\n').find((x) => x.startsWith(`- ${KEY}: `))?.slice(`- ${KEY}: `.length),
    ar: batch.split('\n').find((x) => x.startsWith(`| ${KEY} | `))?.split(' | ')[1],
  };
  for (const l of ['en', 'ar']) {
    const t = (await load(`src/lib/i18n/locales/${l}.ts`))[l].dashboard.subjectDetail.photographedLine;
    check(!!t && t === rows[l], `${l}.ts holds the approved line`);
    check(!/[—–]/.test(t) && !/(\bAI\b|\bPro\b|price|plan\b|upgrade|free|wrong|mistake|warning|ذكاء|سعر|باقة|اشترا|ترقي|مجان|خطأ|أخطاء|تحذير)/i.test(t), `${l}: no price, no Pro, no fear word, no long dash`);
  }
  check(!/[A-Za-z٠-٩]/.test(rows.ar ?? 'x'), 'ar: no Latin letter and no Eastern digit');
}

console.log(failures.length ? `FAIL: ${failures.length} of ${pass + failures.length}: ${failures.join('; ')}` : `PASS: ${pass} checks`);
process.exit(failures.length ? 1 : 0);
