// verify-mistakes-schedule.mjs — G3 (spaced review of quiz mistakes), PR 1 of 2, server half.
//
// Proves, with no network, no database and no model call:
//
//   A. src/lib/mistakes/schedule.ts, the pure schedule:
//      1. intervals 1/3/7/14 days: a wrong answer starts at stage 0 due
//         tomorrow, and four right answers IN REVIEW walk 0 -> 1 -> 2 -> 3 ->
//         delete;
//      2. a wrong answer at any stage (quiz or review) resets to stage 0,
//         due today + 1;
//      3. an unattempted item is unchanged, in a quiz and in review;
//      4. a right answer in a quiz retake changes NOTHING, whatever the stage
//         and whether or not a row exists;
//      5. a late review counts from the day it is answered, not from due_on;
//      6. the due boundary: due yesterday, today -> due; tomorrow -> not due;
//      7. localDay in the student's zone: Africa/Casablanca on UTC+1 and in
//         Ramadan on UTC+0, Asia/Dubai, America/Los_Angeles across the date
//         line, month and year ends, 28/29 Feb 2028, an invalid zone, no zone
//         (both fall back to streak.ts' DEFAULT_TIME_ZONE).
//   B. /api/quiz/submit, the REAL route, driven with stubbed Supabase and
//      next/headers:
//      1. only attempted wrong answers are written: right, skipped (absent,
//         null) and out-of-range picks are not;
//      2. the row is stage 0, due_on = the kf_tz local day + 1, last_wrong_at
//         = now, user_id = the signed-in student, upserted on
//         (user_id, quiz_item_id) so a retake's wrong answer resets the row;
//      3. the mistakes write and recordStudyEvent START TOGETHER (neither waits
//         for the other);
//      4. all right, or nothing attempted: no mistakes write at all;
//      5. fail-open: a write that errors or throws leaves the status, the score
//         and the results byte-identical;
//      6. no kf_tz cookie -> DEFAULT_TIME_ZONE; a hostile zone -> the default.
//   C. The source:
//      1. isAttempted is defined ONCE, in src/lib/quiz-grading.ts, and the
//         submit route imports it (no second copy anywhere under src/);
//      2. correct_index is selected only by the grading read of
//         /api/quiz/submit and by /api/quiz/generate's own insert/cache
//         paths — never by src/lib/mistakes/**;
//      3. src/lib/mistakes/** names nothing "review" (that word is the App
//         Store rating feature, src/lib/review/*).
//
// RED ON e126261 (main before this change): every A and B check fails (the
// modules do not exist and the route writes nothing), C1 fails (isAttempted is
// private to the route).
//
// Tier 0. Run: node --experimental-strip-types scripts/verify-mistakes-schedule.mjs

import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath, relative } from 'node:path';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => (existsSync(resolvePath(ROOT, p)) ? readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n') : '');

let pass = 0;
const failures = [];
const realLog = console.log;
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(name);
  realLog(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}

// --- stubs for the route ------------------------------------------------------------
const S = {
  events: [],
  upserts: [],
  tz: 'Africa/Casablanca',
  failMode: null, // 'error' | 'throw' | null
  items: [],
};
globalThis.__mk = S;

const OP = `
export function op(name, value, ms = 15) {
  const S = globalThis.__mk;
  S.events.push(['start', name]);
  return new Promise((res) => setTimeout(() => { S.events.push(['end', name]); res(value); }, ms));
}`;
const opUrl = 'data:text/javascript,' + encodeURIComponent(OP);

const SESSION_STUB = `
import { op } from ${JSON.stringify(opUrl)};
const S = () => globalThis.__mk;
function chain(table) {
  const calls = [];
  const c = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'then') {
        return (res, rej) => {
          if (table === 'quiz_items') return op('quiz_items:read', { data: S().items, error: null }).then(res, rej);
          if (table === 'quiz_mistakes') {
            const up = calls.find((x) => x[0] === 'upsert');
            S().upserts.push({ rows: up ? up[1][0] : null, opts: up ? up[1][1] : null, calls: calls.map((x) => x[0]) });
            if (S().failMode === 'throw') { S().events.push(['start', 'quiz_mistakes:upsert']); return Promise.reject(new Error('network down')).then(res, rej); }
            return op('quiz_mistakes:upsert', S().failMode === 'error' ? { data: null, error: { code: '42501', message: 'denied' } } : { data: null, error: null }).then(res, rej);
          }
          return op(table + ':other', { data: [], error: null }).then(res, rej);
        };
      }
      if (prop === 'maybeSingle' || prop === 'single') return () => op(table + ':one', { data: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, error: null });
      return (...args) => { calls.push([prop, args]); return c; };
    },
  });
  return c;
}
export async function createClient() {
  return {
    auth: { getUser: () => op('getUser', { data: { user: { id: 'user-A' } } }) },
    from: (table) => chain(table),
    rpc: (fn) => op('rpc:' + fn, { data: null, error: null }),
  };
}`;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200, headers: { 'content-type': 'application/json' } }); },
};`;
const NEXT_HEADERS = `
export async function cookies() {
  const tz = globalThis.__mk.tz;
  return { get: (n) => (n === 'kf_tz' && tz !== undefined ? { name: n, value: tz } : undefined), getAll: () => [] };
}
export async function headers() { return new Headers(); }`;
const STUDY_EVENTS = `
import { op } from ${JSON.stringify(opUrl)};
export async function recordStudyEvent(_s, kind) { await op('recordStudyEvent:' + kind, null); }`;

installTsxHooks(ROOT, {
  'next/server': NEXT_SERVER,
  'next/headers': NEXT_HEADERS,
  '@/lib/supabase/server': SESSION_STUB,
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

// =====================================================================================
realLog('A. src/lib/mistakes/schedule.ts (the pure schedule):');
const sch = await load('src/lib/mistakes/schedule.ts');
const streak = await load('src/lib/streak.ts');
const haveSch = !sch.__error && typeof sch.nextState === 'function' && typeof sch.localDay === 'function';
check('schedule.ts exports localDay, nextState, addDays, isDue, MISTAKE_INTERVALS', haveSch && typeof sch.addDays === 'function' && typeof sch.isDue === 'function' && Array.isArray(sch.MISTAKE_INTERVALS), sch.__error ?? 'missing export');

const T = '2026-12-01';
const ns = (state, outcome, source) => (haveSch ? sch.nextState(state, outcome, source, T) : { action: 'missing' });
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 1. intervals and the walk to deletion.
check('A1 MISTAKE_INTERVALS is exactly [1, 3, 7, 14]', haveSch && eq(sch.MISTAKE_INTERVALS, [1, 3, 7, 14]));
check('A1 wrong (quiz, no row) -> upsert stage 0 due 2026-12-02', eq(ns(null, 'wrong', 'quiz'), { action: 'upsert', stage: 0, due_on: '2026-12-02' }), JSON.stringify(ns(null, 'wrong', 'quiz')));
check('A1 right in review at stage 0 -> stage 1 due +3 (2026-12-04)', eq(ns({ stage: 0 }, 'right', 'review'), { action: 'upsert', stage: 1, due_on: '2026-12-04' }), JSON.stringify(ns({ stage: 0 }, 'right', 'review')));
check('A1 right in review at stage 1 -> stage 2 due +7 (2026-12-08)', eq(ns({ stage: 1 }, 'right', 'review'), { action: 'upsert', stage: 2, due_on: '2026-12-08' }), JSON.stringify(ns({ stage: 1 }, 'right', 'review')));
check('A1 right in review at stage 2 -> stage 3 due +14 (2026-12-15)', eq(ns({ stage: 2 }, 'right', 'review'), { action: 'upsert', stage: 3, due_on: '2026-12-15' }), JSON.stringify(ns({ stage: 2 }, 'right', 'review')));
check('A1 right in review at stage 3 (the 4th right) -> delete', eq(ns({ stage: 3 }, 'right', 'review'), { action: 'delete' }), JSON.stringify(ns({ stage: 3 }, 'right', 'review')));
{
  // The full walk: one wrong, then four rights, each on its due day.
  let state = null;
  let day = T;
  const trail = [];
  let r = haveSch ? sch.nextState(state, 'wrong', 'quiz', day) : { action: 'missing' };
  for (let i = 0; i < 4 && r.action === 'upsert'; i++) {
    state = { stage: r.stage, due_on: r.due_on };
    trail.push(`${r.stage}@${r.due_on}`);
    day = r.due_on;
    r = sch.nextState(state, 'right', 'review', day);
  }
  check('A1 walk: wrong 12-01, then right on each due day -> 0@12-02 1@12-05 2@12-12 3@12-26, then delete',
    eq(trail, ['0@2026-12-02', '1@2026-12-05', '2@2026-12-12', '3@2026-12-26']) && r.action === 'delete', `${trail.join(' ')} then ${r.action}`);
}

// 2. wrong resets from any stage, in a quiz and in review.
for (const source of ['quiz', 'review']) {
  for (const stage of [0, 1, 2, 3]) {
    check(`A2 wrong (${source}) at stage ${stage} -> stage 0 due 2026-12-02`, eq(ns({ stage }, 'wrong', source), { action: 'upsert', stage: 0, due_on: '2026-12-02' }));
  }
}

// 3. unattempted unchanged.
for (const source of ['quiz', 'review']) {
  for (const state of [null, { stage: 0 }, { stage: 3 }]) {
    check(`A3 unattempted (${source}, ${state ? 'stage ' + state.stage : 'no row'}) -> none`, eq(ns(state, 'unattempted', source), { action: 'none' }));
  }
}

// 4. right in a quiz retake changes nothing.
for (const state of [null, { stage: 0 }, { stage: 1 }, { stage: 2 }, { stage: 3 }]) {
  check(`A4 right in a quiz retake (${state ? 'stage ' + state.stage : 'no row'}) -> none`, eq(ns(state, 'right', 'quiz'), { action: 'none' }));
}
check('A4 right in review with no row -> none (review acts only on rows it read)', eq(ns(null, 'right', 'review'), { action: 'none' }));

// 5. a late review counts from the day it is answered.
{
  const late = haveSch ? sch.nextState({ stage: 1, due_on: '2026-11-20' }, 'right', 'review', '2026-12-01') : null;
  check('A5 stage 1 due 11-20, answered right on 12-01 -> due 12-08 (today + 7, not 11-20 + 7)', eq(late, { action: 'upsert', stage: 2, due_on: '2026-12-08' }), JSON.stringify(late));
}

// 6. due boundary.
if (haveSch) {
  check('A6 due yesterday (11-30) is due on 12-01', sch.isDue('2026-11-30', T) === true);
  check('A6 due today (12-01) is due on 12-01', sch.isDue('2026-12-01', T) === true);
  check('A6 due tomorrow (12-02) is NOT due on 12-01', sch.isDue('2026-12-02', T) === false);
  check('A6 due across a year (2026-12-31) is not due on 2026-12-30, due on 2027-01-01', sch.isDue('2026-12-31', '2026-12-30') === false && sch.isDue('2026-12-31', '2027-01-01') === true);
} else {
  check('A6 isDue exists', false);
}

// 7. localDay in the student's zone, and addDays.
const D = (iso) => new Date(iso);
const ld = (iso, tz) => (haveSch ? sch.localDay(D(iso), tz) : 'missing');
check("A7 DEFAULT_TIME_ZONE is imported from streak.ts (one default) and is 'Africa/Casablanca'", streak.DEFAULT_TIME_ZONE === 'Africa/Casablanca' && /import\s*\{[^}]*DEFAULT_TIME_ZONE[^}]*\}\s*from\s*'@\/lib\/streak'/.test(read('src/lib/mistakes/schedule.ts')));
// Morocco: UTC+1 in July 2026; UTC+0 during Ramadan (2026: about 15 Feb - 22 Mar).
// The instants sit in periods whose offset every tzdata release agrees on:
// tzdata 2026e (Node 22.23's ICU 78.3) already prints WET (UTC+0) for
// Casablanca in December 2026, so a December instant would test the tzdata
// release, not this code.
check('A7 Casablanca on UTC+1: 2026-07-01T23:30Z is 2026-07-02', ld('2026-07-01T23:30:00Z', 'Africa/Casablanca') === '2026-07-02', ld('2026-07-01T23:30:00Z', 'Africa/Casablanca'));
check('A7 Casablanca in Ramadan on UTC+0: 2026-03-01T23:30Z is still 2026-03-01', ld('2026-03-01T23:30:00Z', 'Africa/Casablanca') === '2026-03-01', ld('2026-03-01T23:30:00Z', 'Africa/Casablanca'));
check('A7 Asia/Dubai (UTC+4): 2026-12-01T20:00Z is 2026-12-02, 19:59Z is 2026-12-01', ld('2026-12-01T20:00:00Z', 'Asia/Dubai') === '2026-12-02' && ld('2026-12-01T19:59:00Z', 'Asia/Dubai') === '2026-12-01');
check('A7 America/Los_Angeles (UTC-8): 2026-12-02T07:59Z is still 2026-12-01', ld('2026-12-02T07:59:00Z', 'America/Los_Angeles') === '2026-12-01', ld('2026-12-02T07:59:00Z', 'America/Los_Angeles'));
check('A7 Los_Angeles across the year: 2027-01-01T05:00Z is 2026-12-31', ld('2027-01-01T05:00:00Z', 'America/Los_Angeles') === '2026-12-31');
check('A7 Dubai across the year: 2026-12-31T21:00Z is 2027-01-01', ld('2026-12-31T21:00:00Z', 'Asia/Dubai') === '2027-01-01');
// The fallback is Casablanca, not UTC: at 2026-07-01T23:30Z they disagree (07-02 vs 07-01).
check('A7 invalid zone falls back to the default (Casablanca, not UTC): 2026-07-01T23:30Z is 2026-07-02', ld('2026-07-01T23:30:00Z', 'Mars/Olympus_Mons') === '2026-07-02');
check("A7 hostile zone ('x\\'; drop table') falls back to the default", ld('2026-07-01T23:30:00Z', "x'; drop table") === '2026-07-02');
check('A7 no zone (undefined) and empty zone use the default', ld('2026-07-01T23:30:00Z', undefined) === '2026-07-02' && ld('2026-07-01T23:30:00Z', '') === '2026-07-02');
check('A7 an offset string ("+05:00") is not taken as a zone: at 2026-07-01T19:30Z it says 07-01 (Casablanca), not 07-02 (+05:00)', ld('2026-07-01T19:30:00Z', '+05:00') === '2026-07-01', ld('2026-07-01T19:30:00Z', '+05:00'));
if (haveSch) {
  check('A7 addDays across month end: 2026-11-30 + 1 = 2026-12-01', sch.addDays('2026-11-30', 1) === '2026-12-01');
  check('A7 addDays across year end: 2026-12-31 + 1 = 2027-01-01; 2026-12-25 + 14 = 2027-01-08', sch.addDays('2026-12-31', 1) === '2027-01-01' && sch.addDays('2026-12-25', 14) === '2027-01-08');
  check('A7 addDays leap year: 2028-02-28 + 1 = 2028-02-29, 2028-02-29 + 1 = 2028-03-01', sch.addDays('2028-02-28', 1) === '2028-02-29' && sch.addDays('2028-02-29', 1) === '2028-03-01');
  check('A7 addDays non-leap: 2027-02-28 + 1 = 2027-03-01', sch.addDays('2027-02-28', 1) === '2027-03-01');
  check('A7 localDay on 29 Feb 2028 in Dubai: 2028-02-28T20:30Z is 2028-02-29, 2028-02-29T20:30Z is 2028-03-01', ld('2028-02-28T20:30:00Z', 'Asia/Dubai') === '2028-02-29' && ld('2028-02-29T20:30:00Z', 'Asia/Dubai') === '2028-03-01');
  check('A7 localDay on 29 Feb 2028 in Los Angeles: 2028-03-01T07:59Z is still 2028-02-29', ld('2028-03-01T07:59:00Z', 'America/Los_Angeles') === '2028-02-29');
  check('A7 wrong on 2028-02-28 is due 2028-02-29', eq(sch.nextState(null, 'wrong', 'quiz', '2028-02-28'), { action: 'upsert', stage: 0, due_on: '2028-02-29' }));
} else {
  check('A7 addDays exists', false);
}

// =====================================================================================
realLog('');
realLog('B. /api/quiz/submit, the real route with stubbed Supabase and next/headers:');
const QUIZ = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ITEMS = [
  { id: 'i0', position: 0, correct_index: 1, options: ['a', 'b', 'c', 'd'] },
  { id: 'i1', position: 1, correct_index: 2, options: ['a', 'b', 'c', 'd'] },
  { id: 'i2', position: 2, correct_index: 0, options: ['a', 'b', 'c', 'd'] },
  { id: 'i3', position: 3, correct_index: 3, options: ['a', 'b', 'c', 'd'] },
  { id: 'i4', position: 4, correct_index: 0, options: ['a', 'b', 'c', 'd'] },
];
const route = await load('src/app/api/quiz/submit/route.ts');
const realNow = Date.now;
const RealDate = Date;
async function submit(answers, o = {}) {
  S.events = [];
  S.upserts = [];
  S.items = ITEMS;
  S.tz = 'tz' in o ? o.tz : 'Africa/Casablanca';
  S.failMode = o.failMode ?? null;
  const fixed = new RealDate(o.now ?? '2026-07-01T23:30:00Z').getTime();
  // Freeze "now" for the route (new Date() and Date.now()).
  globalThis.Date = class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [fixed])); }
    static now() { return fixed; }
  };
  try {
    if (route.__error || typeof route.POST !== 'function') return { status: -1, body: route.__error ?? 'no POST' };
    const res = await route.POST(new Request('http://x/api/quiz/submit', { method: 'POST', body: JSON.stringify({ quiz_id: QUIZ, answers }) }));
    return { status: res.status, body: await res.json() };
  } finally {
    globalThis.Date = RealDate;
    Date.now = realNow;
  }
}

// i0 right, i1 wrong, i2 skipped (absent), i3 out of range (9), i4 null.
const MIXED = [
  { item_id: 'i0', selected_index: 1 },
  { item_id: 'i1', selected_index: 0 },
  { item_id: 'i3', selected_index: 9 },
  { item_id: 'i4', selected_index: null },
];
const r1 = await submit(MIXED);
check('B0 the route answers 200 with score 1 of 5', r1.status === 200 && r1.body.score === 1 && r1.body.total === 5, JSON.stringify(r1));
const rows1 = S.upserts[0]?.rows ?? null;
check('B1 exactly one quiz_mistakes write, carrying exactly the one attempted wrong item (i1)',
  S.upserts.length === 1 && Array.isArray(rows1) && rows1.length === 1 && rows1[0].quiz_item_id === 'i1', JSON.stringify(S.upserts));
const row = Array.isArray(rows1) ? rows1[0] : {};
check('B2 the row: user_id = the student, stage 0', row.user_id === 'user-A' && row.stage === 0, JSON.stringify(row));
check('B2 due_on = Casablanca local day + 1: 23:30Z on 07-01 is 07-02 there, so due 2026-07-03', row.due_on === '2026-07-03', JSON.stringify(row));
check('B2 last_wrong_at = now (2026-07-01T23:30:00.000Z) and updated_at = now', row.last_wrong_at === '2026-07-01T23:30:00.000Z' && row.updated_at === '2026-07-01T23:30:00.000Z', JSON.stringify(row));
check('B2 created_at is NOT sent (an upsert keeps the first one)', !('created_at' in row));
check('B2 upsert on conflict (user_id,quiz_item_id), so a retake\'s wrong answer resets the row', S.upserts[0]?.calls?.[0] === 'upsert' && S.upserts[0]?.opts?.onConflict === 'user_id,quiz_item_id' && S.upserts[0]?.opts?.ignoreDuplicates !== true, JSON.stringify(S.upserts[0]?.opts));
{
  const startOf = (n) => S.events.findIndex((e) => e[0] === 'start' && e[1] === n);
  const endOf = (n) => S.events.findIndex((e) => e[0] === 'end' && e[1] === n);
  const a = startOf('quiz_mistakes:upsert');
  const b = startOf('recordStudyEvent:quiz_submitted');
  check('B3 the mistakes write and recordStudyEvent start together (both start before either ends)',
    a >= 0 && b >= 0 && a < endOf('recordStudyEvent:quiz_submitted') && b < endOf('quiz_mistakes:upsert'), S.events.map((e) => e.join(' ')).join(' | '));
}
const allRight = ITEMS.map((i) => ({ item_id: i.id, selected_index: i.correct_index }));
let r = await submit(allRight);
check('B4 all right: 200, score 5, no mistakes write', r.status === 200 && r.body.score === 5 && S.upserts.length === 0, JSON.stringify(S.upserts));
r = await submit([]);
check('B4 nothing attempted (empty answers): no mistakes write, no study event', r.status === 200 && S.upserts.length === 0 && !S.events.some((e) => e[1] === 'recordStudyEvent:quiz_submitted'));
r = await submit(ITEMS.map((i) => ({ item_id: i.id, selected_index: 99 })));
check('B4 all out of range: no mistakes write (not attempted)', r.status === 200 && S.upserts.length === 0);
r = await submit(ITEMS.map((i) => ({ item_id: i.id, selected_index: (i.correct_index + 1) % 4 })));
check('B1 all five wrong: one write of five rows, in item order', S.upserts.length === 1 && eq(S.upserts[0].rows.map((x) => x.quiz_item_id), ['i0', 'i1', 'i2', 'i3', 'i4']));
check('B1 a foreign item_id in the body is never written', (await submit([{ item_id: 'not-mine', selected_index: 0 }, { item_id: 'i1', selected_index: 0 }]), S.upserts.length === 1 && eq(S.upserts[0].rows.map((x) => x.quiz_item_id), ['i1'])));
for (const mode of ['error', 'throw']) {
  const f = await submit(MIXED, { failMode: mode });
  check(`B5 fail-open: a mistakes write that ${mode === 'error' ? 'returns an error' : 'throws'} leaves status, score and results byte-identical`,
    f.status === r1.status && JSON.stringify(f.body) === JSON.stringify(r1.body), JSON.stringify(f));
}
r = await submit(MIXED, { tz: undefined });
check('B6 no kf_tz cookie: the default zone (Casablanca) -> due 2026-07-03', S.upserts[0]?.rows?.[0]?.due_on === '2026-07-03', JSON.stringify(S.upserts[0]?.rows));
r = await submit(MIXED, { tz: 'Not/AZone' });
check('B6 an invalid kf_tz: the default zone -> due 2026-07-03', S.upserts[0]?.rows?.[0]?.due_on === '2026-07-03', JSON.stringify(S.upserts[0]?.rows));
r = await submit(MIXED, { tz: 'America/Los_Angeles' });
check('B6 kf_tz America/Los_Angeles: 23:30Z on 07-01 is 16:30 on 07-01 there -> due 2026-07-02', S.upserts[0]?.rows?.[0]?.due_on === '2026-07-02', JSON.stringify(S.upserts[0]?.rows));
r = await submit(MIXED, { tz: 'Asia/Dubai', now: '2026-12-01T19:00:00Z' });
check('B6 kf_tz Asia/Dubai at 19:00Z (23:00 there) -> due 2026-12-02', S.upserts[0]?.rows?.[0]?.due_on === '2026-12-02', JSON.stringify(S.upserts[0]?.rows));

// =====================================================================================
realLog('');
realLog('C. The source:');
function walk(dir) {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = resolvePath(dir, n);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(n)) out.push(p);
  }
  return out;
}
const SRC = walk(resolvePath(ROOT, 'src')).map((p) => ({ rel: relative(ROOT, p).replace(/\\/g, '/'), text: readFileSync(p, 'utf8') }));
const defs = SRC.filter((f) => /function\s+isAttempted\s*\(|const\s+isAttempted\s*=/.test(f.text)).map((f) => f.rel);
check('C1 isAttempted is defined once, in src/lib/quiz-grading.ts', eq(defs, ['src/lib/quiz-grading.ts']), defs.join(', ') || 'none');
check('C1 /api/quiz/submit imports isAttempted from @/lib/quiz-grading', /import\s*\{[^}]*\bisAttempted\b[^}]*\}\s*from\s*'@\/lib\/quiz-grading'/.test(read('src/app/api/quiz/submit/route.ts')));
const mistakesFiles = SRC.filter((f) => f.rel.startsWith('src/lib/mistakes/'));
check('C2 src/lib/mistakes/ holds schedule.ts and record.ts', ['src/lib/mistakes/schedule.ts', 'src/lib/mistakes/record.ts'].every((p) => mistakesFiles.some((f) => f.rel === p)), mistakesFiles.map((f) => f.rel).join(', '));
check('C2 nothing under src/lib/mistakes/ names correct_index', mistakesFiles.every((f) => !/correct_index/.test(f.text)), mistakesFiles.filter((f) => /correct_index/.test(f.text)).map((f) => f.rel).join(', '));
{
  // Every .select(...) string in src/ that names correct_index.
  const hits = [];
  for (const f of SRC) {
    for (const m of f.text.matchAll(/\.select\(\s*(['`"])([^'`"]*)\1/g)) if (/correct_index/.test(m[2])) hits.push(f.rel);
  }
  // G3 PR 2 adds the second grading route, /api/mistakes/submit (its grading
  // read, after the due rows); verify-mistakes-ui.mjs proves it reads the key
  // for due items only and returns it for attempted items only. The practice
  // test's grading route is the third (verify-practice-test.mjs).
  const allowed = ['src/app/api/quiz/submit/route.ts', 'src/app/api/mistakes/submit/route.ts', 'src/app/api/practice/submit/route.ts'];
  check('C2 correct_index is SELECTed only by the grading reads of /api/quiz/submit, /api/mistakes/submit and /api/practice/submit', hits.length > 0 && hits.every((h) => allowed.includes(h)), [...new Set(hits)].join(', '));
}
check('C3 nothing under src/lib/mistakes/ says "review" in an identifier or import (that word is the rating feature)',
  mistakesFiles.every((f) => !/@\/lib\/review|\bReview[A-Z]\w*|\buseReview|data-kf-review/.test(f.text)));

realLog('');
const total = pass + failures.length;
realLog(`${pass} passed, ${failures.length} failed, ${total} total`);
if (failures.length) process.exit(1);
