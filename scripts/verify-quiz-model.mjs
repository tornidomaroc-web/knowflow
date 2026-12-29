/**
 * Executable proof for big item 7, PR 4: /api/quiz/generate sends Claude Haiku
 * 5.5 exactly as arm Q55 was measured, and /api/agent still sends Haiku 4.5.
 *
 * WHAT IT HOLDS. The study's run 2 (2026-12-07), arm Q55: 23 of 24 quizzes
 * passed, 0 truncated, 0 errors, at about a tenth of Haiku 4.5's price. Q55 is
 * production's request with three changes and no others, each held here:
 *
 *   (a) THE MODEL. The request names claude-haiku-5-5, and that id has a
 *       price card. The stored quiz row says the same model.
 *   (b) THINKING DISABLED. On by default on Haiku 5.5; left on it spends the
 *       same ceiling on reasoning the student never sees.
 *   (c) NO ASSISTANT PREFILL. Haiku 5.5 answers a prefilled request with a
 *       400, so the request carries ONE message, the user turn, and nothing
 *       re-attaches a "[" to the reply.
 *
 * And what Q55 kept from production, which must not drift with it:
 *
 *   (d) max_tokens 4,096; one ephemeral-cached system block carrying the
 *       STRICT JSON rule; a user turn that opens with the language directive
 *       and wraps the material in a <document> block; no streaming; no
 *       output_config (arm Q55s, structured output, is NOT what shipped).
 *
 * THE PARSE, AS DECIDED. The whole reply must be one JSON array:
 *   - a bare array parses; so does one in ```json fences or with whitespace
 *     around it;
 *   - a reply WITHOUT the leading "[" (the old prefill-continuation shape)
 *     fails;
 *   - prose before or after an array fails (it is not clipped away);
 *   - a prose decline (the shape Haiku 5.5 wrote on an empty document in run
 *     1), and prose quoting an example array, store nothing;
 *   - stop_reason max_tokens stores nothing even when the array closed before
 *     the cut; stop_reason refusal stores nothing even when the refused text
 *     is a whole quiz.
 * Every failure is the route's 502; the daily counter moves once; the spend
 * is recorded at what was billed, on Haiku 5.5's card (short card, and the
 * long one the route's 120,000-character cap reaches).
 *
 * THE DECLINE LINE (big item 7, PR 4b). A refusal and a reply that is not one
 * bare array (a prose decline above all) carry the quiz's own line,
 * dashboard.quiz.errors.declined, approved by the owner 2026-12-11, with the
 * code 'quiz-declined', in each locale. The Arabic is held against the
 * approved code-point list written out HERE, not read from the dictionary.
 * A cut reply (max_tokens), an array that fails validation and an API error
 * keep their old lines and carry no code. On main the decline cases fail.
 *
 * WHAT IS STUBBED, AND WHY THAT IS HONEST: `next/server`, the Supabase server
 * client (every insert recorded, never written), `enforceLimit` (counts),
 * the query embedding, the study events and
 * `recordAiSpend` (recorded), and the Anthropic SDK, which RECORDS THE REQUEST
 * and returns a chosen reply. The routes, the price module and the refusal
 * billing rule are the real thing; the expected prices are computed HERE from
 * the published rates.
 *
 * ON MAIN IT FAILS: the quiz route sends Haiku 4.5 with an assistant "["
 * prefill, no thinking parameter, re-attaches "[" to the reply and clips
 * prose away around the outermost brackets.
 *
 * Tier 0: no network, no credential, no database, no model call, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-quiz-model.mjs
 */
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { FREE_CEILING_OPEN_URL } from './lib/free-ceiling-stub.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');

// The decided settings, written out here; none of it is read from the route.
const QUIZ_MODEL_WANTED = 'claude-haiku-5-5';
const HAIKU_45 = 'claude-haiku-4-5-20251001';
const MAX_TOKENS_WANTED = 4096;
const FAIL_LINE = 'Could not generate a valid quiz right now. Please try again shortly.';
const API_ERROR_LINE = 'Could not generate a quiz right now. Please try again shortly.';
const DECLINED_CODE = 'quiz-declined';
// The approved line (owner, 2026-12-11), written out here and never read from
// the dictionary: 33 code points, and the English twin.
const DECLINED_AR_CPS = 'U+0644 U+0645 U+0020 U+0646 U+0633 U+062A U+0637 U+0639 U+0020 U+0635 U+0646 U+0639 U+0020 U+0627 U+062E U+062A U+0628 U+0627 U+0631 U+0020 U+0645 U+0646 U+0020 U+0647 U+0630 U+0627 U+0020 U+0627 U+0644 U+0645 U+0644 U+0641 U+002E';
const DECLINED = {
  ar: String.fromCodePoint(...DECLINED_AR_CPS.split(' ').map((u) => parseInt(u.slice(2), 16))),
  en: "We couldn't make a quiz from this file.",
};
const cpList = (str) => [...str].map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(' ');

// The published cards (USD per million tokens). Haiku 4.5: 1 / 5, cache read
// 0.10, cache write 1.25. Haiku 5.5: 0.10 / 0.50 up to 100,000 prompt tokens,
// 0.50 / 2.50 above, cache read 0.1x input and cache write 1.25x input.
const ref45 = (t) =>
  Number((t.i * (1.0 / 1_000_000) + t.o * (5.0 / 1_000_000) + t.cr * (0.1 / 1_000_000) + t.cw * (1.25 / 1_000_000)).toFixed(6));
const ref55 = (t) => {
  const long = t.i + t.cr + t.cw > 100_000;
  const [ri, ro, rcr, rcw] = long ? [500, 2500, 50, 625] : [100, 500, 10, 125]; // nano-USD a token
  return Math.round((t.i * ri + t.o * ro + t.cr * rcr + t.cw * rcw) / 1000) / 1_000_000;
};

// ARABIC IN THIS FILE: none typed; built from code points.
const ar = (...cps) => String.fromCodePoint(...cps);
const AR_WORD_A = ar(0x0645, 0x0631, 0x0648, 0x0646, 0x0629);
const AR_WORD_B = ar(0x0627, 0x0644, 0x0637, 0x0644, 0x0628);
const AR_QMARK = ar(0x061f);
const AR_OPTIONS = [ar(0x0623), ar(0x0628), ar(0x062c), ar(0x062f)];
const DOC_TEXT = 'Mitochondria make most of the ATP a cell uses. Ribosomes build proteins. '.repeat(8); // 584 characters

// --- stubs --------------------------------------------------------------------
const state = { requests: [], reply: null, ops: [], spend: [], events: [], counter: 0 };
globalThis.__quizModelStub = state;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200, headers: { 'content-type': 'application/json' } }); },
};`;

const SUPABASE_STUB = `
const S = () => globalThis.__quizModelStub;
const DOC = { id: 'doc-1', status: 'ready', chunk_count: 4, embedding_status: 'ready', markdown_content: ${JSON.stringify(DOC_TEXT)} };
function chain(table, op, values) {
  const result = () => {
    if (op === 'insert' && table === 'conversations') return { data: { id: 'convo-1' }, error: null };
    if (op === 'insert' && table === 'quizzes') return { data: { id: 'quiz-1', document_id: 'doc-1', generated_at: 'x', model: values.model, created_at: 'x', is_partial: false }, error: null };
    if (op === 'insert' && table === 'quiz_items') return { data: (values || []).map((v, i) => ({ id: 'qi-' + i, quiz_id: v.quiz_id, question: v.question, options: v.options, position: v.position })), error: null };
    if (op === 'insert' || op === 'update' || op === 'delete') return { data: null, error: null };
    if (table === 'documents') return { data: [DOC], error: null };
    return { data: null, error: null };
  };
  const single = () => {
    if (op === 'select' && table === 'documents') return { data: DOC, error: null };
    if (op === 'select') return { data: null, error: null };
    return result();
  };
  const c = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'then') return (res, rej) => Promise.resolve(result()).then(res, rej);
      if (prop === 'single' || prop === 'maybeSingle') return async () => single();
      return () => c;
    },
  });
  return c;
}
export async function createClient() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1', user_metadata: { ai_consent: { version: 1, at: '2026-10-09T00:00:00.000Z' } } } } }) },
    from(table) {
      return {
        select: () => chain(table, 'select'),
        insert: (values) => { S().ops.push({ table, op: 'insert', values }); return chain(table, 'insert', values); },
        update: (values) => { S().ops.push({ table, op: 'update', values }); return chain(table, 'update', values); },
        delete: () => { S().ops.push({ table, op: 'delete' }); return chain(table, 'delete'); },
      };
    },
    rpc: async () => ({ data: [], error: null }),
  };
}`;

const ANTHROPIC_STUB = `
export default class Anthropic {
  constructor() {
    this.messages = {
      create: async (req) => {
        const S = globalThis.__quizModelStub;
        S.requests.push(JSON.parse(JSON.stringify(req)));
        if (S.reply instanceof Error) throw S.reply;
        const r = S.reply;
        if (req.stream) {
          return (async function* () {
            yield { type: 'message_start', message: { model: req.model, usage: { input_tokens: r.usage.input_tokens, output_tokens: 0, cache_read_input_tokens: r.usage.cache_read_input_tokens, cache_creation_input_tokens: r.usage.cache_creation_input_tokens } } };
            for (const t of r.texts) yield { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } };
            yield { type: 'message_delta', delta: { stop_reason: r.stop_reason, stop_sequence: null }, usage: { output_tokens: r.usage.output_tokens } };
            yield { type: 'message_stop' };
          })();
        }
        return { id: 'msg_test', type: 'message', role: 'assistant', model: req.model, content: r.texts.map((text) => ({ type: 'text', text })), stop_reason: r.stop_reason, stop_details: r.stop_details ?? null, usage: r.usage };
      },
    };
  }
}`;

const STUBS = {
  'next/server': NEXT_SERVER,
  '@anthropic-ai/sdk': ANTHROPIC_STUB,
  '@/lib/supabase/server': SUPABASE_STUB,
  '@/lib/rate-limit': `export async function enforceLimit() { globalThis.__quizModelStub.counter++; return { allowed: true, count: 1 }; }`,
  '@/lib/ingestion': `export async function embedQuery(_m, onTokens) { if (onTokens) onTokens(3); return [0]; }`,
  '@/lib/study-events': `export async function recordStudyEvent(_s, kind) { globalThis.__quizModelStub.events.push(kind); }`,
  // Giving a question back is proved by scripts/verify-question-count.mjs; here it does nothing.
  '@/lib/question-count-server': `export async function giveBackQuestion() { return true; } export function usageDay() { return 'day'; }`,
  '@/lib/ai-allowance-server': `export async function checkAiAllowance() { return { allowed: true }; } export async function recordAiSpend(_u, kind, usd) { globalThis.__quizModelStub.spend.push({ kind, usd }); }`,
};

const inline = (src) => 'data:text/javascript,' + encodeURIComponent(src);
const withTs = (base) => (/\.[a-z]+$/i.test(base) ? base : existsSync(base + '.ts') ? base + '.ts' : resolvePath(base, 'index.ts'));

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@/lib/free-ceiling-server') return { url: FREE_CEILING_OPEN_URL, shortCircuit: true };
    if (STUBS[spec] !== undefined) return { url: inline(STUBS[spec]), shortCircuit: true };
    if (spec.startsWith('@/')) return { url: pathToFileURL(withTs(resolvePath(ROOT, 'src', spec.slice(2)))).href, shortCircuit: true };
    if (spec.startsWith('.') && ctx.parentURL && ctx.parentURL.startsWith('file:')) {
      return { url: pathToFileURL(withTs(resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec))).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

const ROUTES = { agent: 'src/app/api/agent/route.ts', quiz: 'src/app/api/quiz/generate/route.ts' };
const loaded = new Map();
async function routePost(name) {
  if (!loaded.has(name)) loaded.set(name, (await import(pathToFileURL(resolvePath(ROOT, ROUTES[name])).href)).POST);
  return loaded.get(name);
}

const logs = [];
const realLog = console.log;
const realError = console.error;
const realWarn = console.warn;
console.log = (...a) => logs.push(a.map(String).join(' '));
console.error = (...a) => logs.push(a.map(String).join(' '));
console.warn = (...a) => logs.push(a.map(String).join(' '));

async function call(name, reply, locale = 'ar') {
  Object.assign(state, { requests: [], reply, ops: [], spend: [], events: [], counter: 0 });
  logs.length = 0;
  const POST = await routePost(name);
  const body = name === 'agent' ? { message: 'What do mitochondria make?', kb_id: 'kb-1', locale } : { document_id: 'doc-1', locale };
  const res = await POST(new Request('https://example.test/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  const text = await res.text();
  const usage = logs.map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((o) => o && o.tag === 'kf-usage') ?? null;
  return { status: res.status, text, usage, request: state.requests[0] ?? null, ops: [...state.ops], spend: [...state.spend], events: [...state.events], counter: state.counter, logs: [...logs] };
}

let passed = 0;
const failed = [];
function check(label, ok, detail = '') {
  if (ok) { passed++; realLog(`  ok    ${label}`); }
  else { failed.push(label); realLog(`  FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); }
}

const SHORT = { input_tokens: 1_748, output_tokens: 560, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }; // run 2, Q55, cell-ar.ar rep 1
const LONG = { input_tokens: 110_000, output_tokens: 665, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }; // the 120,000-character cap
const tk = (u) => ({ i: u.input_tokens, o: u.output_tokens, cr: u.cache_read_input_tokens, cw: u.cache_creation_input_tokens });
const reply = (texts, stop_reason = 'end_turn', usage = SHORT, stop_details) => ({ texts, stop_reason, usage, ...(stop_details ? { stop_details } : {}) });

const ITEMS = Array.from({ length: 5 }, (_, i) => ({ question: `${AR_WORD_A} ${AR_WORD_B} ${i + 1}${AR_QMARK}`, options: AR_OPTIONS, correct_index: i % 4 }));
const ARRAY = JSON.stringify(ITEMS);
const stored = (r) => r.ops.filter((o) => o.op === 'insert' || o.op === 'update');
const quizSaved = (r) => r.status === 200 && r.ops.some((o) => o.table === 'quizzes' && o.op === 'insert') && (r.ops.find((o) => o.table === 'quiz_items')?.values.length === 5);

// ----------------------------------------------------------------- (a)(b)(c)(d)
realLog('(a) the model, (b) thinking disabled, (c) no assistant prefill, (d) what Q55 kept');
for (const locale of ['ar', 'en']) {
  const r = await call('quiz', reply([ARRAY]), locale);
  const req = r.request;
  check(`[${locale}] the quiz request reached the SDK`, !!req, `status=${r.status}`);
  check(`[${locale}] (a) it names ${QUIZ_MODEL_WANTED}`, !!req && req.model === QUIZ_MODEL_WANTED, `model=${req && req.model}`);
  check(`[${locale}] (a) that id has a price card`, !!req && (await import('@/lib/ai-allowance')).KNOWN_PRICED_MODELS.includes(req.model));
  check(`[${locale}] (b) thinking is disabled`, !!req && req.thinking && req.thinking.type === 'disabled' && Object.keys(req.thinking).length === 1, `thinking=${req && JSON.stringify(req.thinking)}`);
  check(`[${locale}] (c) exactly one message, the user turn: no assistant prefill`,
    !!req && Array.isArray(req.messages) && req.messages.length === 1 && req.messages[0].role === 'user' && !req.messages.some((m) => m.role === 'assistant'),
    `roles=${req && JSON.stringify(req.messages.map((m) => m.role))}`);
  check(`[${locale}] (d) max_tokens is ${MAX_TOKENS_WANTED}`, !!req && req.max_tokens === MAX_TOKENS_WANTED, `max_tokens=${req && req.max_tokens}`);
  const sys = req && Array.isArray(req.system) ? req.system : [];
  check(`[${locale}] (d) one ephemeral-cached system block with the STRICT JSON rule`,
    sys.length === 1 && sys[0].type === 'text' && sys[0].cache_control && sys[0].cache_control.type === 'ephemeral' && /STRICT JSON ONLY/.test(sys[0].text));
  const turn = req && req.messages && req.messages[0] ? String(req.messages[0].content) : '';
  check(`[${locale}] (d) the user turn opens with the language directive and wraps the material in <document>`,
    turn.indexOf('Write every question and every answer option in ') === 0 && /<document>\n[\s\S]*\n<\/document>$/.test(turn) && turn.includes(DOC_TEXT.trim().slice(0, 60)),
    JSON.stringify(turn.slice(0, 60)));
  check(`[${locale}] (d) no streaming, no output_config, no other top-level field`,
    !!req && !req.stream && !('output_config' in req) && JSON.stringify(Object.keys(req).sort()) === JSON.stringify(['max_tokens', 'messages', 'model', 'system', 'thinking']),
    `keys=${req && JSON.stringify(Object.keys(req).sort())}`);
  check(`[${locale}] control: the bare array is saved, 5 items, model ${QUIZ_MODEL_WANTED} on the row and in the response`,
    quizSaved(r) && r.ops.find((o) => o.table === 'quizzes').values.model === QUIZ_MODEL_WANTED && JSON.parse(r.text).model === QUIZ_MODEL_WANTED,
    `status=${r.status} ops=${JSON.stringify(r.ops.map((o) => o.table))}`);
}

// --------------------------------------------------------------------- the parse
realLog('the parse: the whole reply must be one array');
const PROSE_DECLINE = "I can't create the quiz because the document block is empty. There's no study material between the <document> tags, so there are no facts to base the questions on.";
// The fifth column: which 502 a failure gives. 'declined' = the decline line
// with its code (not one bare array: PR 4b); 'fail' = the old line, no code.
const CASES = [
  ['a bare array', [ARRAY], 'end_turn', true],
  ['the array sent in two text pieces', [ARRAY.slice(0, 40), ARRAY.slice(40)], 'end_turn', true],
  ['the array in ```json fences', ['```json\n' + ARRAY + '\n```'], 'end_turn', true],
  ['the array with whitespace around it', ['\n  ' + ARRAY + '\n'], 'end_turn', true],
  ['no leading "[" (the old prefill-continuation shape)', [ARRAY.slice(1)], 'end_turn', false, 'declined'],
  ['prose before the array', ['Here is your quiz:\n' + ARRAY], 'end_turn', false, 'declined'],
  ['prose after the array', [ARRAY + '\n\nGood luck with your studies!'], 'end_turn', false, 'declined'],
  ['a prose decline (Haiku 5.5 on an empty document, run 1)', [PROSE_DECLINE], 'end_turn', false, 'declined'],
  ['prose quoting an example array', ['I cannot write five questions from this. An item would look like ' + JSON.stringify([ITEMS[0]]) + ' but there is nothing to test.'], 'end_turn', false, 'declined'],
  ['an empty reply', [], 'end_turn', false, 'declined'],
  ['a JSON object, not an array', [JSON.stringify({ questions: ITEMS })], 'end_turn', false, 'declined'],
  ['an array whose items fail validation (one option, no correct_index)', [JSON.stringify([{ question: 'Q?', options: ['A'] }])], 'end_turn', false, 'fail'],
  ['cut at the ceiling after the array closed (max_tokens)', [ARRAY + '\n\nNote: every question'], 'max_tokens', false, 'fail'],
  ['a whole array, but stop_reason max_tokens', [ARRAY], 'max_tokens', false, 'fail'],
];
const bodyOf = (r) => { try { return JSON.parse(r.text); } catch { return {}; } };
for (const [label, texts, stop, saves, line] of CASES) {
  const usage = stop === 'max_tokens' ? { ...SHORT, output_tokens: MAX_TOKENS_WANTED } : SHORT;
  const r = await call('quiz', reply(texts, stop, usage));
  if (saves) {
    check(`${label}: saved`, quizSaved(r), `status=${r.status} body=${r.text.slice(0, 100)}`);
  } else {
    check(`${label}: nothing stored`, stored(r).length === 0, JSON.stringify(stored(r).map((o) => o.table)));
    if (line === 'declined') {
      check(`${label}: 502 with the decline line and code`, r.status === 502 && bodyOf(r).error === DECLINED.ar && bodyOf(r).code === DECLINED_CODE, `${r.status} ${r.text.slice(0, 120)}`);
    } else {
      check(`${label}: 502 with the old line, no code`, r.status === 502 && bodyOf(r).error === FAIL_LINE && !('code' in bodyOf(r)), `${r.status} ${r.text.slice(0, 120)}`);
    }
  }
  check(`${label}: the daily counter moved once; spend ${ref55(tk(usage))} on Haiku 5.5's card`,
    r.counter === 1 && r.spend.length === 1 && r.spend[0].kind === 'quiz' && r.spend[0].usd === ref55(tk(usage)), `counter=${r.counter} spend=${JSON.stringify(r.spend)}`);
}
{
  const r = await call('quiz', reply([PROSE_DECLINE]));
  check('a prose decline is logged as [quiz-not-array] with its length, never its text',
    r.logs.some((l) => l.startsWith('[quiz-not-array]') && l.includes(`output_chars=${PROSE_DECLINE.length}`)) && !r.logs.some((l) => l.includes('document block is empty')));
  check('the kf-usage line still says end_turn, truncated false, model 5.5', r.usage && r.usage.stop_reason === 'end_turn' && r.usage.truncated === false && r.usage.model === QUIZ_MODEL_WANTED);
}

// ---------------------------------------------------------------------- refusal
realLog('a refusal stores nothing, even when its text is a whole quiz');
for (const [label, texts, category, outTok, billed] of [
  ['refused before any output (cyber: not billed)', [], 'cyber', 0, false],
  ['refused part way, the text a whole array (billed)', [ARRAY], 'bio', 40, true],
]) {
  const usage = { ...SHORT, output_tokens: outTok };
  const r = await call('quiz', reply(texts, 'refusal', usage, { type: 'refusal', category, explanation: null }));
  check(`${label}: nothing stored`, stored(r).length === 0, JSON.stringify(stored(r).map((o) => o.table)));
  check(`${label}: 502 with the decline line and code`, r.status === 502 && bodyOf(r).error === DECLINED.ar && bodyOf(r).code === DECLINED_CODE, `${r.status} ${r.text}`);
  const want = billed ? ref55(tk(usage)) : 0;
  check(`${label}: spend recorded ${want}`, r.spend.length === 1 && r.spend[0].usd === want, JSON.stringify(r.spend));
}

// ------------------------------------------------------------- the decline line
realLog('the decline line (PR 4b): a prose decline and a refusal say it in each locale; a cut reply and an API error do not');
{
  const dict = await import('@/lib/i18n');
  const built = dict.useTranslation('ar').dashboard.quiz.errors.declined ?? '';
  realLog(`  read back from the built ar dictionary: ${cpList(built)}`);
  check('the built ar dictionary holds the approved 33 code points, in order', cpList(built) === DECLINED_AR_CPS && [...built].length === 33, cpList(built));
  check('the built en dictionary holds the approved English', dict.useTranslation('en').dashboard.quiz.errors.declined === DECLINED.en);
}
for (const locale of ['ar', 'en']) {
  const prose = await call('quiz', reply([PROSE_DECLINE]), locale);
  check(`[${locale}] a prose decline: 502, the approved ${locale} line, code ${DECLINED_CODE}, nothing stored`,
    prose.status === 502 && bodyOf(prose).error === DECLINED[locale] && bodyOf(prose).code === DECLINED_CODE && stored(prose).length === 0, `${prose.status} ${prose.text}`);
  const refused = await call('quiz', reply([], 'refusal', { ...SHORT, output_tokens: 0 }, { type: 'refusal', category: 'cyber', explanation: null }), locale);
  check(`[${locale}] a refusal: 502, the approved ${locale} line, code ${DECLINED_CODE}, nothing stored`,
    refused.status === 502 && bodyOf(refused).error === DECLINED[locale] && bodyOf(refused).code === DECLINED_CODE && stored(refused).length === 0, `${refused.status} ${refused.text}`);
  const cut = await call('quiz', reply([ARRAY], 'max_tokens', { ...SHORT, output_tokens: MAX_TOKENS_WANTED }), locale);
  check(`[${locale}] max_tokens keeps its old line, no code`, cut.status === 502 && bodyOf(cut).error === FAIL_LINE && !('code' in bodyOf(cut)), `${cut.status} ${cut.text}`);
  const apiErr = await call('quiz', new Error('overloaded_error (stub)'), locale);
  check(`[${locale}] an API error keeps its old line, no code, no spend`,
    apiErr.status === 502 && bodyOf(apiErr).error === API_ERROR_LINE && !('code' in bodyOf(apiErr)) && apiErr.spend.length === 0, `${apiErr.status} ${apiErr.text}`);
}

// ------------------------------------------------------------------------ price
realLog("the spend is priced on Haiku 5.5's card, short prompt and long");
for (const [label, usage] of [['short (1,748 prompt tokens, run 2)', SHORT], ['long (110,000 prompt tokens: the 120,000-character cap)', LONG]]) {
  const r = await call('quiz', reply([ARRAY], 'end_turn', usage));
  const want = ref55(tk(usage));
  check(`${label}: recordAiSpend got ${want} (Haiku 4.5 would be ${ref45(tk(usage))})`, r.spend.length === 1 && r.spend[0].usd === want, JSON.stringify(r.spend));
  check(`${label}: the kf-usage line says the same model and usd`, r.usage && r.usage.model === QUIZ_MODEL_WANTED && r.usage.usd === want, r.usage && JSON.stringify({ model: r.usage.model, usd: r.usage.usd }));
}

// ---------------------------------------------------------------------- answers
realLog('answers were NOT moved');
{
  const r = await call('agent', reply(['Mitochondria make ATP.'], 'end_turn', { input_tokens: 4000, output_tokens: 250, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }), 'en');
  check(`/api/agent still sends ${HAIKU_45}`, r.request && r.request.model === HAIKU_45, `model=${r.request && r.request.model}`);
  check("/api/agent is still priced on Haiku 4.5's card", r.spend.some((s) => s.kind === 'answer' && s.usd === ref45({ i: 4000, o: 250, cr: 0, cw: 0 })), JSON.stringify(r.spend));
  for (const [file, name, want] of [
    [ROUTES.agent, 'ANSWER_MODEL', HAIKU_45],
    [ROUTES.quiz, 'QUIZ_MODEL', QUIZ_MODEL_WANTED],
    ['src/app/api/summarize/route.ts', 'SUMMARY_MODEL', QUIZ_MODEL_WANTED],
  ]) {
    const m = new RegExp(`const ${name} = '([^']+)';`).exec(readFileSync(resolvePath(ROOT, file), 'utf8'));
    check(`${file}: ${name} = ${want}`, !!m && m[1] === want, `found=${m && m[1]}`);
  }
  const src = readFileSync(resolvePath(ROOT, ROUTES.quiz), 'utf8');
  check("the quiz route re-attaches no '[' and sends no assistant turn", !/'\[' \+ completion/.test(src) && !/role: 'assistant'/.test(src));
}

console.log = realLog;
console.error = realError;
console.warn = realWarn;
realLog(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) {
  realLog('FAILED:');
  for (const f of failed) realLog('  ! ' + f);
  process.exit(1);
}
