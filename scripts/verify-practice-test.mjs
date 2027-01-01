/**
 * Executable proof of the practice test from saved questions (PR 1): the REAL
 * routes, library and page source, over an in-memory database that keeps each
 * student to their own rows and answers a select with the columns it names.
 * No network, no database, no AI call. What a student sees and presses is
 * proven on the production build by scripts/verify-ask-failure.mjs (the
 * `practice-` scenarios) and design-c check 77; the same reads under the real
 * policies by scripts/verify-mistakes-db.mjs.
 *
 *   A  the 14 approved strings by md5, and no other text on the screens;
 *   B  the lengths, the first quizzes a length needs, the questions in turn;
 *   C  POST /api/practice/questions: no key, own files only, bounded;
 *   D  POST /api/practice/submit: the grade, the key, the mistakes, the event;
 *   E  the test kept on the device: ids and choices, one account's, cleared;
 *   F  the file list the server reads;
 *   G  the source: what these files may not touch.
 *
 *   --plants   each planted fault must be caught by its own finding.
 */
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { installPlant, runPlants } from './lib/plant.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const Q = 'src/app/api/practice/questions/route.ts';
const SUBMIT = 'src/app/api/practice/submit/route.ts';
const DRAFT = 'src/lib/practice/draft.ts';
const PLAN = 'src/lib/practice/plan.ts';
const TEST = 'src/components/practice/PracticeTest.tsx';
const PLANTS = {
  'key-early': { file: Q, from: "'id, question, options, quizzes(lang, document_id, documents(filename))'", to: "'id, question, options, correct_index, quizzes(lang, document_id, documents(filename))'", want: 'C no answer key is read' },
  'key-early-sent': { file: Q, from: '.map((it) => ({ id: it.id, question: it.question,', to: '.map((it) => ({ correct_index: 0, id: it.id, question: it.question,', want: 'C no answer key is sent' },
  'key-blank': { file: SUBMIT, from: '      if (attempted) {\n        attemptedCount++;\n        result.correct_index = item.correct_index;', to: '      result.correct_index = item.correct_index;\n      if (attempted) {\n        attemptedCount++;', want: 'D the key is revealed for attempted questions only' },
  'other-student': { file: SUBMIT, from: 'const supabase = await createClient();', to: 'const supabase = await createClient(); globalThis.__pt.rls = false;', want: "D another student's question is not graded" },
  'other-student-read': { file: Q, from: 'const supabase = await createClient();', to: 'const supabase = await createClient(); globalThis.__pt.rls = false;', want: "C another student's file gives nothing" },
  'double-event': { file: SUBMIT, from: 'recordOnce(supabase, started_at, now, timeZone),', to: "recordStudyEvent(supabase, 'quiz_submitted'),", want: 'D the same test sent twice is one event' },
  'lost-day': { file: SUBMIT, from: ' && localDay(new Date(data[0].occurred_at), timeZone) === localDay(now, timeZone)', to: '', want: 'D finished on a later day' },
  'blank-event': { file: SUBMIT, from: 'if (attemptedCount > 0) {', to: 'if (results.length > 0) {', want: 'D an all-blank test is no study' },
  'last-wins': { file: SUBMIT, from: 'if (!submitted.has(id)) ', to: '', want: 'D the first answer to a question counts' },
  'unbounded': { file: SUBMIT, from: 'answers.length > PRACTICE_MAX', to: 'answers.length > 1e9', want: 'D more than 20 answers' },
  'raw-id': { file: SUBMIT, from: "typeof item_id !== 'string' || !UUID_RE.test(item_id)", to: "typeof item_id !== 'string'", want: 'D a malformed id never reaches a query' },
  'stale-draft': { file: DRAFT, from: '  removeWhere((key) => !key.startsWith(`${PREFIX}${userId}:`));\n', to: '', want: "E another account's test is removed" },
  'sign-out': { file: 'src/components/layout/SignOutButton.tsx', from: '      clearAllDrafts();\n', to: '', want: 'E signing out clears it' },
  'all-quizzes': { file: PLAN, from: '    if (have >= count) break;\n', to: '', want: 'B only as many first quizzes as the length needs' },
  'same-files': { file: Q, from: 'perFile.sort((a, b) => a.asked - b.asked);', to: '', want: 'C another test starts with the files not asked yet' },
  'other-language': { file: PLAN, from: ' ?? own[0] ?? null', to: ' ?? null', want: 'C a quiz in the other language is used' },
  'plan-name': { file: TEST, from: "return q.errors.limit;", to: "return 'Pro has higher limits.';", want: 'G no words of its own' },
  'own-label': { file: TEST, from: '<h1 ref={title} ', to: '<h1 aria-label="Practice" ref={title} ', want: 'G no words of its own' },
  'offer': { file: TEST, from: "import { useSingleFlight } from '@/lib/use-single-flight';\n", to: "import { useSingleFlight } from '@/lib/use-single-flight';\nimport { StudyLimitOffer } from '@/components/iap/ProOffer';\n", want: 'G no offer' },
};
if (process.argv.includes('--plants')) runPlants(fileURLToPath(import.meta.url), 'KF_PRACTICE_PLANT', PLANTS, / passed, \d+ failed/);

let pass = 0;
const failures = [];
const check = (name, ok, detail = '') => {
  if (ok) pass += 1; else failures.push(name);
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`.slice(0, 700) : ''}`);
};

// --- the database: rows with an owner, and a select that answers what it names --------------------
const S = (globalThis.__pt = { user: 'A', rls: true, tz: 'Africa/Casablanca', t: {}, log: [], fail: new Set(), eventReads: true });
const DB = `
const S = globalThis.__pt;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
function parse(s) {
  const out = []; let depth = 0, cur = '';
  for (const c of s + ',') {
    if (c === ',' && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; }
    if (c === '(') depth++; if (c === ')') depth--; cur += c;
  }
  return out.map((x) => { const m = /^(\\w+)\\((.*)\\)$/s.exec(x); return m ? [m[1], parse(m[2])] : [x, null]; });
}
const seen = (t) => (S.t[t] ?? []).filter((r) => !S.rls || r.owner === S.user);
function shape(table, row, cols) {
  const o = {};
  for (const [c, sub] of cols) {
    if (!sub) { if (!(c in row)) throw new Error('no column ' + table + '.' + c); o[c] = row[c]; continue; }
    if (table === 'quizzes' && c === 'quiz_items') o[c] = seen('quiz_items').filter((r) => r.quiz_id === row.id).map((r) => shape(c, r, sub));
    else { const fk = { quizzes: 'quiz_id', documents: 'document_id' }[c]; const r = seen(c).find((x) => x.id === row[fk]); o[c] = r ? shape(c, r, sub) : null; }
  }
  return o;
}
function chain(table) {
  let cols = '', filters = [], order = null, max = Infinity, one = false, put = null;
  const run = async () => {
    await null;
    S.log.push({ table, cols, filters, put });
    if (S.fail.has(table)) return { data: null, error: { code: 'XX000', message: 'planted' } };
    if (filters.some(([, c, v]) => /(^|_)id$/.test(c) && c !== 'user_id' && [v].flat().some((x) => !UUID.test(x)))) return { data: null, error: { code: '22P02', message: 'invalid uuid' } };
    if (put) {
      for (const r of put) {
        const was = S.t[table].find((x) => x.user_id === r.user_id && x.quiz_item_id === r.quiz_item_id);
        if (was) Object.assign(was, r); else S.t[table].push({ owner: r.user_id, ...r });
      }
      return { data: null, error: null };
    }
    let rows = seen(table).filter((r) => filters.every(([op, c, v]) => (op === 'eq' ? r[c] === v : op === 'in' ? v.includes(r[c]) : r[c] >= v)));
    if (order) rows = [...rows].sort((a, b) => (a[order[0]] < b[order[0]] ? -1 : 1) * (order[1] ? 1 : -1));
    rows = rows.slice(0, max).map((r) => shape(table, r, parse(cols)));
    return { data: one ? rows[0] ?? null : rows, error: null };
  };
  const c = {
    select: (s) => { cols = s; return c; }, eq: (k, v) => { filters.push(['eq', k, v]); return c; }, in: (k, v) => { filters.push(['in', k, v]); return c; },
    gte: (k, v) => { filters.push(['gte', k, v]); return c; }, order: (k, o) => { order = [k, o?.ascending !== false]; return c; }, limit: (n) => { max = n; return c; },
    maybeSingle: () => { one = true; return c; }, upsert: (rows) => { put = rows; return c; }, then: (a, b) => run().then(a, b),
  };
  return c;
}
export async function createClient() {
  return {
    auth: { getUser: async () => ({ data: { user: S.user ? { id: S.user } : null } }) },
    from: chain,
    rpc: async (fn, args) => { S.log.push({ table: 'rpc', cols: fn }); if (S.fail.has('rpc')) return { error: { message: 'planted' } }; S.t.study_events.push({ owner: S.user, kind: args.p_kind, occurred_at: new Date().toISOString() }); return { error: null }; },
  };
}`;
installTsxHooks(ROOT, {
  'next/server': `export const NextResponse = { json: (b, i) => new Response(JSON.stringify(b), { status: i?.status ?? 200, headers: { 'content-type': 'application/json' } }) };`,
  'next/headers': `export async function cookies() { return { get: (n) => (n === 'kf_tz' ? { value: globalThis.__pt.tz } : undefined) }; }\nexport async function headers() { return new Headers(); }`,
  '@/lib/supabase/server': DB,
});
const PLANT = process.env.KF_PRACTICE_PLANT || '';
const read = installPlant(ROOT, PLANTS, PLANT);
const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const errors = [];
console.error = (...a) => errors.push(String(a[0]));

const plan = await load(PLAN);
const draft = await load(DRAFT);
const { readPracticeFiles } = await load('src/lib/practice/files.ts');
const questions = await load(Q);
const submitRoute = await load(SUBMIT);
const { useTranslation: dict } = await load('src/lib/i18n/index.ts');
const { localDay } = await load('src/lib/mistakes/schedule.ts');

const ID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Files 1.. of the student A in subject 900; [saved questions, quiz language, text length, chunks]. Item ids: file * 100 + position. */
function seed(files, extra = {}) {
  Object.assign(S, { user: 'A', rls: true, tz: 'Africa/Casablanca', log: [], fail: new Set() });
  S.t = { knowledge_bases: [{ owner: 'A', id: ID(900) }, { owner: 'B', id: ID(901) }], documents: [], quizzes: [], quiz_items: [], quiz_mistakes: [], study_events: [] };
  const put = (owner, kb) => ([saved, lang = 'en', text = 5000, chunks = 9, status = 'ready'], i) => {
    const n = (owner === 'A' ? 0 : 50) + i + 1;
    S.t.documents.push({ owner, id: ID(n), kb_id: kb, filename: `${owner}${n}.pdf`, status, chunk_count: chunks, embedding_status: 'ready', markdown_content: 'x '.repeat(text), created_at: `2026-01-${String(28 - i).padStart(2, '0')}` });
    if (saved === null) return;
    S.t.quizzes.push({ owner, id: ID(n * 10000), document_id: ID(n), lang });
    // Stored out of order on purpose: `position` is the order.
    for (let k = saved - 1; k >= 0; k -= 1) S.t.quiz_items.push({ owner, id: ID(n * 100 + k), quiz_id: ID(n * 10000), question: `q${n}-${k}`, options: ['a', 'b', 'c', 'd'], correct_index: k % 4, position: k });
  };
  files.forEach(put('A', ID(900)));
  [[5]].forEach(put('B', ID(901)));
  Object.assign(S.t, extra);
}
async function post(route, body) {
  S.log = [];
  const res = await route.POST(new Request('http://x/', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));
  S.rls = true;
  return { status: res.status, body: await res.json() };
}
const idsOf = (r) => r.body.items?.map((x) => x.id);

// =====================================================================================
console.log('A. the strings');
{
  const rec = read('docs/copy/ARABIC_STRINGS_app_v32.md');
  const sums = [...rec.matchAll(/^(\w+) +([0-9a-f]{32}) ([0-9a-f]{32})$/gm)];
  const md5 = (s) => createHash('md5').update(s, 'utf8').digest('hex');
  // The list's own md5s joined, so the record cannot be changed with the dictionary.
  check('A the record holds the 14 md5s the owner approved', sums.length === 14 && md5(sums.map((m) => m[0].replace(/ +/g, ' ')).join('\n')) === 'ea25fe9ce431104fa4721ed0747478b0', md5(sums.map((m) => m[0].replace(/ +/g, ' ')).join('\n')));
  for (const [i, loc] of [[2, 'en'], [3, 'ar']]) {
    const d = dict(loc).dashboard.practice;
    check(`A ${loc}: exactly those 14 keys, each at its md5`, eq(Object.keys(d), sums.map((m) => m[1])) && sums.every((m) => md5(d[m[1]]) === m[i]), sums.filter((m) => md5(d[m[1]] ?? '') !== m[i]).map((m) => m[1]));
    check(`A ${loc}: no plan name, no "free", no website`, !/\b(pro|free|plan|premium)\b|احترافي|مجان|باقة|tryknowflow/i.test(Object.values(d).join(' ')));
  }
}

// =====================================================================================
console.log('B. lengths and first quizzes');
{
  const f = (saved, id = 'x') => ({ id, filename: id, saved, thin: false });
  const L = (...s) => plan.lengthsFor(s.map((n) => f(n)));
  check('B lengths go up to what the files hold, an unmade quiz counted as five', eq(L(5), [5]) && eq(L(0), [5]) && eq(L(5, 5), [5, 10]) && eq(L(5, 5, 0), [5, 10, 15]) && eq(L(5, 5, 5, 5, 5), [5, 10, 15, 20]) && eq(L(5, 4), [5]));
  check('B a quiz of 3 or 4 has no length to choose, and no minimum', eq(L(3), []) && eq(L(4), []) && eq(L(), []));
  const three = [f(5, 'a'), f(0, 'b'), f(0, 'c')];
  const made = (n, list = three) => plan.firstQuizzes(list, n).map((x) => x.id).join('');
  check('B only as many first quizzes as the length needs', made(5) === '' && made(10) === 'b' && made(15) === 'bc' && made(5, [f(0, 'a')]) === 'a' && made(5, [f(3, 'a')]) === '' && made(5, [f(4, 'a'), f(0, 'b')]) === 'b', [5, 10, 15].map((n) => made(n)));
  check('B questions are taken from the files in turn', eq(plan.takeInTurn([['a1', 'a2', 'a3'], ['b1'], ['c1', 'c2']], 5), ['a1', 'b1', 'c1', 'a2', 'c2']) && eq(plan.takeInTurn([], 5), []) && eq(plan.takeInTurn([['a']], 5), ['a']));
  const gen = read('src/app/api/quiz/generate/route.ts');
  check('B the text floor and the five are the quiz route\'s own', gen.includes(`const MIN_CONTENT_CHARS = ${plan.MIN_QUIZ_TEXT_CHARS};`) && gen.includes(`const QUIZ_QUESTION_COUNT = ${plan.FIRST_QUIZ};`));
  const doc = (o) => ({ id: 'd', status: 'ready', embedding_status: 'ready', chunk_count: 3, markdown_content: 'x'.repeat(200), ...o });
  const offers = (o, q = []) => plan.offersPractice([doc(o)], new Set(q));
  check('B the card: a readable file of 200 characters, or one with a quiz; nothing else',
    offers({}) && !offers({ markdown_content: 'x '.repeat(199) }) && !offers({ chunk_count: 0 }) && !offers({ status: 'processing' }) && !offers({ status: 'error' }) && offers({ markdown_content: 'x' }, ['d']) && !plan.offersPractice([], new Set()));
}

// =====================================================================================
console.log('C. POST /api/practice/questions');
{
  seed([[5], [5], [3, 'ar'], [0], [null]]);
  const bad = ['{', {}, { document_ids: [] }, { document_ids: 'x', count: 5 }, { document_ids: ["x'; --"], count: 5 }, { document_ids: [ID(1)] }, { document_ids: [ID(1)], count: 21 }, { document_ids: [ID(1)], count: 0 }, { document_ids: [ID(1)], count: 2.5 },
    { document_ids: Array.from({ length: 251 }, (_, i) => ID(i)), count: 5 }, { document_ids: [ID(1)], count: 5, skip: 'x' }, { item_ids: Array.from({ length: 21 }, (_, i) => ID(i)) }, { item_ids: [42] }, { item_ids: [] }];
  let ok = true;
  for (const b of bad) { const r = await post(questions, b); if (r.status !== 400 || S.log.length) { ok = false; check('C refused', false, { b, r }); } }
  check('C a malformed, empty or oversized body is a 400 before any read', ok);
  S.user = null;
  const out = await post(questions, { document_ids: [ID(1)], count: 5 });
  check('C signed out: 401, nothing read', out.status === 401 && S.log.length === 0);
  S.user = 'A';

  const one = await post(questions, { document_ids: [ID(1)], count: 5, locale: 'en' });
  check('C one file: its five questions, in their order', eq(idsOf(one), [100, 101, 102, 103, 104].map(ID)) && eq(one.body.files, [ID(1)]) && Date.parse(one.body.started_at) <= Date.now(), one);
  const reads = [...S.log];
  const two = await post(questions, { document_ids: [ID(1), ID(2)], count: 10, locale: 'en' });
  check('C several files: from each in turn, with its file\'s name', eq(idsOf(two), [100, 200, 101, 201, 102, 202, 103, 203, 104, 204].map(ID)) && two.body.items[1].filename === 'A2.pdf' && two.body.items[1].document_id === ID(2), idsOf(two));
  const again = await post(questions, { item_ids: [ID(202), ID(101)] });
  reads.push(...S.log);
  check('C a test left open: the same questions, in its order', eq(idsOf(again), [ID(202), ID(101)]) && again.body.items[0].filename === 'A2.pdf' && again.body.items[0].lang === 'en' && again.body.items[0].document_id === ID(2), again);
  const sent = JSON.stringify([one, two, again]);
  check('C no answer key is read', reads.length > 0 && !reads.some((l) => l.cols.includes('correct_index') || l.cols.includes('*')), reads.map((l) => l.cols));
  check('C no answer key is sent', !sent.includes('correct_index') && one.body.items.every((x) => eq(Object.keys(x).sort(), ['document_id', 'filename', 'id', 'lang', 'options', 'question'])), Object.keys(one.body.items?.[0] ?? {}));

  const short = await post(questions, { document_ids: [ID(3)], count: 5, locale: 'en' });
  check('C a quiz in the other language is used, and says which it is', short.body.items?.length === 3 && short.body.items.every((x) => x.lang === 'ar'), short);
  check('C a quiz of three gives three', short.body.items?.length === 3);
  S.t.quizzes.push({ owner: 'A', id: ID(777), document_id: ID(3), lang: 'en' });
  const empty = await post(questions, { document_ids: [ID(3), ID(4), ID(5)], count: 5, locale: 'en' });
  check('C a quiz with no question is no quiz', empty.body.items?.length === 3 && eq(empty.body.files?.slice().sort(), [ID(3), ID(4), ID(5)]), empty);

  const next = await post(questions, { document_ids: [ID(1), ID(2)], count: 5, skip: [100, 101, 102, 103, 104, 200].map(ID), locale: 'en' });
  check('C another test holds none of the questions already used', eq(idsOf(next), [201, 202, 203, 204].map(ID)), idsOf(next));

  {
    // More files than the test has questions: the next test begins where the last one stopped.
    seed([[5], [5], [5]]);
    const a = await post(questions, { document_ids: [ID(1), ID(2), ID(3)], count: 2, locale: 'en' });
    const b = await post(questions, { document_ids: [ID(1), ID(2), ID(3)], count: 2, skip: idsOf(a), locale: 'en' });
    check('C another test starts with the files not asked yet', eq(idsOf(a), [100, 200].map(ID)) && eq(idsOf(b), [300, 101].map(ID)), [idsOf(a), idsOf(b)]);
    seed([[5], [5], [3, 'ar'], [0], [null]]);
  }
  const theirs = await post(questions, { document_ids: [ID(1), ID(51)], count: 10, locale: 'en' });
  const theirItem = await post(questions, { item_ids: [ID(5100), ID(100)] });
  check("C another student's file gives nothing", theirs.body.items?.length === 5 && !JSON.stringify(theirs).includes(ID(51)) && eq(idsOf(theirItem), [ID(100)]), { theirs: idsOf(theirs), theirItem: idsOf(theirItem) });

  S.t.documents = S.t.documents.filter((d) => d.id !== ID(2));
  const gone = await post(questions, { document_ids: [ID(1), ID(2)], count: 10, locale: 'en' });
  const goneItem = await post(questions, { item_ids: [ID(100), ID(200)] });
  check('C a file deleted before Start is absent from the list and the test', eq(gone.body.files, [ID(1)]) && gone.body.items.length === 5 && eq(idsOf(goneItem), [ID(100)]), gone);
  S.fail.add('quizzes'); S.fail.add('quiz_items');
  check('C a failed read is a 500, not an empty test', (await post(questions, { document_ids: [ID(1)], count: 5 })).status === 500 && (await post(questions, { item_ids: [ID(100)] })).status === 500);
}

// =====================================================================================
console.log('D. POST /api/practice/submit');
const answer = (n, i) => ({ item_id: ID(n), selected_index: i });
const soon = () => new Date(Date.now() - 60_000).toISOString();
{
  seed([[5], [5]]);
  for (const [what, b] of [['bad JSON', '{'], ['no answers', {}], ['answers that are no list', { answers: 'x' }]]) check(`D ${what} -> 400`, (await post(submitRoute, b)).status === 400 && S.log.length === 0);
  check('D more than 20 answers -> 400, before any read', (await post(submitRoute, { answers: Array.from({ length: 21 }, () => answer(100, 0)) })).status === 400 && S.log.length === 0);
  S.user = null;
  check('D signed out -> 401, nothing read', (await post(submitRoute, { answers: [answer(100, 0)] })).status === 401 && S.log.length === 0);

  // 100: right is 0; 101: 1; 102: 2; 103: 3; 104: 0.
  seed([[5], [5]]);
  const r = await post(submitRoute, { answers: [answer(200, 0), answer(101, 3), answer(102, null), answer(103, 9), answer(104, -1)], started_at: soon() });
  const res = r.body.results ?? [];
  check('D graded in the order seen, across files: 1 of 5', r.body.score === 1 && r.body.total === 5 && eq(res.map((x) => x.item_id), [200, 101, 102, 103, 104].map(ID)) && eq(res.map((x) => x.is_correct), [true, false, false, false, false]), r);
  check('D the key is revealed for attempted questions only', eq(res.map((x) => x.correct_index ?? null), [0, 1, null, null, null]), res);
  check('D wrong attempts alone enter the mistakes, due tomorrow', eq(S.t.quiz_mistakes.map((m) => [m.user_id, m.quiz_item_id, m.stage]), [['A', ID(101), 0]]) && S.t.quiz_mistakes[0].due_on > localDay(new Date(), S.tz), S.t.quiz_mistakes);
  check('D a test with one real answer is one study event', S.t.study_events.length === 1 && S.t.study_events[0].kind === 'quiz_submitted');

  // The same body again, as after an answer that never arrived.
  seed([[5]]);
  const body = { answers: [answer(100, 1), answer(101, 1)], started_at: soon() };
  const first = await post(submitRoute, body);
  const rows = S.t.quiz_mistakes.length;
  const second = await post(submitRoute, body);
  check('D the same test sent twice is one event', S.t.study_events.length === 1, S.t.study_events);
  check('D ...one mistake row, and the same grade', rows === 1 && S.t.quiz_mistakes.length === 1 && eq(first, second));
  S.t.study_events[0].occurred_at = new Date(Date.now() - 120_000).toISOString();
  await post(submitRoute, body);
  check('D a later test is an event of its own', S.t.study_events.length === 2);

  seed([[5]]);
  const yesterday = new Date(Date.now() - 26 * 3600_000).toISOString();
  S.t.study_events.push({ owner: 'A', kind: 'quiz_submitted', occurred_at: new Date(Date.now() - 25 * 3600_000).toISOString() });
  await post(submitRoute, { answers: [answer(100, 0)], started_at: yesterday });
  check('D finished on a later day, it is that day\'s study', S.t.study_events.length === 2);
  for (const [what, started_at] of [['none', undefined], ['not a date', 'x'], ['in the future', new Date(Date.now() + 9e6).toISOString()]]) {
    seed([[5]]);
    const x = await post(submitRoute, { answers: [answer(100, 0)], started_at });
    check(`D a start time that is ${what}: graded, one event`, x.status === 200 && x.body.score === 1 && S.t.study_events.length === 1);
  }

  seed([[5]]);
  const blank = await post(submitRoute, { answers: [answer(100, null), answer(101, 7)], started_at: soon() });
  check('D an all-blank test is no study, no mistake, no key', blank.body.total === 2 && blank.body.score === 0 && S.t.study_events.length === 0 && S.t.quiz_mistakes.length === 0 && !JSON.stringify(blank).includes('correct_index'), blank);

  seed([[5]]);
  const dup = await post(submitRoute, { answers: [answer(101, 0), answer(101, 1)], started_at: soon() });
  check('D the first answer to a question counts', dup.body.total === 1 && dup.body.score === 0 && dup.body.results[0].selected_index === 0, dup);

  seed([[5]]);
  const odd = await post(submitRoute, { answers: [{ item_id: "x'; drop table quizzes; --", selected_index: 0 }, null, 4, { item_id: 42 }, answer(100, 0)], started_at: soon() });
  check('D a malformed id never reaches a query', odd.status === 200 && odd.body.total === 1 && S.log.filter((l) => l.table === 'quiz_items').every((l) => eq(l.filters, [['in', 'id', [ID(100)]]])), S.log);
  const none = await post(submitRoute, { answers: [{ item_id: 'x' }] });
  check('D nothing to grade: 200, nothing read', none.status === 200 && none.body.total === 0 && S.log.length === 0);

  seed([[5]]);
  const theirs = await post(submitRoute, { answers: [answer(5100, 1), answer(100, 0)], started_at: soon() });
  check("D another student's question is not graded, not revealed, not recorded", theirs.body.total === 1 && !JSON.stringify(theirs).includes(ID(5100)) && S.t.quiz_mistakes.length === 0, theirs);

  seed([[5], [5]]);
  S.t.quiz_items = S.t.quiz_items.filter((x) => x.quiz_id !== ID(20000));
  const gone = await post(submitRoute, { answers: [answer(100, 0), answer(200, 0)], started_at: soon() });
  check('D a file deleted during the test: its questions are absent, the rest is graded', gone.body.total === 1 && gone.body.score === 1 && eq(gone.body.results.map((x) => x.item_id), [ID(100)]), gone);

  seed([[5]]);
  S.fail.add('quiz_mistakes'); S.fail.add('rpc'); S.fail.add('study_events');
  const open = await post(submitRoute, { answers: [answer(100, 1)], started_at: soon() });
  check('D a record that cannot be written never costs the grade', open.status === 200 && open.body.total === 1 && open.body.results[0].correct_index === 0);
  seed([[5]]);
  S.fail.add('study_events');
  await post(submitRoute, { answers: [answer(100, 0)], started_at: soon() });
  check('D when the log cannot be read, the day is recorded', S.t.study_events.length === 1);
  S.fail.add('quiz_items');
  check('D when the questions cannot be read: 500, nothing recorded', (await post(submitRoute, { answers: [answer(100, 0)] })).status === 500 && S.t.study_events.length === 1);
}

// =====================================================================================
console.log('E. the test kept on the device');
{
  const shelf = () => {
    const o = Object.create({
      getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; }, setItem(k, v) { this[k] = String(v); }, removeItem(k) { delete this[k]; },
    });
    return o;
  };
  const d = { files: [ID(1)], count: 5, used: [ID(9)], ids: [ID(100), ID(101)], picks: { [ID(100)]: 2 }, started: '2026-12-31T10:00:00.000Z' };
  globalThis.localStorage = shelf();
  localStorage.setItem('kf-paid', 'keep');
  draft.writeDraft('A', 'S', d);
  check('E it opens again as it was', eq(draft.readDraft('A', 'S'), d) && draft.readDraft('A', 'other') === null);
  check('E it holds ids, choices, the length and the start, nothing else', eq(Object.keys(JSON.parse(localStorage[Object.keys(localStorage).find((k) => k.startsWith('kf-practice:'))])).sort(), ['count', 'files', 'ids', 'picks', 'started', 'used']));
  check("E another account's test is never opened", draft.readDraft('B', 'S') === null);
  check("E another account's test is removed as soon as it is seen", !Object.values(localStorage).some((v) => v.includes(ID(100))) && localStorage['kf-paid'] === 'keep', { ...localStorage });
  const key = (() => { draft.writeDraft('A', 'S', d); return Object.keys(localStorage).find((k) => k.startsWith('kf-practice:')); })();
  let safe = true;
  for (const v of ['{', 'null', '[]', '{"ids":["x"]}', JSON.stringify({ ...d, ids: [] }), JSON.stringify({ ...d, ids: Array(21).fill(ID(1)) }), JSON.stringify({ ...d, picks: 4 }), JSON.stringify({ ...d, files: ['../x'] })]) { localStorage[key] = v; if (draft.readDraft('A', 'S') !== null) safe = false; }
  localStorage[key] = JSON.stringify({ ...d, picks: { [ID(100)]: 'x', [ID(101)]: -1, [ID(5)]: 1 } });
  check('E a note that is damaged is no test, and a damaged choice is no choice', safe && eq(draft.readDraft('A', 'S')?.picks, {}));
  draft.writeDraft('A', 'S', d); draft.writeDraft('A', 'T', d);
  draft.clearDraft('A', 'S');
  check('E a finished test goes, the other subject\'s stays', draft.readDraft('A', 'S') === null && draft.readDraft('A', 'T') !== null);
  draft.clearAllDrafts();
  check('E clearing takes every test and nothing else', eq(Object.keys(localStorage), ['kf-paid']));
  globalThis.localStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  let threw = false;
  try { draft.writeDraft('A', 'S', d); draft.readDraft('A', 'S'); draft.clearDraft('A', 'S'); draft.clearAllDrafts(); } catch { threw = true; }
  check('E with no storage nothing breaks', !threw);
  const after = (p, a) => { const s = read(p); const i = s.indexOf(a); const j = s.indexOf('clearAllDrafts();'); return i >= 0 && j > i && j - i < 60; };
  check('E signing out clears it, in the menu, on the password page, and with the account',
    after('src/components/layout/SignOutButton.tsx', 'await supabase.auth.signOut();') && after('src/app/[locale]/reset-password/page.tsx', 'await supabase.auth.signOut();') && after('src/components/dashboard/DeleteAccountCard.tsx', 'if (response.ok) {'));
}

// =====================================================================================
console.log('F. the files of a subject');
{
  const { createClient } = await import('data:text/javascript,' + encodeURIComponent(DB));
  seed([[5], [null], [null, 'en', 150, 1], [null, 'en', 0, 0], [3, 'ar', 150, 1], [null, 'en', 199, null], [null, 'en', 9, 9, 'processing'], [0]]);
  const files = await readPracticeFiles(await createClient(), ID(900), 'en');
  check('F newest first; each with its saved questions; too little text is said, never hidden; an unready file is not there',
    eq(files.map((f) => [f.filename, f.saved, f.thin]), [['A1.pdf', 5, false], ['A2.pdf', 0, false], ['A3.pdf', 0, true], ['A4.pdf', 0, true], ['A5.pdf', 3, false], ['A6.pdf', 0, true], ['A8.pdf', 0, false]]), files);
  const texts = S.log.filter((l) => l.cols.includes('markdown_content'));
  check('F only the short files have their text read', texts.length === 1 && eq(texts[0].filters, [['in', 'id', [ID(3), ID(5), ID(6)]]]), texts);
  check('F no question, option or key is read', !S.log.some((l) => /question|options|correct_index|\*/.test(l.cols)), S.log.map((l) => l.cols));
  check("F another student's subject is no subject", (await readPracticeFiles(await createClient(), ID(901), 'en')) === null);
  S.fail.add('quizzes');
  check('F a failed read throws, so the list never looks empty', await readPracticeFiles(await createClient(), ID(900), 'en').then(() => false, () => true));
}

// =====================================================================================
console.log('G. the source');
{
  const bare = (p) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const [q, s, test, entry, page, files] = [Q, SUBMIT, TEST, 'src/components/practice/PracticeEntry.tsx', 'src/app/[locale]/dashboard/practice/[id]/page.tsx', 'src/lib/practice/files.ts'].map(bare);
  check('G grading and reading use no AI, limit, allowance, consent, hold or service role', ![q, s, files, page].some((x) => /anthropic|enforceLimit|rate-limit|allowance|ai-consent|free-ceiling|service_role|supabase-js|SERVICE/i.test(x)));
  check('G the rules are the quiz\'s own: isAttempted, the mistakes writer, the event writer', /import \{ isAttempted \} from '@\/lib\/quiz-grading'/.test(s) && /import \{ recordQuizMistakes \} from '@\/lib\/mistakes\/record'/.test(s) && /import \{ recordStudyEvent \} from '@\/lib\/study-events'/.test(s) && !/\.(insert|upsert|update|delete)\(/.test(q + s + files + page));
  check('G correct_index is named in the grading route and nowhere before it', !/correct_index/.test(q + files + page + entry) && !/\.from\(|supabase/.test(test + entry));
  // Every letter a student reads comes from the dictionary.
  const literal = [test, entry].flatMap((x) => [...x.matchAll(/>\s*([^<>{}=;()]*\p{L}[^<>{}=;()]*)</gu)].map((m) => m[1].trim()).filter((x) => !/^:.*\?$/.test(x)).concat([...x.matchAll(/'([^'\n]*\p{L}\.)'|"([^"\n]*\p{L}\.)"/gu)].map((m) => m[1] ?? m[2])));
  // ...and by the syntax tree: text, literals drawn as children, and the attributes that are read aloud.
  for (const src of [test, entry]) {
    const drawn = (n) => (ts.isStringLiteralLike(n) ? [n.text] : ts.isConditionalExpression(n) ? [...drawn(n.whenTrue), ...drawn(n.whenFalse)] : ts.isBinaryExpression(n) ? [...drawn(n.left), ...drawn(n.right)] : ts.isParenthesizedExpression(n) ? drawn(n.expression) : ts.isTemplateExpression(n) ? [n.head.text, ...n.templateSpans.map((x) => x.literal.text)] : []);
    (function visit(n) {
      const said = ts.isJsxText(n) ? [n.text]
        : ts.isJsxExpression(n) && n.expression && !ts.isJsxAttribute(n.parent) ? (ts.isBinaryExpression(n.expression) ? drawn(n.expression.right) : drawn(n.expression))
        : ts.isJsxAttribute(n) && n.initializer && /^(aria-(label|description|roledescription|valuetext)|title|placeholder|alt)$/.test(n.name.getText()) ? drawn(ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer) : [];
      literal.push(...said.filter((x) => /\p{L}/u.test(x)));
      ts.forEachChild(n, visit);
    })(ts.createSourceFile('x.tsx', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  }
  check('G no words of its own on the screens', literal.length === 0 && !/[\u0600-\u06FF]/.test(test + entry), literal);
  check('G no offer, no rating, no route\'s own sentence (one names a plan on the web)', !/iap|ProOffer|WebOffer|\/pro\b|pricing|useReviewTrigger|review\/|readServerLimitMessage|freeDay\.web/i.test(test + entry));
  const codes = { 'daily-limit': 'src/lib/rate-limit.ts', 'quiz-declined': 'src/app/api/quiz/generate/route.ts' };
  check('G the refusal codes it reads are the routes\' own', Object.entries(codes).every(([c, p]) => test.includes(`'${c}'`) && read(p).includes(`'${c}'`)));
  check('G a first quiz is asked for from today\'s route alone, one press at a time, after the permission', /post\('\/api\/quiz\/generate', \{ document_id: file\.id, locale \}\)/.test(test) && /const start = once\(/.test(test) && /const submit = once\(/.test(test) && test.indexOf("ensureAiConsent(null, { trigger: 'quiz' })") > 0 && test.indexOf("ensureAiConsent(null, { trigger: 'quiz' })") < test.indexOf("'/api/quiz/generate'"));
  check('G both routes are POST with Server-Timing', [q, s].every((x) => /export const POST = withServerTiming\(handlePOST\);/.test(x) && !/export .*\bGET\b/.test(x)));
  check('G the page asks who it is, and leaves when the subject is not theirs', /getRequestUser\(\)/.test(page) && /if \(!user\) redirect/.test(page) && /if \(!files\) redirect/.test(page));
}

console.log(`\n${pass} passed, ${failures.length} failed${PLANT ? `  PLANT=${PLANT}` : ''}`);
process.exit(failures.length ? 1 : 0);
