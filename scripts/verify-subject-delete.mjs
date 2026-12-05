/**
 * Executable proof for big item 6b, subject delete, PR 1 of 2 (server only),
 * the APPLICATION half, with no database and no network: the real
 * src/lib/subject-deletion.ts, DELETE /api/subjects/[id], sweepPrefix /
 * sweepUserStorage (src/lib/account-deletion/storage.ts), the #47 material
 * delete, todaysKeptUploads and checkConversationLimit, against a scripted
 * session, a scripted service client and a scripted bucket. The database half
 * (the two functions, the ledger, the grants, the cascades) is
 * scripts/verify-subject-delete-db.mjs.
 *
 *   1. ownership: another student's subject, a made-up id -> 404; a malformed
 *      id -> 400; neither lists storage nor calls the function. The id used is
 *      the ROW's (an upper-case URL id still deletes the lower-case row).
 *   2. order: sweep -> delete_subject -> late sweep. Forced: the folder list
 *      fails, a removal fails, a file survives the removal -> 500 storage, no
 *      function call, every row and every count unchanged; the function fails
 *      -> 500 row, the files gone, the rows standing, and a retry finishes.
 *   3. the prefix: sweepPrefix refuses '', a//b, a trailing '/', '..', '*',
 *      a name, before any list; the sweep reaches the subject's folder only
 *      (another subject's files, the camera's page-photos stay); pre-#110 flat
 *      keys and #110 nested keys both go.
 *   4. R9, the key's letter case: the key rule accepts the subject id in
 *      capitals (shown with the real ownDocumentKey and documentStorageKey), so
 *      a file under {uid}/{KB-IN-CAPITALS}/ is real (made before /api/ingest
 *      and /api/page-read lower-cased the id); the delete sweeps it.
 *   5. the late sweep: a file stored while the function runs is removed after
 *      it; a late file that cannot be removed is logged kf-storage-left and the
 *      answer is still 200.
 *   6. no allowance comes back: the day's kept uploads and the month's
 *      conversation verdict read the same before and after a delete
 *      (todaysKeptUploads + removed_uploads, checkConversationLimit +
 *      removed_conversations).
 *   7. account deletion unchanged: sweepUserStorage refuses a non-UUID with
 *      the same reason, sweeps every file of the user (page-photos included)
 *      and answers the same shape.
 *   8. #47: the material delete removes its row through delete_document with
 *      the service role (p_user, p_doc), never with the session.
 *   9. the route: maxDuration 60, no-store, the kf-subject-delete line carries
 *      ids and counts and no name.
 *
 * Forced cases (each must FAIL the proof): --plant no-ledger (the function
 * deletes without writing the ledger), --plant lower-only (the sweep looks only
 * at the lower-case folder), --plant no-late (no sweep after the rows).
 * --self-test runs each and fails unless every one is caught.
 *
 * Usage: node --experimental-strip-types scripts/verify-subject-delete.mjs [--self-test | --plant <name>]
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const SELF = fileURLToPath(import.meta.url);
const PLANTS = ['no-ledger', 'lower-only', 'no-late'];
const args = process.argv.slice(2);

if (args[0] === '--self-test') {
  let bad = 0;
  for (const p of PLANTS) {
    const r = spawnSync(process.execPath, ['--experimental-strip-types', SELF, '--plant', p], { encoding: 'utf8' });
    const caught = r.status !== 0;
    if (!caught) bad++;
    const first = (r.stdout.split('\n').find((l) => l.startsWith('  FAIL')) ?? '').trim();
    console.log(`${caught ? 'ok  ' : 'BLIND'} forced case "${p}" ${caught ? 'is caught' : 'is NOT caught'}${first ? `: ${first.slice(0, 160)}` : ''}`);
  }
  console.log(bad ? `self-test: ${bad} forced case(s) not caught` : 'self-test: every forced case caught');
  process.exit(bad ? 1 : 0);
}
const PLANT = args[0] === '--plant' ? args[1] : null;
if (PLANT && !PLANTS.includes(PLANT)) { console.log(`unknown forced case ${PLANT}`); process.exit(2); }

let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(name);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}
const finish = () => {
  console.log(`\n${pass} passed, ${failures.length} failed${PLANT ? `  PLANT=${PLANT}` : ''}`);
  process.exit(failures.length ? 1 : 0);
};
const has = (p) => existsSync(resolvePath(ROOT, p));
const read = (p) => readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
for (const p of ['src/lib/subject-deletion.ts', 'src/app/api/subjects/[id]/route.ts']) check(`${p} exists`, has(p));
if (failures.length) finish();

const U = 'aaaaaaaa-1111-4111-8111-111111111111';
const OTHER = 'bbbbbbbb-2222-4222-8222-222222222222';
const KB = 'cccccccc-3333-4333-8333-333333333333';
const KB2 = 'dddddddd-4444-4444-8444-444444444444';
const FOREIGN_KB = 'eeeeeeee-5555-4555-8555-555555555555';
const D1 = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const D2 = '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const D3 = '33333333-cccc-4ccc-8ccc-cccccccccccc';

// ── The scripted world, shared with the stubs through globalThis. ─────────────
const db = {};
globalThis.__sd = db;
function reset() {
  Object.assign(db, {
    user: { id: U },
    knowledge_bases: [
      { id: KB, user_id: U, name: 'Biology' },
      { id: KB2, user_id: U, name: 'Physics' },
      { id: FOREIGN_KB, user_id: OTHER, name: 'Theirs' },
    ],
    // UTC today; the ledger rows by (user, day).
    documents: [],
    conversations: [],
    usage: [],
    files: new Set([
      `${U}/${KB}/${D1}/notes.pdf`,
      `${U}/${KB}/${D2}/a.txt`,
      `${U}/${KB}/old_flat_name.pdf`, // pre-#110
      `${U}/${KB.toUpperCase()}/${D3}/caps.pdf`, // R9
      `${U}/${KB2}/${D1}/keep.pdf`,
      `${U}/page-photos/${D2}/p1.jpg`,
      `${OTHER}/${FOREIGN_KB}/${D1}/theirs.pdf`,
    ]),
    events: [],
    logs: [],
    serviceKeys: [],
    failList: false,
    failRemove: false,
    keepOnRemove: null,
    failLateRemove: false,
    failRpc: false,
    duringRpc: null,
  });
}
reset();

const SESSION_STUB = `
const D = () => globalThis.__sd;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// uuid columns compare without regard to case, as Postgres does.
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && (a === b || (UUID.test(a) && UUID.test(b) && a.toLowerCase() === b.toLowerCase()));
const visible = (table, r) => table === 'knowledge_bases' || table === 'conversations' || table === 'usage_counters'
  ? r.user_id === D().user?.id
  : D().knowledge_bases.some((k) => k.id === r.kb_id && k.user_id === D().user?.id);
function q(table) {
  const st = { op: 'select', filters: [], head: false, count: false };
  const run = () => {
    D().events.push('session:' + st.op + ':' + table);
    if (st.op !== 'select') return { data: null, error: { message: 'the session may only read here' } };
    const all = table === 'usage_counters' ? D().usage : (D()[table] ?? []);
    const hit = all.filter((r) => visible(table, r) && st.filters.every((f) => f(r)));
    return { data: st.head ? null : hit, error: null, count: st.count ? hit.length : null };
  };
  const api = {
    select(_c, o) { st.count = !!o?.count; st.head = !!o?.head; return api; },
    delete() { st.op = 'delete'; return api; },
    update() { st.op = 'update'; return api; },
    eq(c, v) { st.filters.push((r) => same(r[c], v) || r[c] === v); return api; },
    neq(c, v) { st.filters.push((r) => !same(r[c], v)); return api; },
    gte(c, v) { st.filters.push((r) => r[c] >= v); return api; },
    maybeSingle: async () => { const r = run(); return r.error ? r : { data: r.data?.[0] ?? null, error: null }; },
    then(res, rej) { return Promise.resolve(run()).then(res, rej); },
  };
  return api;
}
export function sessionClient() {
  return { auth: { getUser: async () => ({ data: { user: D().user } }) }, from: (t) => q(t) };
}
export async function createClient() { return sessionClient(); }`;

const SERVICE_STUB = `
const D = () => globalThis.__sd;
function bucket() {
  return {
    async list(prefix, opts) {
      D().events.push('list:' + prefix);
      if (D().failList) return { data: null, error: { message: 'forced list failure' } };
      const seen = new Map();
      for (const f of D().files) {
        if (!f.startsWith(prefix + '/')) continue;
        const rest = f.slice(prefix.length + 1).split('/');
        if (rest.length === 1) seen.set(rest[0], { name: rest[0], id: 'obj-' + rest[0] });
        else if (!seen.has(rest[0])) seen.set(rest[0], { name: rest[0], id: null });
      }
      const all = [...seen.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
      const off = opts?.offset ?? 0;
      return { data: all.slice(off, off + (opts?.limit ?? 100)), error: null };
    },
    async remove(keys) {
      D().events.push('remove:' + keys.length);
      const late = D().events.includes('rpc:delete_subject');
      if (D().failRemove || (late && D().failLateRemove)) return { data: null, error: { message: 'forced remove failure' } };
      const gone = [];
      for (const k of keys) if (k !== D().keepOnRemove && D().files.delete(k)) gone.push({ name: k });
      return { data: gone, error: null };
    },
  };
}
function table(name) {
  const st = { filters: [] };
  const api = {
    select() { return api; }, eq(c, v) { st.filters.push([c, v]); return api; }, in() { return api; },
    then(res) { return Promise.resolve({ data: [], error: null, count: 0 }).then(res); },
  };
  return api;
}
export function createClient(url, key) {
  D().serviceKeys.push(key);
  return {
    storage: { from: () => bucket() },
    from: (t) => table(t),
    async rpc(fn, args) {
      D().events.push('rpc:' + fn);
      D().rpcArgs = args;
      if (D().failRpc) return { data: null, error: { code: 'P0001', message: 'forced function failure' } };
      if (fn === 'delete_subject') {
        if (D().duringRpc) D().duringRpc();
        const kb = D().knowledge_bases.find((k) => k.id === args.p_kb && k.user_id === args.p_user);
        if (!kb) return { data: null, error: { code: 'P0002', message: 'delete_subject: no such subject for this user' } };
        const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
        const monthStart = new Date(Date.UTC(dayStart.getUTCFullYear(), dayStart.getUTCMonth(), 1));
        const ups = D().documents.filter((d) => d.kb_id === kb.id && d.status !== 'error' && !d.is_sample && d.created_at >= dayStart.toISOString()).length;
        const convs = D().conversations.filter((c) => c.kb_id === kb.id && c.user_id === args.p_user && c.created_at >= monthStart.toISOString()).length;
        if (globalThis.__sdPlant !== 'no-ledger' && (ups > 0 || convs > 0)) {
          const day = dayStart.toISOString().slice(0, 10);
          let row = D().usage.find((r) => r.user_id === args.p_user && r.day === day);
          if (!row) { row = { user_id: args.p_user, day, removed_uploads: 0, removed_conversations: 0 }; D().usage.push(row); }
          row.removed_uploads += ups; row.removed_conversations += convs;
        }
        D().knowledge_bases = D().knowledge_bases.filter((k) => k !== kb);
        D().documents = D().documents.filter((d) => d.kb_id !== kb.id);
        D().conversations = D().conversations.filter((c) => c.kb_id !== kb.id);
        const zero = { documents: 0, chunks: 0, quizzes: 0, quiz_items: 0, quiz_mistakes: 0, conversations: 0, messages: 0 };
        return { data: { deleted: 1, removed_uploads: ups, removed_conversations: convs, before: zero, after: zero }, error: null };
      }
      if (fn === 'delete_document') {
        const doc = D().documents.find((d) => d.id === args.p_doc && D().knowledge_bases.some((k) => k.id === d.kb_id && k.user_id === args.p_user));
        if (!doc) return { data: null, error: { code: 'P0002', message: 'no such material' } };
        D().documents = D().documents.filter((d) => d !== doc);
        return { data: { deleted: 1, removed_uploads: 1 }, error: null };
      }
      return { data: null, error: { message: 'unknown function ' + fn } };
    },
  };
}`;

globalThis.__sdPlant = PLANT;
// --plant lower-only / no-late: the REAL subject-deletion.ts with one line
// broken, transpiled and served in its place (the route imports it by alias).
const PLANTED_LIB = {};
if (PLANT === 'lower-only' || PLANT === 'no-late') {
  const { createRequire } = await import('node:module');
  const ts = createRequire(pathToFileURL(resolvePath(ROOT, 'package.json')).href)('typescript');
  let src = read('src/lib/subject-deletion.ts');
  const [from, to] = PLANT === 'lower-only'
    ? ['entry.name.toLowerCase() === want', 'entry.name === want']
    : ['const lateFolders = await subjectFolders(admin, userId, kbId);', 'const lateFolders: string[] = [];'];
  if (!src.includes(from)) { console.log(`the forced case ${PLANT} no longer applies: "${from}" is not in subject-deletion.ts`); process.exit(3); }
  src = src.replace(from, to).replace("'./account-deletion/storage'", "'@/lib/account-deletion/storage'").replace("'./storage-key'", "'@/lib/storage-key'");
  PLANTED_LIB['@/lib/subject-deletion'] = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
}
installTsxHooks(ROOT, {
  ...PLANTED_LIB,
  'next/server': `export const NextResponse = { json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200, headers: { 'content-type': 'application/json', ...((init && init.headers) || {}) } }); } };`,
  '@/lib/supabase/server': SESSION_STUB,
  '@supabase/supabase-js': SERVICE_STUB,
  '@/lib/entitlement': `export async function getEntitlement() { return { tier: 'free' }; }`,
  '@/lib/sample-file-server': `export async function sampleDocuments() { return []; }`,
});
const load = async (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const origError = console.error;
const origLog = console.log;
console.error = (...a) => { db.logs.push(a.map(String).join(' ')); };

// The stubs, through the hooks, exactly as the route and the libraries import them.
const { createClient: sessionFactory } = await import('@/lib/supabase/server');
const { createClient: adminFactory } = await import('@supabase/supabase-js');
const storage = await load('src/lib/account-deletion/storage.ts');
const route = await load('src/app/api/subjects/[id]/route.ts');
async function del(id) {
  const lines = [];
  console.log = (...a) => { const s = a.map(String).join(' '); if (s.startsWith('{"tag":"kf-subject-delete"')) lines.push(s); else origLog(...a); };
  const res = await route.DELETE(new Request(`https://tryknowflow.com/api/subjects/${id}`, { method: 'DELETE' }), { params: Promise.resolve({ id }) });
  console.log = origLog;
  return { status: res.status, body: await res.json(), cache: res.headers.get('cache-control'), line: lines[0] ? JSON.parse(lines[0]) : null };
}
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proof.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-proof-key';
const filesUnder = (p) => [...db.files].filter((f) => f.startsWith(p + '/'));
const touched = () => db.events.filter((e) => e.startsWith('list:') || e.startsWith('remove:') || e.startsWith('rpc:'));

// ══ 1. Ownership. ═════════════════════════════════════════════════════════════
console.log('1. ownership: 404 for a subject that is not the student\'s, 400 for a malformed id, nothing touched');
for (const [label, id] of [['another student\'s subject', FOREIGN_KB], ['a made-up id', '99999999-9999-4999-8999-999999999999']]) {
  reset();
  const r = await del(id);
  check(`${label}: 404 NotFound, no-store`, r.status === 404 && r.body.error === 'NotFound' && r.cache === 'no-store', JSON.stringify(r));
  check(`${label}: no storage list, no removal, no function call; every file and row as before`, touched().length === 0 && db.files.size === 7 && db.knowledge_bases.length === 3, db.events.join(' | '));
}
for (const [label, id] of [['not a uuid', 'abc'], ['a path', `${KB}/../${FOREIGN_KB}`], ['empty', ''], ['a uuid with a suffix', `${KB}x`]]) {
  reset();
  const r = await del(id);
  check(`malformed id (${label}): 400 BadRequest, nothing read, nothing touched`, r.status === 400 && r.body.error === 'BadRequest' && db.events.length === 0, `${JSON.stringify(r)} ${db.events.join(' | ')}`);
}
{
  reset();
  db.user = null;
  const r = await del(KB);
  check('no session: 401, nothing touched', r.status === 401 && db.events.length === 0, JSON.stringify(r));
}

// ══ 2. The order and its failures. ═════════════════════════════════════════════
console.log('2. order: sweep, then delete_subject, then the late sweep; a failure before the function deletes nothing');
{
  reset();
  const r = await del(KB);
  const ev = touched();
  const rpcAt = ev.indexOf('rpc:delete_subject');
  check('200 deleted, no-store', r.status === 200 && r.body.deleted === true && r.cache === 'no-store', JSON.stringify(r));
  check('the files go BEFORE the function (a removal precedes rpc:delete_subject) and a sweep follows it', rpcAt > 0 && ev.slice(0, rpcAt).some((e) => e.startsWith('remove:')) && ev.slice(rpcAt + 1).some((e) => e.startsWith('list:')), ev.join(' | '));
  check('delete_subject is called with the service role, p_user = the session user, p_kb = the row id', db.rpcArgs?.p_user === U && db.rpcArgs?.p_kb === KB && db.serviceKeys.every((k) => k === 'service-proof-key'), JSON.stringify(db.rpcArgs));
  check('the subject is gone, the other subject and the other student untouched', !db.knowledge_bases.some((k) => k.id === KB) && db.knowledge_bases.length === 2, JSON.stringify(db.knowledge_bases));
  check('the session deleted nothing (DELETE on knowledge_bases is revoked)', !db.events.some((e) => e.startsWith('session:delete') || e.startsWith('session:update')), db.events.join(' | '));
}
for (const [label, set] of [
  ['the folder list fails', () => { db.failList = true; }],
  ['a removal fails', () => { db.failRemove = true; }],
  ['a file survives the removal', () => { db.keepOnRemove = `${U}/${KB}/${D2}/a.txt`; }],
]) {
  reset();
  db.documents.push({ id: D1, kb_id: KB, status: 'ready', created_at: new Date().toISOString() });
  set();
  const r = await del(KB);
  check(`${label}: 500 DeletionFailed stage storage`, r.status === 500 && r.body.error === 'DeletionFailed' && r.body.stage === 'storage', JSON.stringify(r.body));
  check(`${label}: delete_subject never called; the subject, its material and the ledger unchanged`, !db.events.includes('rpc:delete_subject') && db.knowledge_bases.some((k) => k.id === KB) && db.documents.length === 1 && db.usage.length === 0, db.events.join(' | '));
}
{
  reset();
  db.failRpc = true;
  const r = await del(KB);
  check('the function fails: 500 stage row; the files are gone and the subject row stands', r.status === 500 && r.body.stage === 'row' && filesUnder(`${U}/${KB}`).length === 0 && db.knowledge_bases.some((k) => k.id === KB), JSON.stringify(r.body));
  db.failRpc = false;
  const again = await del(KB);
  check('a retry finishes: 200, the subject gone', again.status === 200 && !db.knowledge_bases.some((k) => k.id === KB), JSON.stringify(again));
}

// ══ 3. The prefix. ════════════════════════════════════════════════════════════
console.log('3. the prefix: only UUID segments; only the subject\'s folder');
for (const bad of ['', `${U}//${KB}`, `${U}/`, `${U}/..`, `${U}/*`, `${U}/page-photos`, 'user-1', `${U}/${KB}/notes.pdf`]) {
  reset();
  const r = await storage.sweepPrefix(adminFactory('u', 'service-proof-key'), bad);
  check(`sweepPrefix(${JSON.stringify(bad)}) refused before any list`, r.ok === false && db.events.length === 0 && db.files.size === 7, JSON.stringify(r));
}
{
  reset();
  await del(KB);
  check('the subject\'s #110 files and its pre-#110 flat file are gone', filesUnder(`${U}/${KB}`).length === 0, [...db.files].join(' , '));
  check('another subject\'s file, the camera\'s page-photos and the other student\'s file all stay',
    db.files.has(`${U}/${KB2}/${D1}/keep.pdf`) && db.files.has(`${U}/page-photos/${D2}/p1.jpg`) && db.files.has(`${OTHER}/${FOREIGN_KB}/${D1}/theirs.pdf`), [...db.files].join(' , '));
  check('storage is listed at {uid} (one level, the folders) and under {uid}/{subject} only; never page-photos or another subject',
    db.events.filter((e) => e.startsWith('list:')).every((e) => e === `list:${U}` || e.startsWith(`list:${U}/${KB}`) || e.startsWith(`list:${U}/${KB.toUpperCase()}`)), db.events.filter((e) => e.startsWith('list:')).join(' | '));
}

// ══ 4. R9. ════════════════════════════════════════════════════════════════════
console.log('4. R9: a capital-letter subject folder is real, and is swept');
{
  const dss = await load('src/lib/document-storage-server.ts');
  const sk = await load('src/lib/storage-key.ts');
  const key = sk.documentStorageKey(U, KB.toUpperCase(), D3, 'caps.pdf');
  check('/api/ingest\'s key rule takes the subject id as sent: documentStorageKey(U, KB in capitals) has the capitals, and ownDocumentKey accepts it',
    key === `${U}/${KB.toUpperCase()}/${D3}/caps.pdf` && dss.ownDocumentKey(U, KB.toUpperCase(), key) === true, key);
  // The 6b follow-up lower-cases the id in both routes (driven for real in
  // verify-storage-server-writes.mjs 4b and verify-page-reader.mjs); folders
  // made in capitals before it stay in storage, so the sweep below still matters.
  check('/api/ingest and /api/page-read lower-case kb_id once, before anything uses it (R9 closed for new files)',
    /const kbId = typeof kbIdField === 'string' \? kbIdField\.toLowerCase\(\) : '';/.test(read('src/app/api/ingest/route.ts')) &&
    /const kbId = typeof b\.kb_id === 'string' && UUID_RE\.test\(b\.kb_id\) \? b\.kb_id\.toLowerCase\(\) : null;/.test(read('src/app/api/page-read/route.ts')));
  reset();
  const r = await del(KB.toUpperCase());
  check('a URL id in capitals still finds the row and deletes it (the row id, lower case, is what the function gets)', r.status === 200 && db.rpcArgs?.p_kb === KB, JSON.stringify(r));
  const caps = filesUnder(`${U}/${KB.toUpperCase()}`);
  check('the file under {uid}/{KB-IN-CAPITALS}/ is swept too', caps.length === 0, caps.join(' , '));
  check('the log line names both folders it swept', JSON.stringify(r.line?.evidence?.folders?.slice().sort()) === JSON.stringify([KB, KB.toUpperCase()].sort()), JSON.stringify(r.line?.evidence));
}

// ══ 5. The late sweep. ════════════════════════════════════════════════════════
console.log('5. the late sweep: a file stored while the function runs goes after it; one that will not go is logged, the answer stays 200');
{
  reset();
  db.duringRpc = () => { db.files.add(`${U}/${KB}/${D3}/late.pdf`); };
  const r = await del(KB);
  check('a file stored during the function is removed by the late sweep', r.status === 200 && !db.files.has(`${U}/${KB}/${D3}/late.pdf`) && r.line?.evidence?.lateFilesRemoved === 1, JSON.stringify(r.line?.evidence));
}
{
  reset();
  db.duringRpc = () => { db.files.add(`${U}/${KB}/${D3}/late.pdf`); };
  db.failLateRemove = true;
  const r = await del(KB);
  check('a late file that cannot be removed: 200 still, logged kf-storage-left', r.status === 200 && db.logs.some((l) => l.includes('kf-storage-left') && l.includes('late sweep')), db.logs.join(' / '));
}

// ══ 6. No allowance comes back. ═══════════════════════════════════════════════
console.log('6. no used allowance comes back: the day\'s kept uploads and the month\'s conversations read the same after a delete');
{
  reset();
  const now = new Date().toISOString();
  db.documents.push(
    { id: D1, kb_id: KB, status: 'ready', created_at: now },
    { id: D2, kb_id: KB, status: 'processing', created_at: now },
    { id: D3, kb_id: KB, status: 'error', created_at: now },
    { id: '44444444-dddd-4ddd-8ddd-dddddddddddd', kb_id: KB2, status: 'ready', created_at: now },
  );
  for (let i = 0; i < 100; i++) db.conversations.push({ id: `c${i}`, kb_id: i < 60 ? KB : KB2, user_id: U, created_at: now });
  const ing = await load('src/lib/ingest-material.ts');
  const lim = await load('src/lib/limits-server.ts');
  const kept0 = await ing.todaysKeptUploads(await sessionFactory());
  const conv0 = await lim.checkConversationLimit(U);
  const r = await del(KB);
  const kept1 = await ing.todaysKeptUploads(await sessionFactory());
  const conv1 = await lim.checkConversationLimit(U);
  check('before: 3 kept uploads today (ready, processing, the other subject\'s; the failed one not), 100 conversations: refused', kept0 === 3 && conv0.allowed === false, `${kept0} ${JSON.stringify(conv0)}`);
  check('the delete recorded 2 uploads and 60 conversations in the ledger', r.status === 200 && r.line?.evidence?.removedUploads === 2 && r.line?.evidence?.removedConversations === 60, JSON.stringify(r.line?.evidence));
  check('after: still 3 kept uploads today (1 row + 2 in removed_uploads)', kept1 === 3, `${kept1}`);
  check('after: the month\'s conversations still refused (40 rows + 60 in removed_conversations = 100)', conv1.allowed === false, JSON.stringify(conv1));
}

// ══ 7. Account deletion unchanged. ════════════════════════════════════════════
console.log('7. sweepUserStorage, the account\'s sweep, is unchanged');
{
  reset();
  const admin = adminFactory('u', 'service-proof-key');
  const bad = await storage.sweepUserStorage(admin, 'not-a-uuid');
  check('a non-UUID user id: refused with the same reason as before, nothing listed', bad.ok === false && bad.reason === 'refusing to sweep: userId is not a UUID, which would widen the prefix' && bad.remaining === null && db.events.length === 0, JSON.stringify(bad));
  const ok = await storage.sweepUserStorage(admin, U);
  check('the user\'s whole folder goes (both subjects, the capitals folder, page-photos): { ok: true, deleted: 6 }', JSON.stringify(ok) === JSON.stringify({ ok: true, deleted: 6 }) && filesUnder(U).length === 0 && db.files.size === 1, JSON.stringify(ok));
  reset();
  db.keepOnRemove = `${U}/${KB2}/${D1}/keep.pdf`;
  const left = await storage.sweepUserStorage(admin, U);
  check('a survivor: { ok: false, reason "objects remain…", remaining: 1 }', left.ok === false && left.reason === 'objects remain under the prefix after removal reported success' && left.remaining === 1, JSON.stringify(left));
}

// ══ 8. #47 through delete_document. ═══════════════════════════════════════════
console.log('8. the #47 material delete removes its row through delete_document with the service role');
{
  reset();
  db.documents.push({ id: D1, kb_id: KB, filename: 'notes.pdf', storage_path: `${U}/${KB}/${D1}/notes.pdf`, status: 'ready', created_at: new Date().toISOString() });
  const md = await load('src/lib/material-deletion.ts');
  const admin = adminFactory('u', 'service-proof-key');
  const res = await md.deleteMaterial(await sessionFactory(), admin, U, D1);
  check('deleteMaterial: ok, the file removed, the row gone', res.ok === true && !db.files.has(`${U}/${KB}/${D1}/notes.pdf`) && db.documents.length === 0, JSON.stringify(res));
  check('the row went through rpc delete_document { p_user, p_doc } and never through the session', db.events.includes('rpc:delete_document') && db.rpcArgs?.p_user === U && db.rpcArgs?.p_doc === D1 && !db.events.some((e) => e.startsWith('session:delete')), db.events.join(' | '));
  reset();
  const gone = await md.deleteMaterial(await sessionFactory(), admin, U, D2);
  check('a material that is not the student\'s: not-found, no function call', gone.ok === false && gone.stage === 'not-found' && !db.events.includes('rpc:delete_document'), JSON.stringify(gone));
}

// ══ 9. The route's source. ════════════════════════════════════════════════════
console.log('9. the route: maxDuration 60, the log line');
{
  const src = read('src/app/api/subjects/[id]/route.ts');
  check('export const maxDuration = 60', /export const maxDuration = 60;/.test(src));
  reset();
  const r = await del(KB);
  const line = r.line ?? {};
  check('one kf-subject-delete line: ids, ok and counts; no subject name or file name in it',
    line.tag === 'kf-subject-delete' && line.user_id === U && line.subject_id === KB && line.ok === true && typeof line.evidence?.filesRemoved === 'number' && !JSON.stringify(line).includes('Biology') && !JSON.stringify(line).includes('notes.pdf'), JSON.stringify(line));
  const lib = read('src/lib/subject-deletion.ts');
  check('subject-deletion.ts deletes no row itself: only rpc(\'delete_subject\') (no .delete( on any table)', /rpc\('delete_subject'/.test(lib) && !/\.delete\(/.test(lib.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')));
}

console.error = origError;
finish();
