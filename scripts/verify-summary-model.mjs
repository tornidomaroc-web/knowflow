/**
 * Executable proof for big item 7, PR 3: /api/summarize sends Claude Haiku 5.5,
 * and only /api/summarize does.
 *
 * WHAT IT HOLDS. The route moved from claude-haiku-4-5-20251001 to
 * claude-haiku-5-5 on a measurement, not a preference (the study's run 2, arm
 * S55c, 2026-12-07: 24 of 24 summaries passed, 0 truncated, 0 errors, about an
 * eighth of the price). Four things have to be true together for that move to be
 * the thing that was measured, and each of them is one line somebody can change
 * without the others noticing:
 *
 *   (a) THE MODEL. The request the route puts on the wire names
 *       claude-haiku-5-5, and that id has a price card.
 *   (b) THE FORM. Thinking is DISABLED, as the measured arm sent it and as
 *       /api/page-read already sends it. Left on, the model spends output tokens
 *       on reasoning the student never sees, inside the same ceiling, which is
 *       both a cost the measurement never saw and a route to a truncated
 *       summary.
 *   (c) THE CEILING. max_tokens is sized for THIS model's tokenizer: 600 words x
 *       3.7 Arabic output tokens a word (measured on production, on Haiku 4.5)
 *       x 1.3 (Haiku 5.5 counts the same Arabic in more tokens) x 1.5 overrun
 *       margin = 4,329, the value arm S55c ran with. The old 3,330 is still
 *       above the bare need on this model (600 x 3.7 x 1.3 = 2,887) but keeps
 *       15% headroom instead of the 50% overrun margin, and was never measured
 *       on this model; a summary that overshoots its budget by more than that
 *       hits the ceiling and, by register #114, is refused rather than saved.
 *   (d) THE PRICE, ON BOTH CARDS. Haiku 5.5 is 0.10/0.50 per MTok up to 100,000
 *       prompt tokens and 0.50/2.50 above it. The route's own input cap
 *       (120,000 characters, about 110,000 Haiku 5.5 tokens of Arabic) is OVER
 *       that line, so the long card is reachable from this route and is checked
 *       here, not only the short one.
 *
 * And two things that must NOT have changed:
 *
 *   (e) THE PROMPT. The system block is still one ephemeral-cached text block
 *       carrying the word budget, and the user turn still wraps the source in a
 *       <document> block with the language directive in front of it — the bytes
 *       the study sent. This check does not pin the wording (the route owns it,
 *       and scripts/verify-summary-cutoff.mjs reads the budget out of it); it
 *       fails if the SHAPE the measurement relied on is gone.
 *   (f) THE OTHER ROUTES. /api/agent still sends Haiku 4.5: answers were not
 *       moved, and a later edit that moves them "to match" must fail here.
 *       /api/quiz/generate moved to Haiku 5.5 on its own measurement (arm Q55,
 *       big item 7, PR 4), held by scripts/verify-quiz-model.mjs; here only its
 *       constant is read.
 *
 * Plus the two rules PR 3 must not break: a summary the model did not finish is
 * never saved (register #114, max_tokens and refusal both), and a refusal is
 * recorded at the price the provider billed.
 *
 * WHAT IS STUBBED, AND WHY THAT IS HONEST: `next/server` (a response reads as
 * data), the Supabase server client (every insert and update is recorded, never
 * written), `enforceLimit`, the monthly conversation check, the query embedding,
 * the study events and `recordAiSpend` (recorded: this is the figure the ledger
 * would get), and the Anthropic SDK, which RECORDS THE REQUEST and returns a
 * chosen reply. The routes' own logic, the price module (src/lib/ai-allowance.ts)
 * and the refusal billing rule (src/lib/page-reader.ts) are the real thing. The
 * expected prices are computed HERE from the published rates, never by calling
 * the app's own price function.
 *
 * ON MAIN IT FAILS: the route sends Haiku 4.5, with thinking left on and
 * max_tokens 3,330, and the spend is priced on Haiku 4.5's card.
 *
 * Tier 0: no network, no credential, no database, no model call, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-summary-model.mjs
 */
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');

// The decided settings, written out here. This is the evidence the check holds
// the route to; none of it is read from the route.
const SUMMARY_MODEL_WANTED = 'claude-haiku-5-5';
const HAIKU_45 = 'claude-haiku-4-5-20251001';
const WORD_BUDGET = 600;
const AR_TOKENS_PER_WORD = 3.7;      // measured on production, Haiku 4.5
const TOKENIZER_FACTOR_55 = 1.3;     // Haiku 5.5 counts the same Arabic in more tokens
const OVERRUN_MARGIN = 1.5;
const MAX_TOKENS_WANTED = Math.ceil(WORD_BUDGET * AR_TOKENS_PER_WORD * TOKENIZER_FACTOR_55 * OVERRUN_MARGIN); // 4,329

// The published cards (USD per million tokens). Haiku 4.5: 1 / 5, cache read
// 0.10, cache write 1.25. Haiku 5.5: 0.10 / 0.50 up to 100,000 prompt tokens,
// 0.50 / 2.50 above, cache read 0.1x input and cache write 1.25x input.
// (Claude API skill, current models table, read 2026-12-07.)
const ref45 = (t) =>
  Number((t.i * (1.0 / 1_000_000) + t.o * (5.0 / 1_000_000) + t.cr * (0.1 / 1_000_000) + t.cw * (1.25 / 1_000_000)).toFixed(6));
const ref55 = (t) => {
  const long = t.i + t.cr + t.cw > 100_000;
  const [ri, ro, rcr, rcw] = long ? [500, 2500, 50, 625] : [100, 500, 10, 125]; // nano-USD a token
  return Math.round((t.i * ri + t.o * ro + t.cr * rcr + t.cw * rcw) / 1000) / 1_000_000;
};

// ARABIC IN THIS FILE: none typed. Every Arabic string is built from code
// points, so the file carries no Arabic glyphs to mis-type or mis-render.
const ar = (...cps) => String.fromCodePoint(...cps);
const AR_WORD_A = ar(0x0645, 0x0631, 0x0648, 0x0646, 0x0629);             // a five-letter word
const AR_WORD_B = ar(0x0627, 0x0644, 0x0637, 0x0644, 0x0628);             // a five-letter word
const AR_WORD_C = ar(0x0627, 0x0644, 0x0633, 0x0639, 0x0631);             // a five-letter word
const AR_QMARK = ar(0x061f);                                              // Arabic question mark
const AR_STOP = '.';
const AR_DOC_TEXT = `${AR_WORD_A} ${AR_WORD_B} ${AR_WORD_C}${AR_STOP} `.repeat(30); // 540 characters
const AR_QUESTION = `${AR_WORD_A} ${AR_WORD_B}${AR_QMARK}`;
const AR_SUMMARY = `${AR_WORD_A} ${AR_WORD_B}${AR_STOP} ${AR_WORD_C} ${AR_WORD_A}${AR_STOP}`;
const AR_ANSWER = `${AR_WORD_B} ${AR_WORD_C}${AR_STOP}`;
const AR_OPTIONS = [ar(0x0623), ar(0x0628), ar(0x062c), ar(0x062f)];

// --- stubs --------------------------------------------------------------------
const state = { requests: [], reply: null, ops: [], spend: [], events: [], counter: 0, docText: AR_DOC_TEXT };
globalThis.__summaryModelStub = state;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200, headers: { 'content-type': 'application/json' } }); },
};`;

const SUPABASE_STUB = `
const S = () => globalThis.__summaryModelStub;
const DOC = {
  id: 'doc-1', status: 'ready', chunk_count: 4, embedding_status: 'ready',
  markdown_content: globalThis.__summaryModelStub.docText,
  summary: null, summary_generated_at: null, summary_model: null, summary_is_partial: false,
};
function chain(table, op, values) {
  const result = () => {
    if (op === 'insert' && table === 'conversations') return { data: { id: 'convo-1' }, error: null };
    if (op === 'insert' && table === 'quizzes') return { data: { id: 'quiz-1', document_id: 'doc-1', generated_at: 'x', model: 'm', created_at: 'x', is_partial: false }, error: null };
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

// Records the request VERBATIM, then answers. A streaming request (the answer
// route) is replayed as the SDK's event stream.
const ANTHROPIC_STUB = `
export default class Anthropic {
  constructor() {
    this.messages = {
      create: async (req) => {
        const S = globalThis.__summaryModelStub;
        S.requests.push(req);
        if (S.reply instanceof Error) throw S.reply;
        const r = S.reply;
        if (req.stream) {
          return (async function* () {
            yield { type: 'message_start', message: { model: req.model, usage: { input_tokens: r.usage.input_tokens, output_tokens: 0, cache_read_input_tokens: r.usage.cache_read_input_tokens, cache_creation_input_tokens: r.usage.cache_creation_input_tokens } } };
            for (const t of r.texts) yield { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } };
            yield { type: 'message_delta', delta: { stop_reason: r.stop_reason, stop_sequence: null, ...(r.stop_details ? { stop_details: r.stop_details } : {}) }, usage: { output_tokens: r.usage.output_tokens } };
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
  '@/lib/rate-limit': `export async function enforceLimit() { globalThis.__summaryModelStub.counter++; return { allowed: true, count: 1 }; }`,
  '@/lib/limits-server': `export async function checkConversationLimit() { return { allowed: true, limit: 999, tier: 'free' }; } export function conversationMonthWindow() { return { start: new Date(0), nextStart: new Date(0) }; }`,
  '@/lib/ingestion': `export async function embedQuery(_m, onTokens) { if (onTokens) onTokens(3); return [0]; }`,
  '@/lib/study-events': `export async function recordStudyEvent(_s, kind) { globalThis.__summaryModelStub.events.push(kind); }`,
  '@/lib/ai-allowance-server': `export async function checkAiAllowance() { return { allowed: true }; } export async function recordAiSpend(_u, kind, usd) { globalThis.__summaryModelStub.spend.push({ kind, usd }); }`,
};

const inline = (src) => 'data:text/javascript,' + encodeURIComponent(src);
const withTs = (base) => (/\.[a-z]+$/i.test(base) ? base : existsSync(base + '.ts') ? base + '.ts' : resolvePath(base, 'index.ts'));

registerHooks({
  resolve(spec, ctx, next) {
    if (STUBS[spec] !== undefined) return { url: inline(STUBS[spec]), shortCircuit: true };
    if (spec.startsWith('@/')) return { url: pathToFileURL(withTs(resolvePath(ROOT, 'src', spec.slice(2)))).href, shortCircuit: true };
    if (spec.startsWith('.') && ctx.parentURL && ctx.parentURL.startsWith('file:')) {
      return { url: pathToFileURL(withTs(resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec))).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

const ROUTES = {
  agent: 'src/app/api/agent/route.ts',
  summary: 'src/app/api/summarize/route.ts',
  quiz: 'src/app/api/quiz/generate/route.ts',
};
const BODY = {
  agent: { message: AR_QUESTION, kb_id: 'kb-1', locale: 'ar' },
  summary: { document_id: 'doc-1', locale: 'ar' },
  quiz: { document_id: 'doc-1', locale: 'ar' },
};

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

async function call(name, reply) {
  Object.assign(state, { requests: [], reply, ops: [], spend: [], events: [], counter: 0 });
  logs.length = 0;
  const POST = await routePost(name);
  const res = await POST(
    new Request('https://example.test/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(BODY[name]),
    })
  );
  const text = await res.text();
  const usage = logs
    .map((l) => { try { return JSON.parse(l); } catch { return null; } })
    .find((o) => o && o.tag === 'kf-usage') ?? null;
  return { status: res.status, text, usage, request: state.requests[0] ?? null, ops: [...state.ops], spend: [...state.spend], events: [...state.events], counter: state.counter };
}

let passed = 0;
const failed = [];
function check(label, ok, detail = '') {
  if (ok) { passed++; realLog(`  ok    ${label}`); }
  else { failed.push(label); realLog(`  FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); }
}

const SHORT = { input_tokens: 9_581, output_tokens: 1_262, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const LONG = { input_tokens: 110_000, output_tokens: 4_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const tk = (u) => ({ i: u.input_tokens, o: u.output_tokens, cr: u.cache_read_input_tokens, cw: u.cache_creation_input_tokens });
const finished = (texts, usage) => ({ texts, stop_reason: 'end_turn', usage });

const SUMMARY_TEXT = AR_SUMMARY;
const QUIZ_JSON = JSON.stringify(Array.from({ length: 5 }, (_, i) => ({ question: `${AR_WORD_B} ${i + 1}${AR_QMARK}`, options: AR_OPTIONS, correct_index: 0 })));
const GOOD = { agent: [AR_ANSWER], summary: [SUMMARY_TEXT], quiz: [QUIZ_JSON] };

// ---------------------------------------------------------------------- (a)(b)(c)(e)
realLog('(a) the model, (b) thinking disabled, (c) the ceiling, (e) the prompt unchanged');
const ok = await call('summary', finished(GOOD.summary, SHORT));
{
  const req = ok.request;
  check('the summary request reached the SDK at all', !!req, `status=${ok.status}`);
  check(`(a) it names ${SUMMARY_MODEL_WANTED}`, !!req && req.model === SUMMARY_MODEL_WANTED, `model=${req && req.model}`);
  check('(a) the id it sent has a price card', !!req && (await import('@/lib/ai-allowance')).KNOWN_PRICED_MODELS.includes(req.model), `model=${req && req.model}`);
  check('(b) thinking is disabled', !!req && req.thinking && req.thinking.type === 'disabled', `thinking=${req && JSON.stringify(req.thinking)}`);
  check(`(c) max_tokens is ${MAX_TOKENS_WANTED} (${WORD_BUDGET} x ${AR_TOKENS_PER_WORD} x ${TOKENIZER_FACTOR_55} x ${OVERRUN_MARGIN})`,
    !!req && req.max_tokens === MAX_TOKENS_WANTED, `max_tokens=${req && req.max_tokens}`);
  check('(c) that ceiling holds the word budget in Arabic on THIS model',
    !!req && req.max_tokens >= Math.ceil(WORD_BUDGET * AR_TOKENS_PER_WORD * TOKENIZER_FACTOR_55),
    `max_tokens=${req && req.max_tokens} needed=${Math.ceil(WORD_BUDGET * AR_TOKENS_PER_WORD * TOKENIZER_FACTOR_55)}`);
  check('(c) that ceiling keeps the full 1.5 overrun margin on THIS model (the pre-move 3,330 keeps 15%)',
    !!req && req.max_tokens >= Math.ceil(WORD_BUDGET * AR_TOKENS_PER_WORD * TOKENIZER_FACTOR_55 * OVERRUN_MARGIN),
    `max_tokens=${req && req.max_tokens}`);

  const sys = (req && Array.isArray(req.system)) ? req.system : [];
  check('(e) the system prompt is one ephemeral-cached text block', sys.length === 1 && sys[0].type === 'text' && sys[0].cache_control && sys[0].cache_control.type === 'ephemeral', JSON.stringify(sys.map((b) => ({ type: b.type, cc: b.cache_control }))));
  check(`(e) it still sets the ${WORD_BUDGET}-word budget`, sys.length === 1 && new RegExp(`at most ${WORD_BUDGET} words`, 'i').test(sys[0].text));
  const turn = req && req.messages && req.messages.length === 1 && req.messages[0].role === 'user' ? String(req.messages[0].content) : '';
  check('(e) one user turn, language directive before a <document> block', /<document>[\s\S]*<\/document>/.test(turn) && turn.indexOf('Write the summary in') === 0, JSON.stringify(turn.slice(0, 60)));
  check('(e) the document holds the material and nothing was streamed', turn.includes(AR_DOC_TEXT.slice(0, 40)) && !req.stream);
  check('control: a finished summary is still stored once, with its study event',
    ok.status === 200 && ok.ops.filter((o) => o.table === 'documents' && o.op === 'update').length === 1 && ok.events.length === 1,
    `status=${ok.status} ops=${JSON.stringify(ok.ops.map((o) => o.table + ':' + o.op))}`);
  const saved = ok.ops.find((o) => o.table === 'documents' && o.op === 'update');
  check(`the stored summary_model is ${SUMMARY_MODEL_WANTED}`, !!saved && saved.values.summary_model === SUMMARY_MODEL_WANTED, saved && String(saved.values.summary_model));
}

// ---------------------------------------------------------------------------- (d)
realLog('(d) the spend is priced on Haiku 5.5\'s card, short prompt and long');
for (const [label, usage] of [['short (9,581 prompt tokens: the measured #94 summary)', SHORT], ['long (110,000 prompt tokens: the 120,000-character input cap)', LONG]]) {
  const r = await call('summary', finished(GOOD.summary, usage));
  const want = ref55(tk(usage));
  const onHaiku45 = ref45(tk(usage));
  const got = r.spend.filter((s) => s.kind === 'summary');
  check(`${label}: recordAiSpend got ${want}`, got.length === 1 && got[0].usd === want, `got=${JSON.stringify(got)} (Haiku 4.5's card would be ${onHaiku45})`);
  check(`${label}: the kf-usage line says the same model and usd`,
    r.usage && r.usage.model === SUMMARY_MODEL_WANTED && r.usage.usd === want,
    `line=${r.usage && JSON.stringify({ model: r.usage.model, usd: r.usage.usd })}`);
}
{
  // The long card is not decoration: it must cost MORE than the short one would
  // for the same counts, or this check would pass with one card wired twice.
  const sameOnShort = ref55({ i: 9_581, o: 4_000, cr: 0, cw: 0 });
  const onLong = ref55(tk(LONG));
  check('the two cards are genuinely different (the long one is dearer per token)', onLong / 110_000 > sameOnShort / 9_581);
}

// ---------------------------------------------------------------------- register #114
realLog('register #114 still holds on the new model: an unfinished summary is never saved');
for (const [label, reply, billed] of [
  ['cut off at the ceiling (max_tokens)', { texts: [SUMMARY_TEXT.slice(0, 40)], stop_reason: 'max_tokens', usage: { ...SHORT, output_tokens: MAX_TOKENS_WANTED } }, true],
  ['refused before any output (cyber: not billed)', { texts: [], stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber', explanation: null }, usage: { ...SHORT, output_tokens: 0 } }, false],
  ['refused part way through (billed)', { texts: [SUMMARY_TEXT.slice(0, 20)], stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'bio', explanation: null }, usage: { ...SHORT, output_tokens: 40 } }, true],
]) {
  const r = await call('summary', reply);
  const stored = r.ops.filter((o) => o.op === 'insert' || o.op === 'update');
  check(`${label}: nothing stored`, stored.length === 0, JSON.stringify(stored));
  check(`${label}: 502, and no summary text reaches the student`, r.status === 502 && !('summary' in JSON.parse(r.text)), `status=${r.status} body=${r.text.slice(0, 120)}`);
  check(`${label}: no study event, and the daily counter moved exactly once`, r.events.length === 0 && r.counter === 1, `events=${r.events} counter=${r.counter}`);
  const want = billed ? ref55(tk(reply.usage)) : 0;
  const got = r.spend.filter((s) => s.kind === 'summary').reduce((a, s) => a + s.usd, 0);
  check(`${label}: spend recorded ${want}, on Haiku 5.5's card`, got === want, `got=${got}`);
}

// ---------------------------------------------------------------------------- (f)
realLog('(f) answers were NOT moved');
for (const [name, kind] of [['agent', 'answer']]) {
  const r = await call(name, finished(GOOD[name], SHORT));
  check(`/${name === 'agent' ? 'api/agent' : 'api/quiz/generate'} still sends ${HAIKU_45}`, r.request && r.request.model === HAIKU_45, `model=${r.request && r.request.model}`);
  check(`/${name === 'agent' ? 'api/agent' : 'api/quiz/generate'} is still priced on Haiku 4.5's card`,
    r.spend.filter((s) => s.kind === kind).every((s) => s.usd === ref45(tk(SHORT))) && r.spend.some((s) => s.kind === kind),
    `spend=${JSON.stringify(r.spend)}`);
}
{
  // Source-level too, so a route that never reaches the SDK in this harness
  // cannot drift quietly.
  const constants = { agent: 'ANSWER_MODEL', summary: 'SUMMARY_MODEL', quiz: 'QUIZ_MODEL' };
  const want = { agent: HAIKU_45, summary: SUMMARY_MODEL_WANTED, quiz: 'claude-haiku-5-5' }; // quiz: big item 7, PR 4
  for (const [name, file] of Object.entries(ROUTES)) {
    const src = readFileSync(resolvePath(ROOT, file), 'utf8');
    const m = new RegExp(`const ${constants[name]} = '([^']+)';`).exec(src);
    check(`${file}: ${constants[name]} = ${want[name]}`, !!m && m[1] === want[name], `found=${m && m[1]}`);
  }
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
