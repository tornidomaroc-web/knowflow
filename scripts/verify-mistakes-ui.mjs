// verify-mistakes-ui.mjs — G3 (spaced review of quiz mistakes), PR 2 of 2, UI half.
//
// Proves, with no network, no database and no model call, against the REAL
// modules (transpiled by scripts/lib/tsx-hooks.mjs):
//
//   A. POST /api/mistakes/submit, the real route, over a stateful in-memory
//      quiz_mistakes / quiz_items table that applies every filter the route
//      sends (eq, in, lte) at the moment a write resolves:
//       1. the 400s (bad JSON, no answers, too many) and the 401 (no read);
//       2. RIGHT moves: stage 0 -> 1 due +3, 1 -> 2 due +7, 2 -> 3 due +14,
//          each write conditional on the stage read and on still being due;
//       3. the LAST stage deletes (stage 3 right -> the row is gone);
//       4. WRONG resets: stage 2 -> 0 due +1, last_wrong_at = now;
//       5. UNATTEMPTED (null, absent pick, out of range) changes nothing and
//          reveals nothing;
//       6. NOT DUE is ignored (due tomorrow, or no row at all): no result,
//          no write;
//       7. a REPLAY of the same body is idempotent: graded nothing, wrote nothing;
//       8. the TWO-TAB RACE: two submits that both read stage 0 advance the
//          item exactly once;
//       9. correct_index only on attempted items; the study event once, only
//          with an attempt, started with the writes; fail-open on a write
//          error; a non-uuid id never reaches a query; today from kf_tz;
//      10. the source: no AI, allowance, limit or consent import; isAttempted
//          from quiz-grading; Server-Timing; no GET.
//   B. THE TIME ZONE FIX: the streak's day comes from Node's tz data
//      (src/lib/local-day.ts), the same function as the mistakes, never from
//      Postgres zone names: no RPC is called; Casablanca 23:30Z is the SAME day
//      for the streak and for the mistakes; the walk (grace window, one day per
//      day, gaps, paging); null when not measured; the default zone.
//   C. isAttempted is defined once and both grading routes import it.
//   D. correct_index is never sent before grading: the review screen's read
//      and every file of the screen hold no correct_index; the read drops one
//      even if the database returned it; no rating code on the screen.
//   E. The home card: null and 0 draw today's home exactly; the plural forms
//      (ar 0/1/2/3/11/100/111, en 0/1/2); the card outside the two-up row,
//      which keeps its two cards; countDueMistakes.
//   F. QuizItems is the one question list: QuizSection and the review both
//      draw it. F2 (#364 fix): in the review, the app's words in a card take
//      the app's lang and dir, the quoted answer the item's, in a <bdi>; the
//      quiz (no `lang`) draws no lang, dir or isolate. F2 is RED on 632138b.
//
// RED ON 86c1e41 (main before this change): A, B (an RPC is called and the
// 23:30Z study is not counted), D, E and F fail; the modules do not exist.
//
// Tier 0. Run: node --experimental-strip-types scripts/verify-mistakes-ui.mjs

import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath, relative } from 'node:path';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => (existsSync(resolvePath(ROOT, p)) ? readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n') : '');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

let pass = 0;
const failures = [];
const realLog = console.log;
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(name);
  realLog(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}

// --- the in-memory database the route talks to ---------------------------------------
const S = {
  user: 'user-A',
  tz: 'Africa/Casablanca',
  mistakes: [],
  items: [],
  log: [], // every query: { table, verb, filters, at }
  events: [], // ['start'|'end', name]
  studyEvents: [],
  failWrites: false,
};
globalThis.__mu = S;

const DB = `
const S = () => globalThis.__mu;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function matches(row, filters) {
  return filters.every(([op, col, v]) => {
    if (op === 'eq') return row[col] === v;
    if (op === 'in') return v.includes(row[col]);
    if (op === 'lte') return row[col] <= v;
    if (op === 'lt') return row[col] < v;
    return true;
  });
}
function chain(table) {
  const q = { table, verb: 'select', cols: '', opts: null, filters: [], patch: null };
  const run = async () => {
    const name = table + ':' + q.verb;
    S().events.push(['start', name]);
    const entry = { table, verb: q.verb, cols: q.cols, filters: q.filters.map((f) => f.slice()), patch: q.patch };
    S().log.push(entry);
    await wait(15);
    S().events.push(['end', name]);
    const rows = table === 'quiz_mistakes' ? S().mistakes : S().items;
    if (q.verb === 'select') {
      const hit = rows.filter((r) => matches(r, q.filters)).map((r) => ({ ...r }));
      return { data: hit, error: null };
    }
    if (S().failWrites) return { data: null, error: { code: '42501', message: 'denied' } };
    const hit = rows.filter((r) => matches(r, q.filters));
    if (q.verb === 'update') for (const r of hit) Object.assign(r, q.patch);
    if (q.verb === 'delete') S().mistakes = S().mistakes.filter((r) => !hit.includes(r));
    entry.matched = hit.length;
    return { data: null, error: null };
  };
  const c = {
    select(cols, opts) { q.cols = cols; q.opts = opts || null; return c; },
    update(patch) { q.verb = 'update'; q.patch = patch; return c; },
    delete() { q.verb = 'delete'; return c; },
    eq(col, v) { q.filters.push(['eq', col, v]); return c; },
    in(col, v) { q.filters.push(['in', col, v]); return c; },
    lte(col, v) { q.filters.push(['lte', col, v]); return c; },
    lt(col, v) { q.filters.push(['lt', col, v]); return c; },
    order() { return c; },
    limit() { return c; },
    then(res, rej) { return run().then(res, rej); },
  };
  return c;
}
export async function createClient() {
  return {
    auth: { getUser: async () => { await wait(5); return { data: { user: S().user ? { id: S().user } : null } }; } },
    from: (table) => chain(table),
    rpc: async (fn) => { S().log.push({ table: 'rpc', verb: fn }); return { data: null, error: { message: 'no rpc in this proof' } }; },
  };
}`;
const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200, headers: { 'content-type': 'application/json' } }); },
};`;
const NEXT_HEADERS = `
export async function cookies() {
  const tz = globalThis.__mu.tz;
  return { get: (n) => (n === 'kf_tz' && tz !== undefined ? { name: n, value: tz } : undefined), getAll: () => [] };
}
export async function headers() { return new Headers(); }`;
const STUDY_EVENTS = `
export async function recordStudyEvent(_s, kind) {
  const S = globalThis.__mu;
  S.events.push(['start', 'event:' + kind]);
  S.studyEvents.push(kind);
  await new Promise((r) => setTimeout(r, 15));
  S.events.push(['end', 'event:' + kind]);
}`;

installTsxHooks(ROOT, {
  'next/server': NEXT_SERVER,
  'next/headers': NEXT_HEADERS,
  '@/lib/supabase/server': DB,
  '@/lib/study-events': STUDY_EVENTS,
});
console.error = () => {};
console.warn = () => {};

const load = async (p) => {
  try {
    return await import(pathToFileURL(resolvePath(ROOT, p)).href);
  } catch (e) {
    return { __error: String(e && e.message ? e.message : e).split('\n')[0] };
  }
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const local = await load('src/lib/local-day.ts');
const sch = await load('src/lib/mistakes/schedule.ts');
const today = (tz = 'Africa/Casablanca') => (sch.localDay ? sch.localDay(new Date(), tz) : '');
const plus = (d, n) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };

// =====================================================================================
realLog('A. POST /api/mistakes/submit (the real route):');
const route = await load('src/app/api/mistakes/submit/route.ts');
check('A0 the route module loads and exports POST', typeof route.POST === 'function', route.__error ?? 'no POST');

const ID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const OPTS = ['a', 'b', 'c', 'd'];
function seed(rows) {
  S.mistakes = rows.map(([n, stage, due]) => ({ user_id: 'user-A', quiz_item_id: ID(n), stage, due_on: due, last_wrong_at: 'old', updated_at: 'old' }));
  S.items = rows.map(([n]) => ({ id: ID(n), question: `q${n}`, options: OPTS, correct_index: n % 4 }));
  S.log = []; S.events = []; S.studyEvents = []; S.failWrites = false; S.user = 'user-A'; S.tz = 'Africa/Casablanca';
}
async function post(body, raw = false) {
  if (typeof route.POST !== 'function') return { status: 0, json: null };
  const req = new Request('http://x/api/mistakes/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: raw ? body : JSON.stringify(body) });
  const res = await route.POST(req);
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json };
}
const row = (n) => S.mistakes.find((r) => r.quiz_item_id === ID(n)) ?? null;
const writes = () => S.log.filter((l) => l.verb === 'update' || l.verb === 'delete');
const res1 = (r, n) => (r.json?.results ?? []).find((x) => x.item_id === ID(n));

{
  seed([[1, 0, today()]]);
  check('A1 invalid JSON -> 400', (await post('{', true)).status === 400);
  check('A1 no answers -> 400', (await post({})).status === 400);
  check('A1 more than 200 answers -> 400', (await post({ answers: Array.from({ length: 201 }, () => ({ item_id: ID(1), selected_index: 0 })) })).status === 400);
  S.user = null; S.log = [];
  const r = await post({ answers: [{ item_id: ID(1), selected_index: 1 }] });
  check('A1 no session -> 401, and nothing read', r.status === 401 && S.log.length === 0, JSON.stringify(S.log));
}

// 2. right moves, with the conditional write.
for (const [stage, add, want] of [[0, 3, 1], [1, 7, 2], [2, 14, 3]]) {
  seed([[1, stage, today()]]);
  const r = await post({ answers: [{ item_id: ID(1), selected_index: 1 }] }); // ID(1): correct_index 1
  const w = writes()[0];
  check(`A2 right at stage ${stage} -> stage ${want}, due today + ${add}`, r.status === 200 && row(1)?.stage === want && row(1)?.due_on === plus(today(), add), JSON.stringify(row(1)));
  check(`A2 the stage-${stage} write is conditional on the stage read and on still being due`,
    !!w && w.verb === 'update' && w.filters.some((f) => eq(f, ['eq', 'stage', stage])) && w.filters.some((f) => eq(f, ['lte', 'due_on', today()])) && w.filters.some((f) => eq(f, ['eq', 'user_id', 'user-A'])) && w.filters.some((f) => eq(f, ['eq', 'quiz_item_id', ID(1)])),
    JSON.stringify(w));
  check(`A2 a right answer does not touch last_wrong_at (stage ${stage})`, row(1)?.last_wrong_at === 'old');
  check(`A2 the grade: 1 / 1, correct_index revealed (stage ${stage})`, r.json?.score === 1 && r.json?.total === 1 && res1(r, 1)?.is_correct === true && res1(r, 1)?.correct_index === 1, JSON.stringify(r.json));
}

// 3. the last stage deletes.
{
  seed([[1, 3, today()]]);
  const r = await post({ answers: [{ item_id: ID(1), selected_index: 1 }] });
  const w = writes()[0];
  check('A3 right at stage 3 (the 4th right) -> the row is deleted', r.status === 200 && row(1) === null && S.mistakes.length === 0);
  check('A3 the delete is conditional on stage 3 and still due', !!w && w.verb === 'delete' && w.filters.some((f) => eq(f, ['eq', 'stage', 3])) && w.filters.some((f) => eq(f, ['lte', 'due_on', today()])), JSON.stringify(w));
}

// 4. wrong resets.
{
  seed([[1, 2, plus(today(), -3)]]);
  const before = Date.now();
  const r = await post({ answers: [{ item_id: ID(1), selected_index: 3 }] });
  const lw = row(1)?.last_wrong_at;
  check('A4 wrong at stage 2 (overdue) -> stage 0, due today + 1', row(1)?.stage === 0 && row(1)?.due_on === plus(today(), 1), JSON.stringify(row(1)));
  check('A4 wrong sets last_wrong_at to now', typeof lw === 'string' && Math.abs(Date.parse(lw) - before) < 5000, String(lw));
  check('A4 a wrong attempt reveals the key (correct_index 1, picked 3)', res1(r, 1)?.is_correct === false && res1(r, 1)?.correct_index === 1 && res1(r, 1)?.selected_index === 3, JSON.stringify(r.json));
}

// 5. unattempted changes nothing.
for (const [label, ans] of [['null', { item_id: ID(1), selected_index: null }], ['out of range 9', { item_id: ID(1), selected_index: 9 }], ['-1', { item_id: ID(1), selected_index: -1 }], ['2.5', { item_id: ID(1), selected_index: 2.5 }]]) {
  seed([[1, 1, today()]]);
  const r = await post({ answers: [ans] });
  check(`A5 unattempted (${label}): row unchanged, no write, no key`, eq(row(1), { user_id: 'user-A', quiz_item_id: ID(1), stage: 1, due_on: today(), last_wrong_at: 'old', updated_at: 'old' }) && writes().length === 0 && res1(r, 1) && !('correct_index' in res1(r, 1)) && res1(r, 1).is_correct === false, JSON.stringify({ row: row(1), r: r.json }));
  check(`A5 unattempted (${label}): no study event`, S.studyEvents.length === 0, JSON.stringify(S.studyEvents));
}

// 6. not due, or no row.
{
  seed([[1, 0, today()], [2, 1, plus(today(), 1)]]);
  S.items.push({ id: ID(3), question: 'q3', options: OPTS, correct_index: 3 }); // an item with no mistake row
  const r = await post({ answers: [{ item_id: ID(1), selected_index: 1 }, { item_id: ID(2), selected_index: 0 }, { item_id: ID(3), selected_index: 0 }] });
  check('A6 only the due item is graded (total 1)', r.json?.total === 1 && (r.json?.results ?? []).length === 1 && !!res1(r, 1), JSON.stringify(r.json));
  check('A6 the item due tomorrow is untouched', row(2)?.stage === 1 && row(2)?.due_on === plus(today(), 1) && row(2)?.updated_at === 'old', JSON.stringify(row(2)));
  check('A6 an item with no mistake row creates nothing and reveals nothing', !S.mistakes.some((m) => m.quiz_item_id === ID(3)) && !res1(r, 3));
  const due = S.log.find((l) => l.table === 'quiz_mistakes' && l.verb === 'select');
  check('A6 the due read: own rows, these ids, due_on <= today', !!due && due.filters.some((f) => eq(f, ['eq', 'user_id', 'user-A'])) && due.filters.some((f) => f[0] === 'in' && f[1] === 'quiz_item_id') && due.filters.some((f) => eq(f, ['lte', 'due_on', today()])), JSON.stringify(due));
  const key = S.log.find((l) => l.table === 'quiz_items');
  check('A6 the answer key is read for the due items only', !!key && eq(key.filters, [['in', 'id', [ID(1)]]]), JSON.stringify(key));
}

// 7. replay.
{
  seed([[1, 0, today()], [2, 2, today()]]);
  const body = { answers: [{ item_id: ID(1), selected_index: 1 }, { item_id: ID(2), selected_index: 0 }] };
  const first = await post(body);
  const after = JSON.stringify(S.mistakes);
  S.log = []; S.studyEvents = [];
  const again = await post(body);
  check('A7 the first submit grades both (1 right, 1 wrong)', first.json?.total === 2 && first.json?.score === 1, JSON.stringify(first.json));
  check('A7 a replay grades nothing (total 0) and writes nothing', again.status === 200 && again.json?.total === 0 && writes().length === 0 && !S.log.some((l) => l.table === 'quiz_items'), JSON.stringify({ again: again.json, log: S.log }));
  check('A7 a replay leaves every row as the first submit left it', JSON.stringify(S.mistakes) === after);
  check('A7 a replay records no study event', S.studyEvents.length === 0);
}

// 8. two tabs.
for (const [label, pick, want] of [['right', 1, 1], ['wrong', 2, 0]]) {
  seed([[1, 0, today()]]);
  const body = { answers: [{ item_id: ID(1), selected_index: pick }] };
  const [a, b] = await Promise.all([post(body), post(body)]);
  const reads = S.log.filter((l) => l.table === 'quiz_mistakes' && l.verb === 'select').length;
  const ws = writes();
  check(`A8 two tabs (${label}): both read the row as due before either wrote`, reads === 2 && a.status === 200 && b.status === 200, JSON.stringify(S.log.map((l) => l.verb)));
  check(`A8 two tabs (${label}): two conditional writes sent, exactly one matched`, ws.length === 2 && ws.filter((w) => w.matched === 1).length === 1 && ws.filter((w) => w.matched === 0).length === 1, JSON.stringify(ws.map((w) => w.matched)));
  check(`A8 two tabs (${label}): the item moved once (stage ${want}, due ${label === 'right' ? '+3' : '+1'})`, row(1)?.stage === want && row(1)?.due_on === plus(today(), label === 'right' ? 3 : 1), JSON.stringify(row(1)));
}

// 9. the event, the key, fail-open, ids, the zone.
{
  seed([[1, 0, today()], [2, 0, today()]]);
  const r = await post({ answers: [{ item_id: ID(1), selected_index: 1 }, { item_id: ID(2), selected_index: null }] });
  check('A9 one attempt -> one quiz_submitted event', eq(S.studyEvents, ['quiz_submitted']), JSON.stringify(S.studyEvents));
  const evStart = S.events.findIndex((e) => e[0] === 'start' && e[1] === 'event:quiz_submitted');
  const wStart = S.events.findIndex((e) => e[0] === 'start' && e[1] === 'quiz_mistakes:update');
  const firstEnd = S.events.findIndex((e, i) => i > Math.min(evStart, wStart) && e[0] === 'end' && (e[1] === 'event:quiz_submitted' || e[1] === 'quiz_mistakes:update'));
  check('A9 the study event and the writes start together (neither waits for the other)', evStart >= 0 && wStart >= 0 && Math.max(evStart, wStart) < firstEnd, JSON.stringify(S.events));
  check('A9 correct_index only on the attempted item', res1(r, 1)?.correct_index === 1 && res1(r, 2) && !('correct_index' in res1(r, 2)), JSON.stringify(r.json));

  seed([[1, 0, today()]]);
  const ok = await post({ answers: [{ item_id: ID(1), selected_index: 0 }] });
  seed([[1, 0, today()]]);
  S.failWrites = true;
  const failed = await post({ answers: [{ item_id: ID(1), selected_index: 0 }] });
  check('A9 fail-open: a write error leaves the status and the grade byte-identical', failed.status === 200 && JSON.stringify(failed.json) === JSON.stringify(ok.json), JSON.stringify({ ok: ok.json, failed: failed.json }));

  seed([[1, 0, today()]]);
  await post({ answers: [{ item_id: "x'; drop table quiz_mistakes; --", selected_index: 0 }, { item_id: 42, selected_index: 0 }, { item_id: ID(1), selected_index: 1 }] });
  const ins = S.log.filter((l) => l.filters?.some((f) => f[0] === 'in')).flatMap((l) => l.filters.filter((f) => f[0] === 'in').flatMap((f) => f[2]));
  check('A9 a non-uuid item_id never reaches a query', ins.length > 0 && ins.every((v) => /^[0-9a-f-]{36}$/.test(v)), JSON.stringify(ins));

  seed([[1, 0, today()]]);
  S.items = [];
  S.mistakes = [];
  const all = await post({ answers: [] });
  check('A9 an empty answers list -> 200, nothing graded, nothing read', all.status === 200 && all.json?.total === 0 && S.log.length === 0, JSON.stringify({ r: all.json, log: S.log }));

  // The zone: a row due on Kiritimati's today (UTC+14) is due with that cookie,
  // and not with Pago Pago's (UTC-11), whose day is always one earlier.
  const kiri = today('Pacific/Kiritimati');
  seed([[1, 0, kiri]]);
  S.tz = 'Pacific/Pago_Pago';
  const west = await post({ answers: [{ item_id: ID(1), selected_index: 1 }] });
  check('A9 today comes from kf_tz: not yet due in Pago Pago', west.json?.total === 0 && row(1)?.stage === 0, JSON.stringify(west.json));
  S.tz = 'Pacific/Kiritimati';
  S.log = [];
  const east = await post({ answers: [{ item_id: ID(1), selected_index: 1 }] });
  check('A9 today comes from kf_tz: due in Kiritimati, moved to stage 1 due +3 there', east.json?.total === 1 && row(1)?.stage === 1 && row(1)?.due_on === plus(kiri, 3), JSON.stringify({ r: east.json, row: row(1) }));
  seed([[1, 0, today('Africa/Casablanca')]]);
  S.tz = undefined;
  const none = await post({ answers: [{ item_id: ID(1), selected_index: 1 }] });
  check('A9 no kf_tz cookie -> the default zone (Africa/Casablanca)', none.json?.total === 1, JSON.stringify(none.json));
}

// 10. the source.
{
  const src = read('src/app/api/mistakes/submit/route.ts');
  const code = stripComments(src);
  check('A10 no model, allowance, limit or consent: no such import', !/ai-consent|ai-allowance|enforceLimit|checkAiAllowance|rate-limit|@\/lib\/limits|anthropic|claude|voyage|embed/i.test(code), (code.match(/import .*$/gm) || []).join(' | '));
  check('A10 isAttempted imported from @/lib/quiz-grading', /import\s*\{[^}]*\bisAttempted\b[^}]*\}\s*from\s*'@\/lib\/quiz-grading'/.test(src));
  check('A10 Server-Timing wraps the handler', /export const POST = withServerTiming\(handlePOST\)/.test(src));
  check('A10 the route exports no GET (no read of items outside grading)', !/export (const|async function|function) GET\b/.test(src));
  const apiDir = resolvePath(ROOT, 'src/app/api/mistakes');
  const files = existsSync(apiDir) ? readdirSync(apiDir, { recursive: true }).map(String).filter((f) => f.endsWith('.ts')) : [];
  check('A10 the only route under /api/mistakes is submit', eq(files.map((f) => f.replace(/\\/g, '/')), ['submit/route.ts']), files.join(', '));
}

// =====================================================================================
realLog('B. The streak\'s day comes from Node\'s tz data (src/lib/local-day.ts), not Postgres:');
const streak = await load('src/lib/streak.ts');
function fakeEvents(instants, opts = {}) {
  const calls = [];
  const client = {
    rpc: (fn, args) => { calls.push({ rpc: fn, args }); return Promise.resolve({ data: 99, error: null }); },
    from: (table) => {
      const q = { table, filters: [], order: null, limit: null };
      const c = {
        select: (cols) => { q.cols = cols; return c; },
        eq: (col, v) => { q.filters.push(['eq', col, v]); return c; },
        lt: (col, v) => { q.filters.push(['lt', col, v]); return c; },
        order: (col, o) => { q.order = [col, o]; return c; },
        limit: (n) => { q.limit = n; return c; },
        then: (res, rej) => {
          calls.push(q);
          if (opts.error) return Promise.resolve({ data: null, error: { message: 'down' } }).then(res, rej);
          if (opts.throws) return Promise.reject(new Error('net')).then(res, rej);
          const lt = q.filters.find((f) => f[0] === 'lt');
          const rows = instants.slice().sort((a, b) => (a < b ? 1 : -1)).filter((t) => !lt || t < lt[2]).slice(0, q.limit ?? 1e9).map((t) => ({ occurred_at: t }));
          return Promise.resolve({ data: rows, error: null }).then(res, rej);
        },
      };
      return c;
    },
  };
  return { client, calls };
}
const haveStreak = typeof streak.getCurrentStreak === 'function';
const st = async (instants, tz, now, opts) => {
  const f = fakeEvents(instants, opts);
  if (!haveStreak) return { v: 'missing', calls: f.calls };
  const v = await streak.getCurrentStreak(f.client, 'user-A', tz, new Date(now));
  return { v, calls: f.calls };
};
{
  const r = await st(['2026-12-01T10:00:00Z'], 'Africa/Casablanca', '2026-12-01T12:00:00Z');
  check('B1 no RPC is called (current_streak buckets in Postgres zone names)', r.calls.length > 0 && !r.calls.some((c) => c.rpc), JSON.stringify(r.calls));
  const q = r.calls.find((c) => c.table);
  check('B1 it reads study_events: occurred_at, own rows (user_id), newest first, one page', !!q && q.table === 'study_events' && q.cols === 'occurred_at' && q.filters.some((f) => eq(f, ['eq', 'user_id', 'user-A'])) && eq(q.order, ['occurred_at', { ascending: false }]) && q.limit === streak.STREAK_PAGE, JSON.stringify(q));
}
// THE DEFECT, 2026-12-01: Postgres says Casablanca is UTC+1, Node on Vercel (tz
// 2026e) and the phones UTC+0. Which offset a Node build has depends on ITS ICU tz
// data: the GitHub runner's Node 22.23.1 carries 2026a, which still has UTC+1 (CI
// run 46775562428). So the expected DATE is derived from this runtime's own offset
// for the zone; what must hold everywhere is that the streak and the mistakes, both
// in Node, agree. KF_B2_ZONE lets the UTC+1 branch be exercised on a 2026e runtime
// (e.g. Africa/Lagos, UTC+1 all year).
const B2_ZONE = process.env.KF_B2_ZONE || 'Africa/Casablanca';
async function b2(zone) {
  const at = new Date('2026-12-01T23:30:00Z');
  const part = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' }).formatToParts(at).find((x) => x.type === 'timeZoneName')?.value ?? '';
  const off = part === 'GMT' ? 0 : (/^GMT([+-])(\d{2}):(\d{2})$/.exec(part) || []).slice(1).reduce((a, v, i) => (i === 0 ? (v === '-' ? -1 : 1) : i === 1 ? a * Number(v) * 60 : a + Math.sign(a || 1) * Number(v)), 1);
  const fmt = local.dayFormatter ? local.dayFormatter(zone, 'Africa/Casablanca') : null;
  const streakDay = fmt ? local.dayOf(fmt, at) : '(no local-day.ts)';
  const mistakesDay = sch.localDay ? sch.localDay(at, zone) : '(no localDay)';
  const wantDay = off >= 30 ? '2026-12-02' : '2026-12-01';
  realLog(`        node ${process.version}, ICU tz data ${process.versions.tz ?? '?'}: ${zone} is ${part || '?'} at 2026-12-01T23:30Z, which is ${streakDay} for the streak, ${mistakesDay} for the mistakes`);
  check(`B2 ${zone} 23:30Z: the streak's day === the mistakes' day (one source of zone data)`, streakDay === mistakesDay && /^\d{4}-\d{2}-\d{2}$/.test(streakDay), `${streakDay} vs ${mistakesDay}`);
  check(`B2 ${zone} 23:30Z is ${wantDay}, the day this runtime's own offset (${part}) gives`, streakDay === wantDay, `${streakDay} (ICU tz ${process.versions.tz})`);
  const r = await st(['2026-12-01T23:30:00Z'], zone, '2026-12-01T23:45:00Z');
  check(`B2 ${zone}: studied at 23:30Z, read at 23:45Z: streak 1 (the study is today's, by the same function)`, r.v === 1, String(r.v));
  const r2 = await st(['2026-12-01T23:30:00Z', '2026-12-02T12:00:00Z'], zone, '2026-12-02T13:00:00Z');
  const want2 = wantDay === '2026-12-01' ? 2 : 1;
  check(`B2 ${zone}: 23:30Z on the 1st and noon on the 2nd are ${want2} day(s) under ${part} (the mistakes' days)`, r2.v === want2, String(r2.v));
}
await b2(B2_ZONE);

{
  const N = '2026-12-10T12:00:00Z';
  check('B3 newest study yesterday keeps the streak (grace window)', (await st(['2026-12-09T09:00:00Z'], 'UTC', N)).v === 1);
  check('B3 newest study two days ago -> 0', (await st(['2026-12-08T09:00:00Z'], 'UTC', N)).v === 0);
  check('B3 no study at all -> 0 (measured, not null)', (await st([], 'UTC', N)).v === 0);
  check('B4 five events on one day are one day', (await st(['2026-12-10T08:00:00Z', '2026-12-10T09:00:00Z', '2026-12-10T10:00:00Z', '2026-12-10T11:00:00Z', '2026-12-10T11:30:00Z'], 'UTC', N)).v === 1);
  check('B4 a gap ends the count (10, 9, 7 -> 2)', (await st(['2026-12-10T08:00:00Z', '2026-12-09T08:00:00Z', '2026-12-07T08:00:00Z'], 'UTC', N)).v === 2);
  check('B4 an instant a few ms ahead of this clock is today, not tomorrow', (await st(['2026-12-10T12:00:00.004Z'], 'UTC', N)).v === 1);
  const long = Array.from({ length: 250 }, (_, i) => new Date(Date.parse('2026-12-10T08:00:00Z') - i * 86400000).toISOString());
  const p = await st(long, 'UTC', N);
  const pages = p.calls.filter((c) => c.table);
  check('B5 250 consecutive days across two pages -> 250', p.v === 250, String(p.v));
  check('B5 the second page asks for events older than the first page\'s last', pages.length === 2 && pages[1].filters.some((f) => f[0] === 'lt' && f[1] === 'occurred_at' && f[2] === long[(streak.STREAK_PAGE ?? 200) - 1]), JSON.stringify(pages.map((x) => x.filters)));
  const one = await st(['2026-12-10T08:00:00Z', '2026-12-01T08:00:00Z'], 'UTC', N);
  check('B5 a gap inside the first page stops the reading (one page)', one.v === 1 && one.calls.filter((c) => c.table).length === 1);
  const noZone = await st(['2026-12-10T08:00:00Z'], undefined, N);
  check('B6 no zone -> null (not measured), and nothing read', noZone.v === null && noZone.calls.length === 0);
  check('B6 a read error -> null', (await st([], 'UTC', N, { error: true })).v === null);
  check('B6 a throw -> null', (await st([], 'UTC', N, { throws: true })).v === null);
  check('B6 an unreadable instant -> null', (await st(['not a date'], 'UTC', N)).v === null);
  // An invalid zone buckets in the default, exactly like the mistakes.
  const bad = await st(['2026-12-01T23:30:00Z'], "Mars/Olympus'--", '2026-12-01T23:45:00Z');
  const casa = await st(['2026-12-01T23:30:00Z'], 'Africa/Casablanca', '2026-12-01T23:45:00Z');
  check('B7 an invalid zone falls back to Africa/Casablanca (as localDay does)', bad.v === casa.v && bad.v === 1, `${bad.v} vs ${casa.v}`);
  check('B7 DEFAULT_TIME_ZONE is Africa/Casablanca', streak.DEFAULT_TIME_ZONE === 'Africa/Casablanca');
}
{
  const s = stripComments(read('src/lib/streak.ts'));
  check('B8 streak.ts calls no RPC and names no current_streak', !/\.rpc\(|current_streak/.test(s));
  check('B8 streak.ts and schedule.ts both take the day from @/lib/local-day', /from '@\/lib\/local-day'/.test(s) && /from '@\/lib\/local-day'/.test(read('src/lib/mistakes/schedule.ts')));
  const ld = stripComments(read('src/lib/local-day.ts'));
  check('B8 local-day.ts is the one Intl.DateTimeFormat with a timeZone under src/lib (streak, mistakes)', /new Intl\.DateTimeFormat\('en-CA'/.test(ld) && !/Intl\.DateTimeFormat/.test(s) && !/Intl\.DateTimeFormat/.test(stripComments(read('src/lib/mistakes/schedule.ts'))));
  const home = read('src/app/[locale]/dashboard/(home)/page.tsx');
  check('B9 the home passes the user to the streak and reads the due count in the same Promise.all', /getCurrentStreak\(supabase, user\.id, timeZone\)/.test(home) && /countDueMistakes\(supabase, user\.id, timeZone\)/.test(home) && home.indexOf('countDueMistakes(supabase') < home.indexOf('logPageTiming('));
}

// =====================================================================================
realLog('C. isAttempted, once:');
const SRC = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = resolvePath(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(n)) SRC.push({ rel: relative(ROOT, p).replace(/\\/g, '/'), text: readFileSync(p, 'utf8') });
  }
})(resolvePath(ROOT, 'src'));
{
  const defs = SRC.filter((f) => /function isAttempted\b|const isAttempted\b/.test(f.text)).map((f) => f.rel);
  check('C1 isAttempted is defined once, in src/lib/quiz-grading.ts', eq(defs, ['src/lib/quiz-grading.ts']), defs.join(', '));
  const users = SRC.filter((f) => /import\s*\{[^}]*\bisAttempted\b[^}]*\}\s*from\s*'@\/lib\/quiz-grading'/.test(f.text)).map((f) => f.rel).sort();
  check('C1 the three grading routes import it', eq(users, ['src/app/api/mistakes/submit/route.ts', 'src/app/api/practice/submit/route.ts', 'src/app/api/quiz/submit/route.ts']), users.join(', '));
}

// =====================================================================================
realLog('D. correct_index never reaches the review screen before grading:');
const due = await load('src/lib/mistakes/due.ts');
{
  check('D1 DUE_SELECT names no correct_index', typeof due.DUE_SELECT === 'string' && !/correct_index/.test(due.DUE_SELECT), String(due.DUE_SELECT ?? due.__error));
  const seen = [];
  const client = {
    from: (table) => {
      const c = {
        select: (cols, opts) => { seen.push({ table, cols, opts }); return c; },
        eq: () => c, lte: () => c, order: () => c, limit: () => c,
        then: (res) => res({ data: [{ quiz_item_id: 'i1', stage: 0, due_on: '2026-12-01', quiz_items: { id: 'i1', question: 'Q?', options: ['a', 'b'], correct_index: 1, quizzes: { lang: 'ar', documents: { filename: 'f.pdf' } } } }], error: null }),
      };
      return c;
    },
  };
  const got = typeof due.readDueMistakes === 'function' ? await due.readDueMistakes(client, 'user-A', 'UTC', new Date('2026-12-01T12:00:00Z')) : [];
  check('D1 the review read selects no correct_index', seen.length === 1 && !/correct_index/.test(seen[0].cols), JSON.stringify(seen));
  check('D1 a correct_index the database returned is dropped, never handed to the screen', got.length === 1 && !JSON.stringify(got).includes('correct_index') && eq(got[0], { id: 'i1', question: 'Q?', options: ['a', 'b'], lang: 'ar', filename: 'f.pdf' }), JSON.stringify(got));
  const screen = ['src/app/[locale]/dashboard/mistakes/page.tsx', 'src/components/mistakes/MistakesSession.tsx', 'src/lib/mistakes/due.ts', 'src/app/[locale]/preview/mistakes/page.tsx', 'src/app/[locale]/preview/mistakes/fixture.ts'];
  const leak = screen.filter((p) => !read(p) || /correct_index/.test(stripComments(read(p))));
  check('D2 no file of the review screen names correct_index outside a comment', leak.length === 0, leak.join(', '));
  const ms = read('src/components/mistakes/MistakesSession.tsx');
  check('D3 the review screen has no rating code (no review store, trigger or data-kf-review)', !!ms && !/@\/lib\/review|useReviewTrigger|ReviewTrigger|noteSetback|data-kf-review/.test(stripComments(ms)));
  check('D3 the review screen asks no AI consent', !!ms && !/useAiConsent|ai-consent/.test(stripComments(ms)));
}

// =====================================================================================
realLog('E. The home card:');
const props = await load('src/lib/home-props.ts');
const { en } = await load('src/lib/i18n/locales/en.ts');
const { ar } = await load('src/lib/i18n/locales/ar.ts');
const { pluralize } = await load('src/lib/i18n/plural.ts');
{
  const b = props.buildMistakesCard;
  const md = en?.dashboard?.mistakes;
  check('E1 buildMistakesCard: null and 0 (and -1, 1.5) draw no card', typeof b === 'function' && b(md, 'en', null) === null && b(md, 'en', 0) === null && b(md, 'en', -1) === null && b(md, 'en', 1.5) === null);
  const c = typeof b === 'function' ? b(md, 'en', 3) : null;
  check('E1 three due -> the card: title, line, "questions", the review route', !!c && c.count === 3 && c.title === "Today's review" && c.description === 'Your past mistakes come back today.' && c.unit === 'questions' && c.href === '/en/dashboard/mistakes', JSON.stringify(c));
  const u = ar?.dashboard?.mistakes?.unit;
  const want = { 0: 'zero', 1: 'one', 2: 'two', 3: 'few', 11: 'many', 100: 'other', 111: 'many' };
  const ok = u && Object.entries(want).every(([n, cat]) => pluralize('ar', Number(n), u) === u[cat]);
  check('E2 Arabic pill noun: 0 zero, 1 one, 2 two, 3 few, 11 many, 100 other, 111 many', !!ok, JSON.stringify(Object.keys(want).map((n) => (u ? pluralize('ar', Number(n), u) : null))));
  check('E2 the six Arabic forms are all present and distinct where CLDR differs', !!u && ['zero', 'one', 'two', 'few', 'many', 'other'].every((k) => typeof u[k] === 'string' && u[k].length > 0));
  const eu = en?.dashboard?.mistakes?.unit;
  check('E2 English: 0 questions, 1 question, 2 questions', !!eu && pluralize('en', 0, eu) === 'questions' && pluralize('en', 1, eu) === 'question' && pluralize('en', 2, eu) === 'questions');
}
{
  let html = null;
  try {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createElement } = await import('react');
    const { StudentHome } = await load('src/components/dashboard/StudentHome.tsx');
    const home = en.dashboard.home;
    const base = {
      stats: [], streak: 4, askHref: '/en/dashboard/agent', newSubjectHref: '/en/dashboard/knowledge/new', subjectsHref: '/en/dashboard/knowledge', upgradeHref: null, locale: 'en', isPro: false,
      quotas: [], subjects: [], subjectsUsed: 1, subjectsLimit: 3, recentActivity: [],
      onboarding: [{ key: 'a', title: 't', desc: 'd', done: true, href: '/' }],
      labels: props.buildHomeLabels({ home, subjectsNavLabel: 'Subjects', settingsLabel: 'Settings', cont: en.dashboard.continueCard, isPro: false, streakUnit: 'days' }),
    };
    html = {
      absent: renderToStaticMarkup(createElement(StudentHome, base)),
      nul: renderToStaticMarkup(createElement(StudentHome, { ...base, mistakes: null })),
      zero: renderToStaticMarkup(createElement(StudentHome, { ...base, mistakes: props.buildMistakesCard(en.dashboard.mistakes, 'en', 0) })),
      three: renderToStaticMarkup(createElement(StudentHome, { ...base, mistakes: props.buildMistakesCard(en.dashboard.mistakes, 'en', 3) })),
    };
  } catch (e) {
    html = { error: String(e?.message ?? e).split('\n')[0] };
  }
  check('E3 the home renders (StudentHome, server markup)', !!html && !html.error, html?.error);
  if (html && !html.error) {
    check('E3 mistakes null, 0 and absent: the same markup, byte for byte, and no card', html.absent === html.nul && html.nul === html.zero && !html.absent.includes('data-kf-mistakes'));
    const cards = html.three.match(/data-kf-mistakes-card/g) || [];
    check('E3 three due: one card, linking to the review', cards.length === 1 && /href="\/en\/dashboard\/mistakes"[^>]*data-kf-mistakes-card|data-kf-mistakes-card[^>]*href="\/en\/dashboard\/mistakes"/.test(html.three));
    check('E3 the pill reads "3 questions" in an isolate', /data-kf-mistakes-pill[^>]*><bdi>3 questions<\/bdi>/.test(html.three), (html.three.match(/data-kf-mistakes-pill[^]*?<\/span>/) || [''])[0]);
    // The two-up section by its leading classes (PR #364's row-gap change made it `gap-x-3.5`).
    const twoup = (h) => (h.match(/<section class="rise rise-2 grid grid-cols-2[^"]*">[\s\S]*?<\/section>/) || [''])[0];
    check('E3 the two-up row is unchanged by the card (the streak and New subject, two cards)', twoup(html.three) === twoup(html.absent) && (twoup(html.three).match(/data-kf-twoup="/g) || []).length === 2 && !twoup(html.three).includes('data-kf-mistakes'));
    check('E3 removing the card from the markup gives the home without it', html.three.replace(/<a [^>]*data-kf-mistakes-card[\s\S]*?<\/a>/, '') === html.absent);
  }
}
{
  const calls = [];
  const client = (res) => ({
    from: (table) => {
      const q = { table, filters: [] };
      const c = {
        select: (cols, opts) => { q.cols = cols; q.opts = opts; return c; },
        eq: (a, b) => { q.filters.push(['eq', a, b]); return c; },
        lte: (a, b) => { q.filters.push(['lte', a, b]); return c; },
        then: (ok, bad) => { calls.push(q); return (res instanceof Error ? Promise.reject(res) : Promise.resolve(res)).then(ok, bad); },
      };
      return c;
    },
  });
  const f = due.countDueMistakes;
  const now = new Date('2026-12-01T23:30:00Z');
  check('E4 countDueMistakes: no zone -> null, nothing read', typeof f === 'function' && (await f(client({ count: 2, error: null }), 'user-A', undefined, now)) === null && calls.length === 0);
  const n = typeof f === 'function' ? await f(client({ count: 2, error: null }), 'user-A', 'Africa/Casablanca', now) : null;
  const q = calls[0];
  check('E4 countDueMistakes: a head count of own rows due on or before the local day', n === 2 && q?.table === 'quiz_mistakes' && q.opts?.head === true && q.opts?.count === 'exact' && q.filters.some((x) => eq(x, ['eq', 'user_id', 'user-A'])) && q.filters.some((x) => eq(x, ['lte', 'due_on', sch.localDay(now, 'Africa/Casablanca')])), JSON.stringify(q));
  check('E4 countDueMistakes: an error -> null; a throw -> null', typeof f === 'function' && (await f(client({ count: null, error: { message: 'x' } }), 'user-A', 'UTC', now)) === null && (await f(client(new Error('net')), 'user-A', 'UTC', now)) === null);
}

// =====================================================================================
realLog('F. QuizItems, the one question list:');
{
  const qs = read('src/components/quiz/QuizSection.tsx');
  const ms = read('src/components/mistakes/MistakesSession.tsx');
  check('F1 QuizSection draws QuizItems and no <ol> of its own', /<QuizItems\b/.test(qs) && !/<ol\b/.test(qs));
  check('F1 the review draws QuizItems', /<QuizItems\b/.test(ms));
  check('F1 QuizSection keeps its rating trigger (the quiz result only)', /useReviewTrigger\(phase, score, total\)/.test(qs) && /data-kf-review/.test(qs));
  const qi = read('src/components/quiz/QuizItems.tsx');
  check('F1 QuizItems reveals by key presence (TRAP 1) and draws an out-of-range pick as no answer (TRAP 2)', /'correct_index' in r && r\.correct_index !== undefined/.test(qi) && /s < 0 \|\| s >= optionCount/.test(qi));
  check('F1 the review passes both languages: the app locale and each item\'s', /lang=\{\{\s*app:\s*locale,\s*item:\s*\(it\)\s*=>\s*it\.lang\s*\}\}/.test(ms));
}
{
  // F2. #364 fix: in a card of the other language, the APP's words (the blank
  // one's sentence, the "Correct answer" label) take the app's lang and dir;
  // the question, its options and the quoted answer keep the item's. Without
  // `lang` (the quiz), nothing of it is drawn: no lang, no dir, no isolate.
  // RED on 632138b: the sentence and the label inherit the card's direction.
  // `itemLang` is 632138b's name for the item's language: passed as well (the
  // fix ignores it), so on the old code the cards still get their language and
  // the RED is the real one, the app's lines in the card's direction.
  let out = null;
  try {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createElement } = await import('react');
    const { QuizItems } = await load('src/components/quiz/QuizItems.tsx');
    const items = [
      { id: 'i1', question: 'Q1?', options: ['a1', 'b1', 'c1'], lang: 'ar' },
      { id: 'i2', question: 'Q2?', options: ['a2', 'b2', 'c2'], lang: 'ar' },
      { id: 'i3', question: 'Q3?', options: ['a3', 'b3', 'c3'], lang: 'en' },
    ];
    const results = [
      { item_id: 'i1', selected_index: null, is_correct: false },
      { item_id: 'i2', selected_index: 0, is_correct: false, correct_index: 2 },
      { item_id: 'i3', selected_index: 0, is_correct: false, correct_index: 1 },
    ];
    const base = { items, showingResults: true, results, selections: {}, submitting: false, onChoose: () => {}, noAnswer: 'NO-ANSWER.', correctAnswer: 'RIGHT-LABEL' };
    const cards = (html) => html.split('<li ').slice(1);
    out = {
      quiz: renderToStaticMarkup(createElement(QuizItems, base)),
      review: cards(renderToStaticMarkup(createElement(QuizItems, { ...base, lang: { app: 'en', item: (it) => it.lang }, itemLang: (it) => it.lang }))),
    };
    out.reviewAr = cards(renderToStaticMarkup(createElement(QuizItems, { ...base, lang: { app: 'ar', item: (it) => it.lang }, itemLang: (it) => it.lang })));
  } catch (e) {
    out = { error: String(e).slice(0, 200) };
  }
  const q = out.quiz || '';
  check('F2 the quiz (no lang): no lang, no dir, no isolate anywhere; its lines as before', !!q && !/ lang=| dir=|<bdi/.test(q) && /<p class="text-xs font-medium text-muted-foreground">NO-ANSWER\.<\/p>/.test(q) && /<p data-kf-generated="" class="text-xs font-semibold text-mint">RIGHT-LABEL(?:<!-- -->)?: (?:<!-- -->)?c2<\/p>/.test(q), out.error || q.slice(0, 300));
  const [c1, c2, c3] = out.review || [];
  check('F2 en page, Arabic card: the card ar/rtl, the blank one\'s sentence en/ltr', !!c1 && /^[^>]* lang="ar" dir="rtl">/.test(c1) &&/<p class="text-xs font-medium text-muted-foreground" lang="en" dir="ltr">NO-ANSWER\.<\/p>/.test(c1), c1 && c1.slice(0, 400));
  check('F2 en page, Arabic card: "Correct answer" en/ltr, the answer in a <bdi> ar/rtl', !!c2 && /<p data-kf-generated="" class="text-xs font-semibold text-mint" lang="en" dir="ltr">RIGHT-LABEL(?:<!-- -->)?: <bdi lang="ar" dir="rtl">c2<\/bdi><\/p>/.test(c2), c2 && c2.slice(-300));
  check('F2 en page, English card: the same lines in en/ltr (the card agrees with the page)', !!c3 && /lang="en" dir="ltr">RIGHT-LABEL(?:<!-- -->)?: <bdi lang="en" dir="ltr">b3<\/bdi><\/p>/.test(c3), c3 && c3.slice(-300));
  check('F2 the question paragraph and the options carry no lang or dir of their own (the card\'s)', (out.review || []).every((c) => /<p data-kf-generated="" class="text-sm font-semibold text-foreground">/.test(c) && !/<label[^>]* (lang|dir)=/.test(c) && !/<span data-kf-generated="" class="min-w-0" (lang|dir)=/.test(c)));
  const [a1, a2, a3] = out.reviewAr || [];
  check('F2 ar page: every app line ar/rtl, whatever the card (an English card\'s answer in a <bdi> en/ltr)', !!a1 && !!a3 && /lang="ar" dir="rtl">NO-ANSWER\.<\/p>/.test(a1) && /lang="ar" dir="rtl">RIGHT-LABEL(?:<!-- -->)?: <bdi lang="ar" dir="rtl">c2<\/bdi>/.test(a2) && /lang="ar" dir="rtl">RIGHT-LABEL(?:<!-- -->)?: <bdi lang="en" dir="ltr">b3<\/bdi>/.test(a3), a3 && a3.slice(-300));
}

realLog('');
const total = pass + failures.length;
realLog(`${pass} passed, ${failures.length} failed, ${total} total`);
if (failures.length) process.exit(1);
