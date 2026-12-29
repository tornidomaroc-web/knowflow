/**
 * Executable proof for big item 7, PR 2: every Claude call is priced by the
 * model the route SENT, and a refusal stores nothing empty.
 *
 * It imports the REAL `POST` of /api/agent, /api/summarize and
 * /api/quiz/generate and drives each with a stubbed Anthropic SDK that records
 * the request (so the model id is the one the route actually sent) and returns
 * a chosen reply with a fixed `usage`. What is stubbed, and why that is honest:
 * `next/server` (a response reads as data), the Supabase server client (every
 * insert and update is recorded, never written), `enforceLimit` (allows, counts its calls), the query
 * embedding, the study events (recorded) and `recordAiSpend` (recorded: this
 * is the figure the ledger would get). The price (src/lib/ai-allowance.ts),
 * the refusal billing rule (src/lib/page-reader.ts) and the dictionaries are
 * the real modules.
 *
 * Each route is loaded three times: as written, with its model constant swapped
 * to 'claude-haiku-5-5', and swapped to an id no card knows. The swap rewrites
 * the route's OWN model constant by name (ANSWER_MODEL, SUMMARY_MODEL,
 * QUIZ_MODEL), not a hard-coded model string: it used to search for
 * 'claude-haiku-4-5-20251001', which did nothing at all on a route that had
 * moved to another model and left that route tested only as written, under the
 * wrong expected price. The swap is made on the route's source as it loads (a
 * `load` hook), so the route under test is otherwise byte for byte the real
 * file. The "as written" case asserts the id the route really holds, so moving a
 * route between priced models needs no change here.
 *
 *   (e) the figure recordAiSpend gets, and the `kf-usage` line's `usd`, equal
 *       the price of the fixed usage on the card of the model the stub
 *       captured, computed HERE from the published rates (not by calling the
 *       app's own price function); an unknown id is priced at the dearest
 *       card; Haiku 4.5 is byte-equal to the formula main used, on 5,000
 *       generated usages.
 *   (g) a refusal (before any output, and part way through) stores nothing
 *       empty: no assistant message, no summary, no quiz, even when the
 *       refused text would parse as a whole quiz; the student gets the
 *       answer's own refusal line, dashboard.agent.refused, in BOTH
 *       locales (/api/agent) or the route's own 502 line; no study event;
 *       the daily counter moves exactly once, as it does for an API error;
 *       the spend follows the refusal billing rule.
 *   (h) every route model constant is a model with a price card, so no route
 *       can move to a model this file would price low.
 *
 * Tier 0: no network, no credential, no database, no model call, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-model-price.mjs
 */
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { FREE_CEILING_OPEN_URL } from './lib/free-ceiling-stub.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const HAIKU_45 = 'claude-haiku-4-5-20251001';
const HAIKU_55 = 'claude-haiku-5-5';
const UNKNOWN = 'claude-unpriced-test-9';

// --- the published cards, written out here (USD per million tokens) ----------
// Haiku 4.5: 1 / 5, cache read 0.10, cache write 1.25. Haiku 5.5: 0.10 / 0.50
// up to 100,000 prompt tokens, 0.50 / 2.50 above, cache read 0.1x and write
// 1.25x input. (Claude API skill, current models table, read 2026-12-07.)
const ref45 = (t) =>
  Number((t.i * (1.0 / 1_000_000) + t.o * (5.0 / 1_000_000) + t.cr * (0.1 / 1_000_000) + t.cw * (1.25 / 1_000_000)).toFixed(6));
const ref55 = (t) => {
  const long = t.i + t.cr + t.cw > 100_000;
  const [ri, ro, rcr, rcw] = long ? [500, 2500, 50, 625] : [100, 500, 10, 125]; // nano-USD per token
  const nano = t.i * ri + t.o * ro + t.cr * rcr + t.cw * rcw;
  return Math.round(nano / 1000) / 1_000_000;
};
const refPrice = (model, t) => (model === HAIKU_45 ? ref45(t) : model === HAIKU_55 ? ref55(t) : Math.max(ref45(t), ref55(t)));

// --- stubs -------------------------------------------------------------------------
const state = {
  model: null,      // the model id the route sent
  reply: null,      // what the SDK returns: a message, a stream script, or an Error
  ops: [],          // { table, op, values }
  spend: [],        // { kind, usd }
  events: [],       // study events
  counter: 0,       // enforceLimit calls
};
globalThis.__modelPriceStub = state;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200, headers: { 'content-type': 'application/json' } }); },
};`;

const SUPABASE_STUB = `
const S = () => globalThis.__modelPriceStub;
const DOC = {
  id: 'doc-1', status: 'ready', chunk_count: 4, embedding_status: 'ready',
  markdown_content: 'Mitochondria make most of the energy a cell uses, in the form of ATP. '.repeat(20),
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
    const r = result();
    if (op === 'select' && table === 'documents') return { data: DOC, error: null };
    if (op === 'select') return { data: null, error: null };
    return r;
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
        const S = globalThis.__modelPriceStub;
        S.model = req.model;
        if (S.reply instanceof Error) throw S.reply;
        if (req.stream) {
          const r = S.reply;
          return (async function* () {
            yield { type: 'message_start', message: { model: req.model, usage: { input_tokens: r.usage.input_tokens, output_tokens: 0, cache_read_input_tokens: r.usage.cache_read_input_tokens, cache_creation_input_tokens: r.usage.cache_creation_input_tokens } } };
            for (const t of r.texts) yield { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } };
            yield { type: 'message_delta', delta: { stop_reason: r.stop_reason, stop_sequence: null, ...(r.stop_details ? { stop_details: r.stop_details } : {}) }, usage: { output_tokens: r.usage.output_tokens } };
            yield { type: 'message_stop' };
          })();
        }
        const r = S.reply;
        return { id: 'msg_test', type: 'message', role: 'assistant', model: req.model, content: r.texts.map((text) => ({ type: 'text', text })), stop_reason: r.stop_reason, stop_details: r.stop_details ?? null, usage: r.usage };
      },
    };
  }
}`;

const STUBS = {
  'next/server': NEXT_SERVER,
  '@anthropic-ai/sdk': ANTHROPIC_STUB,
  '@/lib/supabase/server': SUPABASE_STUB,
  '@/lib/rate-limit': `export async function enforceLimit() { globalThis.__modelPriceStub.counter++; return { allowed: true, count: 1 }; }`,
  '@/lib/ingestion': `export async function embedQuery(_m, onTokens) { if (onTokens) onTokens(3); return [0]; }`,
  '@/lib/study-events': `export async function recordStudyEvent(_s, kind) { globalThis.__modelPriceStub.events.push(kind); }`,
  // Giving a question back is proved by scripts/verify-question-count.mjs; here it does nothing.
  '@/lib/question-count-server': `export async function giveBackQuestion() { return true; } export function usageDay() { return 'day'; }`,
  '@/lib/ai-allowance-server': `export async function checkAiAllowance() { return { allowed: true }; } export async function recordAiSpend(_u, kind, usd) { globalThis.__modelPriceStub.spend.push({ kind, usd }); }`,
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
  load(url, ctx, next) {
    const m = /[?&]kfmodel=([^&]+)/.exec(url);
    if (!m || !url.startsWith('file:')) return next(url, ctx);
    const model = decodeURIComponent(m[1]);
    const file = fileURLToPath(url.split('?')[0]);
    const src = readFileSync(file, 'utf8');
    // The route's own model constant, by name, whatever id it currently holds.
    const re = /const (ANSWER|SUMMARY|QUIZ)_MODEL = '[^']+';/;
    if (!re.test(src)) throw new Error(`no route model constant to swap in ${file}`);
    const swapped = src.replace(re, (_, k) => `const ${k}_MODEL = '${model}';`);
    return { format: 'module-typescript', source: swapped, shortCircuit: true };
  },
});

const ROUTES = {
  agent: 'src/app/api/agent/route.ts',
  summary: 'src/app/api/summarize/route.ts',
  quiz: 'src/app/api/quiz/generate/route.ts',
};
const BODY = {
  agent: { message: 'What do mitochondria do?', kb_id: 'kb-1', locale: 'en' },
  summary: { document_id: 'doc-1', locale: 'en' },
  quiz: { document_id: 'doc-1', locale: 'en' },
};

// The id each route holds as written, read from its source: the "as written"
// load must not be rewritten, and its expected price is this id's card.
const MODEL_CONSTANT = { agent: 'ANSWER_MODEL', summary: 'SUMMARY_MODEL', quiz: 'QUIZ_MODEL' };
const AS_WRITTEN = Object.fromEntries(
  Object.entries(ROUTES).map(([name, file]) => {
    const src = readFileSync(resolvePath(ROOT, file), 'utf8');
    const m = new RegExp(`const ${MODEL_CONSTANT[name]} = '([^']+)';`).exec(src);
    if (!m) throw new Error(`no ${MODEL_CONSTANT[name]} in ${file}`);
    return [name, m[1]];
  })
);

const loaded = new Map();
async function route(name, model) {
  const key = name + '|' + model;
  if (!loaded.has(key)) {
    const href = pathToFileURL(resolvePath(ROOT, ROUTES[name])).href + (model === AS_WRITTEN[name] ? '' : `?kfmodel=${encodeURIComponent(model)}`);
    loaded.set(key, (await import(href)).POST);
  }
  return loaded.get(key);
}

const logs = [];
const realLog = console.log;
const realError = console.error;
const realWarn = console.warn;
console.log = (...a) => logs.push(a.map(String).join(' '));
console.error = (...a) => logs.push(a.map(String).join(' '));
console.warn = (...a) => logs.push(a.map(String).join(' '));

async function call(name, model, reply, locale) {
  Object.assign(state, { model: null, reply, ops: [], spend: [], events: [], counter: 0 });
  logs.length = 0;
  const POST = await route(name, model);
  const req = new Request('https://example.test/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(locale ? { ...BODY[name], locale } : BODY[name]) });
  const res = await POST(req);
  const text = await res.text();
  const usage = logs.map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((o) => o && o.tag === 'kf-usage') ?? null;
  return { status: res.status, text, usage, model: state.model, ops: [...state.ops], spend: [...state.spend], events: [...state.events], counter: state.counter };
}

let passed = 0;
const failed = [];
function check(label, ok, detail = '') {
  if (ok) { passed++; realLog(`  ok    ${label}`); }
  else { failed.push(label); realLog(`  FAIL  ${label}${detail ? '  (' + detail + ')' : ''}`); }
}

const I18N = await import('@/lib/i18n');
const { useTranslation: dictionaryFor } = I18N;
const dict = (l) => dictionaryFor(l);
const ALLOW = await import('@/lib/ai-allowance');

const SHORT = { input_tokens: 4000, output_tokens: 250, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const LONG = { input_tokens: 120000, output_tokens: 900, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const tk = (u) => ({ i: u.input_tokens, o: u.output_tokens, cr: u.cache_read_input_tokens, cw: u.cache_creation_input_tokens });

const QUIZ_JSON = JSON.stringify(Array.from({ length: 5 }, (_, i) => ({ question: `Question ${i + 1} about mitochondria?`, options: ['ATP', 'DNA', 'RNA', 'Lipids'], correct_index: 0 })));
// The quiz reply is the WHOLE array: the route sends no assistant prefill any
// more (big item 7, PR 4), so nothing re-attaches a leading "[".
const goodText = { agent: ['Mitochondria make ATP.'], summary: ['Mitochondria make most of the energy a cell uses.'], quiz: [QUIZ_JSON] };

// ---------------------------------------------------------------------------- (e)
realLog('(e) priced on the card of the model the route sent');
{
  // Byte-equal for Haiku 4.5: the app's price against main's formula.
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let same = true;
  let firstDiff = '';
  for (let k = 0; k < 5000; k++) {
    const t = { i: rnd(130000), o: rnd(5000), cr: rnd(3) === 0 ? rnd(20000) : 0, cw: rnd(3) === 0 ? rnd(20000) : 0 };
    const app = typeof ALLOW.modelUsd === 'function' ? ALLOW.modelUsd(HAIKU_45, { input_tokens: t.i, output_tokens: t.o, cache_read_tokens: t.cr, cache_write_tokens: t.cw }) : NaN;
    if (!Object.is(app, ref45(t))) { same = false; firstDiff ||= `${JSON.stringify(t)} app=${app} main=${ref45(t)}`; }
  }
  check('Haiku 4.5: 5,000 generated usages priced byte-equal to main\'s formula', same, firstDiff);
  check('an unknown id is priced at the dearest card and logged',
    typeof ALLOW.modelUsd === 'function' && ALLOW.modelUsd(UNKNOWN, { input_tokens: 4000, output_tokens: 250, cache_read_tokens: 0, cache_write_tokens: 0 }) === Math.max(ref45(tk(SHORT)), ref55(tk(SHORT))));
}
for (const name of ['agent', 'summary', 'quiz']) {
  for (const model of [HAIKU_45, HAIKU_55, UNKNOWN]) {
    for (const usage of [SHORT, LONG]) {
      const r = await call(name, model, { texts: goodText[name], stop_reason: 'end_turn', usage });
      const want = refPrice(model, tk(usage));
      const kindSpend = r.spend.filter((s) => s.kind === (name === 'agent' ? 'answer' : name));
      check(`${name} sent ${model} (${usage === SHORT ? 'short' : 'long'} prompt): recordAiSpend got ${want}`,
        r.model === model && kindSpend.length === 1 && kindSpend[0].usd === want,
        `captured=${r.model} got=${JSON.stringify(kindSpend)}`);
      check(`${name} sent ${model} (${usage === SHORT ? 'short' : 'long'}): the kf-usage line says the same model and usd`,
        r.usage && r.usage.model === model && r.usage.usd === want, `line=${r.usage && JSON.stringify({ model: r.usage.model, usd: r.usage.usd })}`);
    }
  }
}

// Every route is also driven on the id it holds as written, so a route that
// moved to another priced model is still priced on that model's card here.
for (const name of ['agent', 'summary', 'quiz']) {
  const r = await call(name, AS_WRITTEN[name], { texts: goodText[name], stop_reason: 'end_turn', usage: SHORT });
  check(`${name} as written sends ${AS_WRITTEN[name]} and is priced on its card`,
    r.model === AS_WRITTEN[name] && r.usage && r.usage.model === AS_WRITTEN[name] && r.usage.usd === refPrice(AS_WRITTEN[name], tk(SHORT)),
    `captured=${r.model} line=${r.usage && JSON.stringify({ model: r.usage.model, usd: r.usage.usd })}`);
}

// ---------------------------------------------------------------------------- (g)
realLog('(g) a refusal stores nothing empty');
const refusal = (name, { partial, category }) => ({
  texts: partial ? (name === 'quiz' ? [QUIZ_JSON] : ['Mitochondria']) : [],
  stop_reason: 'refusal',
  stop_details: { type: 'refusal', category, explanation: null },
  usage: { ...SHORT, output_tokens: partial ? 40 : 0 },
});
const stored = (r) => r.ops.filter((o) => o.op === 'insert' || o.op === 'update');
{
  for (const [label, opts, billed] of [
    ['before any output (cyber: not billed)', { partial: false, category: 'cyber' }, false],
    ['before any output (bio: billed)', { partial: false, category: 'bio' }, true],
    ['part way through (billed)', { partial: true, category: 'general_harms' }, true],
  ]) {
    // /api/agent: the answer's own refusal line (dashboard.agent.refused,
    // app v19), read from the real dictionary in EACH locale, so a route
    // that fell back to the interim generic line would fail here.
    for (const lang of ['en', 'ar']) {
      const L = dict(lang);
      const r = await call('agent', HAIKU_45, refusal('agent', opts), lang);
      const assistant = r.ops.filter((o) => o.table === 'messages' && o.op === 'insert' && o.values && o.values.role === 'assistant');
      check(`agent refusal ${label} (${lang}): no assistant message stored`, assistant.length === 0, JSON.stringify(assistant));
      check(`agent refusal ${label} (${lang}): the student reads the answer's own refusal line`, r.text.endsWith(L.dashboard.agent.refused), JSON.stringify(r.text));
      check(`agent refusal ${label} (${lang}): no study event; the daily counter moved once`, r.events.length === 0 && r.counter === 1, `events=${r.events} counter=${r.counter}`);
      const want = billed ? refPrice(HAIKU_45, tk(refusal('agent', opts).usage)) : 0;
      const got = r.spend.filter((s) => s.kind === 'answer').reduce((a, s) => a + s.usd, 0);
      check(`agent refusal ${label} (${lang}): spend recorded ${want}`, got === want, `got=${got}`);
    }
    // /api/summarize
    {
      const r = await call('summary', HAIKU_45, refusal('summary', opts));
      check(`summary refusal ${label}: nothing stored`, stored(r).length === 0, JSON.stringify(stored(r)));
      check(`summary refusal ${label}: 502, the client's temporary line`, r.status === 502, `status=${r.status}`);
      check(`summary refusal ${label}: no study event; the daily counter moved once`, r.events.length === 0 && r.counter === 1);
      const want = billed ? refPrice(HAIKU_45, tk(refusal('summary', opts).usage)) : 0;
      const got = r.spend.filter((s) => s.kind === 'summary').reduce((a, s) => a + s.usd, 0);
      check(`summary refusal ${label}: spend recorded ${want}`, got === want, `got=${got}`);
    }
    // /api/quiz/generate (the partial case carries text that parses as a whole quiz)
    {
      const r = await call('quiz', HAIKU_45, refusal('quiz', opts));
      check(`quiz refusal ${label}: no quiz stored`, stored(r).length === 0, JSON.stringify(stored(r).map((o) => o.table)));
      // Big item 7, PR 4b: the quiz's own decline line (dashboard.quiz.errors.declined,
      // approved 2026-12-11, app v20) with its code; both locales are held by
      // scripts/verify-quiz-model.mjs against the approved code points.
      check(`quiz refusal ${label}: 502 with the quiz decline line and code`, r.status === 502 && JSON.parse(r.text).error === dict('en').dashboard.quiz.errors.declined && JSON.parse(r.text).code === 'quiz-declined', `${r.status} ${r.text}`);
      check(`quiz refusal ${label}: the daily counter moved once`, r.counter === 1);
      const want = billed ? refPrice(HAIKU_45, tk(refusal('quiz', opts).usage)) : 0;
      const got = r.spend.filter((s) => s.kind === 'quiz').reduce((a, s) => a + s.usd, 0);
      check(`quiz refusal ${label}: spend recorded ${want}`, got === want, `got=${got}`);
    }
  }
}
// Controls: the normal path still stores, and an API error counts the question
// exactly as a refusal does (once), stores nothing and records no spend.
{
  const a = await call('agent', HAIKU_45, { texts: goodText.agent, stop_reason: 'end_turn', usage: SHORT });
  const assistant = a.ops.filter((o) => o.table === 'messages' && o.op === 'insert' && o.values && o.values.role === 'assistant');
  check('control: a finished answer is stored once, unchanged, with its study event', assistant.length === 1 && assistant[0].values.content === 'Mitochondria make ATP.' && a.text === 'Mitochondria make ATP.' && a.events.length === 1);
  const s = await call('summary', HAIKU_45, { texts: goodText.summary, stop_reason: 'end_turn', usage: SHORT });
  check('control: a finished summary is stored once', s.status === 200 && stored(s).filter((o) => o.table === 'documents').length === 1);
  const q = await call('quiz', HAIKU_45, { texts: goodText.quiz, stop_reason: 'end_turn', usage: SHORT });
  check('control: a finished quiz is stored', q.status === 200 && stored(q).some((o) => o.table === 'quizzes'));
  for (const name of ['agent', 'summary', 'quiz']) {
    const e = await call(name, HAIKU_45, new Error('stub: 529 overloaded'));
    check(`API error on ${name}: the daily counter moved once, nothing stored by the model step, no spend`,
      e.counter === 1 && e.spend.filter((x) => x.kind !== 'query_embed').length === 0 &&
      !e.ops.some((o) => (o.table === 'messages' && o.values && o.values.role === 'assistant') || o.table === 'quizzes' || (o.table === 'documents' && o.op === 'update')),
      `status=${e.status} counter=${e.counter}`);
  }
}

// ---------------------------------------------------------------------------- (h)
realLog('(h) every route model constant has a price card');
{
  const known = ALLOW.KNOWN_PRICED_MODELS ?? [];
  const sources = [
    ['src/app/api/agent/route.ts', 'ANSWER_MODEL'],
    ['src/app/api/summarize/route.ts', 'SUMMARY_MODEL'],
    ['src/app/api/quiz/generate/route.ts', 'QUIZ_MODEL'],
    ['src/lib/page-reader.ts', 'PAGE_READ_MODEL'],
  ];
  for (const [file, name] of sources) {
    const src = readFileSync(resolvePath(ROOT, file), 'utf8');
    const m = new RegExp(`const ${name}\\s*=\\s*'([^']+)'`).exec(src);
    check(`${name} (${file}) = ${m && m[1]} has a card`, !!m && known.includes(m[1]));
  }
  const pr = readFileSync(resolvePath(ROOT, 'src/lib/page-reader-server.ts'), 'utf8');
  check('the page reader records spend through modelUsd(PAGE_READ_MODEL, ...)', /modelUsd\(PAGE_READ_MODEL,/.test(pr) && !/haiku55Usd\(/.test(pr));
  for (const f of Object.values(ROUTES)) {
    const src = readFileSync(resolvePath(ROOT, f), 'utf8');
    check(`${f} prices with modelUsd only (no anthropicUsd, usageUsd or inline rates)`, /modelUsd\(/.test(src) && !/anthropicUsd\(|usageUsd\(|USD_PER_/.test(src));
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
