/**
 * Executable proof of WHAT A QUESTION COSTS A STUDENT (2026-12-22):
 *
 *   A. no cap on conversations: a Free account far past 100 this month still
 *      asks, in a new conversation and in an old one; Pro past 2,000 too;
 *   B. a question that ended with no answer for a reason of ours is not
 *      counted (the model call refused, the stream died, no text, no
 *      conversation made); an answer is; the model declining is; a question
 *      refused at the limit leaves the count at the limit;
 *   C. whatever is fired together, the answers of a day never pass the limit,
 *      and failures never eat one of them: exactly 10 (Free) and 25 (Pro);
 *   D. every doubt leaves the question counted: no service role, the day
 *      turned, the write refused, the write landed but its reply was lost.
 *
 * REAL HERE: POST /api/agent, enforceLimit, DAILY_CAPS, giveBackQuestion, the
 * limit messages. STUBBED: the database, in memory: every call waits a random
 * moment, takes effect at one instant (as one SQL statement does), and answers
 * after another; `increment_usage` returns the new count as the SQL function
 * does; only the service role may update a counter. Also the model, the
 * embedding, the AI allowance (verify-ai-allowance.mjs) and the entitlement.
 * The same write against real Postgres: verify-public-grants.mjs, section 9.
 *
 * PLANT (KF_QUESTION_COUNT_PLANT), each changes the source in memory and must
 * fail the check it names (typecheck.yml):
 *   cap       the monthly cap is back                             -> A
 *   counted   a failed question stays counted                     -> B
 *   refused   a refusal at the limit stays on the counter         -> C
 *   late      counted after the answer, checked before it         -> C
 *   blind     the give-back writes n - 1 whatever the count is now -> C
 *
 * No network, no credential, no database, no model call.
 * Run: node --experimental-strip-types scripts/verify-question-count.mjs
 */
import { registerHooks } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { FREE_CEILING_OPEN } from './lib/free-ceiling-stub.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => (existsSync(resolvePath(ROOT, p)) ? readFileSync(resolvePath(ROOT, p), 'utf8').replaceAll('\r\n', '\n') : '');
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://count.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'verify-only-not-a-key';

const AGENT = 'src/app/api/agent/route.ts';
const RATE = 'src/lib/rate-limit.ts';
const BACK = 'src/lib/question-count-server.ts';
const RPC = "await supabase.rpc('increment_usage', { p_kind: kind });\n  const day";
const PLANTS = {
  cap: [[AGENT, '    let counted = true;\n', `    const { count: month } = await supabase.from('conversations').select('*', { count: 'exact', head: true }).eq('user_id', user.id);
    if ((month ?? 0) >= 100) return new Response("You've reached this month's limit of 100 conversations.", { headers: { 'Content-Type': 'text/plain' } });
    let counted = true;\n`]],
  counted: [[AGENT, '      await giveBackQuestion(user.id, limit.day);\n', '']],
  refused: [[RATE, "    if (kind === 'query') await giveBackQuestion(userId, day);\n", '']],
  late: [
    [RATE, RPC, "await supabase.rpc('plant_read_count', { p_kind: kind });\n  const day"],
    [RATE, "    if (kind === 'query') await giveBackQuestion(userId, day);\n", ''],
    [AGENT, '      await giveBackQuestion(user.id, limit.day);\n', ''],
    [AGENT, "            await recordStudyEvent(supabase, 'question_asked');\n", "            await supabase.rpc('increment_usage', { p_kind: 'query' });\n"],
  ],
  blind: [[BACK, "        .eq(column, n)\n", '']],
};
const PLANT = process.env.KF_QUESTION_COUNT_PLANT || '';
if (PLANT && !PLANTS[PLANT]) throw new Error(`unknown KF_QUESTION_COUNT_PLANT=${PLANT}`);

let pass = 0;
const failures = [];
const say = console.log;
function check(name, ok, detail = '') {
  if (ok) pass += 1; else failures.push(name);
  say(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${String(detail).slice(0, 500)}` : ''}`);
}

// --- the world ------------------------------------------------------------------------------------
const TODAY = new Date().toISOString().slice(0, 10);
const D = { tier: 'free', counts: new Map(), convs: 0, ai: () => 'answers', convoFails: false, write: 'ok', asked: 0 };
globalThis.__qc = D;
// Time is turns of the event loop, a random number of them: the interleavings of
// a real wait without its seconds. The give-back's own pause is one too.
const wait = async (turns) => { for (let i = Math.floor(Math.random() * turns); i >= 0; i--) await new Promise((r) => setImmediate(r)); };
globalThis.setTimeout = (fn, ms = 0) => { wait(Math.min(ms, 25)).then(fn); };
/** One statement: takes effect at one instant, somewhere between the call and its answer. */
D.op = async (fn) => { await wait(6); const v = fn(); await wait(6); return v; };
D.inc = () => { const n = (D.counts.get(TODAY) ?? 0) + 1; D.counts.set(TODAY, n); return { data: n, error: null }; };
const count = () => D.counts.get(TODAY) ?? 0;

const SESSION = `
const D = globalThis.__qc;
const rows = (t) => t === 'documents' ? { data: [{ status: 'ready', embedding_status: 'ready', chunk_count: 4 }], error: null }
  : t === 'conversations' ? { data: null, count: D.convs, error: null } : { data: [], error: null };
function chain(table) {
  let insert = false;
  const c = new Proxy({}, { get(_t, p) {
    if (p === 'then') return (a, b) => D.op(() => rows(table)).then(a, b);
    if (p === 'single') return () => D.op(() => insert && !D.convoFails ? (D.convs++, { data: { id: 'conv-new' }, error: null }) : { data: null, error: { message: 'planted' } });
    return () => { if (p === 'insert') insert = true; if (p === 'update' || p === 'delete') throw new Error('a student writes nothing here'); return c; };
  } });
  return c;
}
export async function createClient() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1', user_metadata: { ai_consent: { version: 2, at: '2026-10-09T00:00:00.000Z' } } } } }) },
    from: chain,
    rpc: (fn) => D.op(() => fn === 'increment_usage' ? D.inc() : fn === 'plant_read_count' ? { data: (D.counts.get('${TODAY}') ?? 0) + 1, error: null } : { data: [], error: null }),
  };
}`;
// The service role's client: usage_counters only, one row a day.
const SERVICE = `
const D = globalThis.__qc;
export function createClient() {
  return { from(table) {
    if (table !== 'usage_counters') throw new Error('unexpected table ' + table);
    const f = {}; let set = null;
    const run = () => D.op(() => {
      const n = D.counts.get(f.day);
      if (f.user_id !== 'user-1' || n === undefined) return { data: [], error: null };
      if (!set) return { data: [{ query_count: n }], error: null };
      if (D.write === 'refused') return { data: null, error: { message: 'permission denied for table usage_counters' } };
      if ('query_count' in f && f.query_count !== n) return { data: [], error: null };
      D.counts.set(f.day, set.query_count);
      if (D.write === 'reply-lost') return { data: null, error: { message: 'fetch failed' } };
      return { data: [{ query_count: set.query_count }], error: null };
    });
    const c = {
      select: () => c, update: (p) => { set = p; return c; }, eq: (k, v) => { f[k] = v; return c; },
      maybeSingle: async () => { const r = await run(); return { data: r.data?.[0] ?? null, error: r.error }; },
      then: (a, b) => run().then(a, b),
    };
    return c;
  } };
}`;
const MODEL = `
const D = globalThis.__qc;
export default class Anthropic { constructor() { this.messages = { create: async () => {
  const how = D.ai(D.asked++);
  await D.op(() => 0);
  if (how === 'throws') throw new Error('529 overloaded');
  return (async function* () {
    yield { type: 'message_start', message: { usage: { input_tokens: 100, output_tokens: 1 } } };
    if (how === 'declines') { yield { type: 'message_delta', delta: { stop_reason: 'refusal' }, usage: { output_tokens: 0 } }; return; }
    if (how !== 'silent') yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'The cell ' } };
    await D.op(() => 0);
    if (how === 'dies') throw new Error('overloaded mid-stream');
    if (how !== 'silent') yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'is alive.' } };
    yield { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 9 } };
  })();
} }; } }`;

installTsxHooks(ROOT, {
  'next/server': `export const NextResponse = { json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200, headers: { 'content-type': 'application/json' } }); } };`,
  '@anthropic-ai/sdk': MODEL,
  '@supabase/supabase-js': SERVICE,
  '@/lib/supabase/server': SESSION,
  '@/lib/free-ceiling-server': FREE_CEILING_OPEN,
  '@/lib/entitlement': `export async function getEntitlement() { return { tier: globalThis.__qc.tier }; }`,
  '@/lib/ingestion': `export async function embedQuery() { return [0]; }`,
  '@/lib/study-events': `export async function recordStudyEvent() {}`,
  '@/lib/ai-allowance-server': `export async function checkAiAllowance() { return { allowed: true }; } export async function recordAiSpend() {}`,
});
if (PLANT) {
  const byUrl = new Map();
  for (const [file, from, to] of PLANTS[PLANT]) {
    const url = pathToFileURL(resolvePath(ROOT, file)).href;
    const text = byUrl.get(url) ?? read(file);
    if (text.split(from).length !== 2) throw new Error(`the ${PLANT} plant does not fit ${file}: ${from.slice(0, 60)}`);
    byUrl.set(url, text.replace(from, () => to));
  }
  registerHooks({ load: (url, ctx, next) => (byUrl.has(url) ? { format: 'module-typescript', source: byUrl.get(url), shortCircuit: true } : next(url, ctx)) });
  say(`PLANT ${PLANT}`);
}

const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const { POST } = await load(AGENT);
const { DAILY_CAPS } = await load(RATE);
const { useTranslation: dict } = await load('src/lib/i18n/index.ts');
const FAILED = dict('en').dashboard.quiz.errors.temporary;

// The burst guard is per instance and not under test: questions sent together
// reach different instances. Every look at the clock is 3 s after the last.
let clock = Date.now();
Date.now = () => (clock += 3000);
console.log = () => {}; console.warn = () => {};
const logged = [];
console.error = (...a) => logged.push(a.join(' '));

function world(o = {}) {
  Object.assign(D, { tier: 'free', convs: 0, ai: () => 'answers', convoFails: false, write: 'ok', asked: 0 }, o);
  D.counts = new Map(o.used ? [[TODAY, o.used]] : []);
  logged.length = 0;
}
async function ask(conversation_id = 'conv-1') {
  const res = await POST(new Request('http://x/api/agent', { method: 'POST', body: JSON.stringify({ message: 'What is a cell?', kb_id: 'kb-1', conversation_id, locale: 'en' }) }));
  const body = await res.text();
  return { status: res.status, body, code: res.headers.get('X-KF-Refusal'), answered: res.status === 200 && body === 'The cell is alive.' };
}

say('A. no cap on conversations');
for (const [tier, convs] of [['free', 150], ['free', 5000], ['pro', 2500]]) {
  world({ tier, convs });
  const fresh = await ask(null);
  const old = await ask('conv-1');
  check(`A ${tier}, ${convs} conversations this month: a new conversation and an old one are both answered, and counted (2)`, fresh.answered && old.answered && count() === 2, JSON.stringify({ fresh, old, count: count() }));
}
{
  const src = readdirSync(resolvePath(ROOT, 'src'), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => read(`src/${f}`)).join('\n');
  check('A nothing in src names the cap any more', !/checkConversationLimit|conversationMonthWindow|monthlyConversationMessage|conversations_per_month/.test(src));
}

say('B. what is counted');
for (const [name, o, conv, want, status, says] of [
  ['an answer is counted', {}, 'conv-1', 4, 200, 'The cell is alive.'],
  ['the model declining is counted, as before', { ai: () => 'declines' }, 'conv-1', 4, 200, dict('en').dashboard.agent.refused],
  ['the model call refused is not counted', { ai: () => 'throws' }, 'conv-1', 3, 500, '{"error":"Internal Server Error"}'],
  ['a stream that died part way is not counted', { ai: () => 'dies' }, 'conv-1', 3, 200, `The cell \n\n${FAILED}`],
  ['an answer with no text is not counted', { ai: () => 'silent' }, 'conv-1', 3, 200, FAILED],
  ['no conversation could be made: not counted', { convoFails: true }, null, 3, 500, '{"error":"Failed to create conversation"}'],
]) {
  world({ used: 3, ...o });
  const r = await ask(conv);
  check(`B ${name} (3 -> ${want}); the student reads what they read before`, count() === want && r.status === status && r.body === says, JSON.stringify({ count: count(), r }));
}
for (const tier of ['free', 'pro']) {
  const cap = DAILY_CAPS[tier].query;
  world({ tier, used: cap });
  const r = await ask();
  check(`B ${tier}: question ${cap + 1} is refused with the day's limit, the model is not called, the count stays ${cap}`, r.status === 429 && r.code === 'daily-limit' && D.asked === 0 && count() === cap, JSON.stringify({ r, asked: D.asked, count: count() }));
}

say('C. fired together');
check('C the limits are the ones /pricing states: 10 and 25', DAILY_CAPS.free.query === 10 && DAILY_CAPS.pro.query === 25);
for (const [tier, together] of [['free', 40], ['pro', 60]]) {
  const cap = DAILY_CAPS[tier].query;
  world({ tier });
  const rs = await Promise.all(Array.from({ length: together }, () => ask()));
  const answered = rs.filter((r) => r.answered).length;
  check(`C ${tier}: ${together} questions at once, all answerable: never more than ${cap} answered`, answered <= cap && rs.every((r) => r.answered || r.status === 429), JSON.stringify({ answered, count: count() }));
  let more = 0;
  while (more <= cap && (await ask()).answered) more += 1;
  check(`C ${tier}: ...and the day ends at exactly ${cap}, with the count at ${cap}`, answered + more === cap && count() === cap, JSON.stringify({ answered, more, count: count() }));
}
{
  // Days of a failing service: bursts of 25, half of them failing one way or
  // another, until the limit refuses a lone question.
  const HOW = ['answers', 'dies', 'answers', 'silent', 'answers', 'throws'];
  const over = []; const short = []; const DAYS = 40;
  for (let day = 0; day < DAYS; day++) {
    world({ ai: () => HOW[Math.floor(Math.random() * HOW.length)] });
    let answered = 0;
    for (let burst = 0; burst < 3; burst++) answered += (await Promise.all(Array.from({ length: 25 }, () => ask()))).filter((r) => r.answered).length;
    D.ai = () => 'answers';
    while (answered <= 40 && (await ask()).answered) answered += 1;
    if (answered > 10) over.push(answered); else if (answered < 10 || count() !== 10) short.push(`${answered}/${count()}`);
  }
  check(`C ${DAYS} days of bursts with failures among them: no day passes 10 answers`, over.length === 0, over.join(' '));
  check(`C ...and no failure or refusal ate one: every day reaches 10`, short.length === 0, `${short.length} days: ${short.slice(0, 12).join(' ')}`);
}

say('D. a doubt leaves the question counted, and the student reads the same');
const back = await load(BACK);
{
  const lost = () => logged.some((l) => l.includes('kf-question-not-returned'));
  world({ used: 3, ai: () => 'dies', write: 'refused' });
  const r = await ask();
  check('D the write is refused: counted (4), logged, the same line', count() === 4 && lost() && r.body.endsWith(FAILED), JSON.stringify({ count: count(), r }));
  world({ used: 5, write: 'reply-lost' });
  check('D the write landed and its reply was lost: one place back, never two (5 -> 4)', (await back.giveBackQuestion('user-1', TODAY)) === false && count() === 4 && lost(), count());
  world({ used: 5 });
  check('D the day turned while counting: nothing written, logged', (await back.giveBackQuestion('user-1', null)) === false && count() === 5 && lost(), count());
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  world({ used: 5 });
  check('D no service role: nothing written, logged', (await back.giveBackQuestion('user-1', TODAY)) === false && count() === 5 && lost(), count());
  process.env.SUPABASE_SERVICE_ROLE_KEY = key;
  world();
  check('D nothing counted today: nothing written, never below zero', (await back.giveBackQuestion('user-1', TODAY)) === false && count() === 0 && lost(), count());
}

say(`\n${pass} passed, ${failures.length} failed${PLANT ? `  PLANT=${PLANT}` : ''}`);
process.exit(failures.length ? 1 : 0);
