/**
 * THE RIGHT ANSWER OF A NEW QUIZ IS EQUALLY LIKELY IN EVERY PLACE
 * (src/lib/quiz-shuffle.ts), on every path that saves a quiz.
 *
 * Why: the model puts it at A or B in most questions (test of 2026-12-30, the
 * quizzes students get today: A 14, B 37, C 9, D 0 of 60), so always tapping B
 * scored 62%.
 *
 * HELD:
 *   1. mixQuizOptions over some 150,000 questions: wherever the right option starts,
 *      it ends in each place equally often, for 2, 3, 4 and 5 options; all 24
 *      orders of four options are equally frequent; two questions of one quiz
 *      are mixed independently; Math.random is never asked;
 *   2. no text changes: question and options byte for byte, the right option is
 *      still the same option (also when two options read the same), other fields
 *      kept, the model's own items left as they were;
 *   3. the REAL /api/quiz/generate, for the student's own file, the sample file,
 *      a file longer than the input cap, a file with the reader's "[?]" and both
 *      languages: the SAVED rows are mixed, the screen gets that same order
 *      without the answer, and a quiz already saved is served as it was;
 *   4. the saved row is the only order: the REAL /api/quiz/submit, the REAL
 *      review reading and the REAL /api/mistakes/submit all mark the option
 *      whose TEXT the model called right;
 *   5. the source, read as a syntax tree: src/ writes `quiz_items` in one place,
 *      the generate route, and what it writes is mixQuizOptions(items). A second
 *      save site, an upsert or an update, a table name that hides the write, a
 *      condition that puts the model's order back, a SQL function or trigger, or
 *      the ingestion service writing the table: each fails here, and whoever
 *      adds one must mix there too and say so in this file. (A name put together
 *      from pieces to hide it is out of reach. So is a student writing their own
 *      rows by hand: the save uses their own session, and they reach only theirs.)
 *
 * The counts are random, so each has a bound that a fair mix passes in all but
 * about one run in a billion (chi-square; BOUND below).
 *
 * Tier 0: no network, no credential, no database, no model call.
 * Usage: node --experimental-strip-types scripts/verify-quiz-shuffle.mjs
 *        … --plants   runs it once per planted fault; each must be caught.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { installPlant, runPlants } from './lib/plant.mjs';
import { FREE_CEILING_OPEN } from './lib/free-ceiling-stub.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROUTE = 'src/app/api/quiz/generate/route.ts';
const LIB = 'src/lib/quiz-shuffle.ts';
const SAVE = 'const itemsToInsert = mixQuizOptions(items).map((it, idx) => ({';

const PLANTS = {
  'not-mixed': { file: ROUTE, from: SAVE, to: 'const itemsToInsert = items.map((it, idx) => ({', want: 'own file: the right option is saved' },
  'skipped-for-a-long-file': { file: ROUTE, from: SAVE, to: 'const itemsToInsert = (isPartial ? items : mixQuizOptions(items)).map((it, idx) => ({', want: 'a file longer than the cap: the right option is saved' },
  'skipped-for-english': { file: ROUTE, from: SAVE, to: "const itemsToInsert = (lang === 'en' ? items : mixQuizOptions(items)).map((it, idx) => ({", want: 'own file, in English: the right option is saved' },
  'unmixed-later-for-pro': { file: ROUTE, from: '    const { data: insertedItems, error: itemsErr } = await supabase', to: "    if ((allowance.tier as string) === 'pro') itemsToInsert.forEach((r, i) => { r.options = items[i].options; r.correct_index = items[i].correct_index; });\n    const { data: insertedItems, error: itemsErr } = await supabase", want: 'nothing touches it before the insert' },
  'skipped-for-three-questions': { file: LIB, from: 'return items.map((item) => {', to: 'if (items.length === 3) return items;\n  return items.map((item) => {', want: 'quizzes of 1 to 10 questions' },
  'answer-not-moved': { file: ROUTE, from: 'correct_index: it.correct_index,\n      position: idx,', to: 'correct_index: items[idx].correct_index,\n      position: idx,', want: 'is the option the model called right' },
  'saved-again-elsewhere': { file: 'src/lib/unread-mark.ts', from: 'export const MIN_QUIZ_LEFT = 3;', to: "export const MIN_QUIZ_LEFT = 3;\nexport const again = (db: any, rows: any) => db.from('quiz_items').insert(rows);", want: 'one place in src/ writes quiz_items' },
  'hidden-table-name': { file: 'src/lib/unread-mark.ts', from: 'export const MIN_QUIZ_LEFT = 3;', to: "export const MIN_QUIZ_LEFT = 3;\nconst T = 'quiz_items';\nexport const again = (db: any, rows: any) => db.from(T).insert(rows);", want: 'the table is always named where it is used' },
  'never-stays': { file: LIB, from: 'randomInt(i + 1)', to: 'randomInt(i)', want: 'ends in each of the 4 places equally often' },
  'naive-mix': { file: LIB, from: 'const j = randomInt(i + 1);', to: 'const j = randomInt(order.length);', want: 'all 24 orders' },
  'one-order-per-quiz': { file: LIB, from: 'return items.map((item) => {', to: 'const one = items.map(() => 0) && [0, 1, 2, 3, 4].map((v) => [randomInt(1e9), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);\n  return items.map((item) => {\n    if (item.options.length === 4) { const o = one.filter((v) => v < 4); return { ...item, options: o.map((p) => item.options[p]), correct_index: o.indexOf(item.correct_index) }; }', want: 'mixed independently' },
  'math-random': { file: LIB, from: 'randomInt(i + 1)', to: 'Math.floor(Math.random() * (i + 1))', want: 'Math.random is never asked' },
  'moved-by-text': { file: LIB, from: 'correct_index: order.indexOf(item.correct_index)', to: 'correct_index: order.map((place) => item.options[place]).indexOf(item.options[item.correct_index])', want: 'two options that read the same' },
};
if (process.argv.includes('--plants')) runPlants(fileURLToPath(import.meta.url), 'KF_SHUFFLE_PLANT', PLANTS, /\d+ passed, \d+ failed/);

const realRandom = Math.random;
let randomAsked = 0;
let passed = 0;
const failed = [];
const say = console.log;
const check = (label, ok, detail = '') => {
  if (ok) passed += 1;
  else failed.push(label);
  say(`  ${ok ? 'OK  ' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n        ${detail}`}`);
};

// --- a small database that keeps what the routes write ------------------------
const db = { documents: [], quizzes: [], quiz_items: [], quiz_mistakes: [], writes: [], raceOn: false, met: false };
const state = { db, reply: '', next: 0 };
globalThis.__shuffle = state;
const SUPABASE = `
const S = () => globalThis.__shuffle;
const pick = (row, cols) => !cols || cols.includes('(') ? { ...row } : Object.fromEntries(cols.split(',').map((c) => c.trim()).map((c) => [c, row[c]]));
function join(row) {
  const it = S().db.quiz_items.find((x) => x.id === row.quiz_item_id);
  const z = S().db.quizzes.find((x) => x.id === it.quiz_id);
  return { ...row, quiz_items: { id: it.id, question: it.question, options: it.options, quizzes: { lang: z.lang, documents: { filename: 'f.pdf' } } } };
}
function from(table) {
  const D = S().db, where = [];
  let op = 'select', values = null, cols = null, order = null, returning = false;
  const run = () => {
    if (op !== 'select') D.writes.push({ table, op, values });
    if (op === 'insert' || op === 'upsert') {
      if (table === 'quizzes' && D.raceOn) return { data: null, error: { code: '23505' } };
      const rows = (Array.isArray(values) ? values : [values]).map((v) => ({ id: '00000000-0000-4000-8000-' + String(++S().next).padStart(12, '0'), created_at: 'x', ...structuredClone(v) }));
      if (op === 'upsert') D[table] = D[table].filter((r) => !rows.some((n) => n.quiz_item_id === r.quiz_item_id));
      D[table].push(...rows);
      return { data: returning ? rows.map((r) => pick(r, cols)) : null, error: null };
    }
    if (op === 'select' && table === 'quizzes' && D.raceOn && !D.met) { D.met = true; return { data: [], error: null }; }
    let rows = D[table].filter((r) => where.every((f) => f(r)));
    if (op === 'delete') { D[table] = D[table].filter((r) => !rows.includes(r)); return { data: null, error: null }; }
    if (op === 'update') { rows.forEach((r) => Object.assign(r, values)); return { data: null, error: null }; }
    if (order) rows = [...rows].sort((a, b) => a[order] - b[order]);
    if (cols && cols.includes('(')) return { data: rows.map(join), error: null };
    return { data: rows.map((r) => pick(structuredClone(r), cols)), error: null };
  };
  const one = async () => { const r = run(); return { data: r.data?.[0] ?? null, error: r.error }; };
  const c = {
    select: (x) => { cols = x; returning = true; return c; },
    insert: (v) => { op = 'insert'; values = v; return c; }, upsert: (v) => { op = 'upsert'; values = v; return c; },
    update: (v) => { op = 'update'; values = v; return c; }, delete: () => { op = 'delete'; return c; },
    eq: (k, v) => { where.push((r) => r[k] === v); return c; }, in: (k, v) => { where.push((r) => v.includes(r[k])); return c; }, lte: (k, v) => { where.push((r) => r[k] <= v); return c; },
    order: (k) => { if (k === 'position') order = k; return c; }, limit: () => c,
    single: one, maybeSingle: one, then: (a, b) => Promise.resolve().then(run).then(a, b),
  };
  return c;
}
export async function createClient() {
  return { auth: { getUser: async () => ({ data: { user: { id: 'user-1', user_metadata: { ai_consent: { version: 1, at: '2026-10-09T00:00:00.000Z' } } } } }) }, from, rpc: async () => ({ data: null, error: null }) };
}`;

installTsxHooks(ROOT, {
  'next/server': `export const NextResponse = { json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200 }); } };`,
  'next/headers': `export async function cookies() { return { get: () => ({ value: 'Africa/Casablanca' }) }; } export async function headers() { return new Headers(); }`,
  '@anthropic-ai/sdk': `export default class { constructor() { this.messages = { create: async (req) => ({ model: req.model, content: [{ type: 'text', text: globalThis.__shuffle.reply }], stop_reason: 'end_turn', stop_details: null, usage: { input_tokens: 900, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }) }; } }`,
  '@/lib/supabase/server': SUPABASE,
  '@/lib/rate-limit': `export async function enforceLimit() { return { allowed: true, count: 1 }; }`,
  '@/lib/study-events': `export async function recordStudyEvent() {}`,
  '@/lib/ai-allowance-server': `export async function checkAiAllowance() { return { allowed: true }; } export async function recordAiSpend() {}`,
  '@/lib/free-ceiling-server': FREE_CEILING_OPEN,
});
const read = installPlant(ROOT, PLANTS, process.env.KF_SHUFFLE_PLANT);
const load = (p) => import(pathToFileURL(resolve(ROOT, p)).href);
const { mixQuizOptions } = await load(LIB);
const { POST: generate } = await load(ROUTE);
const { POST: submit } = await load('src/app/api/quiz/submit/route.ts');
const { POST: review } = await load('src/app/api/mistakes/submit/route.ts');
const { readDueMistakes } = await load('src/lib/mistakes/due.ts');
console.log = console.error = console.warn = () => {};
Math.random = () => { randomAsked += 1; return realRandom(); };

// --- how even is even ----------------------------------------------------------
// Chi-square of the counts against equal ones; the bound is the value a fair mix
// passes about once in a billion runs, by the number of cells.
const BOUND = { 2: 37, 3: 41, 4: 45, 5: 48, 16: 78, 24: 94 };
const spread = (counts) => { const n = counts.reduce((a, b) => a + b, 0), e = n / counts.length; return counts.reduce((s, c) => s + (c - e) ** 2 / e, 0); };
const even = (counts) => counts.length in BOUND && counts.reduce((a, b) => a + b, 0) >= counts.length * 50 && spread(counts) < BOUND[counts.length];
const told = (counts) => `counts ${counts.join(' / ')}, chi-square ${spread(counts).toFixed(1)}, bound ${BOUND[counts.length]}`;
const LETTERS = ['A', 'B', 'C', 'D', 'E'];

say('1. The mix itself');
for (const n of [2, 3, 4, 5]) {
  const bad = [];
  for (let start = 0; start < n; start++) {
    const counts = Array(n).fill(0);
    const options = LETTERS.slice(0, n);
    for (const it of mixQuizOptions(Array.from({ length: 120_000 / 14 }, () => ({ question: 'q', options, correct_index: start })))) counts[it.correct_index] += 1;
    if (!even(counts)) bad.push(`from ${LETTERS[start]}: ${told(counts)}`);
  }
  check(`${n} options: wherever it starts, the right one ends in each of the ${n} places equally often`, bad.length === 0, bad.join('\n        '));
}
{
  const orders = new Map();
  const pairs = Array(16).fill(0);
  for (let k = 0; k < 12_000; k++) {
    const [a, b] = mixQuizOptions([0, 1].map(() => ({ question: 'q', options: ['A', 'B', 'C', 'D'], correct_index: 1 })));
    orders.set(a.options.join(''), (orders.get(a.options.join('')) ?? 0) + 1);
    pairs[a.correct_index * 4 + b.correct_index] += 1;
  }
  const all = [...orders.values(), ...Array(Math.max(0, 24 - orders.size)).fill(0)];
  check('all 24 orders of four options are equally frequent', orders.size === 24 && even(all), told(all));
  check('two questions of one quiz are mixed independently', even(pairs), told(pairs));
}

{
  const bad = [];
  for (let size = 1; size <= 10; size++) {
    const counts = Array(4).fill(0);
    for (let k = 0; k < 2_000 / size; k++) for (const it of mixQuizOptions(Array.from({ length: size }, () => ({ question: 'q', options: ['A', 'B', 'C', 'D'], correct_index: 1 })))) counts[it.correct_index] += 1;
    if (!even(counts)) bad.push(`${size}: ${told(counts)}`);
  }
  check('quizzes of 1 to 10 questions are mixed alike', bad.length === 0, bad.join('\n        '));
}

say('2. No text changes');
{
  // Characters a careless copy would lose: spaces at the ends, a mark on a letter, a joiner, an emoji, a line break.
  const items = [
    { question: ' ما وحدةُ بناء الكائن الحيّ؟ ', options: ['النواة', ' الخليّة ', 'العُضيّة', 'الـسيتوبلازم'], correct_index: 1, extra: { kept: true } },
    { question: 'e\u0301 or \u00e9?\n', options: ['e\u0301', '\u00e9', '👩‍🔬', '\u200fA\u200e', 'x_(i)'], correct_index: 4, extra: 2 },
    { question: 'Yes?', options: ['yes', 'no'], correct_index: 0, extra: null },
  ];
  const before = JSON.stringify(items);
  let bad = 0;
  for (let k = 0; k < 500; k++) {
    mixQuizOptions(items).forEach((out, i) => {
      const was = items[i];
      if (out.question !== was.question || out.extra !== was.extra || Object.keys(out).join() !== Object.keys(was).join()) bad += 1;
      if (JSON.stringify([...out.options].sort()) !== JSON.stringify([...was.options].sort()) || out.options[out.correct_index] !== was.options[was.correct_index]) bad += 1;
    });
  }
  check('question, options and every other field byte for byte, the right option still the right one (500 mixes)', bad === 0, `${bad} differ`);
  check("the model's own items are left as they were", JSON.stringify(items) === before);
  // Two options with the same text: following the text would always name the first of them.
  const counts = Array(4).fill(0);
  for (const it of mixQuizOptions(Array.from({ length: 8_000 }, () => ({ question: 'q', options: ['same', 'same', 'x', 'y'], correct_index: 1 })))) counts[it.correct_index] += 1;
  check('two options that read the same: the answer follows the place, not the text', even(counts), told(counts));
}

say('3. What /api/quiz/generate saves');
const ASK = (lang, i) => (lang === 'ar' ? `السؤال ${i + 1}؟` : `Question ${i + 1}?`);
const quizOf = (lang, n = 4, count = 5) => Array.from({ length: count }, (_, i) => ({ question: ASK(lang, i), options: Array.from({ length: n }, (_, k) => (k === 1 ? `right ${i}` : `wrong ${i}.${k}`)), correct_index: 1 }));
const PLAIN = 'الخلية وحدة بناء الكائن الحي. '.repeat(20);
const FILES = {
  'own file': { doc: { markdown_content: PLAIN }, lang: 'ar' },
  'own file, in English': { doc: { markdown_content: 'The cell is the unit of life. '.repeat(20) }, lang: 'en' },
  'own file, 3 options': { doc: { markdown_content: PLAIN }, lang: 'ar', options: 3 },
  'the sample file': { doc: { markdown_content: read('src/lib/sample-file-data.ts').slice(0, 3000), is_sample: true }, lang: 'ar' },
  'a file longer than the cap': { doc: { markdown_content: 'س '.repeat(70_000) }, lang: 'ar', partial: true },
  'a file with the mark [?]': { doc: { markdown_content: PLAIN + ' س = [?].' }, lang: 'ar', drop: true },
};
const post = async (handler, body) => {
  const res = await handler(new Request('https://example.test/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
};
const make = async (name, file) => {
  Object.assign(db, { documents: [{ id: 'doc-1', status: 'ready', ...file.doc }], quizzes: [], quiz_items: [], quiz_mistakes: [], writes: [], raceOn: false });
  const model = quizOf(file.lang, file.options ?? 4);
  if (file.drop) model[2].question += ' [?]';
  state.reply = JSON.stringify(model);
  const res = await post(generate, { document_id: 'doc-1', locale: file.lang });
  return { res, model: file.drop ? model.filter((_, i) => i !== 2) : model, rows: [...db.quiz_items].sort((a, b) => a.position - b.position) };
};
for (const [name, file] of Object.entries(FILES)) {
  const n = file.options ?? 4;
  const counts = Array(n).fill(0);
  let broken = 0, wrongKey = 0, shown = 0, leaked = 0;
  for (let k = 0; k < 300; k++) {
    const { res, model, rows } = await make(name, file);
    if (res.status !== 200 || rows.length !== model.length || res.body.is_partial !== !!file.partial) { broken += 1; continue; }
    rows.forEach((row, i) => {
      counts[row.correct_index] += 1;
      if (row.position !== i || row.question !== model[i].question || JSON.stringify([...row.options].sort()) !== JSON.stringify([...model[i].options].sort())) broken += 1;
      if (row.options[row.correct_index] !== model[i].options[1]) wrongKey += 1;
      if (JSON.stringify(res.body.items[i]?.options) !== JSON.stringify(row.options) || res.body.items[i]?.id !== row.id) shown += 1;
    });
    if (JSON.stringify(res.body).includes('correct_index')) leaked += 1;
  }
  check(`${name}: the right option is saved in each of the ${n} places equally often (the model always said B)`, even(counts), told(counts));
  check(`${name}: every question is saved, in its place, with its own options; correct_index is the option the model called right`, broken === 0 && wrongKey === 0, `${broken} broken, ${wrongKey} with the wrong answer`);
  check(`${name}: the screen gets the saved order, and never the answer`, shown === 0 && leaked === 0, `${shown} in another order, ${leaked} with correct_index`);
}
{
  // Saved before this change: the model's order.
  const { rows } = await make('own file', FILES['own file']);
  rows.forEach((r) => { r.options = ['a', 'b', 'c', 'd']; r.correct_index = 1; });
  const saved = JSON.stringify(db.quiz_items);
  db.writes = [];
  let same = true;
  for (let k = 0; k < 20; k++) {
    const r = await post(generate, { document_id: 'doc-1', locale: 'ar' });
    if (!r.body.cached || r.body.items.some((it) => it.options.join('') !== 'abcd')) same = false;
  }
  check('a quiz already saved is served in the order it was saved, and nothing is written', same && db.writes.length === 0 && JSON.stringify(db.quiz_items) === saved);
  // Two requests at once: this one finds no quiz, and the other's is there when it saves (23505).
  Object.assign(db, { raceOn: true, met: false });
  const late = await post(generate, { document_id: 'doc-1', locale: 'ar' });
  check("two requests at once: the second gets the first one's order and saves no question", late.status === 200 && late.body.cached && late.body.items.length === 5 && late.body.items.every((it) => it.options.join('') === 'abcd') && !db.writes.some((w) => w.table === 'quiz_items') && JSON.stringify(db.quiz_items) === saved);
}

say('4. The saved row is the only order');
{
  let badGrade = 0, badDue = 0, badReview = 0;
  for (let k = 0; k < 60; k++) {
    const { res, model } = await make('own file', FILES['own file']);
    const items = res.body.items;
    const tap = (it, i, right) => ({ item_id: it.id, selected_index: it.options.findIndex((o) => (o === model[i].options[1]) === right) });
    const wrong = await post(submit, { quiz_id: res.body.quiz.id, answers: items.map((it, i) => tap(it, i, false)) });
    if (wrong.body.score !== 0 || wrong.body.results.some((r, i) => items[i].options[r.correct_index] !== model[i].options[1])) badGrade += 1;
    const right = await post(submit, { quiz_id: res.body.quiz.id, answers: items.map((it, i) => tap(it, i, true)) });
    if (right.body.score !== items.length) badGrade += 1;
    // The five mistakes, due today, as the review screen reads and grades them.
    db.quiz_mistakes.forEach((m) => { m.due_on = '2020-01-01'; });
    const { createClient } = await import('data:text/javascript,' + encodeURIComponent(SUPABASE));
    const due = await readDueMistakes(await createClient(), 'user-1', 'Africa/Casablanca');
    if (due.length !== 5 || due.some((d) => JSON.stringify(d.options) !== JSON.stringify(items.find((it) => it.id === d.id)?.options))) badDue += 1;
    const again = await post(review, { answers: due.map((d) => tap(d, items.findIndex((it) => it.id === d.id), true)) });
    if (due.length === 0 || again.body.score !== due.length || again.body.total !== due.length) badReview += 1;
  }
  check('the quiz: tapping the right TEXT is right, a wrong one is wrong, and the answer shown is the right text (60 quizzes)', badGrade === 0, `${badGrade} wrong`);
  check('the mistakes review shows each question in the order it was saved', badDue === 0, `${badDue} wrong`);
  check('...and grades the right text as right', badReview === 0, `${badReview} wrong`);
}
check('Math.random is never asked', randomAsked === 0 && !/Math\.random/.test(read(LIB).replace(/\/\*[\s\S]*?\*\//g, '')) && /import \{ randomInt \} from 'node:crypto';/.test(read(LIB)), `asked ${randomAsked} times`);
Math.random = realRandom;

say('5. Every place that can write a quiz question');
{
  const ts = createRequire(pathToFileURL(resolve(ROOT, 'package.json')).href)('typescript');
  const files = (dir, ext) => readdirSync(resolve(ROOT, dir), { recursive: true }).map((f) => `${dir}/${String(f).replace(/\\/g, '/')}`).filter((f) => ext.test(f));
  const uses = [], strays = [];
  let scanned = 0;
  for (const file of files('src', /\.[cm]?[jt]sx?$/)) {
    const text = read(file);
    scanned += 1;
    if (!text.includes('quiz_items')) continue;
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const walk = (node) => {
      // The name itself, or a REST address that ends in it (or goes on to a query).
      if ((ts.isStringLiteralLike(node) && node.text === 'quiz_items') || ((ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) && /\/quiz_items\b/.test(node.getText()))) {
        const call = node.parent;
        const verb = ts.isCallExpression(call) && call.arguments[0] === node && ts.isPropertyAccessExpression(call.expression) && call.expression.name.text === 'from' ? call.parent : null;
        // Named in .from('quiz_items') and used on the spot: anything else hides what is done with the table.
        if (verb && ts.isPropertyAccessExpression(verb) && ts.isCallExpression(verb.parent) && verb.parent.expression === verb) uses.push({ file, verb: verb.name.text, arg: verb.parent.arguments[0], tree });
        else strays.push(`${file}: ${call.getText().slice(0, 90)}`);
      }
      ts.forEachChild(node, walk);
    };
    walk(tree);
  }
  const writes = uses.filter((u) => !['select', 'delete'].includes(u.verb));
  check(`the table is always named where it is used, never kept under another name (${scanned} files, ${uses.length} uses)`, scanned > 300 && uses.length >= 5 && strays.length === 0, strays.join('\n        ') || `${scanned} files, ${uses.length} uses`);
  check('one place in src/ writes quiz_items: the insert of /api/quiz/generate', writes.length === 1 && writes[0].file === ROUTE && writes[0].verb === 'insert', writes.map((w) => `${w.file}: ${w.verb}`).join('; '));

  // What that insert is given, word for word, and that the name is used for nothing else: a condition inside the
  // .map, or a line that puts the model's order back for some students, would pass every run above.
  const SAVED = 'mixQuizOptions(items).map((it, idx) => ({ quiz_id: quizRow.id, question: it.question, options: it.options, correct_index: it.correct_index, position: idx, }))';
  const save = writes.find((w) => w.file === ROUTE);
  const name = save?.arg && ts.isIdentifier(save.arg) ? save.arg.text : null;
  let ours = false, named = 0, init = '';
  const look = (node) => {
    if (name && ts.isIdentifier(node) && node.text === name) named += 1;
    if (name && ts.isVariableDeclaration(node) && node.name.getText() === name) init = node.initializer?.getText().replace(/\s+/g, ' ') ?? '';
    if (ts.isImportDeclaration(node) && node.moduleSpecifier.text === '@/lib/quiz-shuffle') ours = /^import \{ mixQuizOptions \} from/.test(node.getText());
    ts.forEachChild(node, look);
  };
  if (save) look(save.tree);
  check('...what it writes is mixQuizOptions(items), row by row, and nothing touches it before the insert', ours && named === 2 && init === SAVED, `used ${named} times; ${init.slice(0, 260)}`);

  const outside = [...files('supabase', /\.(sql|ts|js)$/), ...files('services', /\.py$/)].filter((f) => {
    if (f === 'supabase/database.types.ts') return false; // the generated types name every table
    const text = read(f).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--.*$/gm, '');
    if (!f.endsWith('.sql')) return text.includes('quiz_items');
    // Dynamic SQL that names it, and a trigger on it (which could reorder what we saved), count too.
    if (/\bexecute\s+format\s*\([^;]*quiz_items/i.test(text) || /\bcreate\s+(or\s+replace\s+)?(constraint\s+)?trigger\b[^;]*\bon\s+("?public"?\.)?"?quiz_items\b/i.test(text)) return true;
    return /\b(insert\s+into|update|merge\s+into|copy)\s+(only\s+)?("?public"?\.)?"?quiz_items\b/i.test(text);
  });
  check('no SQL, trigger or ingestion code writes it', outside.length === 0, outside.join(', '));
  const ci = readFileSync(resolve(ROOT, '.github/workflows/typecheck.yml'), 'utf8');
  check('CI runs this proof and its plants', /run: node --experimental-strip-types scripts\/verify-quiz-shuffle\.mjs && node --experimental-strip-types scripts\/verify-quiz-shuffle\.mjs --plants/.test(ci));
}

say(`\n${passed} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
