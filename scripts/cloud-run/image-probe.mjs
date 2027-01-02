/**
 * Runs in the container beside the image under proof (verify-image.mjs): the
 * stub of everything the app calls, and the visitor who asks. No way out of
 * the network the two share.
 */
import { spawn } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { createServer, request } from 'node:http';

const SITE = 'https://site.test';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, seen = '') => console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${ok ? '' : `\n        ${JSON.stringify(seen)?.slice(0, 600)}`}`);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const id = randomUUID();
const old = new Date(Date.now() - 864e5).toISOString();
const user = { id, aud: 'authenticated', role: 'authenticated', email: 'image@verify.invalid', email_confirmed_at: old, created_at: old, app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { locale: 'en', ai_consent: { version: 2, at: old } }, identities: [] };
const exp = Math.floor(Date.now() / 1000) + 3600;
const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', aud: 'authenticated', exp })}.stub`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'none', user };

const WORDS = ['The cell ', 'is the ', 'unit ', 'of life.'];
const GAP = 400;
const messages = [];
let views = 0;
createServer(async (req, res) => {
  const parts = [];
  for await (const d of req) parts.push(d);
  const body = Buffer.concat(parts).toString();
  const url = new URL(req.url, 'http://stub');
  const json = (status, o) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const one = (req.headers.accept ?? '').includes('vnd.pgrst.object');
  if (url.pathname === '/ai/v1/messages') {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'stub', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    for (const text of WORDS) { ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } }); await sleep(GAP); }
    ev('content_block_stop', { index: 0 });
    ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 9 } });
    ev('message_stop', {});
    return res.end();
  }
  if (url.pathname === '/auth/v1/verify' || url.pathname === '/auth/v1/token') return json(200, session);
  if (url.pathname === '/auth/v1/user') return json(200, user);
  if (url.pathname === '/rest/v1/rpc/kf_pricing_view') { views += 1; if (views > 1) { console.log('PROBED'); await sleep(3000); } return json(200, null); }
  if (url.pathname === '/rest/v1/rpc/free_ai_reserve_for_account') return json(200, { ok: true, id: randomUUID() });
  if (url.pathname === '/rest/v1/rpc/ai_spend_since') return json(200, 0);
  if (url.pathname === '/rest/v1/rpc/increment_usage') return json(200, 1);
  if (url.pathname.startsWith('/rest/v1/rpc/')) return json(200, null);
  if (url.pathname === '/rest/v1/documents') return json(200, [{ status: 'ready', chunk_count: 3, embedding_status: 'ready' }]);
  if (url.pathname.startsWith('/rest/v1/')) {
    const row = req.method === 'POST' ? { id: randomUUID(), created_at: new Date().toISOString(), ...[JSON.parse(body)].flat()[0] } : null;
    if (row && url.pathname.endsWith('/messages')) messages.push(row);
    if (one) return row ? json(201, row) : json(406, { code: 'PGRST116', message: 'no row' });
    return json(row ? 201 : 200, row ? [row] : []);
  }
  json(404, {});
}).listen(54321, () => console.log('STUB UP'));

/** One request as Google's proxy passes it on. `arrivals`: when each piece of the answer came. */
function ask(method, path, { headers = {}, body, pieces } = {}) {
  return new Promise((ok, no) => {
    const t = Date.now();
    const req = request({ host: 'web', port: 8080, method, path, headers: { host: 'tryknowflow.com', 'x-forwarded-proto': 'https', via: '1.1 google', ...headers } }, (res) => {
      const parts = []; const arrivals = [];
      res.on('data', (d) => { parts.push(d); arrivals.push(Date.now() - t); });
      res.on('end', () => ok({ status: res.statusCode, h: res.headers, body: Buffer.concat(parts), arrivals }));
      res.on('error', no);
    });
    req.on('error', no);
    if (pieces) { for (const p of pieces) req.write(p); req.end(); } else req.end(body);
  });
}
for (let i = 0; ; i += 1) { try { await ask('GET', '/robots.txt'); break; } catch (e) { if (i > 100) throw e; await sleep(200); } }

const smoke = spawn(process.execPath, ['/smoke.mjs', 'http://web:8080', SITE, 'tryknowflow.com'], { stdio: 'inherit' });
await new Promise((r) => smoke.on('exit', r));

// --- a whole sign-in ---------------------------------------------------------------------------
let r = await ask('GET', '/api/auth/callback?token_hash=x&type=signup&locale=en');
const cookies = (r.h['set-cookie'] ?? []).map((c) => c.split(';')[0]).filter((c) => /auth-token/.test(c) && !c.endsWith('='));
check('a confirmation link signs the student in and lands on the site\'s own dashboard', r.status === 307 && r.h.location === `${SITE}/en/dashboard` && cookies.length > 0, [r.status, r.h.location, cookies.length]);
const cookie = cookies.join('; ');
r = await ask('GET', '/en/dashboard', { headers: { cookie } });
check('the dashboard opens with that session, and no cache may keep it', r.status === 200 && /private|no-store/.test(r.h['cache-control'] ?? ''), [r.status, r.h['cache-control'], r.h.location]);
r = await ask('GET', '/en/dashboard', { headers: { cookie: `${cookie}; pad=${'x'.repeat(20_000)}` } });
check('20 KB of cookies are accepted', r.status === 200, r.status);

r = await ask('GET', '/en/login', { headers: { 'accept-encoding': 'gzip' } });
check('a page is sent compressed', r.h['content-encoding'] === 'gzip', r.h);

// --- an answer, word by word, to a browser that asks for compression ---------------------------
r = await ask('POST', '/api/agent', { headers: { cookie, 'content-type': 'application/json', 'accept-encoding': 'gzip' }, body: JSON.stringify({ message: 'What is a cell?', kb_id: randomUUID(), locale: 'en' }) });
const span = (r.arrivals.at(-1) ?? 0) - (r.arrivals[0] ?? 0);
check('an answer arrives as it is written', r.status === 200 && r.arrivals.length >= WORDS.length && span > GAP * 2, [r.status, r.h['content-encoding'], r.arrivals, r.body.toString().slice(0, 200)]);
await sleep(300);
check('and is stored whole', messages.some((m) => m.role === 'assistant' && m.content === WORDS.join('')), messages);
r = await ask('POST', '/api/agent', { headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ message: 'x'.repeat(20_000), kb_id: 'k', locale: 'en' }) });
check('a refusal of ours carries our mark', r.status === 413 && r.h['x-kf-said'] === '1', [r.status, r.h]);

// --- the size limit Vercel had ---------------------------------------------------------------------
const big = Buffer.alloc(6_000_000, 97);
r = await ask('POST', '/api/paddle/webhook', { headers: { 'content-length': big.length }, body: big });
check('a 6 MB request is refused before our code reads it', r.status === 413, r.status);
r = await ask('POST', '/api/paddle/webhook', { headers: { 'transfer-encoding': 'chunked' }, pieces: Array.from({ length: 6 }, () => big.subarray(0, 1_000_000)) }).catch((e) => ({ status: 0, cut: e.code }));
check('  also when it does not say how long it is', r.status === 413, r);
r = await ask('POST', '/api/apple/notifications', { headers: { 'content-type': 'application/json' }, body: Buffer.alloc(4_300_000, 97) });
check('  and 4.3 MB, which Vercel lets through, reaches it', r.status !== 413 || !r.body.toString().startsWith('Request Entity'), [r.status, r.body.toString().slice(0, 80)]);

// --- Paddle's signature is over the bytes as sent ---------------------------------------------------
const event = '{"event_id":"evt_1",  "event_type":"stub.é", "occurred_at":"2027-01-02T00:00:00Z","notification_id":"ntf_1","data":{}}';
const ts = Math.floor(Date.now() / 1000);
const sign = (b) => ({ 'content-type': 'application/json', 'paddle-signature': `ts=${ts};h1=${createHmac('sha256', 'whsec_stub').update(`${ts}:${b}`).digest('hex')}` });
r = await ask('POST', '/api/paddle/webhook', { headers: sign(event), body: event });
const forged = await ask('POST', '/api/paddle/webhook', { headers: sign(event), body: event.replace('  ', ' ') });
check('a signed Paddle event is accepted, and one space less is refused', r.status === 200 && forged.status >= 400, [r.status, forged.status, r.body.toString()]);

// --- work begun after the answer: the second one is still being written when the server is told to stop
const view = () => ask('POST', '/api/plans-view', { headers: { origin: 'https://tryknowflow.com', 'sec-fetch-site': 'same-origin', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0 Safari/537.36' } });
r = await view();
await sleep(500);
check('a page view is answered at once and written after', r.status === 204 && views === 1, [r.status, views]);
const last = ask('POST', '/api/agent', { headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ message: 'What is a cell?', kb_id: randomUUID(), locale: 'en' }) }).catch((e) => ({ status: 0, body: e.code }));
await view();
r = await last;
check('an answer half written when the server is told to stop is finished', r.status === 200 && r.body.toString() === WORDS.join(''), [r.status, r.body.toString()]);
console.log('ENDED');
await sleep(60_000);
