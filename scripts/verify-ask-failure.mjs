/**
 * Executable proof of WHAT A STUDENT SEES WHEN SOMETHING FAILS (big item 10),
 * on the production build: Ask with no answer to show, a screen that crashed,
 * the camera screen refused by a limit, and the practice test (`practice-`):
 * a double press, the day full, no connection, a deleted file, a test left
 * open, a second account on the same device.
 *
 * REAL HERE: `next build` + `next start` in Chromium with the iOS app's user
 * agent: the Ask screen and its history, POST /api/agent with the Anthropic
 * SDK, the camera screen, the dashboard's layout and error boundaries.
 *
 * STUBBED by the one server in this file, which stands in front of the app:
 *   - Anthropic (ANTHROPIC_BASE_URL): NO AI CALL. It streams a fixed answer,
 *     dies part way, sends no text, or refuses the request;
 *   - Supabase, from memory; the ingestion service's /embed is not there, so
 *     every question is asked with no passages;
 *   - POST /api/page-read and the photo uploads: the refusal the scenario names
 *     (the route's own refusals are held by verify-page-reader.mjs);
 *   - the host's own fault page, for one question;
 *   - POST /api/quiz/generate, for the practice test's first quizzes: the answer
 *     the scenario names (the route's own rules are held by its own proofs). The
 *     practice test's two routes are the real ones.
 * NOT REACHED: Vercel, WebKit, the Capacitor shell, a phone.
 *
 * PLANT (KF_ASK_FAILURE_PLANT=faults): each fix is taken out of the source for
 * one build and put back; each must fail the check it names (typecheck.yml).
 *
 * SAFETY: refuses to run where an .env file could give the server a real key,
 * and drops every such variable from the server's environment.
 *
 *   PW_DIR                       a folder holding node_modules/playwright
 *   KF_ASK_FAILURE_BUILT=1       use the .next that is there (no plant)
 *   KF_ASK_FAILURE_ONLY=a,b      some scenarios, by key
 *   KF_ASK_FAILURE_SHOTS=<dir>   keep a picture of each screen read
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolvePath(ROOT, p), 'utf8').replaceAll('\r\n', '\n');
for (const f of ['.env', '.env.local', '.env.production', '.env.production.local']) {
  if (existsSync(resolvePath(ROOT, f))) {
    console.error(`${f} is here: the server under test would load it. Run from a checkout without one.`);
    process.exit(2);
  }
}
// [file, from, to]; no `from`: the file is not there at all.
const PLANTS = {
  faults: [
    ['src/components/agent/ChatBox.tsx', 'const said = refusalSentence(res.headers, await res.text());', 'const said = (await res.text()).trim();'],
    ['src/app/api/agent/route.ts', '          send(assistantMessage ? `\\n\\n${failedLine(safeLocale)}` : failedLine(safeLocale));\n', ''],
    ['src/app/api/agent/route.ts', '              send(text);\n', '              controller.enqueue(encoder.encode(text));\n'],
    ['src/app/api/agent/route.ts', '          if (!m.content.trim()) continue;\n', ''],
    ['src/app/api/agent/route.ts', '      await giveBackQuestion(user.id, limit.day);\n', ''],
    ['src/components/agent/KBSelector.tsx', 'withUnanswered(msgs ?? [], t.dashboard.quiz.errors.temporary, Date.now())', 'msgs ?? []'],
    ['src/components/upload/CameraPages.tsx', '(offer || filesOffer || subjectsOffer) && !closedSince', 'false'],
    ['src/components/practice/PracticeTest.tsx', '  const start = once(async', '  const start = ((f: () => Promise<unknown>) => f)(async'],
    ['src/components/practice/PracticeTest.tsx', '    setNote(line);\n', ''],
    ['src/components/practice/PracticeTest.tsx', '      else if (!here.current) return;\n', ''],
    ['src/components/practice/PracticeTest.tsx', '      setGone(lost);\n', ''],
    ['src/components/practice/PracticeTest.tsx', '    setPicks(next);\n    writeDraft(', '    setPicks(next);\n    if (!next) writeDraft('],
    ['src/components/practice/PracticeTest.tsx', '      setError(q.errors.connection);\n      setPhase(\'taking\');', '      setPhase(\'taking\');'],
    ['src/lib/practice/draft.ts', '  removeWhere((key) => !key.startsWith(`${PREFIX}${userId}:`));\n', ''],
    ['src/components/layout/SignOutButton.tsx', '      clearAllDrafts();\n', ''],
    ['src/app/[locale]/dashboard/error.tsx'],
    ['src/app/[locale]/error.tsx'],
  ],
};
const PLANT = process.env.KF_ASK_FAILURE_PLANT || '';
if (PLANT && !PLANTS[PLANT]) throw new Error(`unknown KF_ASK_FAILURE_PLANT=${PLANT}`);
const ONLY = (process.env.KF_ASK_FAILURE_ONLY || '').split(',').filter(Boolean);
const SHOTS = process.env.KF_ASK_FAILURE_SHOTS || '';
const PORT = Number(process.env.KF_ASK_FAILURE_PORT || 3970);
const APP = `http://127.0.0.1:${PORT}`;
const NEXT_PORT = PORT + 1;

const t0 = Date.now();
const since = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1; else failures.push(name);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${String(detail).slice(0, 600)}` : ''}`);
}

// The sentences, from the dictionaries: this file holds no copy of them.
installTsxHooks(ROOT, {});
const { useTranslation: dict } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/i18n/index.ts')).href);
const LINE = { en: dict('en').dashboard.quiz.errors.temporary, ar: dict('ar').dashboard.quiz.errors.temporary };
const SESSION = dict('en').dashboard.quiz.errors.session;
const CAM = dict('en').dashboard.upload.camera;

// --- the two rules, as they are ---------------------------------------------------------------
{
  const { refusalSentence, markRefusal, withUnanswered, ANSWERING_MS } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/ask-failure.ts')).href);
  const h = (o) => new Headers(o);
  check('rule: our sentence is drawn; JSON, the host\'s page, HTML and an empty body are not',
    refusalSentence(h({ 'content-type': 'text/plain;charset=UTF-8', 'x-kf-said': '1' }), ' Limit. ') === 'Limit.' &&
    [[{ 'content-type': 'application/json' }, '{"error":"x"}'], [{ 'content-type': 'text/plain', 'x-vercel-error': 'FUNCTION_INVOCATION_TIMEOUT' }, 'An error occurred'], [{ 'content-type': 'text/plain' }, 'upstream request timeout'], [{ 'content-type': 'text/html' }, '<p>'], [{}, 'x'], [{ 'content-type': 'text/plain', 'x-kf-said': '1' }, '  ']]
      .every(([a, b]) => refusalSentence(h(a), b) === null));
  const marked = (status, type) => markRefusal(new Response('x', { status, headers: { 'content-type': type } })).headers.get('x-kf-said');
  check('rule: the route marks its text/plain refusals, and neither its faults nor its answers',
    marked(429, 'text/plain') === '1' && marked(403, 'text/plain') === '1' && marked(500, 'application/json') === null && marked(200, 'text/plain') === null);
  const now = Date.UTC(2026, 11, 22);
  const at = (ms) => new Date(now - ms).toISOString();
  const q = (c, ms) => ({ role: 'user', content: c, created_at: at(ms) });
  const a = (c, ms) => ({ role: 'assistant', content: c, created_at: at(ms) });
  const shape = (m) => withUnanswered(m, 'L', now).map((x) => `${x.role[0]}:${x.content}`).join(' ');
  check('rule: a stored question with no answer reads the line, wherever it stands; one asked just now does not',
    shape([q('1', 9e6), a('A', 9e6), q('2', 8e6), q('3', 7e6)]) === 'u:1 a:A u:2 a:L u:3 a:L' &&
    shape([q('1', 9e6), a(' ', 9e6)]) === 'u:1 a:L' && shape([q('1', ANSWERING_MS - 1000)]) === 'u:1' &&
    shape([q('1', 5000), q('2', 1000)]) === 'u:1 a:L u:2' && shape([{ role: 'user', content: '1' }]) === 'u:1 a:L' && shape([]) === '');
  const nf = read('src/app/[locale]/not-found.tsx');
  const se = read('src/components/ui/ScreenError.tsx');
  const words = /const HOME = \{ ar: '([^']+)', en: '([^']+)' \}/.exec(se);
  check('the crash screen\'s way home says what not-found.tsx says', !!words && nf.includes(words[1]) && nf.includes(words[2]));
}

// --- the build --------------------------------------------------------------------------------
const NEXT = resolvePath(ROOT, 'node_modules/next/dist/bin/next');
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/SUPABASE|ANTHROPIC|INGESTION|VOYAGE|PADDLE|APPLE|VERCEL|TOKEN|SECRET|KEY|PASSWORD/i.test(k)));
const PUBLIC = { ...clean, NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_SUPABASE_URL: APP, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'ask-failure-anon-placeholder', NEXT_PUBLIC_SITE_URL: APP };
const SERVER = { ...PUBLIC, SUPABASE_SERVICE_ROLE_KEY: 'stub-service', ANTHROPIC_API_KEY: 'stub', ANTHROPIC_BASE_URL: `${APP}/ai` };
let restore = () => {};
let app = null;
process.on('exit', () => { restore(); app?.kill(); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
function build() {
  if (PLANT) {
    const was = [...new Set(PLANTS[PLANT].map(([f]) => f))].map((f) => [resolvePath(ROOT, f), readFileSync(resolvePath(ROOT, f), 'utf8')]);
    restore = () => { for (const [p, text] of was) writeFileSync(p, text); restore = () => {}; };
    for (const [file, from, to] of PLANTS[PLANT]) {
      const path = resolvePath(ROOT, file);
      if (from === undefined) { rmSync(path); continue; }
      const raw = readFileSync(path, 'utf8');
      const text = raw.replaceAll('\r\n', '\n');
      if (text.split(from).length !== 2) throw new Error(`the ${PLANT} plant does not fit ${file}: ${from.slice(0, 60)}`);
      writeFileSync(path, text.replace(from, () => to).replaceAll('\n', raw.includes('\r\n') ? '\r\n' : '\n'));
    }
    console.log(`PLANT ${PLANT}: ${was.length} files changed for this build`);
  } else if (process.env.KF_ASK_FAILURE_BUILT === '1') return Promise.resolve();
  return new Promise((ok, no) => {
    let log = '';
    const p = spawn(process.execPath, [NEXT, 'build'], { cwd: ROOT, env: PUBLIC, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { log += d; });
    p.on('exit', (code) => { restore(); if (code === 0) { console.log(`built (${since()})`); ok(); } else no(new Error(`next build exited ${code}\n${log.slice(-3000)}`)); });
  });
}

// --- the one server ------------------------------------------------------------------------------
const worlds = new Map(); // by student id
const strays = [];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (id) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.stub`;
const worldOfToken = (h) => { try { return worlds.get(JSON.parse(Buffer.from(h.split('.')[1], 'base64url')).sub); } catch { return undefined; } };
const worldOfCookie = (h) => worlds.get(/kf_proof=([0-9a-f-]{36})/.exec(h ?? '')?.[1]);

function rest(w, req, url, body) {
  const table = url.pathname.slice('/rest/v1/'.length);
  if (table.startsWith('rpc/')) return [200, table === 'rpc/increment_usage' ? (w.used += 1) : table === 'rpc/match_chunks' ? [] : table === 'rpc/record_study_event' ? (w.study_events ??= []).push({ kind: JSON.parse(body).p_kind, occurred_at: new Date().toISOString() }) : null, {}];
  if (w.crash === table) return [200, { planted: 'not a list' }, {}];
  let list = w[table] ?? [];
  for (const [col, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(col)) continue;
    const [, op, value] = /^(\w+)\.(.*)$/.exec(v) ?? [];
    if (op === 'eq') list = list.filter((r) => String(r[col]) === value);
    else if (op === 'in') list = list.filter((r) => value.slice(1, -1).replaceAll('"', '').split(',').includes(String(r[col])));
    else if (op === 'gte') list = list.filter((r) => String(r[col]) >= value);
    else if (op === 'lt') list = list.filter((r) => String(r[col]) < value);
    else if (op === 'lte') list = list.filter((r) => String(r[col]) <= value);
    else if (op === 'neq') list = list.filter((r) => String(r[col]) !== value);
  }
  if (req.method === 'POST') {
    const row = { id: randomUUID(), created_at: new Date().toISOString(), ...[JSON.parse(body)].flat()[0] };
    (w[table] ??= []).push(row);
    list = [row];
  }
  if (req.method === 'GET' && /^created_at\.desc/.test(url.searchParams.get('order') ?? '')) list = [...list].reverse();
  if (table === 'conversations') list = list.map((c) => ({ ...c, knowledge_bases: { name: 'Biology' } }));
  if ((req.headers.accept ?? '').includes('vnd.pgrst.object')) return list.length === 1 ? [200, list[0], {}] : [406, { code: 'PGRST116', message: 'no single row' }, {}];
  return [req.method === 'POST' ? 201 : 200, list, { 'content-range': `*/${list.length}` }];
}
const ANSWER = ['The cell is the ', 'unit of life.'];
/** The model's stream, as the SDK reads it. The student is named in the question: "[<id>] ...". */
async function model(res, body) {
  const last = JSON.stringify(body.messages.at(-1).content);
  const w = worlds.get(/\[([0-9a-f-]{36})\]/.exec(last)?.[1]);
  if (!w) { res.writeHead(500); return res.end(); }
  w.asked.push(body.messages);
  const no = (type, message) => { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ type: 'error', error: { type, message } })); };
  // The API's own rule: no message may be empty.
  if (body.messages.some((m) => !String(m.content).trim())) return no('invalid_request_error', 'messages must have non-empty content');
  if (w.ai === 'refuses') return no('invalid_request_error', 'planted');
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1 } } });
  ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  if (w.ai !== 'silent') {
    ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: ANSWER[0] } });
    if (w.ai === 'slow') await w.gate;
    await sleep(50);
    if (w.ai === 'dies') { ev('error', { error: { type: 'overloaded_error', message: 'Overloaded' } }); return res.end(); }
    ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: ANSWER[1] } });
    if (w.ai === 'slow') { await sleep(50); ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: ' Yes.' } }); }
  }
  ev('content_block_stop', { index: 0 });
  ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 9 } });
  ev('message_stop', {});
  res.end();
}
const server = createServer(async (req, res) => {
  const json = (status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body)); };
  try {
    const url = new URL(req.url, APP);
    const parts = [];
    for await (const d of req) parts.push(d);
    const body = Buffer.concat(parts);
    if (url.pathname === '/ai/v1/messages') return await model(res, JSON.parse(body));
    if (url.pathname === '/auth/v1/user') {
      const w = worldOfToken(req.headers.authorization ?? '');
      return w ? json(200, w.user) : json(401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' });
    }
    if (url.pathname === '/rest/v1/rpc/ai_spend_since') return json(200, 0);
    // The Free daily ceiling, open (verify-free-ceiling.mjs proves it).
    if (url.pathname === '/rest/v1/rpc/free_ai_reserve_for_account') return json(200, { ok: true, id: randomUUID() });
    if (url.pathname === '/rest/v1/rpc/free_ai_settle_for_account') return json(200, true);
    // The server's own role, on the day's count alone (question-count-server.ts).
    if (url.pathname === '/rest/v1/usage_counters' && req.headers.authorization === 'Bearer stub-service') {
      const eq = (k) => url.searchParams.get(k)?.replace(/^eq\./, '');
      const w = worlds.get(eq('user_id'));
      if (!w || eq('day') !== new Date().toISOString().slice(0, 10)) throw new Error(`no such count: ${url.search}`);
      if (req.method === 'PATCH') {
        if (eq('query_count') !== String(w.used)) return json(200, []);
        w.used = JSON.parse(body).query_count;
      }
      return json(200, [{ query_count: w.used }]);
    }
    if (url.pathname === '/auth/v1/logout') { res.writeHead(204); return res.end(); }
    if (url.pathname.startsWith('/rest/v1/')) {
      const w = worldOfToken(req.headers.authorization ?? '');
      return w ? json(...rest(w, req, url, body)) : json(req.method === 'POST' ? 201 : 200, []);
    }
    if (url.pathname.startsWith('/storage/v1/')) { const w = worldOfToken(req.headers.authorization ?? ''); if (w && req.method === 'POST') w.uploads += 1; return json(200, { Key: 'k', Id: randomUUID() }); }
    const w = worldOfCookie(req.headers.cookie);
    if (w && url.pathname === '/__native') return json(200, JSON.parse(body).method === 'products' ? { products: [{ id: JSON.parse(body).options.ids[0], displayPrice: '$9.99' }] } : { transactions: [] });
    if (w && req.method === 'POST' && /^\/api\/(iap|consent)\/event$/.test(url.pathname)) { res.writeHead(204); return res.end(); }
    if (w && /^\/api\/(practice|quiz)\//.test(url.pathname)) w.sent.push(url.pathname);
    if (w && url.pathname === '/api/quiz/generate') {
      await sleep(150);
      const [status, answer] = w.quiz(JSON.parse(body).document_id);
      return json(status, answer);
    }
    if (w && url.pathname === '/api/page-read') return json(w.camera[0], { success: false, error: w.camera[2], code: w.camera[1] });
    if (w?.host && url.pathname === '/api/agent') { res.writeHead(w.host[0], w.host[1]); return res.end(w.host[2]); }
    const up = httpRequest({ host: '127.0.0.1', port: NEXT_PORT, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    // A student who left: the app hears of it, as it does from a browser.
    res.on('close', () => { if (!res.writableFinished) up.destroy(); });
    up.on('error', () => res.destroy());
    up.end(body);
  } catch (e) {
    strays.push(`${req.method} ${req.url}: ${e.message}`);
    if (!res.headersSent) json(502, { message: e.message }); else res.end();
  }
});

// --- a student ----------------------------------------------------------------------------------
const IOS_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/2';
let browser;
let photo;
async function student(shape = {}) {
  const id = randomUUID();
  const kb = randomUUID();
  const old = new Date(Date.now() - 864e5).toISOString();
  const conv = randomUUID();
  const w = {
    id, kb, conv, used: 3, ai: 'answers', asked: [], sent: [], uploads: 0, crash: null, host: null, camera: null,
    knowledge_bases: [{ id: kb, user_id: id, name: 'Biology', description: '', language: 'both', icon: null, created_at: old }],
    documents: [{ id: randomUUID(), kb_id: kb, filename: 'Cells.pdf', file_type: 'pdf', status: 'ready', embedding_status: 'ready', chunk_count: 3, summary: null, is_sample: false, created_at: old }],
    user: { id, aud: 'authenticated', role: 'authenticated', email: `s-${id.slice(0, 8)}@verify.invalid`, email_confirmed_at: old, created_at: old, app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { ai_consent: { version: 2, at: old } }, identities: [] },
    ...shape,
  };
  if (shape.stored) {
    w.conversations = [{ id: conv, kb_id: kb, user_id: id, created_at: old }];
    w.messages = shape.stored.map(([role, content, ago = 864e5]) => ({ id: randomUUID(), conversation_id: conv, role, content, created_at: new Date(Date.now() - ago).toISOString() }));
  }
  worlds.set(id, w);
  const session = { access_token: token(id), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'none', user: w.user };
  const ctx = await browser.newContext({ userAgent: IOS_APP, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Africa/Casablanca' });
  const cookie = (name, value) => ({ name, value, domain: '127.0.0.1', path: '/', sameSite: 'Lax' });
  await ctx.addCookies([cookie('sb-127-auth-token', `base64-${b64(session)}`), cookie('kf_proof', id), cookie('kf_tz', 'Africa/Casablanca')]);
  await ctx.route((u) => u.hostname !== '127.0.0.1' && /^https?:$/.test(u.protocol), (r) => r.abort());
  await ctx.addInitScript(() => {
    window.Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: (n) => n === 'KnowFlowStore',
      nativePromise: (plugin, method, options) => fetch('/__native', { method: 'POST', body: JSON.stringify({ method, options }) }).then((r) => r.json()),
    };
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12_000);
  return { w, ctx, page };
}
const go = (s, path, locale = 'en') => s.page.goto(`${APP}/${locale}/dashboard${path}`, { waitUntil: 'networkidle' });
const bubbles = (s) => s.page.$$eval('[data-kf-bubble]', (els) => els.map((e) => [e.getAttribute('data-kf-bubble'), e.textContent.replaceAll('▋', '').trim()]));
/** Ask through the real composer, and wait for it to be free again. */
async function ask(s, text = 'What is a cell?', settled = true) {
  await s.page.fill('[data-kf-composer] textarea', `[${s.w.id}] ${text}`);
  await s.page.click('[data-kf-composer] .kf-composer > button:last-of-type');
  if (settled) await s.page.waitForFunction(() => { const b = document.querySelectorAll('[data-kf-bubble="answer"]'); return b.length && !document.querySelector('[data-kf-thread]').textContent.includes('▋'); });
  if (settled) await sleep(400);
}
async function reopen(s) {
  await s.page.click('[data-kf-history-open]');
  await s.page.click('[data-kf-history="drawer"] [data-kf-conversation]');
  await s.page.waitForSelector('[data-kf-bubble="question"]');
  await sleep(200);
}
const shot = async (s, name) => { if (SHOTS) await s.page.screenshot({ path: join(SHOTS, `${name}.png`) }); };
const storedAnswers = (s) => (s.w.messages ?? []).filter((m) => m.role === 'assistant').map((m) => m.content);
const until = async (fn, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (fn()) return true; return false; };

const SCENARIOS = {
  answered: ['an ordinary question: the answer and nothing else, stored and counted', async (s) => {
    await go(s, '/agent'); await ask(s);
    const b = await bubbles(s);
    return [b.length === 2 && b[1][1] === ANSWER.join('') && storedAnswers(s).join() === ANSWER.join('') && s.w.used === 4, { b, stored: storedAnswers(s), used: s.w.used }];
  }],
  'past-100': ['a free student with 150 conversations this month is answered', async (s) => {
    s.w.conversations = Array.from({ length: 150 }, () => ({ id: randomUUID(), kb_id: s.w.kb, user_id: s.w.id, created_at: new Date().toISOString() }));
    await go(s, '/agent'); await ask(s);
    const b = await bubbles(s);
    return [b.at(-1)[1] === ANSWER.join('') && s.w.used === 4, { b, used: s.w.used }];
  }],
  'route-fault': ['the route fails: a sentence, not {"error":"Internal Server Error"}; the question is not counted', async (s) => {
    await go(s, '/agent'); await ask(s); await shot(s, 'route-fault');
    const b = await bubbles(s);
    return [b.at(-1)[1] === LINE.en && s.w.used === 3, { b, used: s.w.used }];
  }, { ai: 'refuses' }],
  'route-fault-ar': ['  the same in Arabic', async (s) => {
    await go(s, '/agent', 'ar'); await ask(s, 'ما الخلية؟'); await shot(s, 'route-fault-ar');
    const b = await bubbles(s);
    return [b.at(-1)[1] === LINE.ar, b];
  }, { ai: 'refuses' }],
  'host-fault': ['the host times out: a sentence, not its error page', async (s) => {
    await go(s, '/agent'); await ask(s);
    const b = await bubbles(s);
    return [b.at(-1)[1] === LINE.en, b];
  }, { host: [504, { 'content-type': 'text/plain; charset=utf-8', 'x-vercel-error': 'FUNCTION_INVOCATION_TIMEOUT' }, 'An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT\n\ndub1::x'] }],
  'host-fault-plain': ['  the same from a host that marks nothing (Google)', async (s) => {
    await go(s, '/agent'); await ask(s);
    const b = await bubbles(s);
    return [b.at(-1)[1] === LINE.en, b];
  }, { host: [504, { 'content-type': 'text/plain' }, 'upstream request timeout'] }],
  signedout: ['the session is over: told to sign in again', async (s) => {
    await go(s, '/agent'); await ask(s);
    const b = await bubbles(s);
    return [b.at(-1)[1] === SESSION, b];
  }, { host: [401, { 'content-type': 'application/json' }, '{"error":"Unauthorized"}'] }],
  limit: ['the day\'s limit still reads the route\'s own sentence, with the way to Pro; the count stays 10', async (s) => {
    await go(s, '/agent'); await ask(s);
    const b = await bubbles(s);
    return [/10 questions/.test(b.at(-1)[1]) && (await s.page.$$('[data-kf-iap="offer"] a[href$="/dashboard/pro"]')).length === 1 && s.w.used === 10, { b, used: s.w.used }];
  }, { used: 10 }],
  dies: ['the answer dies part way: what arrived, then the line; nothing stored, not counted', async (s) => {
    await go(s, '/agent'); await ask(s); await shot(s, 'dies');
    const b = await bubbles(s);
    return [b.at(-1)[1].startsWith(ANSWER[0].trim()) && b.at(-1)[1].endsWith(LINE.en) && storedAnswers(s).length === 0 && s.w.used === 3, { b, stored: storedAnswers(s), used: s.w.used }];
  }, { ai: 'dies' }],
  silent: ['the answer has no text: the line, not an empty card; nothing stored, not counted', async (s) => {
    await go(s, '/agent'); await ask(s);
    const b = await bubbles(s);
    return [b.at(-1)[1] === LINE.en && storedAnswers(s).length === 0 && s.w.used === 3, { b, stored: storedAnswers(s), used: s.w.used }];
  }, { ai: 'silent' }],
  reopened: ['a reopened conversation: the unanswered question and the empty answer both read the line', async (s) => {
    await go(s, '/agent'); await reopen(s); await shot(s, 'reopened');
    const b = await bubbles(s);
    return [b.map((x) => x[1]).join('|') === ['Q1', 'A1', 'Q2', LINE.en, 'Q3', LINE.en].join('|'), b];
  }, { stored: [['user', 'Q1'], ['assistant', 'A1'], ['user', 'Q2'], ['user', 'Q3'], ['assistant', '']] }],
  'just-asked': ['a question asked half a minute ago is left alone: its answer may be coming', async (s) => {
    await go(s, '/agent'); await reopen(s);
    const b = await bubbles(s);
    return [b.map((x) => x[1]).join('|') === 'Q1', b];
  }, { stored: [['user', 'Q1', 30_000]] }],
  'after-empty': ['a conversation holding an empty answer can still be asked', async (s) => {
    await go(s, '/agent'); await reopen(s); await ask(s);
    const b = await bubbles(s);
    return [b.at(-1)[1] === ANSWER.join('') && s.w.asked.length === 1, { b, asked: s.w.asked }];
  }, { stored: [['user', 'Q1'], ['assistant', '']] }],
  left: ['the student leaves while the answer is written: it is stored, whole', async (s) => {
    let open;
    s.w.gate = new Promise((r) => { open = r; });
    await go(s, '/agent'); await ask(s, 'What is a cell?', false);
    await s.page.waitForFunction((t) => document.querySelector('[data-kf-bubble="answer"]')?.textContent.includes(t), ANSWER[0].trim());
    await s.page.goto('about:blank'); await sleep(300); open();
    const ok = await until(() => storedAnswers(s).length === 1);
    return [ok && storedAnswers(s)[0] === `${ANSWER.join('')} Yes.`, storedAnswers(s)];
  }, { ai: 'slow' }],
  crash: ['a screen crashes: a sentence and "Try again" inside the app, which brings the screen back', async (s) => {
    s.w.crash = 'knowledge_bases';
    await go(s, '/knowledge'); await shot(s, 'crash');
    const seen = await s.page.evaluate(() => ({ text: document.querySelector('[data-kf-screen-error]')?.textContent, tabs: !!document.querySelector('nav.kf-tabbar'), page: document.body.innerText.slice(0, 200) }));
    s.w.crash = null;
    if (seen.text) { await s.page.click('[data-kf-screen-error-again]'); await s.page.waitForSelector(`a[href$="/knowledge/${s.w.kb}"]`); }
    return [seen.text === LINE.en + CAM.retry && seen.tabs, seen];
  }],
  'crash-out': ['the whole dashboard crashes: the same, with a way home, in Arabic', async (s) => {
    await go(s, '', 'ar'); await shot(s, 'crash-out');
    const seen = await s.page.evaluate(() => ({ text: document.querySelector('[data-kf-screen-error]')?.textContent, home: document.querySelector('[data-kf-screen-error] a')?.getAttribute('href'), page: document.body.innerText.slice(0, 200) }));
    return [!!seen.text?.startsWith(LINE.ar) && seen.home === '/ar', seen];
  }, { crash: 'subscriptions' }],
};
/** The camera screen from the empty home: one page photographed, sent, refused. */
async function refused(s, name) {
  await go(s, '');
  const chooser = s.page.waitForEvent('filechooser');
  chooser.catch(() => {});
  await s.page.click('[data-kf-scan-first]');
  await (await chooser).setFiles([{ name: 'p.jpg', mimeType: 'image/jpeg', buffer: photo }]);
  await s.page.waitForSelector('[data-kf-camera-pages="1"]');
  await s.page.waitForFunction(() => !document.querySelector('[data-kf-camera="read"]')?.disabled);
  await s.page.click('[data-kf-camera="read"]');
  await s.page.waitForSelector('[data-kf-camera-message]');
  await sleep(200);
  await shot(s, name);
  return s.page.evaluate(() => ({ read: document.querySelector('[data-kf-camera="read"]')?.textContent ?? null, offers: document.querySelectorAll('[data-kf-camera-sheet] a[href$="/dashboard/pro"]').length }));
}
const EMPTY = { knowledge_bases: [], documents: [] };
for (const [key, status, code, what] of [
  ['cam-day', 429, 'daily-limit', 'the day\'s uploads are used up'], ['cam-ai', 429, 'ai-allowance-used', 'the AI allowance is used up'],
  ['cam-files', 403, 'subject-files-limit', 'the subject is full of files'], ['cam-subjects', 403, 'subject_limit', 'the account is full of subjects'],
]) SCENARIOS[key] = [`camera, ${what}: no "Try again", the way to Pro alone; the button is back after a close`, async (s) => {
  const seen = await refused(s, key);
  await s.page.click('[data-kf-camera="close"]');
  await s.page.waitForSelector('[data-kf-camera-sheet]', { state: 'detached' });
  await s.page.click('[data-kf-scan-first]');
  await s.page.waitForSelector('[data-kf-camera-sheet]');
  const back = await s.page.$$eval('[data-kf-camera="read"]', (b) => b.map((x) => x.disabled));
  return [seen.read === null && seen.offers === 1 && back.join() === 'false', { seen, back }];
}, { ...EMPTY, camera: [status, code, 'Planted refusal.'] }];
SCENARIOS['cam-fault'] = ['camera, a fault that can pass: "Try again" stays', async (s) => {
  const seen = await refused(s, 'cam-fault');
  return [seen.read === CAM.retry && seen.offers === 0, seen];
}, { ...EMPTY, camera: [500, 'internal', 'Planted fault.'] }];

// --- the practice test: the real page and its two real routes, over this student's own rows ----------
const P = { en: dict('en').dashboard.practice, ar: dict('ar').dashboard.practice };
const Z = dict('en').dashboard.quiz;
/** A file with `n` saved questions (null: no quiz yet), the right answer always the second option. */
function file(w, name, n) {
  const doc = { id: randomUUID(), kb_id: w.kb, filename: name, file_type: 'pdf', status: 'ready', embedding_status: 'ready', chunk_count: 9, markdown_content: 'x'.repeat(900), summary: null, is_sample: false, created_at: new Date(Date.now() - 1e6).toISOString() };
  w.documents.push(doc);
  if (n !== null) saveQuiz(w, doc, n);
  return doc;
}
function saveQuiz(w, doc, n) {
  const quiz = { id: randomUUID(), document_id: doc.id, lang: 'en', documents: { filename: doc.filename }, quiz_items: [] };
  for (let i = 0; i < n; i += 1) {
    const item = { id: randomUUID(), quiz_id: quiz.id, question: `${doc.filename} question ${i + 1}`, options: ['one', 'two', 'three'], correct_index: 1, position: i };
    quiz.quiz_items.push(item);
    (w.quiz_items ??= []).push({ ...item, quizzes: { lang: 'en', document_id: doc.id, documents: { filename: doc.filename } } });
  }
  (w.quizzes ??= []).push(quiz);
  return [200, { quiz: { id: quiz.id }, items: quiz.quiz_items.map(({ correct_index, ...item }) => item) }];
}
function deleteFile(w, doc) {
  w.documents = w.documents.filter((d) => d !== doc);
  w.quizzes = w.quizzes.filter((q) => q.document_id !== doc.id);
  w.quiz_items = w.quiz_items.filter((q) => q.quizzes.document_id !== doc.id);
}
const FULL = [429, { error: 'Pro has higher limits.', code: 'daily-limit' }];
const root = (state) => `[data-kf-practice="${state}"]`;
const act = (what) => `[data-kf-practice-act="${what}"]`;
/** Two presses in one task, before React can draw anything. */
const twice = (s, sel) => s.page.$eval(sel, (b) => { b.click(); b.click(); });
const openPractice = async (s, locale = 'en') => { await go(s, `/practice/${s.w.kb}`, locale); await s.page.waitForSelector(root('choose')); };
const pick = async (s, options) => { for (const [i, o] of options.entries()) if (o !== null) await s.page.locator('[data-kf-practice] ol > li').nth(i).locator('label').nth(o).click(); };
const line = (s, what) => s.page.$$eval(`[data-kf-practice-${what}]`, (e) => e.map((x) => x.textContent).join('|'));
const sentTo = (s, path) => s.w.sent.filter((p) => p === path).length;
const kept = (s) => s.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('kf-practice:')).map((k) => localStorage.getItem(k)));
const PICKED = '[data-kf-practice] [data-kf-choice="picked"]';
const practice = (files, fn) => async (s) => {
  s.w.documents = []; s.w.docs = files.map(([name, n]) => file(s.w, name, n));
  s.w.quiz = () => FULL;
  return fn(s);
};
SCENARIOS['practice-whole'] = ['practice, one file with a quiz: from the subject\'s card to the result; double presses send once; counted as study once', practice([['Cells', 5]], async (s) => {
  await go(s, `/knowledge/${s.w.kb}`);
  await s.page.click('[data-kf-practice-entry] a');
  await s.page.waitForSelector(root('choose'));
  const lengths = await s.page.$$('[data-kf-practice-lengths]');
  await twice(s, act('start'));
  await s.page.waitForSelector(root('taking')); await shot(s, 'practice-taking');
  await pick(s, [1, 0, 1, null, 1]);
  const held = await kept(s);
  await twice(s, act('submit'));
  await s.page.waitForSelector(root('result')); await shot(s, 'practice-result');
  const seen = { score: await s.page.textContent('[data-kf-quiz-score]'), back: await line(s, 'comeback'), byFile: await line(s, 'byfile'), another: (await s.page.$$(act('another'))).length, asked: sentTo(s, '/api/practice/questions'), sent: sentTo(s, '/api/practice/submit'), made: sentTo(s, '/api/quiz/generate'), days: s.w.study_events?.length, mistakes: s.w.quiz_mistakes?.length, held: held.length, after: (await kept(s)).length, lengths: lengths.length };
  return [seen.score === `${Z.score}: 3 / 5` && seen.back === P.en.comeBack && seen.byFile === '' && seen.another === 0 && seen.asked === 1 && seen.sent === 1 && seen.made === 0 && seen.days === 1 && seen.mistakes === 1 && seen.held === 1 && !/question|two/.test(held[0].replace(/"(files|count|used|ids|picks|started)"/g, '')) && seen.after === 0 && seen.lengths === 0, seen];
})];
SCENARIOS['practice-another'] = ['practice, two files: a length of five leaves five for another test, with no question twice', practice([['Cells', 5], ['Atoms', 5]], async (s) => {
  await openPractice(s);
  await s.page.click('[data-kf-practice-lengths] label:first-of-type');
  const names = async () => { await s.page.waitForSelector(root('taking')); return s.page.$$eval('[data-kf-practice] ol > li > p', (e) => e.map((x) => x.textContent.replace(/^\d+\. /, ''))); };
  await s.page.click(act('start'));
  const one = await names();
  await pick(s, [1]); await s.page.click(act('submit')); await s.page.waitForSelector(root('result'));
  const files = (await s.page.$$('[data-kf-practice-byfile] li')).length;
  await s.page.click(act('another'));
  const two = await names();
  await pick(s, [1]); await s.page.click(act('submit')); await s.page.waitForSelector(root('result'));
  const left = (await s.page.$$(act('another'))).length;
  return [one.length === 5 && two.length === 5 && new Set([...one, ...two]).size === 10 && files === 2 && left === 0, { one, two, files, left }];
})];
SCENARIOS['practice-first'] = ['practice, a file with no quiz: the cost is said first; two presses on Start make one quiz; the test opens', practice([['Cells', null]], async (s) => {
  s.w.quiz = () => saveQuiz(s.w, s.w.docs[0], 5);
  await openPractice(s);
  const uses = await line(s, 'uses');
  await twice(s, act('start'));
  await s.page.waitForSelector(root('taking')); await sleep(400);
  const seen = { uses, made: sentTo(s, '/api/quiz/generate'), questions: (await s.page.$$('[data-kf-practice] ol > li')).length };
  return [uses === P.en.uses.replace('{n}', '1') && seen.made === 1 && seen.questions === 5, seen];
})];
SCENARIOS['practice-partial'] = ['practice, the day ends after the first of two quizzes: the one made is kept and tested, and the limit is said without a plan', practice([['Cells', null], ['Atoms', null]], async (s) => {
  s.w.quiz = (id) => (id === s.w.docs[1].id ? saveQuiz(s.w, s.w.docs[1], 4) : FULL);
  await openPractice(s);
  for (const l of await s.page.$$('[data-kf-practice-pick="off"]')) await l.click();
  const uses = await line(s, 'uses');
  await s.page.click(act('start'));
  await s.page.waitForSelector(root('taking')); await shot(s, 'practice-partial');
  const seen = { uses, line: await line(s, 'error'), made: sentTo(s, '/api/quiz/generate'), questions: (await s.page.$$('[data-kf-practice] ol > li')).length };
  return [uses === P.en.uses.replace('{n}', '2') && seen.line === Z.errors.limit && seen.made === 2 && seen.questions === 4, seen];
})];
SCENARIOS['practice-full'] = ['practice, the day is full and nothing is saved: today\'s line, no plan and no offer', practice([['Cells', null]], async (s) => {
  await openPractice(s);
  await s.page.click(act('start'));
  await s.page.waitForSelector('[data-kf-practice-error]');
  const near = await s.page.$eval('[data-kf-practice-error]', (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && e.getAttribute('role') === 'alert' && !!(e.compareDocumentPosition(document.querySelector('[data-kf-practice-act="start"]')) & 4); });
  const seen = { near, line: await line(s, 'error'), text: await s.page.textContent('[data-kf-practice]'), offers: (await s.page.$$('[data-kf-practice] a')).length, start: await s.page.isEnabled(act('start')) };
  return [near && seen.line === Z.errors.limit && !/\bPro\b|free/i.test(seen.text) && seen.offers === 0 && seen.start, seen];
})];
SCENARIOS['practice-declined'] = ['practice, "Not now" on the permission sheet: nothing is made, and the saved questions still work', practice([['Cells', 5], ['Atoms', null]], async (s) => {
  s.w.user.user_metadata = {};
  await openPractice(s);
  await s.page.click('[data-kf-practice-pick="off"]');
  await s.page.click(act('start'));
  await s.page.getByRole('button', { name: dict('en').dashboard.aiConsent.notNow }).click();
  await s.page.waitForSelector(root('taking'));
  const seen = { line: await line(s, 'error'), made: sentTo(s, '/api/quiz/generate'), questions: (await s.page.$$('[data-kf-practice] ol > li')).length };
  return [seen.line === dict('en').dashboard.aiConsent.declined && seen.made === 0 && seen.questions === 5, seen];
})];
SCENARIOS['practice-left'] = ['practice, the student goes back while the permission sheet is open, then agrees: no quiz is made', practice([['Cells', null]], async (s) => {
  s.w.user.user_metadata = {};
  await go(s, `/knowledge/${s.w.kb}`);
  await s.page.click('[data-kf-practice-entry] a');
  await s.page.waitForSelector(root('choose'));
  await s.page.click(act('start'));
  const agree = s.page.getByRole('button', { name: dict('en').dashboard.aiConsent.accept, exact: true });
  await agree.waitFor();
  await s.page.goBack();
  await s.page.waitForSelector('[data-kf-practice-entry]');
  await agree.click();
  await agree.waitFor({ state: 'detached' });
  await sleep(500);
  const seen = { made: sentTo(s, '/api/quiz/generate') };
  return [seen.made === 0, seen];
})];
SCENARIOS['practice-spent'] = ['practice, the other file is deleted before "Another test": back to the files with a reason, and the old result is not drawn again', practice([['Cells', 5], ['Atoms', 5]], async (s) => {
  await openPractice(s);
  await s.page.click('[data-kf-practice-lengths] label:first-of-type');
  await s.page.click(act('start')); await s.page.waitForSelector(root('taking'));
  await pick(s, [1]); await s.page.click(act('submit')); await s.page.waitForSelector(root('result'));
  for (const d of s.w.docs) deleteFile(s.w, d);
  await s.page.click(act('another')); await s.page.waitForSelector(root('choose'));
  const seen = { line: await line(s, 'error'), files: (await s.page.$$('[data-kf-practice-pick]')).length, score: (await s.page.$$('[data-kf-quiz-score]')).length };
  return [seen.line === Z.errors.notFound && seen.files === 0 && seen.score === 0, seen];
})];
SCENARIOS['practice-offline'] = ['practice, no connection at the check: the line, the choices stay, and the same button works after', practice([['Cells', 5]], async (s) => {
  await openPractice(s, 'ar');
  await s.page.click(act('start')); await s.page.waitForSelector(root('taking'));
  await pick(s, [1, 1]);
  await s.ctx.setOffline(true);
  await s.page.click(act('submit'));
  await sleep(500);
  const seen = { line: await line(s, 'error'), picked: (await s.page.$$(PICKED)).length };
  await s.ctx.setOffline(false);
  await s.page.click(act('submit')); await s.page.waitForSelector(root('result'));
  seen.score = await s.page.textContent('[data-kf-quiz-score]');
  return [seen.line === dict('ar').dashboard.quiz.errors.connection && seen.picked === 2 && seen.score.endsWith('2 / 5'), seen];
})];
SCENARIOS['practice-reopen'] = ['practice, the app is closed during a test: it opens again where it was, and a retry of a lost answer is one day of study', practice([['Cells', 5]], async (s) => {
  await openPractice(s);
  await s.page.click(act('start')); await s.page.waitForSelector(root('taking'));
  await pick(s, [1, null, 0]);
  const draft = await kept(s);
  await s.page.reload({ waitUntil: 'networkidle' });
  await s.page.waitForSelector(root('taking')); await shot(s, 'practice-reopen');
  const seen = { picked: await s.page.$$eval('[data-kf-practice] ol > li', (l) => l.map((x) => [...x.querySelectorAll('[data-kf-choice]')].findIndex((c) => c.getAttribute('data-kf-choice') === 'picked'))) };
  // The first answer never arrives: the device still holds the test, and sends it again.
  await s.page.click(act('submit')); await s.page.waitForSelector(root('result'));
  await s.page.evaluate(([id, sub, d]) => localStorage.setItem(`kf-practice:${id}:${sub}`, d), [s.w.id, s.w.kb, draft[0]]);
  await s.page.reload({ waitUntil: 'networkidle' });
  await s.page.waitForSelector(root('taking'));
  await s.page.click(act('submit')); await s.page.waitForSelector(root('result'));
  seen.days = s.w.study_events?.length ?? 0;
  return [seen.picked.join() === '1,-1,0,-1,-1' && seen.days === 1, seen];
})];
SCENARIOS['practice-gone'] = ['practice, a file deleted while the test was closed: its questions are gone, and it says so', practice([['Cells', 5], ['Atoms', 5]], async (s) => {
  await openPractice(s);
  await s.page.click(act('start')); await s.page.waitForSelector(root('taking'));
  deleteFile(s.w, s.w.docs[1]);
  await s.page.reload({ waitUntil: 'networkidle' });
  await s.page.waitForSelector(root('taking'));
  const seen = { line: await line(s, 'gone'), questions: (await s.page.$$('[data-kf-practice] ol > li')).length };
  return [seen.line === P.en.gone && seen.questions === 5, seen];
})];
SCENARIOS['practice-deleted'] = ['practice, a file deleted during the test: the rest is graded, and it says so; every file deleted: back to the subject\'s files', practice([['Cells', 5], ['Atoms', 5]], async (s) => {
  await openPractice(s);
  await s.page.click(act('start')); await s.page.waitForSelector(root('taking'));
  await pick(s, [1, 1, 1, 1]);
  deleteFile(s.w, s.w.docs[1]);
  await s.page.click(act('submit')); await s.page.waitForSelector(root('result')); await shot(s, 'practice-deleted');
  const seen = { line: await line(s, 'gone'), score: await s.page.textContent('[data-kf-quiz-score]') };
  await s.page.click(act('retake')); await s.page.waitForSelector(root('taking'));
  deleteFile(s.w, s.w.docs[0]);
  await s.page.click(act('submit')); await s.page.waitForSelector(root('choose'));
  seen.all = [await line(s, 'gone'), (await s.page.$$('[data-kf-practice-pick]')).length];
  return [seen.line === P.en.gone && seen.score.endsWith('2 / 5') && seen.all[0] === P.en.gone && seen.all[1] === 0, seen];
})];
SCENARIOS['practice-other'] = ['practice, a second account on the same device: the first one\'s test is not opened, and is removed', practice([['Cells', 5]], async (s) => {
  await openPractice(s);
  const theirs = { files: [randomUUID()], count: 5, used: [], ids: s.w.quiz_items.map((x) => x.id), picks: {}, started: new Date().toISOString() };
  await s.page.evaluate(([sub, d]) => localStorage.setItem(`kf-practice:00000000-0000-4000-8000-000000000001:${sub}`, d), [s.w.kb, JSON.stringify(theirs)]);
  await s.page.reload({ waitUntil: 'networkidle' });
  const seen = { choosing: (await s.page.$$(root('choose'))).length, held: (await kept(s)).length };
  return [seen.choosing === 1 && seen.held === 0, seen];
})];
SCENARIOS['practice-out'] = ['practice, signing out: the open test leaves the device', practice([['Cells', 5]], async (s) => {
  await openPractice(s);
  await s.page.click(act('start')); await s.page.waitForSelector(root('taking'));
  const before = (await kept(s)).length;
  await go(s, '/settings');
  await s.page.click('[data-kf-signout="row"]');
  await s.page.waitForURL(/\/login/);
  const seen = { before, after: (await kept(s)).length };
  return [before === 1 && seen.after === 0, seen];
})];

async function once(key) {
  const [, fn, shape] = SCENARIOS[key];
  const s = await student(shape);
  try { return await fn(s); } catch (e) { return [false, `DID NOT RUN: ${e.message.split('\n').slice(0, 3).join(' | ')} :: ${JSON.stringify(await bubbles(s).catch(() => null))}`]; } finally { await s.ctx.close(); }
}

// --- the run --------------------------------------------------------------------------------------
await build();
photo = await sharp({ create: { width: 600, height: 800, channels: 3, background: '#fbf8f2' } }).jpeg().toBuffer();
await new Promise((ok) => server.listen(PORT, '127.0.0.1', ok));
let appLog = '';
app = spawn(process.execPath, [NEXT, 'start', '-p', String(NEXT_PORT), '-H', '127.0.0.1'], { cwd: ROOT, env: SERVER, stdio: ['ignore', 'pipe', 'pipe'] });
for (const s of [app.stdout, app.stderr]) s.on('data', (d) => { appLog += d; });
for (let i = 0; ; i += 1) {
  if (await fetch(`${APP}/en/login`, { signal: AbortSignal.timeout(3000) }).then((r) => r.status === 200, () => false)) break;
  if (i > 120) throw new Error(`the app did not start\n${appLog}`);
  await sleep(300);
}
const pw = await import(process.env.PW_DIR ? pathToFileURL(join(process.env.PW_DIR, 'node_modules', 'playwright', 'index.mjs')).href : 'playwright');
browser = await pw.chromium.launch();
console.log(`the app and chromium are up (${since()})`);
const keys = Object.keys(SCENARIOS).filter((k) => !ONLY.length || ONLY.includes(k));
const done = {};
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (next < keys.length) { const k = keys[next++]; done[k] = await once(k); } }));
for (const k of keys) check(`${SCENARIOS[k][0]} (${k})`, done[k][0], typeof done[k][1] === 'string' ? done[k][1] : JSON.stringify(done[k][1]));
check('the stub answered every call', strays.length === 0, strays.join(' ; '));
if (process.env.KF_ASK_FAILURE_LOG) writeFileSync(process.env.KF_ASK_FAILURE_LOG, appLog);

await browser.close();
server.closeAllConnections();
server.close();
console.log(`\n${pass} passed, ${failures.length} failed (${since()})${PLANT ? `  PLANT=${PLANT}` : ''}`);
process.exit(failures.length ? 1 : 0);
