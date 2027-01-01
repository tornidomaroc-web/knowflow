/**
 * Executable proof of the Free daily ceilings in the app
 * (src/lib/free-ceiling.ts, free-ceiling-server.ts and the five AI routes).
 * The SQL, its lock and its grants are scripts/verify-free-ceiling-db.mjs.
 *
 * The REAL handlers of /api/agent, /api/summarize, /api/quiz/generate,
 * /api/ingest and /api/page-read, with the pool in memory (the SQL's rule).
 *
 *   1. the figures, and the most a call can cost is over what it does cost;
 *   2. a full pool: every route answers 429 `free-day-full` with the one
 *      sentence, in the student's language; NOTHING is counted (question,
 *      summary, quiz, upload), nothing sent, nothing recorded;
 *   3. room: the call goes through, and its hold ends at the real price;
 *   4. the day's own limit refuses after the ceiling: the hold is given back;
 *   5. a provider that fails: the hold is given back too;
 *   6. Pro never asks the pool, full or missing;
 *   7. the function missing, or the pool busy: 503, no code, nothing counted;
 *  7b. this account's own day full (0.50 USD): 429 `account-day-full`, the one
 *      approved line and nothing after it, on the web and in the app; busy: 503;
 *   8. every file that calls a provider is one of these, and asks the ceiling
 *      before the daily counter;
 *   9. a request from any app shell gets the app's line from every route, with
 *      no word the app may not say, and Pro's offer follows it.
 *
 * Forced cases, each must FAIL: KF_CEILING_ROUTE_PLANT=open (the ceiling lets
 * everything through), =keep (holds are never settled), =web (the routes
 * take every request for the web's), =pool-line (the account's day told in the
 * pool's words) and =blame (an unknown cost charged to the account).
 *
 * Tier 0: no network, no credential, no database, no model call.
 * Usage: node --experimental-strip-types scripts/verify-free-ceiling.mjs
 */
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath, join } from 'node:path';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { kfWording } from './lib/app-wording.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const PLANT = process.env.KF_CEILING_ROUTE_PLANT ?? '';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://pool.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'verify-only-not-a-key';

const S = (globalThis.__fc = { tier: 'free', day: 0, usage: {}, pool: [], spent: 0, asked: 0, missing: false, busy: false, sent: 0, ledger: 0, fail: false, cut: false, args: null, text: '', chunks: [], log: [], mine: 0, mineBusy: false, uncounted: false, cap: null, kinds: [] });
const reset = (o = {}) => Object.assign(S, { tier: 'free', usage: {}, pool: [], spent: 0, asked: 0, missing: false, busy: false, sent: 0, ledger: 0, fail: false, cut: false, args: null, text: 'نص المادة. '.repeat(400), chunks: [], log: [], mine: 0, mineBusy: false, uncounted: false, cap: null, kinds: [] }, o);

const SESSION = `
const S = globalThis.__fc;
const META = { ai_consent: { version: 2, at: '2026-12-01T00:00:00.000Z' } };
function chain(table) {
  const many = table === 'documents' ? { data: [{ status: 'ready', embedding_status: 'ready', chunk_count: 4 }], count: 1, error: null } : { data: [], count: 0, error: null };
  const one = table === 'documents' ? { data: { id: 'doc-1', status: 'ready', markdown_content: S.text, summary: null }, error: null } : table === 'quizzes' ? { data: null, error: null } : { data: { id: 'row-1' }, error: null };
  const c = new Proxy({}, { get(_t, p) {
    if (p === 'then') return (a, b) => Promise.resolve(many).then(a, b);
    if (p === 'single' || p === 'maybeSingle') return async () => one;
    return () => c;
  } });
  return c;
}
export async function createClient() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: '11111111-1111-4111-8111-111111111111', user_metadata: META } } }) },
    from: chain,
    rpc: async (fn, a) => {
      if (fn === 'increment_usage') { S.usage[a.p_kind] = (S.usage[a.p_kind] || 0) + 1; return { data: S.usage[a.p_kind] + S.day, error: null }; }
      return { data: fn === 'match_chunks' ? S.chunks : [], error: null };
    },
  };
}`;
const SERVICE = `
const S = globalThis.__fc;
export function createClient() {
  return {
    rpc: async (fn, a) => {
      if (fn === 'ai_spend_since') return { data: 0, error: null };
      if (fn === 'free_ai_reserve_for_account') {
        S.asked++;
        S.kinds.push(a.p_kind);
        S.cap = a.p_account;
        if (S.missing) return { data: null, error: { message: 'Could not find the function public.free_ai_reserve_for_account' } };
        if (S.mine >= a.p_account) return { data: { ok: false, pool: 'account', reason: 'full', spent: S.mine, held: 0 }, error: null };
        if (S.mineBusy) return { data: { ok: false, pool: 'account', reason: 'busy', spent: S.mine, held: 0.4 }, error: null };
        const held = S.pool.reduce((t, h) => t + (h.spent ?? h.held), 0);
        if (S.busy || S.spent + held + a.p_usd > a.p_young) return { data: { ok: false, pool: 'young', reason: S.busy ? 'busy' : 'full', spent: S.spent, held }, error: null };
        S.pool.push({ held: a.p_usd, spent: null });
        return { data: { ok: true, id: String(S.pool.length - 1) }, error: null };
      }
      if (fn === 'free_ai_settle_for_account') { const h = S.pool[Number(a.p_id)]; h.spent = a.p_usd; h.known = a.p_known; return { data: true, error: null }; }
      return { data: null, error: { message: 'unknown ' + fn } };
    },
    from: () => ({ insert: async (r) => { S.ledger += r.usd; return { error: null }; }, select() { return this; }, eq() { return this; }, then(a) { return Promise.resolve({ data: [], error: null }).then(a); } }),
  };
}`;
const ANTHROPIC = `
const S = globalThis.__fc;
export default class { constructor() { this.messages = { create: async (args) => {
  S.sent++; S.args = args;
  if (S.fail) throw S.fail === 'reset' ? new Error('Connection error.') : Object.assign(new Error('overloaded'), { status: 529 });
  if (args.stream) return (async function* () {
    yield { type: 'message_start', message: { usage: { input_tokens: 4000 } } };
    yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'answer' } };
    if (S.cut) throw new Error('terminated');
    yield { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 250 } };
  })();
  return { content: [{ type: 'text', text: 'ملخص المادة.' }], stop_reason: 'end_turn', usage: { input_tokens: 5000, output_tokens: 400 } };
} }; } }`;
const STUBS = {
  'next/server': `export const after = () => {}; export const NextResponse = { json: (b, i) => new Response(JSON.stringify(b), { status: i?.status ?? 200, headers: { 'Content-Type': 'application/json' } }) };`,
  '@anthropic-ai/sdk': ANTHROPIC,
  '@supabase/supabase-js': SERVICE,
  '@/lib/supabase/server': SESSION,
  '@/lib/entitlement': `export async function getEntitlement() { return { tier: globalThis.__fc.tier }; }`,
  '@/lib/ingestion': `export async function embedQuery(_q, t) { const S = globalThis.__fc; S.sent++; t?.(S.uncounted ? null : 20); return [0]; } export const getServiceUrl = () => 'http://ingestion.invalid';`,
  '@/lib/study-events': `export async function recordStudyEvent() {}`,
  '@/lib/limits-server': `export async function checkDocumentLimit() { return { allowed: true }; } export async function checkKBLimit() { return { allowed: true }; }`,
  '@/lib/page-photo-sweep': `export async function sweepStalePagePhotos() {}`,
  '@/lib/ingest-material': `import { NextResponse } from 'next/server';
    export async function todaysKeptUploads() { return globalThis.__fc.day; }
    export async function ingestMaterial({ hold }) { const S = globalThis.__fc; S.sent++; if (S.fail) throw new Error('unreachable'); hold.add(0.0013); S.ledger += 0.0013; return NextResponse.json({ success: true }); }`,
  '@/lib/page-reader-server': `
    export async function claimPageBatch() { return { kind: 'claimed' }; } export async function releasePageBatch() {} export async function removePagePhotos() { return true; }
    export async function readPagePhotos({ names, hold }) { const S = globalThis.__fc; S.sent++; if (S.fail) throw new Error('x'); hold.add(0.0011); S.ledger += 0.0011; return { outcomes: names.map((_, i) => ({ n: i + 1, read: true })), pages: names.map((_, i) => ({ n: i + 1, text: 'نص' })), photosRemoved: true }; }`,
};
if (PLANT === 'open') STUBS['@/lib/free-ceiling-server'] = `export const NO_HOLD = { add() {}, maybe() {}, keep() {}, paid: async (c) => c, close: async () => {} }; export async function openFreeHold() { return { allowed: true, hold: NO_HOLD }; }`;
if (PLANT === 'keep') STUBS['@supabase/supabase-js'] = SERVICE.replace('h.spent = a.p_usd;', '');
if (PLANT === 'pool-line') STUBS['@/lib/free-ceiling'] = `export * from ${JSON.stringify(pathToFileURL(resolvePath(ROOT, 'src/lib/free-ceiling.ts')).href)}; import { freeCeilingMessage } from ${JSON.stringify(pathToFileURL(resolvePath(ROOT, 'src/lib/free-ceiling.ts')).href)}; export const accountDayMessage = (l) => freeCeilingMessage(l, 'web');`;
if (PLANT === 'blame') STUBS['@supabase/supabase-js'] = SERVICE.replace('h.known = a.p_known;', 'h.known = a.p_usd;');
if (PLANT === 'web') STUBS['@/lib/platform'] = `export * from ${JSON.stringify(pathToFileURL(resolvePath(ROOT, 'src/lib/platform.ts')).href)}; export const platformFromRequest = () => 'web';`;
const inline = (src) => 'data:text/javascript,' + encodeURIComponent(src);
const withTs = (b) => (/\.[a-z]+$/i.test(b) ? b : existsSync(b + '.ts') ? b + '.ts' : existsSync(b + '.tsx') ? b + '.tsx' : resolvePath(b, 'index.ts'));
registerHooks({
  resolve(spec, ctx, next) {
    if (STUBS[spec]) return { url: inline(STUBS[spec]), shortCircuit: true };
    if (spec.startsWith('@/')) return { url: pathToFileURL(withTs(resolvePath(ROOT, 'src', spec.slice(2)))).href, shortCircuit: true };
    if (spec.startsWith('.') && ctx.parentURL?.startsWith('file:') && ctx.parentURL.includes('/src/')) return { url: pathToFileURL(withTs(resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec))).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
let clock = Date.UTC(2026, 11, 29, 19, 0, 0);
Date.now = () => (clock += 3000); // the 2 s guard between questions
const say = console.log;
console.log = () => {};
for (const k of ['warn', 'error']) console[k] = (...a) => S.log.push(a.join(' '));

let pass = 0;
const failures = [];
const check = (name, ok, detail) => {
  if (ok) pass += 1; else failures.push(name);
  say(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail !== undefined ? `\n        ${JSON.stringify(detail)}` : ''}`);
};
const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const F = await load('src/lib/free-ceiling.ts');
const A = await load('src/lib/ai-allowance.ts');
const P = await load('src/lib/page-reader.ts');

const json = (body) => new Request('http://app.invalid/api', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
const KB = '22222222-2222-4222-8222-222222222222';
const U = '11111111-1111-4111-8111-111111111111';
const keys = [1, 2].map((n) => `${U}/page-photos/33333333-3333-4333-8333-333333333333/${n}.jpg`);
const upload = (locale) => { const f = new FormData(); f.set('file', new File(['x'.repeat(5000)], 'notes.pdf', { type: 'application/pdf' })); f.set('kb_id', KB); f.set('locale', locale); return new Request('http://app.invalid/api', { method: 'POST', body: f }); };
const ROUTES = [
  { name: 'a question', file: 'agent', kind: 'query', asks: 'question', req: (locale) => json({ message: 'What is opportunity cost?', kb_id: KB, conversation_id: 'c1', locale }) },
  { name: 'a summary', file: 'summarize', kind: 'summary', asks: 'summary', req: (locale) => json({ document_id: 'doc-1', locale }) },
  { name: 'a quiz', file: 'quiz/generate', kind: 'quiz', asks: 'quiz', req: (locale) => json({ document_id: 'doc-1', locale }) },
  { name: 'an upload', file: 'ingest', kind: 'upload', asks: 'upload', req: upload },
  { name: 'photographed pages', file: 'page-read', kind: 'upload', asks: 'pages', req: (locale) => json({ kb_id: KB, keys, name: 'Pages', locale }) },
];
for (const r of ROUTES) r.post = (await load(`src/app/api/${r.file}/route.ts`)).POST;
const call = async (r, locale = 'en', headers = {}) => {
  const req = r.req(locale);
  for (const [k, v] of Object.entries(headers)) req.headers.set(k, v);
  const res = await r.post(req);
  const text = await res.text();
  let body = {};
  try { body = JSON.parse(text); } catch { /* the question's plain text */ }
  return { status: res.status, code: res.headers.get('X-KF-Refusal') ?? body.code ?? null, said: body.error ?? text };
};
const counted = () => Object.values(S.usage).reduce((a, b) => a + b, 0);
const near = (a, b) => Math.abs(a - b) < 1e-9;

say('1. the figures and the holds');
check('0.50 USD for one account, and that is what every call is held to', F.FREE_CEILING_USD.account === 0.5);
check('10 USD for every Free account, 6 of it for accounts under 7 days', F.FREE_CEILING_USD.all === 10 && F.FREE_CEILING_USD.young === 6 && F.YOUNG_ACCOUNT_DAYS === 7);
{
  // What is really sent, against the bytes the hold allows around the student's text.
  const sentBytes = (a) => F.utf8Bytes(JSON.stringify(a.system) + JSON.stringify(a.messages));
  for (const [r, name] of [[ROUTES[1], 'summary'], [ROUTES[2], 'quiz']]) {
    reset({ text: 'مادة '.repeat(30000) }); // over the input cap: the longest instructions
    await call(r, 'ar');
    const around = sentBytes(S.args) - F.utf8Bytes(S.text.trim().slice(0, 120000));
    check(`${name}: the instructions around the text are ${around} bytes, within ${F.PROMPT_OVERHEAD_BYTES}`, around > 500 && around <= F.PROMPT_OVERHEAD_BYTES, around);
    const usd = A.modelUsd(S.args.model, { input_tokens: 0, output_tokens: S.args.max_tokens, cache_read_tokens: 0, cache_write_tokens: sentBytes(S.args) });
    check(`...the hold (${S.pool[0]?.held}) covers every byte a token and the longest reply (${usd})`, S.pool[0]?.held >= usd);
  }
  reset({ chunks: Array.from({ length: 8 }, (_, i) => ({ id: `k${i}`, document_id: 'd', chunk_index: i, content: '', filename: `${'م'.repeat(120)}.pdf`, similarity: 0.9 })) });
  await call(ROUTES[0], 'ar');
  const around = S.args ? sentBytes(S.args) : 0;
  check(`question: the instructions and eight long file names are ${around} bytes, within ${F.PROMPT_OVERHEAD_BYTES}`, around > 500 && around <= F.PROMPT_OVERHEAD_BYTES, around);
  // A student can write passages of their own: what is sent stays under the hold.
  reset({ chunks: Array.from({ length: 8 }, (_, i) => ({ id: `k${i}`, document_id: 'd', chunk_index: i, content: 'م'.repeat(80000), filename: 'س'.repeat(9000), similarity: 0.9 })) });
  await call(ROUTES[0], 'ar');
  const most = A.modelUsd(S.args.model, { input_tokens: 0, output_tokens: S.args.max_tokens, cache_read_tokens: 0, cache_write_tokens: sentBytes(S.args) });
  check(`eight passages of 160 KB with names of 18 KB: ${sentBytes(S.args)} bytes sent, ${most} USD at most, within the hold (${S.pool[0]?.held})`, S.pool[0]?.held >= most && sentBytes(S.args) > 48000);
  check('a passage of 6,000 bytes or less is sent as it is, and a cut one ends on a whole character', F.cutBytes('م'.repeat(3000), F.PASSAGE_BYTES) === 'م'.repeat(3000) && F.cutBytes('م'.repeat(3001), F.PASSAGE_BYTES) === 'م'.repeat(3000) && F.cutBytes('x' + 'م'.repeat(3000), F.PASSAGE_BYTES) === 'x' + 'م'.repeat(2999));
  const big = F.questionHoldUsd('claude-haiku-4-5-20251001', 'س'.repeat(4000), true, 600);
  check(`a question: ${F.questionHoldUsd('claude-haiku-4-5-20251001', 'سؤال قصير', false, 600)} USD for a short one, ${big} for the longest in Arabic, both over the 0.0145 measured at worst`, big > 0.0145 && F.questionHoldUsd('claude-haiku-4-5-20251001', 'سؤال قصير', false, 600) > 0.0145);
  check('an upload: a compressed file is held at the largest file (0.755), a small text file at its own size', near(F.uploadHoldUsd('pdf', 1000), 0.754975) && F.uploadHoldUsd('txt', 1000) < 0.001 && F.uploadHoldUsd('md', 4 * 1024 * 1024) > 0.755);
  check('pages: over the allowance\'s own reserve, by the embedding of their text', F.pagesHoldUsd(10) > P.pageReadReserveUsd(10) && F.pagesHoldUsd(10) < 0.06);
}

say('2. a full pool');
// The approved lines (docs/copy/ARABIC_STRINGS_app_v28.md), by the md5 the owner approved, and the reset clause after them.
const LINES = {
  web: { en: ['1a17aeb4364331213534576d85482fe7', "The Free plan has reached today's limit."], ar: ['d331859ac269922a35e842803541714c', 'بلغت الباقة المجانية حدها اليومي.'] },
  app: { en: ['53f786c30ec6b7a561f10d505578bebe', "Accounts like yours have reached today's limit."], ar: ['b0c1682ed70a1de0f7403a2e48ae1a46', 'بلغت الحسابات مثل حسابك حدها اليومي.'] },
};
// Every phrase resetClause can say: the last hour before midnight UTC counts in minutes, midnight itself is "a day".
const RESET = { en: /^ It resets in about (?:a minute|an hour|a day|\d+ (?:minutes|hours))\.$/, ar: /^ يتجدد الحد بعد نحو .+\.$/ };
const says = (where, locale, said) => said.startsWith(LINES[where][locale][1]) && RESET[locale].test(said.slice(LINES[where][locale][1].length));
for (const where of ['web', 'app']) for (const l of ['en', 'ar']) check(`the ${where} line, ${l}, is the approved bytes`, createHash('md5').update(LINES[where][l][1], 'utf8').digest('hex') === LINES[where][l][0]);
for (const r of ROUTES) for (const locale of ['en', 'ar']) {
  reset({ spent: 6 });
  const out = await call(r, locale);
  check(`${r.name}, ${locale}: 429 free-day-full, our sentence; nothing counted, sent or recorded`, out.status === 429 && out.code === 'free-day-full' && says('web', locale, out.said) && counted() === 0 && S.sent === 0 && S.ledger === 0, { out, usage: S.usage, sent: S.sent });
  if (locale === 'en') check('...and one [free-ceiling-hit] line', S.log.filter((l) => l.startsWith('[free-ceiling-hit]')).length === 1 && !S.log.join().includes(U), S.log);
}

say('3. room');
for (const r of ROUTES) {
  reset();
  const out = await call(r);
  const h = S.pool[0];
  check('...asked as its own kind, against 0.50 for the account', JSON.stringify(S.kinds) === JSON.stringify([r.asks]) && S.cap === 0.5 && near(h.known, h.spent), [S.kinds, S.cap, h]);
  check(`${r.name}: sent and counted once; the hold ends at what the ledger was charged (${S.ledger.toFixed(6)})`, S.pool.length === 1 && S.usage[r.kind] === 1 && S.sent > 0 && h.spent !== null && near(h.spent, S.ledger) && h.spent > 0 && h.held > h.spent, { out, pool: S.pool, ledger: S.ledger, usage: S.usage });
}

say("4. the day's own limit");
for (const r of ROUTES) {
  reset({ day: 1000 });
  const out = await call(r);
  // Five unfinished summaries pause summarizing, with no code (rate-limit.ts).
  check(`${r.name}: refused by the day's own limit, and its hold is given back`, out.status === 429 && out.code === (r.kind === 'summary' ? null : 'daily-limit') && S.pool.length === 1 && S.pool[0].spent === 0 && S.sent === 0, { out, pool: S.pool });
}
S.day = 0;

say('5. a provider that fails');
for (const r of ROUTES) {
  reset({ fail: true });
  await call(r);
  check(`${r.name}: the hold ends at what was charged (${S.ledger})`, S.pool.length === 1 && S.pool[0].spent !== null && near(S.pool[0].spent, S.ledger), S.pool);
}

// A connection that breaks after the request left: it may be billed, so the hold is kept whole.
for (const r of ROUTES.slice(0, 3)) {
  reset({ fail: 'reset' });
  await call(r);
  check(`${r.name}, the connection broken: the whole hold counts as spent, for the pool; the account has what the ledger has (${S.ledger.toFixed(6)})`, S.pool.length === 1 && near(S.pool[0].spent, S.pool[0].held) && near(S.pool[0].known, S.ledger) && S.pool[0].known < S.pool[0].held, S.pool);
}
reset({ cut: true });
await call(ROUTES[0]);
check('an answer cut half way: the whole hold counts as spent, the account and the ledger have what was reported', S.pool.length === 1 && near(S.pool[0].known, S.ledger) && S.ledger > 0 && near(S.pool[0].spent, S.pool[0].held) && S.ledger < S.pool[0].held, S.pool);

// Billed, and no token count came back: the worst case is the pool's, not the account's.
reset({ uncounted: true });
await call(ROUTES[0]);
check('a question whose embedding came back without a count: the pool has the estimate, the account does not', S.pool.length === 1 && near(S.pool[0].spent, S.ledger) && S.pool[0].known > 0 && S.pool[0].known < S.pool[0].spent, S.pool);

say('6. Pro');
for (const r of ROUTES) for (const [state, o] of [['full', { spent: 10 }], ['missing', { missing: true }]]) {
  reset({ tier: 'pro', ...o });
  await call(r);
  check(`${r.name}, pool ${state}: Pro goes through and never asks it`, S.asked === 0 && S.sent > 0 && counted() === 1);
}

say('7. missing, and busy');
for (const r of ROUTES) for (const o of [{ missing: true }, { busy: true }]) {
  reset(o);
  const out = await call(r);
  check(`${r.name}, ${Object.keys(o)[0]}: 503, no code, nothing counted or sent`, out.status === 503 && out.code === null && counted() === 0 && S.sent === 0, { out, usage: S.usage });
}

say("7b. this account's own day");
// The approved lines (docs/copy/ARABIC_STRINGS_app_v30.md): one for the web and the app, with nothing after it.
const DAY = { en: ['59e74dae0acd514cbc2e968611d33237', "Your account has used today's limit. Try again tomorrow."], ar: ['06e6f8cc1efbd44be02236119ec4251e', String.fromCodePoint(...'627 633 62A 646 641 62F 20 62D 633 627 628 643 20 62D 62F 651 20 627 644 64A 648 645 2E 20 62D 627 648 644 20 63A 62F 64B 627 2E'.split(' ').map((x) => parseInt(x, 16)))] };
const NATIVE = { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/2' };
for (const l of ['en', 'ar']) check(`the line, ${l}, is the approved bytes`, createHash('md5').update(DAY[l][1], 'utf8').digest('hex') === DAY[l][0]);
for (const r of ROUTES) for (const locale of ['en', 'ar']) for (const [where, headers] of [['web', {}], ['app', NATIVE]]) {
  reset({ mine: 0.5 });
  const out = await call(r, locale, headers);
  check(`${r.name}, ${locale}, ${where}: 429 account-day-full, the line alone; nothing counted, sent or recorded; one line in the log, none of the pool's`, out.status === 429 && out.code === 'account-day-full' && out.said === DAY[locale][1] && kfWording(out.said).length === 0 && counted() === 0 && S.sent === 0 && S.ledger === 0 && S.log.length === 1 && S.log[0].startsWith('[account-day-full] ') && !S.log[0].includes(U), { out, usage: S.usage, sent: S.sent, log: S.log });
}
for (const r of ROUTES) {
  reset({ mine: 0.49 });
  await call(r);
  check(`${r.name}: at 0.49 it goes through`, S.sent > 0 && counted() === 1);
  reset({ mineBusy: true });
  const out = await call(r);
  check('...busy with its own calls: 503, no code, nothing counted or sent, its own log tag', out.status === 503 && out.code === null && counted() === 0 && S.sent === 0 && S.log.length === 1 && S.log[0].startsWith('[account-day-busy] '), { out, log: S.log });
  reset({ tier: 'pro', mine: 9 });
  await call(r);
  check('...Pro goes through and never asks', S.asked === 0 && S.sent > 0);
}

say('8. no way round');
{
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else if (/\.tsx?$/.test(f)) files.push(q); } };
  walk(join(ROOT, 'src'));
  const rel = (q) => q.slice(ROOT.length + 1).replace(/\\/g, '/');
  const callers = files.filter((q) => /messages\s*\.\s*(create|stream)\(|\bembedQuery\(|\breadPagePhotos\(|\bingestMaterial\(|new Anthropic\(|getServiceUrl\(/.test(readFileSync(q, 'utf8').replace(/^\s*(\*|\/\/).*$/gm, ''))).map(rel).sort();
  const known = [...ROUTES.map((r) => `src/app/api/${r.file}/route.ts`), 'src/lib/ingest-material.ts', 'src/lib/ingestion.ts', 'src/lib/page-reader-server.ts'].sort();
  check('the files that reach a provider are the five routes and their three helpers', JSON.stringify(callers) === JSON.stringify(known), callers);
  for (const r of ROUTES) {
    const src = read(`src/app/api/${r.file}/route.ts`);
    const at = ['checkAiAllowance(user.id', 'await openFreeHold(user.id, allowance.tier', r.kind === 'upload' ? 'enforceUploadLimit(user.id' : 'enforceLimit(user.id'].map((x) => src.indexOf(x));
    check(`${r.file}: the allowance, then the ceiling, then the daily counter; closed in a finally`, at.every((x, i) => x > 0 && (i === 0 || x > at[i - 1])) && /finally \{\n\s+(if \(!streaming\) )?await hold\.close\(\);/.test(src), at);
  }
}

say('9. what the student sees');
// Every shell that exists marks its web view's requests (capacitor.config.ts), and each of these is one fetch from that view.
const SHELLS = {
  'iOS build 8': { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/1' },
  'iOS build 9 on': { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/2' },
  'an iPad that calls itself a Mac': { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) KnowFlowApp/2' },
  Android: { 'user-agent': 'Mozilla/5.0 (Linux; Android 15; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36 KnowFlowApp/2' },
  'a client that sets the header': { 'x-kf-platform': 'native' },
};
for (const r of ROUTES) for (const locale of ['en', 'ar']) {
  const wrong = [];
  for (const [shell, headers] of Object.entries(SHELLS)) {
    reset({ spent: 6 });
    const out = await call(r, locale, headers);
    if (out.status !== 429 || !says('app', locale, out.said) || kfWording(out.said).length) wrong.push([shell, out.said, kfWording(out.said)]);
  }
  check(`${r.name}, ${locale}: all ${Object.keys(SHELLS).length} app requests get the app's line, no word the app may not say`, wrong.length === 0, wrong);
  reset({ spent: 6 });
  const safari = await call(r, locale, { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  check('...and Safari on the same iPhone gets the web line', says('web', locale, safari.said), safari);
}
{
  const cap = read('capacitor.config.ts');
  const marks = [...cap.matchAll(/appendUserAgent: '([^']+)'/g)].map((m) => m[1]);
  check('both shells mark their web view (capacitor.config.ts)', marks.length === 2 && marks.every((m) => /^KnowFlowApp\/\d+$/.test(m)), marks);
}
{
  // The web line leaves by one door: read in one place, behind the platform.
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else if (/\.tsx?$/.test(f)) files.push(q); } };
  walk(join(ROOT, 'src'));
  const users = files.filter((q) => !/[\\/]locales[\\/]/.test(q) && /\bfreeDay\b/.test(readFileSync(q, 'utf8'))).map((q) => q.slice(ROOT.length + 1).replace(/\\/g, '/'));
  check('the two lines are read in src/lib/free-ceiling.ts alone', JSON.stringify(users) === '["src/lib/free-ceiling.ts"]', users);
}
{
  const po = read('src/components/iap/ProOffer.tsx');
  check("Pro's offer follows both days, as the plain button under a summary or a quiz", /OFFER_REFUSALS: readonly string\[\] = \[[^\]]*'free-day-full', 'account-day-full'\]/.test(po) && /refusal === 'free-day-full' \|\| refusal === 'account-day-full'\) return <ProOfferButton/.test(po));
  check('an upload it refuses says no "try again" (#406)', /\{offer !== 'free-day-full' && offer !== 'account-day-full' && <p [^\n]*u\.tryAnother/.test(read('src/components/upload/DropZone.tsx')));
  check('the camera shows no "Try again" beside a refusal Pro lifts (#406)', /const limited = \(offer \|\|/.test(read('src/components/upload/CameraPages.tsx')));
}

say(`\n${pass} passed, ${failures.length} failed`);
for (const f of failures) say(`  ! ${f}`);
process.exit(failures.length ? 1 : 0);
