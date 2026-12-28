/**
 * Executable proof of the CAMERA-FIRST PATH, end to end, on the production
 * build: a student with no subject, in the iOS app, from the empty home,
 * through the phone's file input, the camera screen, the permission sheet and
 * the send, to the subject the server made.
 *
 * scripts/verify-page-reader.mjs holds the route's branches with its database
 * replaced by a fake; scripts/verify-camera-first.mjs reads the screen's
 * source; design-c check 53 looks at the preview. None of them has the real
 * screen talk to the real route over a real database. This one does.
 *
 * REAL HERE: `next build` + `next start` (the home, ScanFirst, CameraPages, the
 * photo encoder, the middleware, POST /api/page-read and all it calls: claim,
 * allowance, upload counter, sharp, ingestMaterial, undo) in Chromium with the
 * app's user agent; Supabase's postgres image with every migration of the
 * manifest (the KF001 trigger among them); PostgREST; the Storage API with
 * production's bucket and policies.
 *
 * STUBBED, one small server in this file:
 *   - Anthropic: ANTHROPIC_BASE_URL (the SDK's own variable) names this
 *     server. NO AI CALL: it answers a fixed text, or an empty one. The SDK
 *     itself, its request and the route's reading of the answer are real.
 *   - the ingestion service: writes the chunk and the `ready` row through
 *     PostgREST with the student's token, as services/ingestion does. No
 *     conversion and no embedding (Voyage AI).
 *   - the auth server: GET and PUT /auth/v1/user only, for a session minted
 *     here with a secret made for the run.
 * NOT REACHED: the phone's camera (WebKit's capture input hands over a file;
 * here the file chooser does), WebKit, the Capacitor shell, Railway, Vercel,
 * a phone's network.
 *
 * An audit trigger, in this throwaway database only, keeps every INSERT and
 * DELETE on knowledge_bases, so a subject made and taken away again is seen.
 *
 * PLANTS (KF_CAMERA_PATH_PLANT): the source is changed before the build and put
 * back after it. Each must fail, on the check it names (typecheck.yml):
 *   early      the route makes the subject before the pages are read;
 *   second-id  the card mints a new subject id on every press;
 *   no-undo    the route leaves the subject it made when nothing was saved.
 *
 * SAFETY: refuses to run where an .env file could give the server a real key,
 * and drops every such variable from the server's environment.
 *
 * Requires Docker (or KF_CONTAINER_CLI, "wsl.exe -d Ubuntu -u root -- podman",
 * with KF_CONTAINER_HOST the address its ports are reached at) and Playwright's
 * Chromium (PW_DIR, a folder holding node_modules/playwright).
 * Usage: node --experimental-strip-types scripts/verify-camera-path.mjs
 *   KF_CAMERA_PATH_BUILT=1 uses the .next that is there (no plant);
 *   KF_CAMERA_PATH_ONLY=8 runs one scenario.
 */
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { localName, pullPinned } from './lib/pinned-image.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
for (const f of ['.env', '.env.local', '.env.production', '.env.production.local']) {
  if (existsSync(resolvePath(ROOT, f))) {
    console.error(`${f} is here: the server under test would load it. Run from a checkout without one.`);
    process.exit(2);
  }
}

const PLANTS = {
  early: ['src/app/api/page-read/route.ts',
    "    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' });\n",
    "    if (!subject) await createCameraSubject(supabase, user.id, kbId, safeLocale);\n    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' });\n"],
  'second-id': ['src/components/dashboard/ScanFirst.tsx', 'if (!subjectId) setSubjectId(newBatchId());', 'setSubjectId(newBatchId());'],
  // The home asks for its redraw and nothing sees it to the screen: a bare router.refresh() on Next 15.5.
  parked: ['src/lib/use-redraw.ts', '      wake((n) => n + 1);\n', ''],
  // A read that ends after the student left the home tells no one.
  'left-home': ['src/components/dashboard/ScanFirst.tsx', '    }\n    scanEnded();\n', '      scanEnded();\n    }\n'],
  'no-undo': ['src/app/api/page-read/route.ts', 'if (undoSubject && !trace.forwarded) await undoSubject();', ''],
};
const PLANT = process.env.KF_CAMERA_PATH_PLANT || '';
if (PLANT && !PLANTS[PLANT]) throw new Error(`unknown KF_CAMERA_PATH_PLANT=${PLANT}`);

const HOST = process.env.KF_CONTAINER_HOST || '127.0.0.1';
const PG = 'kf-campath-pg';
const PREST = 'kf-campath-prest';
const STORE = 'kf-campath-storage';
const NET = 'kf-campath-net';
const [GATE_PORT, APP_PORT, PREST_PORT, STORE_PORT] = [3980, 3981, 3982, 3983];
const GATE = `http://127.0.0.1:${GATE_PORT}`;
const APP = `http://127.0.0.1:${APP_PORT}`;
// The digests of verify-subject-limit-db.mjs and verify-storage-lockdown.mjs.
const PG_IMAGE = 'supabase/postgres@sha256:80d7b27c3e8d77cfa7226eee9508671796da214781ff15a35b3670d7ad5ee453';
const PREST_IMAGE = 'postgrest/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df';
const STORE_IMAGE = 'supabase/storage-api@sha256:da55932616c45804ab100023c3284cf504901d89df7dd3296d6b2d5dd7fd4166';

const t0 = Date.now();
const since = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1; else failures.push(name);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${String(detail).slice(0, 700)}` : ''}`);
}

// --- containers -------------------------------------------------------------------------
const CLI = (process.env.KF_CONTAINER_CLI || 'docker').split(' ').filter(Boolean);
const run = (args, opts = {}) => execFileSync(CLI[0], [...CLI.slice(1), ...args], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts });
const quiet = (args) => { try { return run(args); } catch { return ''; } };
// Another CLI has its own store: the image is there under its pinned local name, or this fails.
const image = (ref) => (CLI.join(' ') === 'docker' ? pullPinned(ref) : `localhost/${localName(ref)}`);
const psqlAs = (user, sql) => run(['exec', '-i', PG, 'psql', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql });
const admin = (sql) => psqlAs('supabase_admin', sql).trim();
async function waitFor(label, probe, seconds = 120) {
  const until = Date.now() + seconds * 1000;
  while (Date.now() < until) {
    if (await probe()) return;
    await sleep(500);
  }
  throw new Error(`${label} did not become ready within ${seconds}s`);
}
const answers = (url) => async () => {
  try { return (await fetch(url, { signal: AbortSignal.timeout(3000) })).status === 200; } catch { return false; }
};

let app = null;
let browser = null;
let restore = () => {};
function teardown() {
  restore();
  app?.kill();
  quiet(['rm', '-f', PG, PREST, STORE]);
  quiet(['network', 'rm', NET]);
}
process.on('exit', teardown);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));

// --- the build ----------------------------------------------------------------------------
const NEXT = resolvePath(ROOT, 'node_modules/next/dist/bin/next');
const PLACEHOLDER = 'camera-path-anon-placeholder'; // the browser's key; the gateway turns it into the run's anon JWT
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/SUPABASE|ANTHROPIC|INGESTION|VOYAGE|PADDLE|APPLE|VERCEL|TOKEN|SECRET|KEY|PASSWORD/i.test(k)));
const PUBLIC = { ...clean, NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_SUPABASE_URL: GATE, NEXT_PUBLIC_SUPABASE_ANON_KEY: PLACEHOLDER, NEXT_PUBLIC_SITE_URL: APP };
function build() {
  if (PLANT) {
    const [file, from, to] = PLANTS[PLANT];
    const path = resolvePath(ROOT, file);
    const was = readFileSync(path, 'utf8');
    const eol = was.includes('\r\n') ? '\r\n' : '\n';
    const text = was.replaceAll('\r\n', '\n');
    if (text.split(from).length !== 2) throw new Error(`the ${PLANT} plant does not fit ${file}`);
    restore = () => { writeFileSync(path, was); restore = () => {}; };
    writeFileSync(path, text.replace(from, () => to).replaceAll('\n', eol));
    console.log(`PLANT ${PLANT}: ${file} changed for this build`);
  } else if (process.env.KF_CAMERA_PATH_BUILT === '1') return Promise.resolve();
  return new Promise((ok, no) => {
    let log = '';
    const p = spawn(process.execPath, [NEXT, 'build'], { cwd: ROOT, env: PUBLIC, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { log += d; });
    p.on('exit', (code) => { restore(); if (code === 0) { console.log(`built (${since()})`); ok(); } else no(new Error(`next build exited ${code}\n${log.slice(-3000)}`)); });
  });
}

// --- the stack ------------------------------------------------------------------------------
const SECRET = randomBytes(32).toString('hex'); // never printed, never stored
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const sign = (x) => createHmac('sha256', SECRET).update(x).digest('base64url');
function jwt(role, sub) {
  const x = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, aud: 'authenticated', ...(sub ? { sub } : {}), exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${x}.${sign(x)}`;
}
function subject(token) {
  const [h, p, s] = String(token).split('.');
  if (!s || sign(`${h}.${p}`) !== s) return null;
  return JSON.parse(Buffer.from(p, 'base64url').toString()).sub ?? null;
}
const ANON = jwt('anon');
const SERVICE = jwt('service_role');

async function stack() {
  teardown0();
  run(['network', 'create', NET]);
  const [pg, prest, store] = [PG_IMAGE, PREST_IMAGE, STORE_IMAGE].map(image);
  run(['run', '-d', '--name', PG, '--network', NET, '-e', 'POSTGRES_PASSWORD=postgres', pg]);
  const logs = () => { const r = spawnSync(CLI[0], [...CLI.slice(1), 'logs', PG], { encoding: 'utf8' }); return (r.stdout || '') + (r.stderr || ''); };
  await waitFor('postgres', async () => logs().includes('init process complete') &&
    spawnSync(CLI[0], [...CLI.slice(1), 'exec', PG, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-q']).status === 0);
  admin(`alter role supabase_storage_admin password 'testpw'; alter role authenticator password 'testpw';`);
  for (const line of read('supabase/migration-order.txt').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))) {
    const [file, action] = line.split(/\s+/);
    if (action === 'apply') psqlAs('postgres', read(`supabase/migrations/${file}`));
  }
  // The bare image's auth.uid() reads the pre-v9 setting; GoTrue's own (20220224000811) reads both.
  if (!admin(`select pg_get_functiondef('auth.uid()'::regprocedure);`).includes('request.jwt.claims')) {
    admin(`create or replace function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;`);
  }
  admin(`create schema kf_proof;
    create table kf_proof.audit (n bigserial primary key, op text, kb uuid, owner uuid);
    create function kf_proof.note() returns trigger language plpgsql security definer set search_path = '' as $$
      begin insert into kf_proof.audit (op, kb, owner) select tg_op, r.id, r.user_id from (select (case when tg_op = 'DELETE' then old else new end).*) r; return null; end $$;
    create trigger kf_proof_audit after insert or delete on public.knowledge_bases for each row execute function kf_proof.note();`);
  run(['run', '-d', '--name', PREST, '--network', NET, '-p', `${PREST_PORT}:3000`,
    '-e', `PGRST_DB_URI=postgres://authenticator:testpw@${PG}:5432/postgres`, '-e', 'PGRST_DB_SCHEMAS=public',
    '-e', 'PGRST_DB_ANON_ROLE=anon', '-e', `PGRST_JWT_SECRET=${SECRET}`, prest]);
  run(['run', '-d', '--name', STORE, '--network', NET, '-p', `${STORE_PORT}:5000`,
    '-e', `AUTH_JWT_SECRET=${SECRET}`, '-e', `PGRST_JWT_SECRET=${SECRET}`, '-e', 'AUTH_JWT_ALGORITHM=HS256',
    '-e', `ANON_KEY=${ANON}`, '-e', `SERVICE_KEY=${SERVICE}`,
    '-e', `DATABASE_URL=postgres://supabase_storage_admin:testpw@${PG}:5432/postgres`,
    '-e', 'POSTGREST_URL=http://unused.invalid:3000', '-e', 'FILE_SIZE_LIMIT=52428800',
    '-e', 'STORAGE_BACKEND=file', '-e', 'FILE_STORAGE_BACKEND_PATH=/tmp/storage',
    '-e', 'TENANT_ID=stub', '-e', 'REGION=stub', '-e', 'GLOBAL_S3_BUCKET=stub', '-e', 'ENABLE_IMAGE_TRANSFORMATION=false', store]);
  await Promise.all([
    waitFor('postgrest', answers(`http://${HOST}:${PREST_PORT}/profiles?select=id`)),
    waitFor('storage-api', answers(`http://${HOST}:${STORE_PORT}/status`)),
  ]);
  // Production's bucket and five policies, then the lockdown, as it was applied by hand.
  const lockdown = read('supabase/migrations/20261118_storage_lockdown_production.sql');
  const before = lockdown.split('-- PRODUCTION-BEFORE-BEGIN\n')[1].split('-- PRODUCTION-BEFORE-END')[0].split('\n').map((l) => l.replace(/^-- ?/, '')).join('\n');
  psqlAs('postgres', `insert into storage.buckets (id, name, public) values ('documents', 'documents', false);\n${before}`);
  psqlAs('postgres', lockdown);
  console.log(`postgres, postgrest and storage-api ready (${since()})`);
}
function teardown0() {
  quiet(['rm', '-f', PG, PREST, STORE]);
  quiet(['network', 'rm', NET]);
}

// --- the gateway and the stubs ----------------------------------------------------------------
const PAGE_TEXT = 'الخلية هي وحدة بناء الكائن الحي. The cell is the unit of life.';
const users = new Map();
const world = {};
const reset = () => Object.assign(world, { model: 'text', hold: null, release: () => {}, ingest: 'ok', documentsInsertDown: false, uploadDown: false, modelCalls: 0, madeAtModel: [], who: null, strays: [] });
reset();
const inserts = (u) => Number(admin(`select count(*) from kf_proof.audit where owner = '${u}' and op = 'INSERT';`));

async function model(body) {
  world.modelCalls += 1;
  const img = body.messages?.[0]?.content?.find((c) => c.type === 'image');
  if (!img || Buffer.from(img.source.data, 'base64').readUInt16BE(0) !== 0xffd8) return [400, { type: 'error', error: { type: 'invalid_request_error', message: 'no JPEG page' } }];
  world.madeAtModel.push(inserts(world.who));
  if (world.hold) await world.hold;
  const text = world.model === 'text' ? PAGE_TEXT : '';
  return [200, { id: 'msg_stub', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1500, output_tokens: 40 } }];
}
async function ingest(headers, body) {
  if (world.ingest === 'fail') return [500, { detail: 'stub: conversion failed' }];
  const form = await new Response(body, { headers: { 'content-type': headers['content-type'] } }).formData();
  const id = form.get('document_id');
  const text = await form.get('file').text();
  const as = { authorization: `Bearer ${headers['x-supabase-token']}`, 'content-type': 'application/json', prefer: 'return=representation' };
  const base = `http://${HOST}:${PREST_PORT}`;
  const c = await fetch(`${base}/chunks`, { method: 'POST', headers: as, signal: AbortSignal.timeout(10_000), body: JSON.stringify([{ document_id: id, kb_id: form.get('kb_id'), chunk_index: 0, content: text, token_count: 40, embedding: Array(1024).fill(0.01) }]) });
  const d = await fetch(`${base}/documents?id=eq.${id}`, { method: 'PATCH', headers: as, signal: AbortSignal.timeout(10_000), body: JSON.stringify({ markdown_content: text, status: 'ready', embedding_status: 'ready', chunk_count: 1, error_message: null }) });
  if (c.status !== 201 || (await d.json()).length !== 1) return [500, { detail: `stub: not written (${c.status}, ${d.status})` }];
  return [200, { document_id: id, chunk_count: 1, status: 'ready', voyage_tokens: 40 }];
}
function account(token, patch) {
  const u = users.get(subject(token));
  if (!u) return [401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' }];
  if (patch?.data) u.user_metadata = { ...u.user_metadata, ...patch.data };
  return [200, u];
}
const gate = createServer(async (req, res) => {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': '*', 'access-control-allow-headers': req.headers['access-control-request-headers'] || '*', 'access-control-expose-headers': '*' };
  const json = ([status, body]) => { res.writeHead(status, { ...cors, 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const parts = [];
    for await (const d of req) parts.push(d);
    const body = Buffer.concat(parts);
    const { pathname, search } = new URL(req.url, GATE);
    if (pathname === '/ai/v1/messages') return json(await model(JSON.parse(body)));
    if (pathname === '/ingestion/ingest') return json(await ingest(req.headers, body));
    const swap = (v) => (v === undefined ? v : v.replace(PLACEHOLDER, ANON));
    const auth = swap(req.headers.authorization);
    if (pathname === '/auth/v1/user') return json(account(auth?.slice(7), req.method === 'PUT' ? JSON.parse(body) : null));
    const up = pathname.startsWith('/rest/v1/') ? `http://${HOST}:${PREST_PORT}${pathname.slice(8)}`
      : pathname.startsWith('/storage/v1/') ? `http://${HOST}:${STORE_PORT}${pathname.slice(11)}` : null;
    if (!up) { world.strays.push(`${req.method} ${pathname}`); return json([404, { message: 'not in this proof' }]); }
    if (world.documentsInsertDown && req.method === 'POST' && pathname === '/rest/v1/documents') return json([500, { code: 'XX000', message: 'planted: documents insert down', details: null, hint: null }]);
    if (world.uploadDown && req.method === 'POST' && /\/object\/documents\/.*\/page-photos\/.*\.jpg$/.test(pathname)) return json([500, { statusCode: '500', error: 'planted', message: 'planted: upload down' }]);
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !['host', 'connection', 'content-length', 'apikey', 'accept-encoding', 'origin', 'referer', 'transfer-encoding'].includes(k)));
    if (auth) headers.authorization = auth;
    const r = await fetch(up + search, { method: req.method, headers, body: body.length ? body : undefined, signal: AbortSignal.timeout(20_000) });
    const out = Buffer.from(await r.arrayBuffer());
    const back = Object.fromEntries([...r.headers].filter(([k]) => !/^(content-encoding|content-length|transfer-encoding|connection|access-control-)/.test(k)));
    res.writeHead(r.status, { ...back, ...cors });
    res.end(out);
  } catch (e) {
    world.strays.push(`${req.method} ${req.url}: ${e.message}`);
    if (!res.headersSent) json([502, { message: String(e.message) }]); else res.end();
  }
});

// --- a student ----------------------------------------------------------------------------------
const NAME = Object.fromEntries(['ar', 'en'].map((l) => [l, new RegExp(`\\| \`dashboard\\.upload\\.camera\\.subjectName\` \\| ([^|]+) \\| 10 \\| ([^|]+) \\| 10 \\|`).exec(read('docs/copy-drafts/camera_first.md'))[l === 'en' ? 1 : 2]]));
const IOS_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/2';
let photo;
const CARD = '[data-kf-scan-first]';
const MSG = '[data-kf-camera-message]';

async function student(locale) {
  reset();
  const id = randomUUID();
  const email = `s-${id.slice(0, 8)}@verify.invalid`;
  admin(`insert into auth.users (id, aud, role, email, raw_user_meta_data) values ('${id}', 'authenticated', 'authenticated', '${email}', '{}');`);
  users.set(id, { id, aud: 'authenticated', role: 'authenticated', email, email_confirmed_at: '2026-12-01T00:00:00Z', created_at: '2026-12-01T00:00:00Z', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [] });
  world.who = id;
  const token = jwt('authenticated', id);
  const session = { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'none', user: users.get(id) };
  const ctx = await browser.newContext({ userAgent: IOS_APP, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale });
  await ctx.addCookies([{ name: 'sb-127-auth-token', value: `base64-${b64(session)}`, domain: '127.0.0.1', path: '/', secure: true, sameSite: 'Lax' }]);
  // Nothing outside this machine is asked for.
  await ctx.route((u) => u.hostname !== '127.0.0.1' && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(20_000);
  const s = { id, locale, ctx, page, sent: [] };
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/api/page-read')) s.sent.push(r.postDataJSON()); });
  await openHome(s);
  return s;
}
const openHome = async (s) => { await s.page.goto(`${APP}/${s.locale}/dashboard`, { waitUntil: 'networkidle' }); };
/** The tap on the card must itself open the phone's file input; `n` photographed pages come back. */
async function shoot(s, n = 1) {
  const chooser = s.page.waitForEvent('filechooser');
  chooser.catch(() => {}); // awaited below, unless the click itself fails
  await s.page.click(CARD);
  await (await chooser).setFiles(Array.from({ length: n }, (_, i) => ({ name: `IMG_${i}.jpg`, mimeType: 'image/jpeg', buffer: photo })));
  await s.page.waitForSelector(`[data-kf-camera-pages="${n}"]`);
}
const press = (s, what) => s.page.click(`[data-kf-camera="${what}"]`);
const answer = (s, what) => s.page.click(`[data-kf-consent="${what}"]`);
const landed = (s) => s.page.waitForURL(/\/dashboard\/knowledge\/[0-9a-f-]{36}$/).then(() => true, () => false);
const told = async (s) => { await s.page.waitForSelector(MSG); return s.page.textContent(MSG); };
function held(s) {
  const rows = JSON.parse(admin(`select coalesce(json_agg(json_build_object('id', k.id, 'name', k.name, 'language', k.language, 'docs', (select coalesce(json_agg(json_build_object('status', d.status, 'chunks', (select count(*) from public.chunks c where c.document_id = d.id), 'text', d.markdown_content) order by d.created_at), '[]') from public.documents d where d.kb_id = k.id)) order by k.created_at), '[]') from public.knowledge_bases k where k.user_id = '${s.id}';`));
  const [ins, del, photos, files] = admin(`select (select count(*) from kf_proof.audit where owner = '${s.id}' and op = 'INSERT'), (select count(*) from kf_proof.audit where owner = '${s.id}' and op = 'DELETE'),
    (select count(*) from storage.objects where name like '${s.id}/page-photos/%.jpg'), (select count(*) from storage.objects where name like '${s.id}/%' and name not like '${s.id}/page-photos/%');`).split('|').map(Number);
  return { rows, ins, del, photos, files };
}
const nothing = (h) => h.rows.length === 0 && h.ins === 0 && h.files === 0;
const oneReady = (h, locale) => h.rows.length === 1 && h.rows[0].name === NAME[locale] && h.rows[0].language === 'both' && h.rows[0].docs.filter((d) => d.status === 'ready' && d.chunks === 1 && d.text.includes(PAGE_TEXT)).length === 1;
const show = (h) => JSON.stringify(h);
/** The home as the student sees it, nobody having reloaded it: no camera card, the new subject, its one material counted. */
const redrawn = (s, id) => s.page.waitForFunction(([card, path]) => location.pathname.endsWith('/dashboard') && !document.querySelector(card)
  && !!document.querySelector(`[data-kf-home] a[href$="${path}"] [data-kf-progress]:not([data-kf-progress=""])`), [CARD, `/dashboard/knowledge/${id}`], { timeout: 6000, polling: 50 }).then(() => true, () => false);

const ONLY = process.env.KF_CAMERA_PATH_ONLY || ''; // e.g. "8": one scenario, while working on it
async function scenario(title, locale, fn) {
  if (ONLY && !title.startsWith(`${ONLY}.`)) return;
  console.log(`\n${title} (${locale})`);
  let s;
  try {
    s = await student(locale);
    await fn(s);
    check('no request went to a service this proof does not have', world.strays.length === 0, world.strays.join(' ; '));
  } catch (e) {
    check(`${title}: ran to its end`, false, `${e.message.split('\n').slice(0, 4).join(' | ')} ${s ? show(held(s)) : ''}`);
  } finally {
    world.release();
    await s?.ctx.close();
  }
}

// --- the run ----------------------------------------------------------------------------------------
await Promise.all([build(), stack()]);
await new Promise((ok) => gate.listen(GATE_PORT, '127.0.0.1', ok));
let appLog = '';
app = spawn(process.execPath, [NEXT, 'start', '-p', String(APP_PORT), '-H', '127.0.0.1'], {
  cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...PUBLIC, SUPABASE_SERVICE_ROLE_KEY: SERVICE, ANTHROPIC_API_KEY: 'stub-not-a-key', ANTHROPIC_BASE_URL: `${GATE}/ai`, INGESTION_SERVICE_URL: `${GATE}/ingestion`, INGESTION_TOKEN: 'stub-not-a-token' },
});
for (const s of [app.stdout, app.stderr]) s.on('data', (d) => { appLog += d; });
await waitFor('the app', answers(`${APP}/en/login`), 60);
const pw = await import(process.env.PW_DIR ? pathToFileURL(join(process.env.PW_DIR, 'node_modules', 'playwright', 'index.mjs')).href : 'playwright');
browser = await pw.chromium.launch();
photo = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#f4efe4' } }).jpeg().toBuffer();
console.log(`the app and the browser are up (${since()})`);

await scenario('1. first scan: permission, two pages, the new subject', 'ar', async (s) => {
  check('the empty home leads with the camera and holds no subject', await s.page.isVisible(CARD) && nothing(held(s)));
  await shoot(s, 2);
  await press(s, 'read');
  await s.page.waitForSelector('[data-kf-consent-photos]');
  check('the permission sheet is up and nothing has left the phone', held(s).photos === 0 && s.sent.length === 0 && world.modelCalls === 0);
  await answer(s, 'accept');
  const there = await landed(s);
  const h = held(s);
  check('no subject exists while the pages are being read', world.modelCalls === 2 && world.madeAtModel.every((n) => n === 0), `subjects made at each model call: ${world.madeAtModel}`);
  check(`ONE subject, named "${NAME.ar}", holding ONE ready material with the pages' text`, oneReady(h, 'ar') && h.rows[0].docs.length === 1 && h.ins === 1 && h.del === 0, show(h));
  check('the student is inside that subject, under the id the phone minted', there && s.page.url().endsWith(h.rows[0]?.id) && s.sent.length === 1 && s.sent[0].kb_id === h.rows[0]?.id && s.sent[0].new_subject === true, s.page.url());
  await s.page.waitForSelector('[data-kf-material]');
  check('its page shows the name and the one material', (await s.page.textContent('main')).includes(NAME.ar) && await s.page.locator('[data-kf-material]').count() === 1);
  check('its card says the text was read from photos (scripts/verify-photographed.mjs has the rule)', await s.page.locator('[data-kf-material] [data-kf-photographed]').count() === 1);
  check('the photos are gone from storage', h.photos === 0);
  await s.page.goBack();
  check('done, then back: the home shows the subject and its material', await redrawn(s, h.rows[0]?.id), s.page.url());
  await openHome(s);
  check('the home no longer leads with the camera', await s.page.locator(CARD).count() === 0);
});

await scenario('2. cancelled: "Not now", then closed', 'en', async (s) => {
  await shoot(s);
  await press(s, 'read');
  await answer(s, 'not-now');
  await told(s);
  await press(s, 'close');
  await s.page.waitForSelector('[data-kf-camera-sheet]', { state: 'detached' });
  await openHome(s);
  const h = held(s);
  check('cancelled: no subject was ever made, nothing sent, nothing stored', nothing(h) && h.photos === 0 && s.sent.length === 0 && world.modelCalls === 0, show(h));
  check('the home still leads with the camera', await s.page.isVisible(CARD));
});

await scenario('3. no page could be read, then a second try', 'en', async (s) => {
  world.model = 'empty';
  await shoot(s);
  await press(s, 'read');
  await answer(s, 'accept');
  await s.page.waitForSelector('[data-kf-camera-message="none-read"]');
  let h = held(s);
  check('unreadable pages: no subject was ever made', nothing(h), show(h));
  world.model = 'text';
  await press(s, 'read');
  await landed(s);
  h = held(s);
  check(`the second try ends with ONE subject "${NAME.en}" and ONE ready material`, oneReady(h, 'en') && h.rows[0].docs.length === 1 && h.ins === 1, show(h));
});

await scenario('4. the material could not be saved, then a second try', 'ar', async (s) => {
  world.documentsInsertDown = true;
  await shoot(s);
  await press(s, 'read');
  await answer(s, 'accept');
  await told(s);
  let h = held(s);
  check('the send failed after the subject was made: it was taken away, no empty subject is left', h.rows.length === 0 && h.ins === 1 && h.del === 1 && h.files === 0, show(h));
  world.documentsInsertDown = false;
  await press(s, 'read');
  await landed(s);
  h = held(s);
  check('the second try makes it again, under the same id, with ONE ready material', oneReady(h, 'ar') && h.rows[0].docs.length === 1 && new Set(s.sent.map((b) => b.kb_id)).size === 1, show(h));
});

await scenario('5. the photos do not arrive', 'en', async (s) => {
  world.uploadDown = true;
  await shoot(s);
  await press(s, 'read');
  await answer(s, 'accept');
  await told(s);
  const h = held(s);
  check('no upload: no subject was ever made and the route was not asked', nothing(h) && s.sent.length === 0, show(h));
});

await scenario('6. the ingestion fails, the screen is closed, the card is pressed again', 'en', async (s) => {
  world.ingest = 'fail';
  await shoot(s);
  await press(s, 'read');
  await answer(s, 'accept');
  await told(s);
  let h = held(s);
  check('the subject stays, holding the material marked failed (not empty)', h.rows.length === 1 && h.rows[0].docs.map((d) => d.status).join() === 'error', show(h));
  await press(s, 'close');
  await s.page.waitForSelector('[data-kf-camera-sheet]', { state: 'detached' });
  check('closed after the failed send: the home behind the card shows the subject', await s.page.waitForSelector(`[data-kf-home] a[href$="/dashboard/knowledge/${h.rows[0]?.id}"]`, { timeout: 6000 }).then(() => true, () => false));
  world.ingest = 'ok';
  await s.page.click(CARD);
  await s.page.waitForSelector('[data-kf-camera-pages="1"]');
  await press(s, 'read');
  await landed(s);
  h = held(s);
  check('the retry goes into the SAME subject: one subject, one ready material', oneReady(h, 'en') && h.ins === 1, show(h));
});

await scenario('7. the answer is lost on the way back', 'ar', async (s) => {
  let lost = 0;
  await s.page.route('**/api/page-read*', async (r) => {
    if (lost++) return r.continue();
    await r.fetch();
    await r.abort();
  });
  await shoot(s);
  await press(s, 'read');
  await answer(s, 'accept');
  await told(s);
  await press(s, 'read');
  await s.page.waitForSelector(MSG);
  const h = held(s);
  check('asked again for the same pages: ONE subject, ONE ready material, each page read once', oneReady(h, 'ar') && h.rows[0].docs.length === 1 && h.ins === 1 && world.modelCalls === 1 && s.sent.length >= 2, `${s.sent.length} asks, ${world.modelCalls} model calls ${show(h)}`);
});

// THE HOME DRAWS ITSELF AGAIN. Next 15.5 can receive the redrawn home and never
// put it on the screen (src/lib/use-redraw.ts); it did, every time, at each of
// these delays. The delay is added on the way to the server and the answer is
// streamed as it is. Chromium's own latency emulation is NOT used: it hands the
// answer over in another shape, and with it the fault does not show.
const reading = (s) => s.page.waitForFunction(() => { const b = document.querySelector('[data-kf-camera="read"]'); const c = document.querySelector('[data-kf-camera="close"]'); return b?.disabled && c && !c.disabled; });
/** The pages stay "being read" until `finish(s)`: no race with a timer. */
async function closeWhileReading(s, ms) {
  world.hold = new Promise((ok) => { world.release = ok; });
  s.redraws = 0;
  await s.page.route((u) => u.searchParams.has('_rsc'), async (r) => {
    const h = r.request().headers();
    if (!h['next-router-prefetch'] && new URL(r.request().url()).pathname === `/${s.locale}/dashboard`) {
      s.redraws += 1;
      if (ms) await sleep(ms);
    }
    await r.continue().catch(() => {}); // the student left: the request is gone
  });
  await shoot(s);
  await press(s, 'read');
  await answer(s, 'accept');
  await reading(s);
  s.read = s.page.waitForResponse((r) => r.url().includes('/api/page-read'), { timeout: 120_000 }).then((r) => r.finished());
  s.read.catch(() => {}); // awaited in finish(); a scenario that fails before that must not end the whole run
  await press(s, 'close');
  // The same document to the end, and no loading screen over the home meanwhile.
  await s.page.evaluate(() => {
    window.kfSeen = { skeleton: 0 };
    new MutationObserver(() => { if (document.querySelector('[data-kf-skeleton]')) window.kfSeen.skeleton += 1; }).observe(document.body, { childList: true, subtree: true });
  });
}
const finish = async (s) => { world.release(); await s.read; };

for (const ms of [0, 40, 150]) await scenario(`8. the screen is closed while the pages are being read, the server ${ms} ms further away`, ms === 40 ? 'ar' : 'en', async (s) => {
  await closeWhileReading(s, ms);
  await finish(s);
  const drawn = await redrawn(s, s.sent[0]?.kb_id);
  check(`closed during the read: the home draws itself again, with the subject and its material (+${ms} ms)`, drawn, `${s.page.url()} redraws asked for: ${s.redraws}`);
  await sleep(1500);
  const seen = await s.page.evaluate(() => window.kfSeen);
  check('asked for once, in the same document, with no loading screen over it', s.redraws === 1 && seen?.skeleton === 0, `asked ${s.redraws} times, ${JSON.stringify(seen)}`);
  const h = held(s);
  check('the read went on: ONE subject with ONE ready material, and the student is still on the home', oneReady(h, s.locale) && h.ins === 1 && s.page.url().endsWith(`/${s.locale}/dashboard`), `${s.page.url()} ${show(h)}`);
});

const go = async (s, path) => { await s.page.click(`a[href="/${s.locale}${path}"]:visible`); await s.page.waitForURL(`**/${s.locale}${path}`); };
await scenario('9. closed, gone to Settings, and back on the home before the read ends', 'en', async (s) => {
  await closeWhileReading(s, 40);
  await go(s, '/dashboard/settings');
  await go(s, '/dashboard');
  const card = await s.page.waitForSelector(CARD, { timeout: 6000 }).then(() => true, () => false);
  const early = held(s);
  check('the home came back while the pages were still being read', card && early.rows.length === 0, `card ${card} ${show(early)}`);
  await finish(s);
  check('the read ends: the home they came back to draws itself again', await redrawn(s, s.sent[0]?.kb_id), s.page.url());
});

await scenario('10. closed, gone to Settings, the read ends there, then back', 'en', async (s) => {
  await closeWhileReading(s, 40);
  await go(s, '/dashboard/settings');
  await finish(s);
  await sleep(500);
  check('nothing moves under a student who left', s.page.url().endsWith('/en/dashboard/settings'));
  await s.page.goBack();
  check('back: the home the router kept is drawn again', await redrawn(s, s.sent[0]?.kb_id), s.page.url());
});

await scenario('11. closed, the read ends, and the student leaves before the home is drawn again', 'en', async (s) => {
  await closeWhileReading(s, 1500);
  await finish(s);
  for (let i = 0; i < 300 && !s.redraws; i += 1) await sleep(20);
  check('the redraw was on its way when they left', s.redraws === 1, `asked ${s.redraws} times`);
  await go(s, '/dashboard/settings');
  await s.page.goBack();
  check('back: the redraw that was dropped on the way is asked for again', await redrawn(s, s.sent[0]?.kb_id), `${s.page.url()} asked ${s.redraws} times`);
});

const empties = admin(`select count(*) from public.knowledge_bases k where not exists (select 1 from public.documents d where d.kb_id = k.id);`);
console.log('');
check('over every student of this run, no empty subject is left', empties === '0', `${empties} left`);

await browser.close();
gate.closeAllConnections();
gate.close();
if (failures.length) console.log(`\nthe app's log, last lines:\n${appLog.replaceAll(SERVICE, '<service jwt>').slice(-2500)}`);
console.log(`\n${pass} passed, ${failures.length} failed (${since()})${PLANT ? `  PLANT=${PLANT}` : ''}`);
for (const f of failures) console.log(`  ! ${f}`);
process.exit(failures.length ? 1 : 0);
