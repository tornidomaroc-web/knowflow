/**
 * Executable proof for big item 6, subject settings PR 1 of 2: the subject
 * icon keys, their drawings and tints, and the name bound, held as ONE list.
 * Plain node, no database, no app running.
 *
 *   1. THE KEYS. SUBJECT_ICON_KEYS (src/lib/subject-icons.ts) is exactly the
 *      eleven keys, no duplicate, no 'book' (the book is null), and it is the
 *      list of the migration's CHECK knowledge_bases_icon_check, in order.
 *   2. EVERY KEY HAS A DRAWING AND A TINT. SUBJECT_ICON_GLYPHS
 *      (src/components/clay/SubjectIcons.tsx) and SUBJECT_ICON_TINT name
 *      exactly these keys; each tint is 1, 2 or 3 (the kf-tint tiles).
 *   3. EACH DRAWING IS IN THE SYSTEM. Rendered for real: an <svg> 34 x 34 on
 *      viewBox 0 0 34 34, aria-hidden, not focusable; no <text>, no <tspan>,
 *      no id, no gradient or <defs> of its own; every url(#…) is one ClayDefs
 *      defines; no glyph is drawn with its own tile's hue (peach on tint 1,
 *      green on 2, blue on 3); no two drawings are the same, and none is the
 *      book.
 *   4. NULL IS THE BOOK. subjectIconKey maps null, unknown strings and
 *      non-strings to null; every key to itself.
 *   5. THE NAME BOUND. SUBJECT_NAME_MAX is 60, the migration's
 *      knowledge_bases_name_length says 60, and the creation form's name field
 *      carries maxLength={SUBJECT_NAME_MAX}.
 *   6. ONE DOOR TO THE DRAWINGS (PR 2; in PR 1 nothing imported them). Only
 *      src/components/clay/SubjectGlyph.tsx imports SubjectIcons.tsx, so every
 *      tile goes through its null-is-the-book rule; ClayBook is untouched.
 *
 * Usage:
 *   node --experimental-strip-types scripts/verify-subject-icons.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath, relative } from 'node:path';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
installTsxHooks(ROOT, {});
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const read = (p) => readFileSync(resolvePath(ROOT, p), 'utf8');

let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(`${name}${detail ? `\n      ${detail}` : ''}`);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}
async function load(p) {
  if (!existsSync(resolvePath(ROOT, p))) return null;
  return import(pathToFileURL(resolvePath(ROOT, p)).href);
}

const EXPECTED = ['science', 'maths', 'physics', 'chemistry', 'languages', 'literature', 'social', 'islamic', 'philosophy', 'economics', 'computing'];
const MIGRATION = 'supabase/migrations/20261203_subject_settings.sql';
const keysMod = await load('src/lib/subject-icons.ts');
const glyphMod = await load('src/components/clay/SubjectIcons.tsx');
const clay = await load('src/components/clay/ClayIcons.tsx');
const migSql = existsSync(resolvePath(ROOT, MIGRATION)) ? read(MIGRATION) : '';

// --- 1. the keys ------------------------------------------------------------------------
console.log('1. the keys:');
const keys = keysMod?.SUBJECT_ICON_KEYS ?? [];
check('src/lib/subject-icons.ts exists and exports SUBJECT_ICON_KEYS', Array.isArray(keys) && keys.length > 0);
check(`SUBJECT_ICON_KEYS is exactly the 11 keys, in order: ${EXPECTED.join(', ')}`, JSON.stringify(keys) === JSON.stringify(EXPECTED), keys.join(', '));
check('no key appears twice', new Set(keys).size === keys.length);
check("no key is 'book' or empty (the book is null)", !keys.some((k) => k === 'book' || k === ''));
const checkMatch = /constraint knowledge_bases_icon_check check \(\s*icon is null or icon in \(([^)]*)\)/.exec(migSql);
const sqlKeys = checkMatch ? [...checkMatch[1].matchAll(/'([^']*)'/g)].map((m) => m[1]) : [];
check(`${MIGRATION}'s CHECK lists the same keys in the same order`, sqlKeys.length > 0 && JSON.stringify(sqlKeys) === JSON.stringify([...keys]), sqlKeys.join(', '));
// The VERIFY's expected icon_check line (Postgres's normal form) names the same list too.
const verifyLine = migSql.split(/\r?\n/).find((l) => /^--\s+icon_check\s+\|/.test(l)) ?? '';
const verifyKeys = [...verifyLine.matchAll(/'([^']*)'::text/g)].map((m) => m[1]);
check("the migration's expected VERIFY icon_check row names the same keys in the same order", JSON.stringify(verifyKeys) === JSON.stringify([...keys]), verifyKeys.join(', '));

// --- 2. a drawing and a tint per key ------------------------------------------------------
console.log('');
console.log('2. every key has a drawing and a tint:');
const glyphs = glyphMod?.SUBJECT_ICON_GLYPHS ?? {};
const tints = keysMod?.SUBJECT_ICON_TINT ?? {};
check('SUBJECT_ICON_GLYPHS names exactly the keys', JSON.stringify(Object.keys(glyphs).sort()) === JSON.stringify([...keys].sort()) && keys.length > 0, Object.keys(glyphs).join(', '));
check('SUBJECT_ICON_TINT names exactly the keys', JSON.stringify(Object.keys(tints).sort()) === JSON.stringify([...keys].sort()) && keys.length > 0, Object.keys(tints).join(', '));
check('every tint is 1, 2 or 3 (kf-tint-1 peach, -2 green, -3 blue)', keys.length > 0 && keys.every((k) => [1, 2, 3].includes(tints[k])), keys.map((k) => `${k}=${tints[k]}`).join(' '));
check('every drawing is a function component', keys.length > 0 && keys.every((k) => typeof glyphs[k] === 'function'));

// --- 3. each drawing in the system ----------------------------------------------------------
console.log('');
console.log('3. each drawing is a 34 x 34 clay glyph on the shared gradients:');
const defs = clay ? renderToStaticMarkup(React.createElement(clay.ClayDefs)) : '';
const defined = new Set([...defs.matchAll(/id="(kf-c-[a-z]+)"/g)].map((m) => m[1]));
check('ClayDefs defines the shared kf-c-* gradients (at least gold, cream, green, blue, peach, ink, taupe)', ['gold', 'cream', 'green', 'blue', 'peach', 'ink', 'taupe'].every((g) => defined.has(`kf-c-${g}`)), [...defined].join(' '));
const HUE = { 1: 'peach', 2: 'green', 3: 'blue' };
const markup = {};
for (const k of keys) {
  if (typeof glyphs[k] !== 'function') continue;
  const m = renderToStaticMarkup(React.createElement(glyphs[k]));
  markup[k] = m;
  const open = /^<svg[^>]*>/.exec(m)?.[0] ?? '';
  const urls = [...m.matchAll(/url\(#([^)]+)\)/g)].map((x) => x[1]);
  const problems = [];
  if (!/ width="34"/.test(open) || !/ height="34"/.test(open)) problems.push('not 34 x 34');
  if (!/ viewBox="0 0 34 34"/.test(open)) problems.push('viewBox not 0 0 34 34');
  if (!/ aria-hidden="true"/.test(open)) problems.push('not aria-hidden');
  if (!/ focusable="false"/.test(open)) problems.push('focusable');
  if (/<text|<tspan|<foreignObject|<image/.test(m)) problems.push('carries text or an image');
  if (/ id="/.test(m) || /<defs|Gradient|<pattern|<filter/.test(m)) problems.push('defines its own id, gradient, pattern or filter');
  if (/>[^<]+</.test(m)) problems.push('has a text node');
  const unknown = urls.filter((u) => !defined.has(u));
  if (unknown.length) problems.push(`points at undefined ${unknown.join(',')}`);
  if (urls.length === 0) problems.push('uses none of the shared gradients');
  if (urls.includes(`kf-c-${HUE[tints[k]]}`)) problems.push(`drawn with its own tile's hue (${HUE[tints[k]]} on tint ${tints[k]})`);
  check(`${k}: 34 x 34, viewBox 0 0 34 34, aria-hidden, no text, no id of its own, ${urls.length} shared-gradient fills, none in its tile's ${HUE[tints[k]]}`, problems.length === 0, problems.join('; '));
}
const drawn = Object.values(markup);
check('no two drawings are the same markup', drawn.length === keys.length && new Set(drawn).size === drawn.length);
const book = clay ? renderToStaticMarkup(React.createElement(clay.ClayBook, { index: 0 })) : '';
check('no drawing is the book', drawn.length > 0 && !drawn.includes(book));

// --- 4. null is the book --------------------------------------------------------------------
console.log('');
console.log('4. null is the book: unknown values read as null:');
const toKey = keysMod?.subjectIconKey;
const isKey = keysMod?.isSubjectIconKey;
check('every key maps to itself', typeof toKey === 'function' && keys.every((k) => toKey(k) === k && isKey(k)));
const odd = [null, undefined, '', 'book', 'BOOK', 'Maths', 'maths ', 'rocket', 0, 1, {}, ['maths'], 'constructor', '__proto__', 'toString'];
check(`null, unknown strings and non-strings map to null (${odd.length} values, prototype names included)`, typeof toKey === 'function' && odd.every((v) => toKey(v) === null && !isKey(v)), typeof toKey === 'function' ? odd.filter((v) => toKey(v) !== null).map(String).join(',') : 'no subjectIconKey');

// --- 5. the name bound ------------------------------------------------------------------------
console.log('');
console.log('5. the name bound, one number:');
check('SUBJECT_NAME_MAX is 60', keysMod?.SUBJECT_NAME_MAX === 60, String(keysMod?.SUBJECT_NAME_MAX));
const nameCheck = /add constraint knowledge_bases_name_length\s+check \(char_length\(name\) between 1 and (\d+) and btrim\(name\) <> ''\) not valid;/.exec(migSql);
check("the migration's knowledge_bases_name_length bounds the name to 1..SUBJECT_NAME_MAX, not blank", !!nameCheck && Number(nameCheck[1]) === keysMod?.SUBJECT_NAME_MAX, nameCheck?.[0] ?? 'constraint not found');
const newPage = read('src/app/[locale]/dashboard/knowledge/new/page.tsx');
// Subject settings PR 2 gave the field an id, a ref and the empty-name state; the bound is the same.
const nameInput = /<Input\s+id="kf-new-subject-name"\s+ref=\{nameRef\}\s+type="text"\s+required\s+maxLength=\{SUBJECT_NAME_MAX\}\s+value=\{name\}/.test(newPage);
check('the creation form\'s name field carries maxLength={SUBJECT_NAME_MAX}, imported from src/lib/subject-icons', nameInput && /import \{ SUBJECT_NAME_MAX \} from '@\/lib\/subject-icons';/.test(newPage));
check('the creation form has no other maxLength (description and language unchanged)', (newPage.match(/maxLength=/g) ?? []).length === 1);

// --- 6. no screen change ---------------------------------------------------------------------
console.log('');
console.log('6. one door to the drawings:');
const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = resolvePath(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(n)) files.push(p);
  }
})(resolvePath(ROOT, 'src'));
const importers = files.filter((f) => !f.endsWith('SubjectIcons.tsx') && /from ['"](?:[^'"]*clay\/|\.\/)SubjectIcons['"]/.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f));
check('only SubjectGlyph.tsx imports SubjectIcons.tsx (subject settings PR 2)', importers.length === 1 && /SubjectGlyph\.tsx$/.test(importers[0]), importers.join(', '));
check('the book is untouched: ClayBook still picks peach, green, blue by index', /const BOOK_TONES = \['peach', 'green', 'blue'\] as const;/.test(read('src/components/clay/ClayIcons.tsx')) &&
  book.includes('url(#kf-c-peach)'));

console.log('');
const total = pass + failures.length;
console.log(`${pass} passed, ${failures.length} failed, ${total} total`);
if (failures.length) {
  console.log('');
  console.log('FAILURES:');
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
