/**
 * "[?]", THE PAGE READER'S MARK FOR WHAT IT COULD NOT READ, IS NEVER SHOWN AS
 * CONTENT (src/lib/unread-mark.ts).
 *
 * HELD, through the real summary and quiz routes with the SDK and Supabase stubbed:
 *   1. a document with no mark: the user turn sent for Ask, the summary and the
 *      quiz is byte for byte what it was before this file existed;
 *   2. a document with a mark: one note, before the text, in each of the three;
 *   3. a summary loses the sentences that carry a mark, in any of its written
 *      forms, and a stump of a summary is not stored (502, as an empty one is);
 *   4. a quiz loses the questions that carry a mark, in the question or an option,
 *      and keeps the others; with too few left nothing is stored (502);
 *   5. the mark is the one the reader's prompt names, and is no citation;
 *   6. the reader's index notation, x_(i), is not turned into italics in Ask.
 *
 * Tier 0: no network, no credential, no database, no model call.
 * Usage: node --experimental-strip-types scripts/verify-unread-mark.mjs [--self-test]
 */
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { FREE_CEILING_OPEN_URL } from './lib/free-ceiling-stub.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');
const state = { doc: '', reply: '', requests: [], ops: [] };
globalThis.__unread = state;

const STUBS = {
  'next/server': `export const NextResponse = { json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200 }); } };`,
  '@anthropic-ai/sdk': `export default class { constructor() { this.messages = { create: async (req) => { const S = globalThis.__unread; S.requests.push(req);
    return { model: req.model, content: [{ type: 'text', text: S.reply }], stop_reason: 'end_turn', stop_details: null, usage: { input_tokens: 900, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }; } }; } }`,
  '@/lib/supabase/server': `
const S = () => globalThis.__unread;
function chain(table, op, values) {
  const one = () => {
    if (op === 'select' && table === 'documents') return { data: { id: 'doc-1', status: 'ready', chunk_count: 4, embedding_status: 'ready', markdown_content: S().doc, summary: null, summary_generated_at: null, summary_model: null, summary_is_partial: false }, error: null };
    if (op === 'insert' && table === 'quizzes') return { data: { id: 'quiz-1', document_id: 'doc-1', generated_at: 'x', model: values.model, created_at: 'x', is_partial: false }, error: null };
    if (op === 'insert' && table === 'quiz_items') return { data: values.map((v, i) => ({ id: 'qi-' + i, quiz_id: v.quiz_id, question: v.question, options: v.options, position: v.position })), error: null };
    return { data: null, error: null };
  };
  const c = new Proxy({}, { get(_t, prop) { if (prop === 'then') return (a, b) => Promise.resolve(one()).then(a, b); if (prop === 'single' || prop === 'maybeSingle') return async () => one(); return () => c; } });
  return c;
}
export async function createClient() {
  const write = (table, op) => (values) => { S().ops.push({ table, op, values }); return chain(table, op, values); };
  return { auth: { getUser: async () => ({ data: { user: { id: 'user-1', user_metadata: { ai_consent: { version: 1, at: '2026-10-09T00:00:00.000Z' } } } } }) },
    from: (table) => ({ select: () => chain(table, 'select'), insert: write(table, 'insert'), update: write(table, 'update'), delete: write(table, 'delete') }), rpc: async () => ({ data: [], error: null }) };
}`,
  '@/lib/rate-limit': `export async function enforceLimit() { return { allowed: true, count: 1 }; }`,
  '@/lib/study-events': `export async function recordStudyEvent() {}`,
  '@/lib/question-count-server': `export async function giveBackQuestion() { return true; } export function usageDay() { return 'day'; }`,
  '@/lib/ai-allowance-server': `export async function checkAiAllowance() { return { allowed: true }; } export async function recordAiSpend() {}`,
};
// --self-test runs this file again on a copy of unread-mark.ts broken in one place.
const PLANTS = {
  'ascii-only': [String.raw`[?\u061F]+\s*`, String.raw`[?]+\s*`],
  'one-option': ['!it.options.some(hasUnread)', '!hasUnread(it.options[1])'],
  'no-floor': ['kept.length >= MIN_QUIZ_LEFT', 'kept.length >= 1'],
  'filters-off': ['if (!hasUnread(source)) return', 'if (true) return'],
};
const plant = process.env.KF_UNREAD_PLANT;
const withTs = (b) => (existsSync(b + '.ts') ? b + '.ts' : /\.[a-z]+$/i.test(b) ? b : resolve(b, 'index.ts'));
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@/lib/free-ceiling-server') return { url: FREE_CEILING_OPEN_URL, shortCircuit: true };
    if (STUBS[spec] !== undefined) return { url: 'data:text/javascript,' + encodeURIComponent(STUBS[spec]), shortCircuit: true };
    if (spec.startsWith('@/')) return { url: pathToFileURL(withTs(resolve(ROOT, 'src', spec.slice(2)))).href, shortCircuit: true };
    if (spec.startsWith('.') && ctx.parentURL?.includes('/src/')) return { url: pathToFileURL(withTs(resolve(dirname(fileURLToPath(ctx.parentURL)), spec))).href, shortCircuit: true };
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!plant || !url.endsWith('/src/lib/unread-mark.ts')) return next(url, ctx);
    const [from, to] = PLANTS[plant];
    const src = read('src/lib/unread-mark.ts');
    if (!src.includes(from)) throw new Error('plant not found: ' + plant);
    return { format: 'module-typescript', source: src.split(from).join(to), shortCircuit: true };
  },
});
const load = (p) => import(pathToFileURL(resolve(ROOT, p)).href);

const say = console.log;
console.log = console.error = console.warn = () => {};
let passed = 0;
const failed = [];
const check = (label, ok, detail = '') => {
  if (ok) passed += 1;
  else failed.push(label);
  say(`  ${ok ? 'OK  ' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n        ${detail}`}`);
};

const M = await load('src/lib/unread-mark.ts');
const { buildUserTurn } = await load('src/lib/answer-prompt.ts');
const { PAGE_READ_PROMPT } = await load('src/lib/page-reader.ts');
const POST = { summary: (await load('src/app/api/summarize/route.ts')).POST, quiz: (await load('src/app/api/quiz/generate/route.ts')).POST };
async function call(route, doc, reply) {
  Object.assign(state, { doc, reply, requests: [], ops: [] });
  const res = await POST[route](new Request('https://example.test/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ document_id: 'doc-1', locale: 'ar' }) }));
  const c = state.requests[0]?.messages?.[0]?.content;
  return { status: res.status, body: await res.json(), turn: typeof c === 'string' ? c : JSON.stringify(c), ops: [...state.ops] };
}
const PLAIN = 'الخلية وحدة بناء الكائن الحي. قيمة ن هي ٤ في هذا المثال. '.repeat(10).trim();
const MARKED = PLAIN + ' إذن س = [?] في التمرين الثاني.';
const q = (question, options = ['أ', 'ب', 'ج', 'د']) => ({ question, options, correct_index: 1 });
const GOOD = [q('ما وحدة بناء الكائن الحي؟'), q('ما قيمة ن؟', ['١', '٤', '٦', '٨'])];
const NOTE = /marks a word, number or symbol that could not be read/;

say('1 and 2. The three model inputs');
{
  const s = await call('summary', PLAIN, 'ملخص.');
  const z = await call('quiz', PLAIN, JSON.stringify(GOOD));
  // The turns as the routes built them before, written out here.
  check('summary, no mark: the turn runs from "Summarize the following study document." straight to <document>', s.turn.includes(`\n\nSummarize the following study document.\n\n<document>\n${PLAIN}`) && !NOTE.test(s.turn), s.turn.slice(0, 300));
  check('quiz, no mark: "...and nothing else." runs straight to <document>', z.turn.includes(`and nothing else.\n\n<document>\n${PLAIN}`) && !NOTE.test(z.turn), z.turn.slice(0, 600));
  check('Ask, no mark: the turn is the template it always was', buildUserTurn('CTX [1]', 'q?') === "Passages from the student's files:\n\nCTX [1]\n\n---\n\nQuestion: q?");
  const sm = await call('summary', MARKED, 'ملخص.');
  const zm = await call('quiz', MARKED, JSON.stringify(GOOD));
  for (const [name, turn] of [['summary', sm.turn], ['quiz', zm.turn]]) {
    check(`${name}, a mark in the document: the note is there once, before <document>, and the text itself is untouched`, turn.split('marks a word, number').length === 2 && turn.search(NOTE) < turn.indexOf('<document>\n') && turn.includes(MARKED), turn.slice(0, 700));
  }
  const am = buildUserTurn(MARKED, 'q?');
  check('Ask, a mark in a passage: the note first, then the same turn', am.startsWith(M.unreadNoteForAnswer(MARKED)) && NOTE.test(am) && am.endsWith(`Passages from the student's files:\n\n${MARKED}\n\n---\n\nQuestion: q?`));
  check('...it says never to guess, never to write the mark, and to say the part could not be read', /Never write the mark/.test(am) && /never guess/.test(am) && /could not be read clearly/.test(am));
  check('...the Arabic form counts as well', NOTE.test(buildUserTurn('قيمة س [؟].', 'q?')));
  check('...a mark typed in the question alone adds nothing', !NOTE.test(buildUserTurn('CTX', 'what is [?]')));
  check('the Ask route sends buildUserTurn of the passages it cites, and nothing else, as the last user turn', /const userTurn = buildUserTurn\(contextBlock, message\);/.test(read('src/app/api/agent/route.ts')) && /\{ role: 'user', content: userTurn \}/.test(read('src/app/api/agent/route.ts')) && read('src/app/api/agent/route.ts').match(/\buserTurn\b/g).length === 2);
}

say('3. The summary that is stored');
const savedSummary = (r) => r.ops.find((o) => o.op === 'update' && o.table === 'documents')?.values?.summary;
{
  const LONG = 'الخلية وحدة البناء والوظيفة في كل كائن حي على الأرض. قيمة ن هي ٤ في هذا المثال.';
  for (const mark of ['[?]', '[؟]', '[ ? ]', '\\[?\\]']) {
    const r = await call('summary', MARKED.replace('[?]', mark), `${LONG} قيمة س هي ${mark} هنا.`);
    check(`${mark} in the document and in the summary: the note is sent and the sentence is gone, the others stay as written`, NOTE.test(r.turn) && r.status === 200 && savedSummary(r) === LONG, JSON.stringify([r.status, savedSummary(r)]));
  }
  const stump = await call('summary', MARKED, `العوامل ثلاثة. قيمة س هي [?] وهي أهم ما في الدرس كله.`);
  check('the mark took more than half: 502, nothing stored', stump.status === 502 && savedSummary(stump) === undefined, JSON.stringify([stump.status, savedSummary(stump)]));
  const own = await call('summary', PLAIN, 'أكمل: ٢، ٤، [?]، ٨.');
  check('a document with no mark: the summary is stored as the model wrote it', own.status === 200 && savedSummary(own) === 'أكمل: ٢، ٤، [?]، ٨.', JSON.stringify([own.status, savedSummary(own)]));
  for (const [label, from, to] of [
    ['text without a mark comes back untouched', 'النسبة 3.14 تقريبًا. هل هذا صحيح؟ نعم!\n\n\n- نقطة', 'النسبة 3.14 تقريبًا. هل هذا صحيح؟ نعم!\n\n\n- نقطة'],
    ['a decimal point ends no sentence', 'A is 3.14 and [?]. B is 2.5.', 'B is 2.5.'],
    ['an Arabic question mark ends one', 'هل هذا صحيح؟ قيمة س [؟]. نعم.', 'هل هذا صحيح؟ نعم.'],
    ['a list number goes with its line', '1. قيمة س [?].\n2. قيمة ص ٤.', '2. قيمة ص ٤.'],
    ['...and inside a line', '1. الخلية وحدة. 2. قيمة س [?]. 3. آخر.', '1. الخلية وحدة. 3. آخر.'],
    ['a short title is no sentence', 'Dr. Smith found [?] in 1990. Good.', 'Good.'],
    ['a closing quote belongs to its sentence', 'He said "x is [?]." Then "y is 5."', 'Then "y is 5."'],
    ['a closing bracket too', '(x = [?].) Next sentence is fine.', 'Next sentence is fine.'],
  ]) check(label, M.withoutUnreadSentences(from) === to, JSON.stringify(M.withoutUnreadSentences(from)));
  const t0 = Date.now();
  M.withoutUnreadSentences('كلمة '.repeat(40000) + '[?]');
  check('200,000 characters without a full stop take no time', Date.now() - t0 < 1000, `${Date.now() - t0} ms`);
}

say('4. The quiz that is stored');
const savedItems = (r) => r.ops.find((o) => o.op === 'insert' && o.table === 'quiz_items')?.values ?? null;
const names = (list) => list?.map((i) => i.question).join('|');
{
  const FOUR = [...GOOD, q('ما لون الخلية؟'), q('ما حجم الخلية؟')];
  const bad = [q('ما قيمة [؟]؟'), q('ما قيمة س؟', ['[?]', '٢', '٣', '٤']), q('ما قيمة ص؟', ['١', '٢', '٣', '[؟]'])];
  for (const [i, b] of bad.entries()) {
    const r = await call('quiz', MARKED, JSON.stringify([FOUR[0], b, FOUR[1], FOUR[2], FOUR[3]]));
    check(`a mark in ${['the question', 'the first option', 'the last option'][i]}: that question dropped, the four others kept in order`, r.status === 200 && names(savedItems(r)) === names(FOUR), JSON.stringify([r.status, savedItems(r)]));
  }
  const few = await call('quiz', MARKED, JSON.stringify([...GOOD, ...bad]));
  check(`fewer than ${M.MIN_QUIZ_LEFT} left: 502, no quiz row (a quiz is made once and kept)`, few.status === 502 && !few.ops.some((o) => o.table === 'quizzes' && o.op === 'insert'), JSON.stringify([few.status, few.ops]));
  const short = await call('quiz', MARKED, JSON.stringify(GOOD));
  check('a short quiz with no mark in it is kept, as before', short.status === 200 && names(savedItems(short)) === names(GOOD));
  const own = await call('quiz', PLAIN, JSON.stringify([q('ما العدد الناقص: ٢، ٤، [?]، ٨؟')]));
  check('a document with no mark: the questions are stored as the model wrote them', own.status === 200 && savedItems(own)?.length === 1);
}
{
  // Past the character cap the model never sees the text, so a mark there adds no note.
  const far = 'كلمة '.repeat(26000) + '[?]';
  for (const route of ['summary', 'quiz']) {
    const r = await call(route, far, route === 'quiz' ? JSON.stringify(GOOD) : 'ملخص.');
    check(`${route}: a mark only in the part that is cut off adds no note`, r.turn.length > 100000 && !NOTE.test(r.turn));
  }
}

say('5. One mark');
check('the reader is told to write exactly UNREAD_MARK', M.UNREAD_MARK === '[?]' && PAGE_READ_PROMPT.includes(`write ${M.UNREAD_MARK} in its place, exactly so`));
{
  const src = read('src/lib/cited-sources.ts');
  const { citedNumbers } = await load('src/lib/cited-sources.ts');
  check('it is no citation: the answer screen reads digits only', typeof citedNumbers === 'function' ? [...citedNumbers('see [?] and [2]')].join() === '2' : !/\\\?\\\]/.test(src) && /\\d/.test(src));
  check('no lookbehind here (iOS before 16.4 cannot parse one)', !/\(\?<[=!]/.test(read('src/lib/unread-mark.ts')));
  check('the typecheck workflow runs this proof and its self-test', read('.github/workflows/typecheck.yml').includes('verify-unread-mark.mjs && node --experimental-strip-types scripts/verify-unread-mark.mjs --self-test'));
}

say('6. An index on the Markdown screen');
{
  const { keepIndexMarks } = await load('src/lib/plain-formulas.ts');
  const { default: ReactMarkdown } = await import('react-markdown');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createElement } = await import('react');
  const html = (t) => renderToStaticMarkup(createElement(ReactMarkdown, null, t));
  for (const f of ['∑_(ر=١)^(ن) س_(ر)', '∑_(i=1)^(n) x_(i)', '∫_(١)^(٣) س^(٢) ءس + ل_(ر)', '(س)_(١) + ص_(٢)', 'نها_(س → ٢) د_(١)']) {
    check(`${f} is shown as written`, html(keepIndexMarks(f)) === `<p>${f}</p>`, html(keepIndexMarks(f)));
  }
  check('...and without the guard it is not (so the checks above can fail)', html('∑_(i=1)^(n) x_(i)').includes('<em>'));
  check('code, bold, italics and text without an index are untouched', keepIndexMarks('`a_(1)` **b** _c_') === '`a_(1)` **b** _c_' && keepIndexMarks('**b** _c_ [1]') === '**b** _c_ [1]');
  check('the answer bubble draws the guarded text', /\{keepIndexMarks\(content\)\}\s*<\/ReactMarkdown>/.test(read('src/components/agent/MessageBubble.tsx')));
}

if (process.argv.includes('--self-test')) {
  say('Self-test: the same proof, run on a broken guard, must fail');
  const { spawnSync } = await import('node:child_process');
  for (const plant of ['ascii-only', 'one-option', 'no-floor', 'filters-off']) {
    const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(import.meta.url)], { env: { ...process.env, KF_UNREAD_PLANT: plant }, encoding: 'utf8' });
    check(`self-test: ${plant} is caught`, r.status === 1 && /FAIL/.test(r.stdout) && /passed, [1-9]/.test(r.stdout), r.stdout.slice(-300) + r.stderr.slice(-300));
  }
}
say(`\n${passed} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
