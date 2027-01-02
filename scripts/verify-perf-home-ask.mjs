// verify-perf-home-ask.mjs — item 10, server speed of the home page and the Ask send.
//
// Proves, with stubbed clients that record when each call STARTS and when it
// RESOLVES (every stubbed call resolves 15 ms later, on a timer):
//
//   A. /api/agent, driven for real:
//      1. the auth check resolves before any other call starts;
//      2. the ready-files read and the AI allowance read start together
//         (both before either resolves);
//      3. the daily counter (increment_usage) starts only after the ready and
//         allowance reads have resolved, and no conversation is counted;
//      4. the embedding starts only after the counter resolved;
//      5. the embedding's spend record and match_chunks start together;
//      6. the history read starts before the retrieval chain resolves;
//      7. the guards still guard: without consent, without material, over the
//         allowance, over the daily cap, nothing is embedded,
//         nothing reaches the model, and the counter is touched exactly as on
//         main (not for consent/material/allowance).
//   B. The home page (the real page.tsx, transpiled): the auth check resolves
//      before any read starts; all eight reads (the recent conversations
//      included) start before the first resolves; without a user it redirects
//      having read nothing. (Ten until G3 PR 2, which added the due-mistakes
//      count and moved the streak from the current_streak RPC to a read of
//      study_events bucketed in Node: one more read, still no round trip. Eleven until 2027-01-02, when the
//      three totals came with the lists they count: three requests fewer.) A
//      new subject, file, conversation or Pro shows on the very next render.
//   C. The source: the layout and the home page take the user and the
//      entitlement from request-user.ts, which wraps them in React's cache().
//
// RED ON bf4c6df (main before this change): A2, A3, A5, A6 and B fail (the
// calls run one after another) and C fails (request-user.ts does not exist).
//
// Tier 0: no network, no credential, no database, no model call.
// Run: node --experimental-strip-types scripts/verify-perf-home-ask.mjs

import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { FREE_CEILING_OPEN } from './lib/free-ceiling-stub.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => (existsSync(resolvePath(ROOT, p)) ? readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n') : '');

process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://perf.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'verify-only-not-a-key';

const S = {
  events: [],
  consent: true,
  user: true,
  material: true,
  spent: 0,
  usage: 0,
  convos: 0,
  total: 2,
  tier: 'free',
};
globalThis.__perf = S;

// One stubbed call: logs its start now and its end when it resolves.
const OP = `
export function op(name, value, ms = 15) {
  const S = globalThis.__perf;
  S.events.push(['start', name]);
  return new Promise((res) => setTimeout(() => { S.events.push(['end', name]); res(value); }, ms));
}`;

const SESSION_STUB = `
import { op } from ${JSON.stringify('data:text/javascript,' + encodeURIComponent(OP))};
const S = () => globalThis.__perf;
const USER_ID = 'user-1';
function label(table, calls) {
  const sel = calls.find((c) => c[0] === 'select');
  const cols = sel ? String(sel[1][0]) : '';
  const head = sel && sel[1][1] && sel[1][1].head;
  if (calls.some((c) => c[0] === 'insert')) return table + ':insert';
  if (head) return table + ':count' + (calls.some((c) => c[0] === 'eq' && c[1][0] === 'user_id') ? ':own-month' : '');
  if (table === 'documents' && calls.some((c) => c[0] === 'eq' && c[1][0] === 'is_sample')) return 'documents:sample';
  if (table === 'documents' && calls.some((c) => c[0] === 'eq' && c[1][0] === 'status')) return 'documents:ready';
  return table + ':' + cols;
}
function result(name, counted = false) {
  if (name === 'documents:ready') return { data: S().material ? [{ status: 'ready', chunk_count: 4, embedding_status: 'ready' }] : [], error: null };
  if (name === 'conversations:count:own-month') return { data: null, count: S().convos, error: null };
  if (name.endsWith(':count')) return { data: null, count: 2, error: null };
  if (name === 'conversations:insert') return { data: { id: 'conv-new' }, error: null };
  return { data: [], count: counted ? S().total : null, error: null };
}
function chain(table) {
  const calls = [];
  const c = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'then') return (res, rej) => { const n = label(table, calls); return op(n, result(n, calls.some((c) => c[0] === 'select' && c[1][1]?.count === 'exact'))).then(res, rej); };
      if (prop === 'single' || prop === 'maybeSingle') return () => { const n = label(table, calls); return op(n, n === 'usage_counters:query_count' ? { data: { query_count: 1 }, error: null } : result(n)); };
      return (...args) => { calls.push([prop, args]); return c; };
    },
  });
  return c;
}
export async function createClient() {
  const meta = S().consent ? { ai_consent: { version: 1, at: '2026-10-09T00:00:00.000Z' } } : {};
  return {
    auth: { getUser: () => op('getUser', { data: { user: S().user ? { id: USER_ID, email: 'a@b.c', user_metadata: meta } : null } }) },
    from: (table) => chain(table),
    rpc: (fn) => {
      if (fn === 'increment_usage') { S().usage += 1; return op('increment_usage', { data: S().usage, error: null }); }
      if (fn === 'match_chunks') return op('match_chunks', { data: [{ id: 'c1', document_id: 'd1', filename: 'f.pdf', content: 'x', similarity: 0.9 }], error: null });
      return op('rpc:' + fn, { data: 3, error: null });
    },
  };
}`;

const SERVICE_STUB = `
import { op } from ${JSON.stringify('data:text/javascript,' + encodeURIComponent(OP))};
export function createClient() {
  return {
    rpc: (fn) => op('ai_spend_since', { data: globalThis.__perf.spent, error: null }),
    from: () => ({ insert: () => op('ai_spend:insert', { error: null }) }),
  };
}`;

const ENTITLEMENT_STUB = `
import { op } from ${JSON.stringify('data:text/javascript,' + encodeURIComponent(OP))};
export function getEntitlement() { return op('entitlement', { tier: globalThis.__perf.tier, adsEnabled: true, expiresAt: null }); }`;

const INGESTION_STUB = `
import { op } from ${JSON.stringify('data:text/javascript,' + encodeURIComponent(OP))};
export async function embedQuery(_m, onTokens) { const v = await op('embed', [0]); if (onTokens) onTokens(5); return v; }
export function getServiceUrl() { return 'http://ingestion.invalid'; }`;

const ANTHROPIC_STUB = `
export default class Anthropic {
  constructor() {
    this.messages = {
      create: async () => {
        globalThis.__perf.events.push(['start', 'model']);
        return (async function* () {
          yield { type: 'message_start', message: { usage: { input_tokens: 10, output_tokens: 0 } } };
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'answer' } };
          yield { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } };
        })();
      },
    };
  }
}`;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200 }); },
};`;
const NEXT_HEADERS = `
export async function cookies() { return { get: (n) => (n === 'kf_tz' ? { value: 'Africa/Casablanca' } : undefined), getAll: () => [] }; }
export async function headers() { return new Headers(); }`;

installTsxHooks(ROOT, {
  'next/server': NEXT_SERVER,
  'next/headers': NEXT_HEADERS,
  '@anthropic-ai/sdk': ANTHROPIC_STUB,
  '@supabase/supabase-js': SERVICE_STUB,
  '@/lib/supabase/server': SESSION_STUB,
  '@/lib/free-ceiling-server': FREE_CEILING_OPEN,
  '@/lib/entitlement': ENTITLEMENT_STUB,
  '@/lib/ingestion': INGESTION_STUB,
  '@/lib/study-events': `export async function recordStudyEvent() {}`,
  // The browser client (client components on the home import it); never called here.
  '@/lib/supabase/client': `export function createClient() { return { auth: { getUser: async () => ({ data: { user: null } }) } }; }`,
});

// Keep the burst guard (2 s between questions) out of the way.
let clock = Date.UTC(2026, 11, 1, 12, 0, 0);
const realNow = Date.now;
Date.now = () => (clock += 3000);

let pass = 0;
const failures = [];
const realLog = console.log;
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(name);
  realLog(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}
console.error = () => {};
console.warn = () => {};

const idx = (kind, name, from = 0) => S.events.findIndex((e, i) => i >= from && e[0] === kind && e[1] === name);
const firstEnd = (names) => Math.min(...names.map((n) => idx('end', n)).filter((i) => i >= 0));
/** Every name in `names` started before any of them resolved. */
function together(names) {
  const starts = names.map((n) => idx('start', n));
  if (starts.some((i) => i < 0)) return { ok: false, detail: `not all started: ${names.filter((_, k) => starts[k] < 0).join(', ')}` };
  const fe = firstEnd(names);
  return { ok: starts.every((i) => i < fe), detail: S.events.map((e) => e.join(' ')).join(' | ') };
}
const started = (name) => idx('start', name) >= 0;
const timeline = () => S.events.map((e) => e.join(' ')).join(' | ');

function reset(o = {}) {
  S.events = [];
  S.consent = o.consent ?? true;
  S.user = o.user ?? true;
  S.material = o.material ?? true;
  S.spent = o.spent ?? 0;
  S.usage = o.usage ?? 0;
  S.total = o.total ?? 2;
  S.tier = o.tier ?? 'free';
  S.convos = o.convos ?? 0;
}

realLog('A. /api/agent');
let POST;
try {
  ({ POST } = await import(pathToFileURL(resolvePath(ROOT, 'src/app/api/agent/route.ts')).href));
} catch (e) {
  check('the agent route loads', false, String(e?.message ?? e).split('\n')[0]);
}
async function ask(o = {}) {
  reset(o);
  console.log = () => {};
  try {
    const res = await POST(new Request('http://x/api/agent', {
      method: 'POST',
      body: JSON.stringify({ message: 'What is elasticity?', kb_id: 'kb-1', conversation_id: o.newConvo ? null : 'conv-1', locale: 'en' }),
    }));
    const body = await res.text();
    await new Promise((r) => setTimeout(r, 60)); // let the stream's tail writes finish
    return { status: res.status, refusal: res.headers.get('X-KF-Refusal'), body };
  } finally {
    console.log = realLog;
  }
}
if (POST) {
  const r = await ask();
  check('an ordinary question is answered (200)', r.status === 200 && /answer/.test(r.body), `${r.status} ${r.body.slice(0, 80)}`);
  const authEnd = idx('end', 'getUser');
  const firstOther = S.events.findIndex((e) => e[0] === 'start' && e[1] !== 'getUser');
  check('A1 the auth check resolves before any other call starts', authEnd >= 0 && authEnd < firstOther, timeline());
  let t = together(['documents:ready', 'ai_spend_since']);
  check('A2 the ready-files read and the AI allowance read start together', t.ok, t.detail);
  check('A3 no conversation is counted: there is no cap on them', !started('conversations:count:own-month'), timeline());
  const inc = idx('start', 'increment_usage');
  check('A3 ...and only after the ready read and the allowance read resolved', inc > idx('end', 'documents:ready') && inc > idx('end', 'ai_spend_since'), timeline());
  const emb = idx('start', 'embed');
  check('A4 the embedding starts only after the counter resolved', emb > idx('end', 'increment_usage'), timeline());
  t = together(['ai_spend:insert', 'match_chunks']);
  check('A5 the embedding\'s spend record and match_chunks start together', t.ok, t.detail);
  const hist = idx('start', 'messages:role, content, created_at');
  check('A6 the history read starts before the retrieval chain resolves', hist >= 0 && hist < idx('end', 'match_chunks') && hist > idx('end', 'increment_usage'), timeline());
  check('A6 the user message is stored after the history read resolved', idx('start', 'messages:insert') > idx('end', 'messages:role, content, created_at'), timeline());
  check('the model is called once, after retrieval and the user message', idx('start', 'model') > idx('end', 'messages:insert') && idx('start', 'model') > idx('end', 'match_chunks'), timeline());

  const n = await ask({ newConvo: true });
  check('a new conversation is created and answered (200)', n.status === 200 && idx('start', 'conversations:insert') > idx('end', 'match_chunks'), timeline());

  const guards = [
    ['without consent', { consent: false }, 403, false],
    ['a subject with no answerable file', { material: false }, 409, false],
    ['over the AI allowance', { spent: 999 }, 429, false],
    ['over the daily question cap', { usage: 9999 }, 429, true],
  ];
  for (const [name, o, status, counted] of guards) {
    const g = await ask(o);
    check(`A7 ${name}: ${status}`, g.status === status, `${g.status} ${g.refusal} ${g.body.slice(0, 60)}`);
    check(`A7 ${name}: nothing embedded, nothing sent to the model`, !started('embed') && !started('model'), timeline());
    check(`A7 ${name}: the daily counter is ${counted ? '' : 'not '}touched (as on main)`, started('increment_usage') === counted, timeline());
  }
  const c = await ask({ consent: false });
  check('A7 without consent: no read at all after the auth check', S.events.filter((e) => e[0] === 'start').map((e) => e[1]).join(',') === 'getUser', timeline());
  void c;
}

realLog('B. The home page');
Date.now = realNow;
let DashboardPage;
try {
  ({ default: DashboardPage } = await import(pathToFileURL(resolvePath(ROOT, 'src/app/[locale]/dashboard/(home)/page.tsx')).href));
} catch (e) {
  check('the home page loads', false, String(e?.message ?? e).split('\n')[0]);
}
if (DashboardPage) {
  reset();
  console.log = () => {};
  let el;
  try { el = await DashboardPage({ params: Promise.resolve({ locale: 'en' }) }); } finally { console.log = realLog; }
  check('the page returns its tree', !!el);
  const reads = S.events.filter((e) => e[0] === 'start' && e[1] !== 'getUser').map((e) => e[1]);
  check('B the home makes eight reads: the three totals come with their lists', reads.length === 8 && !reads.some((r) => r.endsWith(':count')), reads.join(', '));
  const authEnd = idx('end', 'getUser');
  const firstRead = S.events.findIndex((e) => e[0] === 'start' && e[1] !== 'getUser');
  check('B the auth check resolves before any read starts', authEnd >= 0 && authEnd < firstRead, timeline());
  const fe = S.events.findIndex((e) => e[0] === 'end' && e[1] !== 'getUser');
  const lastStart = S.events.reduce((m, e, i) => (e[0] === 'start' ? i : m), -1);
  check('B all eight reads (the recent conversations and the due-mistakes count included) start before the first resolves', lastStart < fe, timeline());

  // Nothing is kept between two renders: what was written after one is in the next.
  const home = async () => {
    console.log = () => {};
    try {
      const tree = await DashboardPage({ params: Promise.resolve({ locale: 'en' }) });
      const p = [tree.props.children].flat().map((c) => c?.props ?? {}).find((q) => 'subjectsUsed' in q);
      return [p.subjectsUsed, p.stats[0].value, p.stats[2].value, p.isPro, p.onboarding.map((s) => s.done).join()].join(' ');
    } finally { console.log = realLog; }
  };
  reset({ total: 0 });
  const empty = await home();
  Object.assign(S, { total: 3, tier: 'pro' });
  const written = await home();
  check('B an empty account reads 0 everywhere', empty === '0 0 0 false false,false,false', empty);
  check('B a subject, a file, a conversation and Pro written after that are in the next render', written === '3 3 3 true true,true,true', written);

  reset({ user: false });
  let redirected = false;
  try { await DashboardPage({ params: Promise.resolve({ locale: 'en' }) }); } catch (e) { redirected = /redirect/.test(String(e?.message)); }
  check('B without a user: redirected, nothing read', redirected && S.events.filter((e) => e[0] === 'start').length === 1, timeline());
}

realLog('C. The source');
{
  const helper = read('src/lib/supabase/request-user.ts');
  check('C request-user.ts wraps getUser and getEntitlement in React\'s cache()', /import \{ cache \} from 'react'/.test(helper) && /getRequestUser = cache\(/.test(helper) && /supabase\.auth\.getUser\(\)/.test(helper) && /getRequestEntitlement = cache\(/.test(helper));
  const layout = read('src/app/[locale]/dashboard/layout.tsx');
  check('C the layout takes the user and the entitlement from request-user.ts', /await getRequestUser\(\)/.test(layout) && /await getRequestEntitlement\(user\.id\)/.test(layout) && !/auth\.getUser\(/.test(layout));
  check('C the layout still redirects without a user before anything else', layout.indexOf('if (!user)') > layout.indexOf('getRequestUser()') && layout.indexOf('if (!user)') < layout.indexOf('getRequestEntitlement('));
  const page = read('src/app/[locale]/dashboard/(home)/page.tsx');
  check('C the home page takes them from request-user.ts too', /await getRequestUser\(\)/.test(page) && /getRequestEntitlement\(user\.id\)/.test(page) && !/auth\.getUser\(/.test(page));
  const route = read('src/app/api/agent/route.ts');
  check('C the Ask route keeps its own auth check (cache() keeps nothing in a route)', /await supabase\.auth\.getUser\(\)/.test(route) && !/request-user/.test(route));
}

realLog(`\n${pass} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
