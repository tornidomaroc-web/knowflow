/**
 * Executable proof for big item 6, subject settings PR 1 of 2, DATABASE part:
 * supabase/migrations/20261203_subject_settings.sql on Supabase's own postgres
 * image with every migration of the manifest applied in order, and PostgREST
 * with a JWT secret made for the run (the harness of verify-mistakes-db.mjs).
 * Every write goes through PostgREST as the role a real client would use.
 *
 * The manifest is applied UP TO AND INCLUDING this migration and stops there:
 * the proof encodes #365's state, in which a student still deleted their own
 * subject. Big item 6b's PART B (20261205_subject_delete_revokes.sql) later
 * revokes that DELETE; its own proof is scripts/verify-subject-delete-db.mjs.
 *
 *   1. the migration's own VERIFY query answers its eleven expected lines, and
 *      a second run prints the same eleven (idempotent); its PRE-CHECK query,
 *      run before the migration, answers the pre-check rows the file lists;
 *   2. icon: A sets each of the eleven keys and null on their own subject;
 *      an unknown key ('rocket', '', 'BOOK', 'book') is refused by the CHECK
 *      (23514), on UPDATE and on INSERT; an insert with a key lands;
 *   3. name: A renames their own subject (60 characters lands, Arabic counted
 *      in characters, not bytes); 61 characters, '' and '   ' are refused
 *      (23514) on UPDATE and on INSERT;
 *   4. the column grants: A's UPDATE of created_at, language, description,
 *      user_id or id is refused (42501 permission denied for table) and the
 *      row is byte-identical; A's INSERT and DELETE still work as before;
 *   5. RLS: B's UPDATE of A's name or icon matches nothing and A's row stands;
 *      B reads none of A's subjects;
 *   6. anon: UPDATE of name or icon refused (42501 permission denied);
 *   7. cascades unchanged: the foreign keys on and to knowledge_bases are the
 *      ones main has; A deletes a subject and its material and conversation go;
 *      A's account deletion takes A's subjects; B's untouched.
 *
 * KF_SUBJECT_PLANT=skip leaves the migration out (main's schema); the proof
 * must then FAIL (the CI job asserts it), so it cannot pass without it.
 *
 * Requires Docker. Usage:
 *   node --experimental-strip-types scripts/verify-subject-settings-db.mjs
 */
import { createHmac, randomBytes } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { pullPinned } from './lib/pinned-image.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PG = 'kf-subject-verify-pg';
const PREST = 'kf-subject-verify-prest';
const NET = 'kf-subject-verify-net';
const PORT = 3993; // 3999 entitlement-read, 3998 entitlement-rls, 3997 public-grants, 3996 apple-iap-db, 3994 mistakes-db.
const MIGRATION = '20261203_subject_settings.sql';
const PLANT = process.env.KF_SUBJECT_PLANT ?? '';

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

// The foreign keys on and to knowledge_bases, as main has them (read on the
// fixture at 7c7101e): this migration must not move one.
const FKS_MAIN = 'chunks.chunks_kb_id_fkey:c, conversations.conversations_kb_id_fkey:c, documents.documents_kb_id_fkey:c, knowledge_bases.knowledge_bases_user_id_fkey:c';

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

let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(`${name}${detail ? `\n      ${detail}` : ''}`);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}
const err = (r) => (r.error ? `${r.error.code} ${r.error.message}` : `no error, data ${JSON.stringify(r.data)}`);

// --- the migration file's own queries ------------------------------------------------------
const migSql = readFileSync(resolvePath(ROOT, 'supabase/migrations', MIGRATION), 'utf8');
const migLines = migSql.split(/\r?\n/);
/** The commented query after the `-- <title>` line, up to the blank `--` line. */
function commentedQuery(title) {
  const s = migLines.findIndex((l) => l.startsWith(`-- ${title}`));
  const e = migLines.findIndex((l, i) => i > s && l.trim() === '--');
  return migLines.slice(s + 1, e).map((l) => l.replace(/^-- ?/, '')).join('\n');
}
/** The `--   key | value` rows after the line that starts with `head`. */
function listedRows(head) {
  const s = migLines.findIndex((l) => l.startsWith(head));
  const rows = [];
  for (const l of migLines.slice(s + 1)) {
    const m = /^--\s{3}(\S+)\s*\|\s(.*)$/.exec(l);
    if (!m) break;
    rows.push(`${m[1]}|${m[2] === '<null>' ? '' : m[2]}`);
  }
  return { line: migLines[s], rows };
}
const preSql = commentedQuery('PRE-CHECK');
const verifySql = commentedQuery('VERIFY');
const pre = listedRows('-- Pre-check rows (');
const ver = listedRows('-- Expected rows (');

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
let applied = 0;
let listed = false;
let preGot = null;
let reached = false;
for (const [file, action] of manifest) {
  if (reached) break; // stop after this migration: the state #365 shipped into
  if (file === MIGRATION && action === 'apply') listed = true;
  if (action !== 'apply') continue;
  if (file === MIGRATION) {
    // The pre-check, on main's schema, right before this migration (as the owner runs it).
    try {
      preGot = psqlAs('postgres', preSql).trim().split('\n');
    } catch (error) {
      preGot = [`ERROR ${String(error.stderr || error.message).split('\n')[0]}`];
    }
    reached = true;
    if (PLANT === 'skip') continue;
  }
  psqlAs('postgres', readFileSync(resolvePath(ROOT, 'supabase/migrations', file), 'utf8'));
  applied += 1;
}
console.log(`applied ${applied} migrations, up to and including ${MIGRATION} (${since()})`);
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

check(`supabase/migration-order.txt lists ${MIGRATION} as apply`, listed);

// --- 1. the migration's PRE-CHECK and VERIFY ------------------------------------------------
console.log('');
console.log(`1. ${MIGRATION}: its PRE-CHECK (before), its VERIFY (after) and a second run:`);
console.log('    PRE-CHECK on the fixture, main\'s schema (before the migration):');
for (const l of preGot ?? ['<not run>']) console.log('      ' + l);
check(`the pre-check header counts its ${pre.rows.length} rows`, pre.line === `-- Pre-check rows (${pre.rows.length}), as the fixture answers before this migration:`, pre.line);
check('the PRE-CHECK answers exactly the pre-check rows the file lists, in order (no breaking name, no column grant, authenticated holds table-wide UPDATE)',
  JSON.stringify(preGot) === JSON.stringify(pre.rows),
  `missing: ${pre.rows.filter((l) => !(preGot ?? []).includes(l)).join(' ; ')}\n        extra: ${(preGot ?? []).filter((l) => !pre.rows.includes(l)).join(' ; ')}`);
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
check(`the "Expected rows (N)" header counts the ${ver.rows.length} rows listed, and N is 11`, ver.line === `-- Expected rows (${ver.rows.length}):` && ver.rows.length === 11, ver.line);
check('the VERIFY query answers exactly the expected rows, in order', JSON.stringify(got1) === JSON.stringify(ver.rows),
  `missing: ${ver.rows.filter((l) => !got1.includes(l)).join(' ; ')}\n        extra: ${got1.filter((l) => !ver.rows.includes(l)).join(' ; ')}`);
let rerun = null;
if (PLANT !== 'skip') {
  try {
    psqlAs('postgres', migSql);
  } catch (error) {
    rerun = String(error.stderr || error.message).split('\n')[0];
  }
}
const got2 = readVerify();
check('a second run of the migration succeeds and prints the same eleven rows (idempotent)', PLANT !== 'skip' && rerun === null && JSON.stringify(got2) === JSON.stringify(ver.rows), rerun ?? got2.join(' ; '));
const fksNow = admin(`select string_agg(conrelid::regclass::text || '.' || conname || ':' || confdeltype::text, ', ' order by conrelid::regclass::text, conname) from pg_constraint where contype = 'f' and (conrelid = 'public.knowledge_bases'::regclass or confrelid = 'public.knowledge_bases'::regclass);`).trim();
check("the foreign keys on and to knowledge_bases are main's, every one on delete cascade", fksNow === FKS_MAIN, fksNow);

// --- fixtures -------------------------------------------------------------------------------
const A = '0000000a-0000-4000-8000-0000000a6601';
const B = '0000000b-0000-4000-8000-0000000a6601';
admin(`insert into auth.users (id, email, raw_user_meta_data) values ('${A}', 'a@example.invalid', '{"full_name":"A"}'), ('${B}', 'b@example.invalid', '{"full_name":"B"}');`);
const asA = clientFor(token(A));
const asB = clientFor(token(B));
const anon = clientFor(null);
const rowOf = (id) => admin(`select row_to_json(k)::text from public.knowledge_bases k where id = '${id}';`).trim();

// A's subject, created as the creation page does (src/app/[locale]/dashboard/knowledge/new/page.tsx).
let r = await asA.from('knowledge_bases').insert({ user_id: A, name: 'Biology', description: 'cells', language: 'en' }).select('id').single();
check('A creates a subject as the creation page does (insert user_id, name, description, language; returns id)', r.error === null && !!r.data?.id, err(r));
const kbA = r.data?.id;
r = await asB.from('knowledge_bases').insert({ user_id: B, name: 'Chemistry' }).select('id').single();
const kbB = r.data?.id;
check('B creates a subject of their own', r.error === null && !!kbB, err(r));

// --- 2. icon --------------------------------------------------------------------------------
console.log('');
console.log('2. icon: the eleven keys and null land on the student\'s own subject; anything else is refused:');
const keysMod = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/subject-icons.ts')).href);
const landed = [];
for (const key of keysMod.SUBJECT_ICON_KEYS) {
  const res = await asA.from('knowledge_bases').update({ icon: key }).eq('id', kbA).select('icon');
  if (res.error === null && res.data?.length === 1 && res.data[0].icon === key) landed.push(key);
  else console.log(`        ${key}: ${err(res)}`);
}
check(`A sets each of the ${keysMod.SUBJECT_ICON_KEYS.length} keys on their own subject, and reads it back`, landed.length === keysMod.SUBJECT_ICON_KEYS.length && landed.length === 11, landed.join(','));
r = await asA.from('knowledge_bases').update({ icon: null }).eq('id', kbA).select('icon');
check('A sets icon null (back to the book): fine', r.error === null && r.data?.length === 1 && r.data[0].icon === null, err(r));
await asA.from('knowledge_bases').update({ icon: 'maths' }).eq('id', kbA);
for (const bad of ['rocket', '', 'BOOK', 'book', 'Maths', 'maths ']) {
  const before = rowOf(kbA);
  const res = await asA.from('knowledge_bases').update({ icon: bad }).eq('id', kbA).select('icon');
  check(`A sets icon ${JSON.stringify(bad)}: refused by knowledge_bases_icon_check (23514), the row unchanged`,
    res.error?.code === '23514' && /knowledge_bases_icon_check/.test(res.error.message) && rowOf(kbA) === before, err(res));
}
r = await asA.from('knowledge_bases').insert({ user_id: A, name: 'Physics', icon: 'physics' }).select('id, icon').single();
check("A creates a subject with icon 'physics': lands", r.error === null && r.data?.icon === 'physics', err(r));
const kbA2 = r.data?.id;
r = await asA.from('knowledge_bases').insert({ user_id: A, name: 'Rockets', icon: 'rocket' });
check("A creates a subject with icon 'rocket': refused (23514)", r.error?.code === '23514', err(r));
r = await asA.from('knowledge_bases').insert({ user_id: A, name: 'Plain' }).select('icon').single();
check('a subject created with no icon has icon null (the book; what every subject today has)', r.error === null && r.data?.icon === null, err(r));

// --- 3. name --------------------------------------------------------------------------------
console.log('');
console.log('3. name: 1 to 60 characters, not blank, on update and on insert:');
const n60 = 'n'.repeat(60);
r = await asA.from('knowledge_bases').update({ name: n60 }).eq('id', kbA).select('name');
check('A renames their own subject to 60 characters: lands', r.error === null && r.data?.[0]?.name === n60, err(r));
// 60 Arabic letters (U+0628) are 120 bytes in UTF-8: char_length counts characters.
const ar60 = 'ب'.repeat(60);
r = await asA.from('knowledge_bases').update({ name: ar60 }).eq('id', kbA).select('name');
check('A renames to 60 Arabic letters (120 bytes): lands (characters, not bytes)', r.error === null && r.data?.[0]?.name === ar60, err(r));
r = await asA.from('knowledge_bases').update({ name: 'Biology' }).eq('id', kbA).select('name');
check('A renames back to "Biology": lands', r.error === null && r.data?.[0]?.name === 'Biology', err(r));
for (const [label, bad] of [['61 characters', 'n'.repeat(61)], ['61 Arabic letters', 'ب'.repeat(61)], ['an empty name', ''], ['three spaces', '   '], ['"a" and 100 spaces', 'a' + ' '.repeat(100)]]) {
  const before = rowOf(kbA);
  const res = await asA.from('knowledge_bases').update({ name: bad }).eq('id', kbA).select('name');
  check(`A renames to ${label}: refused by knowledge_bases_name_length (23514), the row unchanged`,
    res.error?.code === '23514' && /knowledge_bases_name_length/.test(res.error.message) && rowOf(kbA) === before, err(res));
}
for (const [label, bad] of [['61 characters', 'n'.repeat(61)], ['three spaces', '   ']]) {
  const res = await asA.from('knowledge_bases').insert({ user_id: A, name: bad });
  check(`A creates a subject named ${label}: refused (23514)`, res.error?.code === '23514' && /knowledge_bases_name_length/.test(res.error.message), err(res));
}
r = await asA.from('knowledge_bases').update({ name: 'Biology 2', icon: 'science' }).eq('id', kbA).select('name, icon');
check('A writes name and icon in one update (the PR 2 sheet): lands', r.error === null && r.data?.[0]?.name === 'Biology 2' && r.data[0].icon === 'science', err(r));

// --- 4. the column grants -------------------------------------------------------------------
console.log('');
console.log('4. the column grants: name and icon only; every other column refused, the row byte-identical:');
const denied = (res) => res.error?.code === '42501' && /permission denied for table knowledge_bases/.test(res.error.message);
for (const [col, value] of [['created_at', '2020-01-01T00:00:00Z'], ['language', 'xx'], ['description', 'changed'], ['user_id', B], ['id', '00000000-0000-4000-8000-000000000066']]) {
  const before = rowOf(kbA);
  const res = await asA.from('knowledge_bases').update({ [col]: value }).eq('id', kbA).select('id');
  check(`A updates their own subject's ${col}: 42501 permission denied for table knowledge_bases, the row byte-identical`, denied(res) && rowOf(kbA) === before, err(res));
}
{
  const before = rowOf(kbA);
  const res = await asA.from('knowledge_bases').update({ name: 'Sneaky', created_at: '2020-01-01T00:00:00Z' }).eq('id', kbA).select('id');
  check('A updates name together with created_at: the whole statement refused (42501), the name NOT changed', denied(res) && rowOf(kbA) === before, err(res));
}
r = await asA.from('knowledge_bases').upsert({ id: kbA, user_id: A, name: 'Upserted', language: 'ar' }).select('id');
check('A upserts over their own subject naming language: refused (42501; an upsert updates every column it names)', denied(r), err(r));
r = await asA.from('knowledge_bases').select('id, name, description, language, created_at, icon').eq('id', kbA);
check('A still reads every column of their own subject (SELECT untouched)', r.error === null && r.data?.length === 1 && r.data[0].name === 'Biology 2', err(r));
r = await asA.from('knowledge_bases').delete().eq('id', kbA2).select('id');
check('A still deletes their own subject (DELETE untouched)', r.error === null && r.data?.length === 1, err(r));

// --- 5. RLS between students ----------------------------------------------------------------
console.log('');
console.log("5. RLS: B cannot touch A's subject:");
{
  const before = rowOf(kbA);
  let res = await asB.from('knowledge_bases').update({ name: 'Hijacked' }).eq('id', kbA).select('id');
  check("B renames A's subject: matches nothing, A's row byte-identical", res.error === null && res.data.length === 0 && rowOf(kbA) === before, err(res));
  res = await asB.from('knowledge_bases').update({ icon: 'computing' }).eq('id', kbA).select('id');
  check("B sets the icon of A's subject: matches nothing, A's row byte-identical", res.error === null && res.data.length === 0 && rowOf(kbA) === before, err(res));
  res = await asB.from('knowledge_bases').select('id').eq('id', kbA);
  check("B reads none of A's subjects", res.error === null && res.data.length === 0, err(res));
  res = await asB.from('knowledge_bases').update({ icon: 'islamic' }).eq('id', kbB).select('icon');
  check('B sets the icon of their own subject: lands', res.error === null && res.data?.[0]?.icon === 'islamic', err(res));
}

// --- 6. anon --------------------------------------------------------------------------------
console.log('');
console.log('6. anon: no update of name or icon:');
{
  const before = rowOf(kbA);
  let res = await anon.from('knowledge_bases').update({ name: 'anon' }).eq('id', kbA).select('id');
  check('anon UPDATE of name: 42501 permission denied for table knowledge_bases', denied(res) && rowOf(kbA) === before, err(res));
  res = await anon.from('knowledge_bases').update({ icon: 'maths' }).eq('id', kbA).select('id');
  check('anon UPDATE of icon: 42501 permission denied for table knowledge_bases', denied(res) && rowOf(kbA) === before, err(res));
}

// --- 7. cascades unchanged --------------------------------------------------------------------
console.log('');
console.log('7. cascades unchanged:');
const kbA3 = admin(`insert into public.knowledge_bases (user_id, name) values ('${A}', 'Gone') returning id;`).trim().split('\n')[0];
await asA.from('knowledge_bases').update({ icon: 'social' }).eq('id', kbA3);
admin(`insert into public.documents (kb_id, filename) values ('${kbA3}', 'g.txt'); insert into public.conversations (kb_id, user_id) values ('${kbA3}', '${A}');`);
r = await asA.from('knowledge_bases').delete().eq('id', kbA3).select('id');
const left = admin(`select (select count(*) from public.documents where kb_id = '${kbA3}') || '/' || (select count(*) from public.conversations where kb_id = '${kbA3}');`).trim();
check('A deletes a subject (icon social): its material and its conversation go with it (on delete cascade)', r.error === null && r.data?.length === 1 && left === '0/0', `${err(r)} left ${left}`);
const bBefore = rowOf(kbB);
// As account deletion does in this schema: the profile first, then the auth user.
admin(`delete from public.profiles where id = '${A}'; delete from auth.users where id = '${A}';`);
const aLeft = admin(`select count(*) from public.knowledge_bases where user_id = '${A}';`).trim();
check("A's account is deleted: none of A's subjects remains, B's byte-identical", aLeft === '0' && rowOf(kbB) === bBefore, `${aLeft} left`);

// --- 8. the NOT VALID branch: a name that already breaks the bound -----------------------
console.log('');
console.log('8. production already holds a name over 60: the migration still applies, NOT VALID, and nothing is rewritten:');
if (PLANT !== 'skip') {
  const long = 'L'.repeat(70);
  // Main's state for that row: no name check (dropped here), a 70-character name written before it.
  admin(`alter table public.knowledge_bases drop constraint knowledge_bases_name_length; update public.knowledge_bases set name = '${long}' where id = '${kbB}';`);
  let reErr = null;
  let notice = '';
  const res = spawnSync('docker', ['exec', '-i', PG, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: migSql, encoding: 'utf8' });
  if (res.status !== 0) reErr = (res.stderr || '').split('\n')[0];
  notice = (res.stderr || '').split('\n').find((l) => /NOT VALID/.test(l)) ?? '';
  const nameRow = readVerify().find((l) => l.startsWith('name_check|')) ?? '';
  check('the migration applies without error over a 70-character name and says so in a NOTICE (1 name)',
    reErr === null && /left NOT VALID: 1 existing name/.test(notice), reErr ?? notice);
  check('VERIFY reads name_check ... validated=false', nameRow.endsWith(' validated=false'), nameRow);
  check('the 70-character name is untouched (nothing truncated)', admin(`select char_length(name) from public.knowledge_bases where id = '${kbB}';`).trim() === '70');
  let rr = await asB.from('knowledge_bases').update({ icon: 'maths' }).eq('id', kbB).select('icon');
  check('its owner changes only the icon: refused (23514), every UPDATE re-checks the whole row (the cost of NOT VALID)', rr.error?.code === '23514' && /knowledge_bases_name_length/.test(rr.error.message), err(rr));
  rr = await asB.from('knowledge_bases').update({ name: 'Chemistry', icon: 'chemistry' }).eq('id', kbB).select('name, icon');
  check('its owner shortens the name and sets the icon in one update: lands', rr.error === null && rr.data?.[0]?.name === 'Chemistry' && rr.data[0].icon === 'chemistry', err(rr));
  psqlAs('postgres', migSql);
  const after = readVerify();
  check('the migration run again once no name breaks it: validated=true, and every VERIFY row is the expected one again', JSON.stringify(after) === JSON.stringify(ver.rows.map((l) => (l.startsWith('rows_with_icon|') ? 'rows_with_icon|1' : l))), after.join(' ; '));
} else {
  check('section 8 needs the migration (PLANT=skip)', false);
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
