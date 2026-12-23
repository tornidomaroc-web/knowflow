/**
 * Executable proof for big item 6b, subject delete, PR 1 of 2, DATABASE part:
 * supabase/migrations/20261205_subject_delete_ledger.sql (PART A),
 * 20261205_subject_delete_revokes.sql (PART B) and, since the follow-up before
 * PR 2, 20261206_documents_delete_revoke.sql (PART C, V2) on Supabase's own postgres image
 * with every migration of the manifest applied in order, and PostgREST with a
 * JWT secret made for the run (the harness of verify-subject-settings-db.mjs).
 * Every write goes through PostgREST as the role a real client would use.
 *
 *   1. each part's own PRE-CHECK (run right before it) and VERIFY (right
 *      after it, and again after a second run: idempotent) answer the rows
 *      the file lists;
 *   2. the grants: a student's DELETE on knowledge_bases, conversations,
 *      messages and (PART C) documents is refused (42501) with every row
 *      standing; their SELECT, INSERT, UPDATE (name, icon), the documents
 *      INSERT and UPDATE (/api/ingest, the ingestion service) and the chunks
 *      DELETE the ingestion service makes with the student's token still
 *      work; anon still refused;
 *   3. the functions: authenticated and anon calling delete_subject or
 *      delete_document get 42501 (permission denied for function) and nothing
 *      moves; PUBLIC holds no EXECUTE; service_role does;
 *   4. delete_subject: one transaction; today's kept uploads (ready and
 *      processing; not error, not the sample, not yesterday's) and this
 *      month's conversations (not last month's) are added to today's
 *      usage_counters row (an existing row keeps its other counts); the whole
 *      tree beneath the subject is gone (documents, chunks, quizzes,
 *      quiz_items, quiz_mistakes, conversations, messages, by the ids taken
 *      before); the other subject and the other student are byte-identical;
 *      its before/after counts are the fixture's; a second subject the same
 *      day adds to the same row;
 *   5. refusals of delete_subject: another student's subject, a missing id, a
 *      null -> raised (P0002, P0002, 22004), nothing changed, no ledger;
 *      ATOMIC: a delete that raises after the ledger write (a test trigger)
 *      leaves no ledger and every row;
 *   6. delete_document: a kept upload of today counts 1; a failed one, the
 *      sample, yesterday's count 0; another student's -> P0002; its chunks,
 *      quizzes, items and mistakes go;
 *   7. no orphan anywhere: every child row still has its parent;
 *   8. the ledger is the student's to read, not to write: SELECT of their own
 *      row through PostgREST (the readers' query) shows the counts; INSERT,
 *      UPDATE, DELETE refused 42501;
 *   9. account deletion still takes everything, the ledger row included.
 *
 * Forced cases, each of which the CI job asserts FAILS:
 *   KF_SUBJECT_DELETE_PLANT=skip              all three migrations left out;
 *   KF_SUBJECT_DELETE_PLANT=public-execute    EXECUTE granted back to PUBLIC;
 *   KF_SUBJECT_DELETE_PLANT=documents-delete  PART C left out (the grants of
 *                                             main before this follow-up: V2).
 * PART C's file missing (main before this follow-up) fails the same way.
 *
 * Requires Docker. Usage:
 *   node --experimental-strip-types scripts/verify-subject-delete-db.mjs
 */
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { pullPinned } from './lib/pinned-image.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PG = 'kf-subjdel-verify-pg';
const PREST = 'kf-subjdel-verify-prest';
const NET = 'kf-subjdel-verify-net';
const PORT = 3992; // 3999 entitlement-read, 3998 entitlement-rls, 3997 public-grants, 3996 apple-iap-db, 3994 mistakes-db, 3993 subject-settings-db.
const MIG_A = '20261205_subject_delete_ledger.sql';
const MIG_B = '20261205_subject_delete_revokes.sql';
const MIG_C = '20261206_documents_delete_revoke.sql';
const PLANT = process.env.KF_SUBJECT_DELETE_PLANT ?? '';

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
const one = (sql) => admin(sql).trim();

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

let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(`${name}${detail ? `\n      ${detail}` : ''}`);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}
const err = (r) => (r.error ? `${r.error.code} ${r.error.message}` : `no error, data ${JSON.stringify(r.data)}`);

// --- each migration's own queries ----------------------------------------------------------
function queriesOf(file) {
  // A file that does not exist (main before PART C) answers nothing, so every
  // check that reads it fails instead of the run stopping.
  const path = resolvePath(ROOT, 'supabase/migrations', file);
  const sql = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const lines = sql.split(/\r?\n/);
  const commented = (title) => {
    const s = lines.findIndex((l) => l.startsWith(`-- ${title}`));
    const e = lines.findIndex((l, i) => i > s && l.trim() === '--');
    return lines.slice(s + 1, e).map((l) => l.replace(/^-- ?/, '')).join('\n');
  };
  const listed = (head) => {
    const s = lines.findIndex((l) => l.startsWith(head));
    const rows = [];
    for (const l of lines.slice(s + 1)) {
      const m = /^--\s{3}(\S+)\s*\|\s(.*)$/.exec(l);
      if (!m) break;
      rows.push(`${m[1]}|${m[2]}`);
    }
    return { line: lines[s], rows };
  };
  return { file, sql, pre: commented('PRE-CHECK'), verify: commented('VERIFY'), preRows: listed('-- Pre-check rows ('), verRows: listed('-- Expected rows (') };
}
const A_Q = queriesOf(MIG_A);
const B_Q = queriesOf(MIG_B);
const C_Q = queriesOf(MIG_C);
const readRows = (sql) => {
  try {
    return psqlAs('postgres', sql).trim().split('\n');
  } catch (error) {
    return [`ERROR ${String(error.stderr || error.message).split('\n')[0]}`];
  }
};
// Row order of a `group by` branch is not guaranteed; the rows are compared as sets (every key once).
const sameRows = (got, want) => JSON.stringify([...got].sort()) === JSON.stringify([...want].sort());
const diff = (got, want) => `missing: ${want.filter((l) => !got.includes(l)).join(' ; ')}\n        extra: ${got.filter((l) => !want.includes(l)).join(' ; ')}`;

// --- the stack -----------------------------------------------------------------------------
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
const listed = { [MIG_A]: false, [MIG_B]: false, [MIG_C]: false };
const PARTS = { [MIG_A]: ['A', A_Q], [MIG_B]: ['B', B_Q], [MIG_C]: ['C', C_Q] };
const preGot = {};
// Each part's VERIFY is read right after that part (and again after a second
// run of it), before the next part moves the same grants: PART B's rows pin
// documents' DELETE as B left it, which PART C then takes away.
const verGot = {};
const rerunGot = {};
const plantPublicExecute = () =>
  admin('grant execute on function public.delete_subject(uuid, uuid), public.delete_document(uuid, uuid) to public;');
let applied = 0;
for (const [file, action] of manifest) {
  if (file in listed && action === 'apply') listed[file] = true;
  if (action !== 'apply') continue;
  const part = PARTS[file];
  if (part) preGot[part[0]] = readRows(part[1].pre);
  if (part && PLANT === 'skip') continue;
  if (file === MIG_C && PLANT === 'documents-delete') continue;
  psqlAs('postgres', readFileSync(resolvePath(ROOT, 'supabase/migrations', file), 'utf8'));
  applied += 1;
  if (file === MIG_A && PLANT === 'public-execute') plantPublicExecute();
  if (!part) continue;
  verGot[part[0]] = readRows(part[1].verify);
  try {
    psqlAs('postgres', part[1].sql);
    rerunGot[part[0]] = { error: null, rows: readRows(part[1].verify) };
  } catch (error) {
    rerunGot[part[0]] = { error: String(error.stderr || error.message).split('\n')[0], rows: [] };
  }
  if (file === MIG_A && PLANT === 'public-execute') plantPublicExecute();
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
function token(sub, role = 'authenticated') {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ role, aud: 'authenticated', ...(sub ? { sub } : {}), exp: Math.floor(Date.now() / 1000) + 3600 });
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

check(`supabase/migration-order.txt lists ${MIG_A} then ${MIG_B}, both apply`, listed[MIG_A] && listed[MIG_B] &&
  manifest.findIndex(([f]) => f === MIG_A) < manifest.findIndex(([f]) => f === MIG_B));
check(`supabase/migration-order.txt lists ${MIG_C} after ${MIG_B}, apply`, listed[MIG_C] &&
  manifest.findIndex(([f]) => f === MIG_B) < manifest.findIndex(([f]) => f === MIG_C));

// --- 1. PRE-CHECK and VERIFY of the three parts ---------------------------------------------
console.log('');
console.log('1. each part\'s PRE-CHECK (before it), VERIFY (right after it) and a second run:');
for (const [part, q] of [['A', A_Q], ['B', B_Q], ['C', C_Q]]) {
  const pre = preGot[part];
  console.log(`    PART ${part} PRE-CHECK on the fixture:`);
  for (const l of pre ?? ['<not run>']) console.log('      ' + l);
  check(`PART ${part}: the pre-check header counts its ${q.preRows.rows.length} rows`, q.preRows.line === `-- Pre-check rows (${q.preRows.rows.length}), as the fixture answers before this migration:`, q.preRows.line);
  check(`PART ${part}: the PRE-CHECK answers exactly the listed rows`, sameRows(pre ?? [], q.preRows.rows), diff(pre ?? [], q.preRows.rows));
  const got1 = verGot[part] ?? ['<not applied>'];
  console.log(`    PART ${part} VERIFY on the fixture:`);
  for (const l of got1) console.log('      ' + l);
  check(`PART ${part}: the "Expected rows (N)" header counts its ${q.verRows.rows.length} rows`, q.verRows.line === `-- Expected rows (${q.verRows.rows.length}):`, q.verRows.line);
  check(`PART ${part}: the VERIFY answers exactly the expected rows`, sameRows(got1, q.verRows.rows), diff(got1, q.verRows.rows));
  const again = rerunGot[part];
  check(`PART ${part}: a second run succeeds and prints the same rows (idempotent)`, !!again && again.error === null && sameRows(again.rows, q.verRows.rows), again ? (again.error ?? again.rows.join(' ; ')) : '<not applied>');
}

// --- fixtures -------------------------------------------------------------------------------
const A = '0000000a-0000-4000-8000-0000000b6601';
const B = '0000000b-0000-4000-8000-0000000b6601';
admin(`insert into auth.users (id, email, raw_user_meta_data) values ('${A}', 'a6b@example.invalid', '{"full_name":"A"}'), ('${B}', 'b6b@example.invalid', '{"full_name":"B"}');`);
const asA = clientFor(token(A));
const asB = clientFor(token(B));
const anon = clientFor(null);
const asService = clientFor(token(null, 'service_role'));
const TODAY = `now()`;
const YESTERDAY = `(date_trunc('day', now() at time zone 'utc') at time zone 'utc') - interval '1 hour'`;
const LAST_MONTH = `(date_trunc('month', now() at time zone 'utc') at time zone 'utc') - interval '1 hour'`;
const DAY = one(`select (now() at time zone 'utc')::date;`);

/** A subject with the whole tree beneath it; every id known. */
function seedSubject(user, name) {
  const t = {
    kb: randomUUID(), docs: {}, chunks: [], quizzes: [], items: [], convs: [], msgs: [],
  };
  for (const k of ['today', 'proc', 'err', 'sample', 'old']) t.docs[k] = randomUUID();
  const doc = (k, status, at, sample = false) => `('${t.docs[k]}', '${t.kb}', '${k}.pdf', '${status}', ${at}, ${sample})`;
  const sql = [`insert into public.knowledge_bases (id, user_id, name) values ('${t.kb}', '${user}', '${name}');`,
    `insert into public.documents (id, kb_id, filename, status, created_at, is_sample) values ${[
      doc('today', 'ready', TODAY), doc('proc', 'processing', TODAY), doc('err', 'error', TODAY),
      doc('sample', 'ready', TODAY, true), doc('old', 'ready', YESTERDAY)].join(', ')};`];
  for (const d of Object.values(t.docs)) {
    const c = randomUUID(); t.chunks.push(c);
    sql.push(`insert into public.chunks (id, document_id, kb_id, chunk_index, content) values ('${c}', '${d}', '${t.kb}', 0, 'x');`);
  }
  for (const k of ['today', 'old']) {
    const q = randomUUID(); t.quizzes.push(q);
    sql.push(`insert into public.quizzes (id, document_id) values ('${q}', '${t.docs[k]}');`);
    for (let i = 0; i < 2; i++) {
      const it = randomUUID(); t.items.push(it);
      sql.push(`insert into public.quiz_items (id, quiz_id, question, options, correct_index, position) values ('${it}', '${q}', 'q', '["a","b"]', 0, ${i});`);
    }
  }
  for (const it of t.items.slice(0, 3)) sql.push(`insert into public.quiz_mistakes (user_id, quiz_item_id, due_on) values ('${user}', '${it}', current_date);`);
  for (const at of [TODAY, TODAY, LAST_MONTH]) {
    const c = randomUUID(); t.convs.push(c);
    sql.push(`insert into public.conversations (id, kb_id, user_id, created_at) values ('${c}', '${t.kb}', '${user}', ${at});`);
    for (let i = 0; i < 2; i++) {
      const m = randomUUID(); t.msgs.push(m);
      sql.push(`insert into public.messages (id, conversation_id, role, content) values ('${m}', '${c}', 'user', 'm');`);
    }
  }
  admin(sql.join('\n'));
  return t;
}
const ids = (a) => `array[${a.map((x) => `'${x}'::uuid`).join(',')}]::uuid[]`;
/** What is left of a seeded tree, by the ids taken when it was made. */
function left(t) {
  const docs = Object.values(t.docs);
  return one(`select json_build_object(
    'knowledge_bases', (select count(*) from public.knowledge_bases where id = '${t.kb}'),
    'documents', (select count(*) from public.documents where id = any(${ids(docs)})),
    'chunks', (select count(*) from public.chunks where id = any(${ids(t.chunks)})),
    'quizzes', (select count(*) from public.quizzes where id = any(${ids(t.quizzes)})),
    'quiz_items', (select count(*) from public.quiz_items where id = any(${ids(t.items)})),
    'quiz_mistakes', (select count(*) from public.quiz_mistakes where quiz_item_id = any(${ids(t.items)})),
    'conversations', (select count(*) from public.conversations where id = any(${ids(t.convs)})),
    'messages', (select count(*) from public.messages where id = any(${ids(t.msgs)})))::text;`);
}
const FULL = '{"knowledge_bases" : 1, "documents" : 5, "chunks" : 5, "quizzes" : 2, "quiz_items" : 4, "quiz_mistakes" : 3, "conversations" : 3, "messages" : 6}';
const NONE = '{"knowledge_bases" : 0, "documents" : 0, "chunks" : 0, "quizzes" : 0, "quiz_items" : 0, "quiz_mistakes" : 0, "conversations" : 0, "messages" : 0}';
/** Every row of a seeded tree, byte for byte. */
function snap(t) {
  return one(`select md5(coalesce(string_agg(x, '|' order by x), '')) from (
    select row_to_json(k)::text x from public.knowledge_bases k where k.id = '${t.kb}'
    union all select row_to_json(d)::text from public.documents d where d.kb_id = '${t.kb}'
    union all select row_to_json(c)::text from public.chunks c where c.kb_id = '${t.kb}'
    union all select row_to_json(q)::text from public.quizzes q where q.id = any(${ids(t.quizzes)})
    union all select row_to_json(i)::text from public.quiz_items i where i.id = any(${ids(t.items)})
    union all select row_to_json(m)::text from public.quiz_mistakes m where m.quiz_item_id = any(${ids(t.items)})
    union all select row_to_json(c)::text from public.conversations c where c.kb_id = '${t.kb}'
    union all select row_to_json(m)::text from public.messages m where m.id = any(${ids(t.msgs)})) s;`);
}
const usageOf = (user) => one(`select coalesce(json_agg(json_build_object('day', day, 'q', query_count, 'ru', removed_uploads, 'rc', removed_conversations) order by day)::text, '[]') from public.usage_counters where user_id = '${user}';`);

const S1 = seedSubject(A, 'Biology');
const S2 = seedSubject(A, 'Physics');
const S3 = seedSubject(A, 'Chemistry');
const SB = seedSubject(B, 'Theirs');
// A asked 3 questions today: the ledger must land on this row and keep its count.
admin(`insert into public.usage_counters (user_id, day, query_count) values ('${A}', '${DAY}', 3);`);
check('the fixture: each subject holds 5 materials, 5 chunks, 2 quizzes, 4 items, 3 mistakes, 3 conversations, 6 messages', [S1, S2, S3, SB].every((t) => left(t) === FULL), left(S1));

// --- 2. the grants --------------------------------------------------------------------------
console.log('');
console.log('2. the grants after PARTS B and C: no student DELETE on knowledge_bases, conversations, messages, documents:');
const denied = (res, table) => res.error?.code === '42501' && new RegExp(`permission denied for table ${table}`).test(res.error.message);
{
  const before = [snap(S1), snap(SB)];
  let r = await asA.from('knowledge_bases').delete().eq('id', S1.kb).select('id');
  check('A DELETEs their own subject through PostgREST: 42501 permission denied for table knowledge_bases, every row standing (V1 closed)', denied(r, 'knowledge_bases') && left(S1) === FULL, err(r));
  r = await asA.from('conversations').delete().eq('id', S1.convs[0]).select('id');
  check('A DELETEs their own conversation: 42501 permission denied for table conversations (V3 closed)', denied(r, 'conversations'), err(r));
  r = await asA.from('messages').delete().eq('id', S1.msgs[0]).select('id');
  check('A DELETEs their own message: 42501 permission denied for table messages', denied(r, 'messages'), err(r));
  r = await anon.from('knowledge_bases').delete().eq('id', S1.kb).select('id');
  check('anon DELETE on knowledge_bases: 42501 still', r.error?.code === '42501', err(r));
  check('after the three refusals A\'s tree and B\'s are byte-identical', snap(S1) === before[0] && snap(SB) === before[1]);
  r = await asA.from('knowledge_bases').select('id, name').eq('id', S1.kb);
  check('A still reads their subject (SELECT untouched)', r.error === null && r.data?.length === 1, err(r));
  r = await asA.from('knowledge_bases').insert({ user_id: A, name: 'New' }).select('id').single();
  check('A still creates a subject (INSERT untouched)', r.error === null && !!r.data?.id, err(r));
  const kbNew = r.data?.id;
  r = await asA.from('knowledge_bases').update({ name: 'Renamed', icon: 'maths' }).eq('id', kbNew).select('name, icon');
  check('A still renames and sets the icon (UPDATE on name, icon untouched)', r.error === null && r.data?.[0]?.icon === 'maths', err(r));
  r = await asA.from('conversations').insert({ kb_id: kbNew, user_id: A }).select('id').single();
  check('A still starts a conversation (/api/agent INSERT untouched)', r.error === null && !!r.data?.id, err(r));
  r = await asA.from('messages').insert({ conversation_id: r.data?.id, role: 'user', content: 'q' }).select('id');
  check('A still writes a message (/api/agent INSERT untouched)', r.error === null && r.data?.length === 1, err(r));
  // PART C (V2): documents. The student still makes and updates a material's
  // row (/api/ingest, the ingestion service), and the ingestion service still
  // clears a document's chunks with the student's token; only the DELETE of
  // the row itself is gone.
  r = await asA.from('documents').insert({ kb_id: kbNew, filename: 'x.txt' }).select('id').single();
  check('A still creates a documents row (/api/ingest INSERT untouched)', r.error === null && !!r.data?.id, err(r));
  const docX = r.data?.id;
  admin(`insert into public.chunks (document_id, kb_id, chunk_index, content) values ('${docX}', '${kbNew}', 0, 'x');`);
  r = await asA.from('documents').update({ status: 'ready', embedding_status: 'ready' }).eq('id', docX).select('id');
  check('A still updates it (/api/ingest, the ingestion service: UPDATE untouched)', r.error === null && r.data?.length === 1, err(r));
  r = await asA.from('chunks').delete().eq('document_id', docX).select('id');
  check('A still clears its chunks (services/ingestion/main.py _persist, with the student\'s token: chunks DELETE untouched)', r.error === null && r.data?.length === 1, err(r));
  const docSnap = () => one(`select coalesce(md5(row_to_json(d)::text), 'gone') from public.documents d where id = '${docX}';`);
  const docBefore = docSnap();
  r = await asA.from('documents').delete().eq('id', docX).select('id');
  check('A DELETEs their own material through PostgREST: 42501 permission denied for table documents, the row byte-identical (V2 closed)', denied(r, 'documents') && docSnap() === docBefore && docBefore !== 'gone', err(r));
  r = await asA.from('documents').delete().eq('kb_id', kbNew).select('id');
  check('A DELETEs every material of a subject by kb_id: 42501, the row still there', denied(r, 'documents') && docSnap() === docBefore, err(r));
  const docAnon = docSnap();
  r = await anon.from('documents').delete().eq('id', docX).select('id');
  check('anon DELETE on documents: 42501 still, nothing moved', r.error?.code === '42501' && docSnap() === docAnon, err(r));
  const grant = one(`select string_agg(r || '=' || has_table_privilege(r, 'public.documents', 'DELETE')::text, ' ' order by r) from (values ('anon'), ('authenticated'), ('service_role')) as b(r);`);
  check('documents DELETE: anon=false authenticated=false service_role=true', grant === 'anon=false authenticated=false service_role=true', grant);
  admin(`delete from public.knowledge_bases where id = '${kbNew}';`);
}

// --- 3. the functions -----------------------------------------------------------------------
console.log('');
console.log('3. only service_role may call delete_subject / delete_document:');
for (const [who, client] of [['A (authenticated)', asA], ['anon', anon]]) {
  for (const [fn, args] of [['delete_subject', { p_user: A, p_kb: S1.kb }], ['delete_document', { p_user: A, p_doc: S1.docs.today }]]) {
    const before = [snap(S1), usageOf(A)];
    const r = await client.rpc(fn, args);
    check(`${who} calls ${fn} on A's own row: 42501 permission denied for function, nothing moved, no ledger`,
      r.error?.code === '42501' && /permission denied for function/.test(r.error.message) && snap(S1) === before[0] && usageOf(A) === before[1], err(r));
  }
}
{
  const r = await asB.rpc('delete_subject', { p_user: A, p_kb: S1.kb });
  check("B calls delete_subject naming A as the user: 42501 (the user id is an argument; that is why no student may call it)", r.error?.code === '42501' && left(S1) === FULL, err(r));
}
for (const fn of ['delete_subject', 'delete_document']) {
  const got = one(`select string_agg(r || '=' || has_function_privilege(r, 'public.${fn}(uuid, uuid)', 'EXECUTE')::text, ' ' order by r) from (values ('public'), ('anon'), ('authenticated'), ('service_role')) as b(r);`);
  check(`${fn}: EXECUTE for service_role only (PUBLIC, anon, authenticated: false)`, got === 'anon=false authenticated=false public=false service_role=true', got);
}

// --- 4. delete_subject ----------------------------------------------------------------------
console.log('');
console.log('4. delete_subject: the ledger, the whole tree, one transaction:');
{
  const before = [snap(S2), snap(S3), snap(SB), usageOf(B)];
  const r = await asService.rpc('delete_subject', { p_user: A, p_kb: S1.kb });
  const d = r.data ?? {};
  check('service_role deletes S1: deleted 1, removed_uploads 2 (ready + processing today), removed_conversations 2 (this month)',
    r.error === null && d.deleted === 1 && d.removed_uploads === 2 && d.removed_conversations === 2, err(r));
  check('its before counts are the fixture\'s: 5 documents, 5 chunks, 2 quizzes, 4 items, 3 mistakes, 3 conversations, 6 messages',
    JSON.stringify(d.before) === JSON.stringify({ chunks: 5, quizzes: 2, messages: 6, documents: 5, quiz_items: 4, conversations: 3, quiz_mistakes: 3 }) ||
    (d.before && d.before.documents === 5 && d.before.chunks === 5 && d.before.quizzes === 2 && d.before.quiz_items === 4 && d.before.quiz_mistakes === 3 && d.before.conversations === 3 && d.before.messages === 6), JSON.stringify(d.before));
  check('its after counts are all 0', d.after && Object.values(d.after).every((v) => v === 0) && Object.keys(d.after).length === 7, JSON.stringify(d.after));
  check('S1\'s whole tree is gone, counted by the ids taken at seeding (the service role sees what RLS would hide); PART C is applied, so the cascades from documents are unchanged by it', left(S1) === NONE, left(S1));
  const u = JSON.parse(usageOf(A));
  check(`today's row (${DAY}): query_count 3 kept, removed_uploads 2, removed_conversations 2`, u.length === 1 && u[0].day === DAY && u[0].q === 3 && u[0].ru === 2 && u[0].rc === 2, JSON.stringify(u));
  check('S2, S3 (A\'s others) and B\'s subject byte-identical; B\'s usage untouched', snap(S2) === before[0] && snap(S3) === before[1] && snap(SB) === before[2] && usageOf(B) === before[3]);
  const r2 = await asService.rpc('delete_subject', { p_user: A, p_kb: S2.kb });
  const u2 = JSON.parse(usageOf(A));
  check('a second subject the same day adds to the same row: removed_uploads 4, removed_conversations 4', r2.error === null && u2.length === 1 && u2[0].ru === 4 && u2[0].rc === 4, `${err(r2)} ${JSON.stringify(u2)}`);
}

// --- 5. refusals, and atomicity -------------------------------------------------------------
console.log('');
console.log('5. refusals of delete_subject change nothing; a raise after the ledger write undoes it:');
for (const [label, args, code] of [
  ["B's subject named with A as the user", { p_user: A, p_kb: SB.kb }, 'P0002'],
  ["A's subject named with B as the user", { p_user: B, p_kb: S3.kb }, 'P0002'],
  ['a missing subject id', { p_user: A, p_kb: randomUUID() }, 'P0002'],
  ['a null subject', { p_user: A, p_kb: null }, '22004'],
]) {
  const before = [snap(S3), snap(SB), usageOf(A), usageOf(B)];
  const r = await asService.rpc('delete_subject', args);
  check(`${label}: raised ${code}, nothing changed, no ledger`, r.error?.code === code && snap(S3) === before[0] && snap(SB) === before[1] && usageOf(A) === before[2] && usageOf(B) === before[3], err(r));
}
{
  // A test-only trigger makes the delete itself raise AFTER the ledger upsert ran.
  admin(`create or replace function public.kf_test_refuse_delete() returns trigger language plpgsql as $$ begin raise exception 'forced delete failure'; end $$;
         create trigger kf_test_refuse_delete before delete on public.knowledge_bases for each row execute function public.kf_test_refuse_delete();`);
  const before = [snap(S3), usageOf(A)];
  const r = await asService.rpc('delete_subject', { p_user: A, p_kb: S3.kb });
  check('ATOMIC: the delete raises after the ledger write: an error, S3 byte-identical, and the ledger NOT moved (rolled back with it)',
    r.error !== null && /forced delete failure/.test(r.error.message) && snap(S3) === before[0] && usageOf(A) === before[1], `${err(r)} ${usageOf(A)}`);
  admin('drop trigger kf_test_refuse_delete on public.knowledge_bases; drop function public.kf_test_refuse_delete();');
}

// --- 6. delete_document ---------------------------------------------------------------------
console.log('');
console.log('6. delete_document (with the service role, the one way a material goes once PART C is applied): a kept upload of today counts 1, nothing else does:');
{
  const base = JSON.parse(usageOf(A))[0];
  const cases = [['today', 1], ['proc', 1], ['err', 0], ['sample', 0], ['old', 0]];
  let ru = base.ru;
  for (const [k, n] of cases) {
    const r = await asService.rpc('delete_document', { p_user: A, p_doc: S3.docs[k] });
    ru += n;
    const now = JSON.parse(usageOf(A))[0];
    check(`the ${k} material: deleted 1, removed_uploads ${n}; today's row removed_uploads ${ru}, removed_conversations unchanged`,
      r.error === null && r.data?.deleted === 1 && r.data?.removed_uploads === n && now.ru === ru && now.rc === base.rc && now.q === 3, `${err(r)} ${JSON.stringify(now)}`);
  }
  const t = JSON.parse(left(S3));
  check('S3\'s five materials are gone with their chunks, quizzes, items and mistakes; its conversations stay', t.documents === 0 && t.chunks === 0 && t.quizzes === 0 && t.quiz_items === 0 && t.quiz_mistakes === 0 && t.conversations === 3 && t.messages === 6 && t.knowledge_bases === 1, JSON.stringify(t));
  const before = [snap(SB), usageOf(A), usageOf(B)];
  let r = await asService.rpc('delete_document', { p_user: A, p_doc: SB.docs.today });
  check("B's material named with A as the user: P0002, nothing changed, no ledger", r.error?.code === 'P0002' && snap(SB) === before[0] && usageOf(A) === before[1] && usageOf(B) === before[2], err(r));
  r = await asService.rpc('delete_document', { p_user: A, p_doc: null });
  check('a null material: 22004', r.error?.code === '22004', err(r));
}

// --- 7. no orphan anywhere ------------------------------------------------------------------
console.log('');
console.log('7. no orphan anywhere:');
{
  const orphans = one(`select json_build_object(
    'documents', (select count(*) from public.documents d where not exists (select 1 from public.knowledge_bases k where k.id = d.kb_id)),
    'chunks', (select count(*) from public.chunks c where not exists (select 1 from public.documents d where d.id = c.document_id) or not exists (select 1 from public.knowledge_bases k where k.id = c.kb_id)),
    'quizzes', (select count(*) from public.quizzes q where not exists (select 1 from public.documents d where d.id = q.document_id)),
    'quiz_items', (select count(*) from public.quiz_items i where not exists (select 1 from public.quizzes q where q.id = i.quiz_id)),
    'quiz_mistakes', (select count(*) from public.quiz_mistakes m where not exists (select 1 from public.quiz_items i where i.id = m.quiz_item_id)),
    'conversations', (select count(*) from public.conversations c where not exists (select 1 from public.knowledge_bases k where k.id = c.kb_id)),
    'messages', (select count(*) from public.messages m where not exists (select 1 from public.conversations c where c.id = m.conversation_id)))::text;`);
  check('every child row still has its parent (0 in all seven)', orphans === '{"documents" : 0, "chunks" : 0, "quizzes" : 0, "quiz_items" : 0, "quiz_mistakes" : 0, "conversations" : 0, "messages" : 0}', orphans);
}

// --- 8. the ledger: read, never written, by the student -------------------------------------
console.log('');
console.log('8. the ledger is the student\'s to read, not to write:');
{
  let r = await asA.from('usage_counters').select('removed_uploads').eq('day', DAY);
  check('A reads today\'s removed_uploads as todaysKeptUploads does: one row, 6', r.error === null && r.data?.length === 1 && r.data[0].removed_uploads === 6, err(r));
  r = await asA.from('usage_counters').select('removed_conversations').eq('user_id', A).gte('day', `${DAY.slice(0, 8)}01`);
  check("A reads the month's removed_conversations (kept as a record; nothing reads it since the conversation cap went): 4", r.error === null && r.data?.reduce((s, x) => s + x.removed_conversations, 0) === 4, err(r));
  r = await asB.from('usage_counters').select('removed_uploads').eq('day', DAY);
  check("B reads none of A's ledger", r.error === null && r.data?.length === 0, err(r));
  const before = usageOf(A);
  r = await asA.from('usage_counters').update({ removed_uploads: 0, removed_conversations: 0 }).eq('user_id', A).select();
  check('A UPDATEs their ledger to 0: 42501, unchanged', r.error?.code === '42501' && usageOf(A) === before, err(r));
  r = await asA.from('usage_counters').insert({ user_id: A, day: '2000-01-01', removed_uploads: 0 });
  check('A INSERTs a ledger row: 42501', r.error?.code === '42501' && usageOf(A) === before, err(r));
  r = await asA.from('usage_counters').delete().eq('user_id', A).select();
  check('A DELETEs their ledger: 42501, unchanged', r.error?.code === '42501' && usageOf(A) === before, err(r));
  r = await asService.from('usage_counters').update({ removed_uploads: -1 }).eq('user_id', A).select();
  check('even the server cannot store a negative count (usage_counters_removed_non_negative, 23514)', r.error?.code === '23514' && usageOf(A) === before, err(r));
}

// --- 9. account deletion --------------------------------------------------------------------
console.log('');
console.log('9. account deletion still takes everything, the ledger included:');
{
  const bSnap = snap(SB);
  admin(`delete from public.profiles where id = '${A}'; delete from auth.users where id = '${A}';`);
  const leftA = one(`select (select count(*) from public.knowledge_bases where user_id = '${A}') || '/' || (select count(*) from public.usage_counters where user_id = '${A}') || '/' || (select count(*) from public.quiz_mistakes where user_id = '${A}');`);
  check("A's account is deleted: no subject, no usage row, no mistake left; B's byte-identical", leftA === '0/0/0' && snap(SB) === bSnap, leftA);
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
