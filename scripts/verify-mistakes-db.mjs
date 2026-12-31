/**
 * Executable proof for G3, PR 1 of 2 (server half), DATABASE part:
 * supabase/migrations/20261201_quiz_mistakes.sql on Supabase's own postgres
 * image with every migration of the manifest applied in order, and PostgREST
 * with a JWT secret made for the run (the harness of
 * scripts/verify-apple-subscriptions-db.mjs). The REAL writer,
 * src/lib/mistakes/record.ts (recordQuizMistakes, the one /api/quiz/submit
 * calls), writes through PostgREST as the signed-in student.
 *
 *   1. the migration's own VERIFY query answers its eight expected lines, and
 *      a second run of the migration prints the same eight (idempotent);
 *   2. the real writer: A's wrong answers land as stage 0, due the given day
 *      + 1; a later wrong answer on an advanced row resets it to stage 0 and
 *      keeps created_at (the upsert path, under RLS);
 *   3. RLS: B reads none of A's rows; B cannot insert a row for A; A cannot
 *      insert a row pointing at B's quiz item (with check, through the
 *      quiz_items -> knowledge_bases chain), nor move a row to B or to B's
 *      item by UPDATE; B's UPDATE and DELETE of A's rows match nothing; the
 *      real writer handed B's item id as A writes nothing and does not throw;
 *      stage 4 is refused by the check;
 *   4. anon: no SELECT, INSERT, UPDATE or DELETE (42501 permission denied
 *      for table: no grant at all);
 *   5. cascades: deleting A's document removes A's mistakes on its items and
 *      nothing of B's; deleting A's user removes the rest;
 *   6. the practice test's two REAL routes as the signed-in student, over the
 *      same policies: C reads and is graded on C's questions only, B's are
 *      absent (no text, no key, no mistake), no key is sent before grading,
 *      and the same test sent twice is one study event.
 *
 * KF_MISTAKES_PLANT=skip leaves the migration out; the proof must then FAIL
 * (the CI job asserts it), so it cannot pass without the migration.
 *
 * Requires Docker. Usage:
 *   node --experimental-strip-types scripts/verify-mistakes-db.mjs
 */
import { createHmac, randomBytes } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { pullPinned } from './lib/pinned-image.mjs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PG = 'kf-mistakes-verify-pg';
const PREST = 'kf-mistakes-verify-prest';
const NET = 'kf-mistakes-verify-net';
const PORT = 3994; // 3999 entitlement-read, 3998 entitlement-rls, 3997 public-grants, 3996 apple-iap-db.
const MIGRATION = '20261201_quiz_mistakes.sql';
const PLANT = process.env.KF_MISTAKES_PLANT ?? '';

// The SAME digests as scripts/gen-db-types.sh and verify-subscriptions-rls.mjs.
const PG_IMAGE = 'supabase/postgres@sha256:80d7b27c3e8d77cfa7226eee9508671796da214781ff15a35b3670d7ad5ee453';
const PREST_IMAGE = 'postgrest/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df';

// Verbatim from supabase/auth migrations/20220224000811_update_auth_functions.up.sql,
// the one substitution verify-subscriptions-rls.mjs records and checks.
const GOTRUE_AUTH_UID = `
create or replace function auth.uid()
returns uuid
language sql stable
as $$
  select
  coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;`;

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts });
const quiet = (cmd, args) => {
  try {
    return run(cmd, args);
  } catch {
    return '';
  }
};
const psqlAs = (user, sql) =>
  run('docker', ['exec', '-i', PG, 'psql', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql });
const admin = (sql) => psqlAs('supabase_admin', sql);

function teardown() {
  quiet('docker', ['rm', '-f', PG, PREST]);
  quiet('docker', ['network', 'rm', NET]);
}
process.on('exit', teardown);

async function waitFor(label, probe, seconds = 120) {
  for (let i = 0; i < seconds; i++) {
    if (await probe()) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${label} did not become ready within ${seconds}s`);
}

const t0 = Date.now();
const since = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;

// --- the stack ---------------------------------------------------------------------
teardown();
console.log(`starting throwaway supabase/postgres + postgrest…${PLANT ? `  PLANT=${PLANT}` : ''}`);
run('docker', ['network', 'create', NET]);
const PG_RUN = pullPinned(PG_IMAGE);
const PREST_RUN = pullPinned(PREST_IMAGE);
run('docker', ['run', '-d', '--name', PG, '--network', NET, '-e', 'POSTGRES_PASSWORD=postgres', PG_RUN]);
const pgLogs = () => {
  const r = spawnSync('docker', ['logs', PG], { encoding: 'utf8' });
  return (r.stdout || '') + (r.stderr || '');
};
await waitFor('postgres', async () =>
  pgLogs().includes('init process complete') &&
  spawnSync('docker', ['exec', PG, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-q']).status === 0);
console.log(`postgres ready (${since()})`);

const manifest = readFileSync(resolvePath(ROOT, 'supabase/migration-order.txt'), 'utf8')
  .split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
let applied = 0;
let listed = false;
for (const [file, action] of manifest) {
  if (file === MIGRATION && action === 'apply') listed = true;
  if (action !== 'apply') continue;
  if (PLANT === 'skip' && file === MIGRATION) continue;
  psqlAs('postgres', readFileSync(resolvePath(ROOT, 'supabase/migrations', file), 'utf8'));
  applied += 1;
}
console.log(`applied ${applied} migrations (${since()})`);
if (!admin(`select pg_get_functiondef('auth.uid()'::regprocedure);`).includes('request.jwt.claims')) admin(GOTRUE_AUTH_UID);
admin(`alter role authenticator password 'testpw';`);

const JWT_SECRET = randomBytes(32).toString('hex'); // never printed, never stored
run('docker', ['run', '-d', '--name', PREST, '--network', NET, '-p', `${PORT}:3000`,
  '-e', `PGRST_DB_URI=postgres://authenticator:testpw@${PG}:5432/postgres`,
  '-e', 'PGRST_DB_SCHEMAS=public', '-e', 'PGRST_DB_ANON_ROLE=anon',
  '-e', `PGRST_JWT_SECRET=${JWT_SECRET}`, PREST_RUN]);
await waitFor('postgrest', async () => {
  try {
    return (await fetch(`http://localhost:${PORT}/profiles?select=id`)).status === 200;
  } catch {
    return false;
  }
});
console.log(`postgrest ready (${since()})`);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(sub) {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ role: 'authenticated', aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${head}.${body}.${createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url')}`;
}
const clientFor = (jwt) =>
  createClient(`http://localhost:${PORT}`, 'verify-anon-key', {
    auth: { persistSession: false },
    global: {
      fetch: (input, init = {}) => {
        const headers = new Headers(init.headers || {});
        headers.delete('apikey');
        if (jwt) headers.set('Authorization', `Bearer ${jwt}`);
        else headers.delete('Authorization');
        return fetch(String(input).replace('/rest/v1', ''), { ...init, headers });
      },
    },
  });

let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(`${name}${detail ? `\n      ${detail}` : ''}`);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}
const err = (r) => (r.error ? `${r.error.code} ${r.error.message}` : `no error, data ${JSON.stringify(r.data)}`);

check(`supabase/migration-order.txt lists ${MIGRATION} as apply`, listed);

// --- 1. the migration's VERIFY query -----------------------------------------------------
console.log('');
console.log(`1. ${MIGRATION}: its VERIFY query and a second run:`);
const migSql = readFileSync(resolvePath(ROOT, 'supabase/migrations', MIGRATION), 'utf8');
const migLines = migSql.split(/\r?\n/);
const vStart = migLines.findIndex((l) => l.startsWith('-- VERIFY'));
const eStart = migLines.findIndex((l) => /^-- Expected rows \(\d+\):/.test(l));
const verifySql = migLines.slice(vStart + 1, eStart).map((l) => l.replace(/^-- ?/, '')).join('\n');
const expectedCount = Number(/\((\d+)\)/.exec(migLines[eStart])[1]);
const expected = [];
for (const l of migLines.slice(eStart + 1)) {
  const m = /^--\s{3}(\S+)\s*\|\s(.*)$/.exec(l);
  if (!m) break;
  expected.push(`${m[1]}|${m[2]}`);
}
const readVerify = () => {
  try {
    return psqlAs('postgres', verifySql).trim().split('\n');
  } catch (error) {
    return [`ERROR ${String(error.stderr || error.message).split('\n')[0]}`];
  }
};
const got1 = readVerify();
console.log('    VERIFY on the fixture (first apply):');
for (const l of got1) console.log('      ' + l);
check(`the expected block lists ${expectedCount} rows, and ${expectedCount} is 8`, expected.length === expectedCount && expectedCount === 8, `${expected.length} parsed`);
check('the VERIFY query answers exactly the expected rows, in order', JSON.stringify(got1) === JSON.stringify(expected),
  `missing: ${expected.filter((l) => !got1.includes(l)).join(' ; ')}\n        extra: ${got1.filter((l) => !expected.includes(l)).join(' ; ')}`);
check('no grants_anon row', !got1.some((l) => l.startsWith('grants_anon')));
let rerun = null;
if (PLANT !== 'skip') {
  try {
    psqlAs('postgres', migSql);
  } catch (error) {
    rerun = String(error.stderr || error.message).split('\n')[0];
  }
}
const got2 = readVerify();
console.log('    VERIFY after the second apply:');
for (const l of got2) console.log('      ' + l);
check('a second run of the migration succeeds and prints the same eight expected rows (idempotent)', PLANT !== 'skip' && rerun === null && JSON.stringify(got2) === JSON.stringify(expected), rerun ?? got2.join(' ; '));
{
  const sr = admin(`select string_agg(p, ',' order by p) from unnest(array['SELECT','INSERT','UPDATE','DELETE']) p where has_table_privilege('service_role', 'public.quiz_mistakes', p);`).trim();
  check('service_role keeps SELECT, INSERT, UPDATE, DELETE (Supabase default; the account deletion runs as it)', sr === 'DELETE,INSERT,SELECT,UPDATE', sr);
}

// --- fixtures ------------------------------------------------------------------------------
const A = '0000000a-0000-4000-8000-0000000a6301';
const B = '0000000b-0000-4000-8000-0000000a6301';
admin(`insert into auth.users (id, email, raw_user_meta_data) values ('${A}', 'a@example.invalid', '{"full_name":"A"}'), ('${B}', 'b@example.invalid', '{"full_name":"B"}');`);
// Each student: one subject, one material, one quiz of three items. Made as the
// superuser: the quiz routes' own writes are proven by verify-public-grants.mjs.
function fixture(user, tag) {
  return admin(`
    with kb as (insert into public.knowledge_bases (user_id, name) values ('${user}', 'S${tag}') returning id),
         d  as (insert into public.documents (kb_id, filename) select id, 'm${tag}.txt' from kb returning id),
         q  as (insert into public.quizzes (document_id, lang) select id, 'en' from d returning id),
         i  as (insert into public.quiz_items (quiz_id, question, options, correct_index, position)
                select q.id, 'q' || n, '["a","b","c","d"]'::jsonb, 1, n from q, generate_series(0, 2) n returning id, position)
    select (select id from d) || ' ' || string_agg(id::text, ' ' order by position) from i;`).trim().split(' ');
}
const [docA, a0, a1, a2] = fixture(A, 'A');
const [docB, b0, b1] = fixture(B, 'B');
const asA = clientFor(token(A));
const asB = clientFor(token(B));
const anon = clientFor(null);
const rowsOf = (user) => admin(`select coalesce(string_agg(quiz_item_id || ':' || stage || ':' || due_on, ' ' order by quiz_item_id), '') from public.quiz_mistakes where user_id = '${user}';`).trim();

// --- 2. the real writer ----------------------------------------------------------------------
console.log('');
console.log('2. the real writer (src/lib/mistakes/record.ts) as the signed-in student:');
installTsxHooks(ROOT, {
  // Section 6: the routes' own client is the signed-in student's, over PostgREST.
  '@/lib/supabase/server': 'export async function createClient() { return globalThis.__student; }',
  'next/server': "export const NextResponse = { json: (b, i) => new Response(JSON.stringify(b), { status: i?.status ?? 200 }) };",
  'next/headers': 'export async function cookies() { return { get: () => undefined }; }\nexport async function headers() { return new Headers(); }',
});
const rec = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/mistakes/record.ts')).href);
const errors = [];
const realError = console.error;
// Only the writer's own lines: node's module-type warning also arrives on console.error.
console.error = (...a) => { const line = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); if (/quiz_mistakes/.test(line)) errors.push(line); };
let threw = null;
try {
  // 2026-07-01T23:30Z is 2026-07-02 in Casablanca (UTC+1): due 2026-07-03.
  await rec.recordQuizMistakes(asA, A, [a0, a1], new Date('2026-07-01T23:30:00Z'), 'Africa/Casablanca');
} catch (e) {
  threw = String(e);
}
const s1 = [`${a0}:0:2026-07-03`, `${a1}:0:2026-07-03`].sort().join(' ');
check("A's two wrong answers land: stage 0, due 2026-07-03 (local 07-02 + 1)", threw === null && rowsOf(A) === s1 && errors.length === 0, `${threw ?? ''} rows: ${rowsOf(A)} errors: ${errors.join(' | ')}`);
const created0 = admin(`select created_at from public.quiz_mistakes where user_id = '${A}' and quiz_item_id = '${a0}';`).trim();
admin(`update public.quiz_mistakes set stage = 2, due_on = '2026-07-20' where user_id = '${A}' and quiz_item_id = '${a0}';`);
errors.length = 0;
await rec.recordQuizMistakes(asA, A, [a0], new Date('2026-07-10T10:00:00Z'), 'Africa/Casablanca');
const after = admin(`select stage || ' ' || due_on || ' ' || (created_at = '${created0}'::timestamptz) || ' ' || (last_wrong_at = '2026-07-10T10:00:00Z'::timestamptz) from public.quiz_mistakes where user_id = '${A}' and quiz_item_id = '${a0}';`).trim();
check('a later wrong answer on a stage-2 row resets it: stage 0, due 2026-07-11, created_at kept, last_wrong_at moved (the upsert path under RLS)',
  after === '0 2026-07-11 true true' && errors.length === 0, `${after} errors: ${errors.join(' | ')}`);
errors.length = 0;
threw = null;
try {
  await rec.recordQuizMistakes(asA, A, [b0], new Date('2026-07-01T12:00:00Z'), 'Africa/Casablanca');
} catch (e) {
  threw = String(e);
}
check("the real writer handed B's item as A: does not throw, writes nothing, logs the refusal (fail-open)",
  threw === null && rowsOf(B) === '' && !rowsOf(A).includes(b0) && errors.some((e) => /quiz_mistakes upsert failed/.test(e)), `${threw ?? ''} errors: ${errors.join(' | ')}`);
console.error = realError;

// --- 3. RLS between students ---------------------------------------------------------------
console.log('');
console.log('3. RLS between students:');
const snapA = rowsOf(A);
let r = await asB.from('quiz_mistakes').select('quiz_item_id, stage');
check("B reads none of A's rows (select: [])", r.error === null && r.data.length === 0, err(r));
r = await asB.from('quiz_mistakes').select('*', { count: 'exact', head: true });
check("B's count is 0", r.error === null && r.count === 0, err(r));
r = await asA.from('quiz_mistakes').select('quiz_item_id').order('quiz_item_id');
check('A reads exactly their own two rows', r.error === null && r.data.length === 2, err(r));
r = await asB.from('quiz_mistakes').insert({ user_id: A, quiz_item_id: a2, due_on: '2026-07-02' });
check('B inserts a row with user_id = A: refused (42501, row-level security)', r.error?.code === '42501' && rowsOf(A) === snapA, err(r));
r = await asB.from('quiz_mistakes').insert({ user_id: B, quiz_item_id: a2, due_on: '2026-07-02' });
check("B inserts a row for themselves pointing at A's quiz item: refused (42501)", r.error?.code === '42501' && rowsOf(B) === '', err(r));
r = await asA.from('quiz_mistakes').insert({ user_id: A, quiz_item_id: b1, due_on: '2026-07-02' });
check("A inserts a row pointing at B's quiz item: refused (42501, with check through the chain)", r.error?.code === '42501' && rowsOf(A) === snapA, err(r));
r = await asA.from('quiz_mistakes').insert({ user_id: A, quiz_item_id: '00000000-0000-4000-8000-000000000000', due_on: '2026-07-02' });
check('A inserts a row pointing at an item that does not exist: refused with the same 42501 (no existence oracle)', r.error?.code === '42501', err(r));
r = await asA.from('quiz_mistakes').update({ user_id: B }).eq('quiz_item_id', a1).select();
check("A moves their row to B by UPDATE: refused (42501)", r.error?.code === '42501' && rowsOf(A) === snapA, err(r));
r = await asA.from('quiz_mistakes').update({ quiz_item_id: b1 }).eq('quiz_item_id', a1).select();
check("A re-points their row at B's item by UPDATE: refused (42501)", r.error?.code === '42501' && rowsOf(A) === snapA, err(r));
r = await asB.from('quiz_mistakes').update({ stage: 3 }).eq('user_id', A).select();
check("B's UPDATE of A's rows matches nothing", r.error === null && r.data.length === 0 && rowsOf(A) === snapA, err(r));
r = await asB.from('quiz_mistakes').delete().eq('user_id', A).select();
check("B's DELETE of A's rows matches nothing", r.error === null && r.data.length === 0 && rowsOf(A) === snapA, err(r));
r = await asA.from('quiz_mistakes').update({ stage: 4 }).eq('quiz_item_id', a1).select();
check('stage 4 is refused by quiz_mistakes_stage_valid (23514)', r.error?.code === '23514' && rowsOf(A) === snapA, err(r));
r = await asA.from('quiz_mistakes').update({ stage: 1, due_on: '2026-07-05' }).eq('quiz_item_id', a1).select('stage');
check('A advances their own row (the review submit of PR 2): stage 1', r.error === null && r.data.length === 1 && r.data[0].stage === 1, err(r));
r = await asA.from('quiz_mistakes').select('quiz_item_id', { count: 'exact', head: true }).lte('due_on', '2026-07-05');
check("A's due count (head, due_on <= 2026-07-05): 1 (the home card's read of PR 2)", r.error === null && r.count === 1, err(r));

// --- 4. anon --------------------------------------------------------------------------------
console.log('');
console.log('4. anon holds nothing:');
const denied = (res) => res.error?.code === '42501' && /permission denied for table/.test(res.error.message);
const snapAll = () => admin(`select coalesce(md5(string_agg(x::text, ',' order by x::text)), 'empty') from public.quiz_mistakes x;`).trim();
const before = snapAll();
r = await anon.from('quiz_mistakes').select('quiz_item_id');
check('anon SELECT: 42501 permission denied for table', denied(r), err(r));
r = await anon.from('quiz_mistakes').insert({ user_id: A, quiz_item_id: a2, due_on: '2026-07-02' });
check('anon INSERT: 42501 permission denied for table', denied(r), err(r));
r = await anon.from('quiz_mistakes').update({ stage: 0 }).eq('user_id', A).select();
check('anon UPDATE: 42501 permission denied for table', denied(r), err(r));
r = await anon.from('quiz_mistakes').delete().eq('user_id', A).select();
check('anon DELETE: 42501 permission denied for table', denied(r), err(r));
check('the table is byte-identical after the anon attempts', snapAll() === before);

// --- 5. cascades ----------------------------------------------------------------------------
console.log('');
console.log('5. cascades:');
await rec.recordQuizMistakes(asB, B, [b0], new Date('2026-07-01T12:00:00Z'), 'Africa/Casablanca');
const bRows = rowsOf(B);
check('B has one row of their own', bRows.split(' ').filter(Boolean).length === 1, bRows);
// A second material for A, so the user cascade has something left to remove.
const [docA2, c0] = fixture(A, 'A2');
await rec.recordQuizMistakes(asA, A, [c0], new Date('2026-07-01T12:00:00Z'), 'Africa/Casablanca');
check('A now has three rows on two materials', rowsOf(A).split(' ').filter(Boolean).length === 3, rowsOf(A));
// The server deletes a material (src/lib/material-deletion.ts calls delete_document with
// the service role; 20261206 took the student's session DELETE on documents away, 6b V2).
const deleted = admin(`select public.delete_document('${A}', '${docA}') ->> 'deleted';`).trim();
check("A's first material is deleted by the server (delete_document): its two mistakes go, the other stays, B's untouched",
  deleted === '1' && rowsOf(A) === `${c0}:0:2026-07-02` && rowsOf(B) === bRows, `deleted ${deleted} A: ${rowsOf(A)} B: ${rowsOf(B)}`);

// As account deletion does in this schema: the profile first (profiles_id_fkey has no cascade in
// the repository's migrations; verify-public-grants.mjs does the same), then the auth user.
admin(`delete from public.profiles where id = '${A}'; delete from auth.users where id = '${A}';`);
check("A's account is deleted: no row of A's remains, B's untouched",
  admin(`select count(*) from public.quiz_mistakes where user_id = '${A}';`).trim() === '0' && rowsOf(B) === bRows, rowsOf(B));
void docA2;

// --- 6. the practice test's routes -------------------------------------------------------------
console.log('');
console.log("6. the practice test's two routes, as the signed-in student:");
{
  const C = '0000000c-0000-4000-8000-0000000a6301';
  admin(`insert into auth.users (id, email, raw_user_meta_data) values ('${C}', 'c@example.invalid', '{"full_name":"C"}');`);
  const [docC, ...own] = fixture(C, 'C');
  const asC = clientFor(token(C));
  // Its reads go to PostgREST with C's token; only "who is signed in" is answered here (no auth server runs).
  globalThis.__student = { auth: { getUser: async () => ({ data: { user: { id: C } } }) }, from: (t) => asC.from(t), rpc: (f, a) => asC.rpc(f, a) };
  const call = async (path, body) => {
    const { POST } = await import(pathToFileURL(resolvePath(ROOT, path)).href);
    const res = await POST(new Request('http://x/', { method: 'POST', body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
  const Q = 'src/app/api/practice/questions/route.ts';
  const S = 'src/app/api/practice/submit/route.ts';
  const test = await call(Q, { document_ids: [docC, docB], count: 20, locale: 'en' });
  check("C asks for a test on C's file and B's: C's three questions, in order, and B's file absent",
    test.status === 200 && JSON.stringify(test.body.items.map((x) => x.id)) === JSON.stringify(own) && test.body.items[0].filename === 'mC.txt' && JSON.stringify(test.body.files) === JSON.stringify([docC]), JSON.stringify(test));
  const again = await call(Q, { item_ids: [b0, own[1]] });
  check("C opens a test that names B's question: only C's comes", again.status === 200 && again.body.items.length === 1 && again.body.items[0].id === own[1], JSON.stringify(again));
  check('neither answer holds a key', !/correct_index/.test(JSON.stringify([test, again])));
  const sent = { answers: [{ item_id: b0, selected_index: 0 }, { item_id: own[0], selected_index: 0 }, { item_id: own[1], selected_index: 1 }, { item_id: own[2], selected_index: null }], started_at: new Date(Date.now() - 60_000).toISOString() };
  const graded = await call(S, sent);
  const twice = await call(S, sent);
  check("C sends B's question among C's: it is not graded, its key is not sent, and C's blank keeps its key",
    graded.status === 200 && graded.body.total === 3 && graded.body.score === 1 && !JSON.stringify(graded).includes(b0) && graded.body.results.filter((x) => 'correct_index' in x).length === 2, JSON.stringify(graded));
  const mine = rowsOf(C).split(' ').filter(Boolean);
  check("one mistake for C, none on B's question, B's rows untouched", mine.length === 1 && mine[0].startsWith(own[0]) && rowsOf(B) === bRows, `${mine} / ${rowsOf(B)}`);
  const events = admin(`select count(*) from public.study_events where user_id = '${C}' and kind = 'quiz_submitted';`).trim();
  check('the same test sent twice is one study event', twice.status === 200 && events === '1', events);
}

console.log('');
const total = pass + failures.length;
console.log(`${pass} passed, ${failures.length} failed, ${total} total (${since()})${PLANT ? `  PLANT=${PLANT}` : ''}`);
if (failures.length) {
  console.log('');
  console.log('FAILURES:');
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
