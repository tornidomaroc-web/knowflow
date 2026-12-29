/**
 * Executable proof for register #80(b), the summary and quiz half, at the ROUTE
 * level: a Pro student can generate 20 summaries and 20 quizzes a day, whoever
 * sold them Pro (Paddle on the web, Apple in the iPhone app), and the 21st of
 * each is refused with a 429 before any model call; a Free student gets 5 and
 * 5, as before. The owner approved the numbers on 2026-12-27 (Pro was 5 and 5).
 *
 * The caps do not bound a Pro month's cost, the 5.00 USD AI allowance does
 * (src/lib/ai-allowance.ts), so this also holds that an account whose allowance
 * is used is refused by it, below its caps, with no try counted.
 *
 * And the sentence that sells them (`dashboard.iap.lead`, "Up to {n} files a
 * day, each with its summary and its quiz."): {n} is the smallest of the three
 * Pro caps, and stays from 11 to 99, the only range its Arabic is right for.
 *
 * Each request names a FRESH document, because a summary or quiz that already
 * exists is returned from the cache before `enforceLimit` and costs nothing
 * (register #26/#28). A fresh document is the only way to reach the model, so it
 * is the only thing the cap has to stop. Summaries run first and quizzes second
 * on the SAME day's counters, so the check also holds that a day's summaries do
 * not spend a quiz credit (each kind is its own counter).
 *
 * This imports the REAL `POST` from `src/app/api/summarize/route.ts` and
 * `src/app/api/quiz/generate/route.ts`, the REAL `enforceLimit` and
 * `DAILY_CAPS` (`src/lib/rate-limit.ts`) and the real limit messages. What is
 * stubbed, and why that is honest: `NextResponse` (a response reads as data);
 * the Supabase server client, whose `subscriptions` and `apple_subscriptions`
 * hold the rows of the student being tried (the REAL `getEntitlement` reads
 * them, so Pro from either store is proved, not assumed), whose
 * `increment_usage` RPC is an in-memory counter that returns the new count
 * exactly as the SQL function does, whose `documents` read returns a ready,
 * never-summarised document and counts the summaries saved today, and whose
 * `quizzes` read finds no quiz; the allowance's server half (allowed, or used);
 * the
 * Anthropic SDK (every call is counted, none leaves the machine, and each reply
 * is one the route accepts); `recordStudyEvent`.
 *
 * Tier 0: no network, no credential, no database, no model call, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-pro-summary-quiz-caps.mjs
 *        … --plants   runs it once per planted fault; each must be caught.
 */
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { existsSync } from 'node:fs';
import { installPlant, runPlants } from './lib/plant.mjs';
import { FREE_CEILING_OPEN_URL } from './lib/free-ceiling-stub.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');

const CAPS = 'src/lib/daily-caps.ts';
const PRO_LINE = 'pro: { query: 25, upload: 20, summary: 20, quiz: 20 }';
const FREE_LINE = 'free: { query: 10, upload: 5, summary: 5, quiz: 5 }';
const PLANTS = {
  'pro-summary-low': { file: CAPS, from: PRO_LINE, to: 'pro: { query: 25, upload: 20, summary: 5, quiz: 20 }', want: 'Pro by Paddle: 5 summaries in one day, expected 20' },
  'pro-quiz-high': { file: CAPS, from: PRO_LINE, to: 'pro: { query: 25, upload: 20, summary: 20, quiz: 21 }', want: 'Pro by Apple: 21 quizzes in one day, expected 20' },
  'free-raised': { file: CAPS, from: FREE_LINE, to: 'free: { query: 10, upload: 5, summary: 5, quiz: 20 }', want: 'Free: 20 quizzes in one day, expected 5' },
  'apple-ignored': { file: 'src/lib/entitlement.ts', from: "? 'active' : 'expired',", to: "? 'expired' : 'expired',", want: 'Pro by Apple: 5 summaries in one day, expected 20' },
  'refused-quiz-kept': { file: 'src/lib/rate-limit.ts', from: "if (kind === 'quiz') await giveBackQuestion(userId, day, 'quiz_count');", to: '', want: 'Pro bought the same day after 15 refused presses: 5 + 0 quizzes' },
  'lead-too-small': { file: CAPS, from: PRO_LINE, to: 'pro: { query: 25, upload: 10, summary: 20, quiz: 20 }', want: 'the lead says 10 files a day' },
  'lead-over-promises': { file: CAPS, from: 'Math.min(upload, summary, quiz)', to: 'Math.max(upload, summary, quiz, DAILY_CAPS.pro.query)', want: 'the lead promises 25 files a day' },
};
if (process.argv.includes('--plants')) runPlants(fileURLToPath(import.meta.url), 'KF_CAPS_PLANT', PLANTS, /(PASS|FAIL): \d+/);

// What the owner approved (2026-12-27). This is the evidence the check holds the
// code to; it is not read from the code.
const PRO_A_DAY = 20;
const FREE_A_DAY = 5;
const later = new Date(Date.now() + 20 * 86400000).toISOString();
const STUDENTS = [
  ['Pro by Paddle', { subscriptions: [{ status: 'active', current_period_end: later }] }, PRO_A_DAY],
  ['Pro by Apple', { apple_subscriptions: [{ status: 'active', expires_at: later }] }, PRO_A_DAY],
  ['Free', {}, FREE_A_DAY],
  // A lapsed row of either store is Free: the caps must not outlive the payment.
  ['Free, both stores lapsed', { subscriptions: [{ status: 'canceled', current_period_end: later }], apple_subscriptions: [{ status: 'expired', expires_at: later }] }, FREE_A_DAY],
];

const state = { rows: {}, usage: new Map(), kept: 0, modelCalls: 0, allowanceUsed: false };
globalThis.__proSqCapStub = state;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200 }); },
};`;

// Every query builder is a thenable chain. What matters: the increment_usage RPC
// (the daily meter); the documents read (a ready document with enough text and
// no summary); the quizzes read (none, so nothing is cached); the two quiz
// inserts, which return rows as the database would.
const SUPABASE_STUB = `
const S = () => globalThis.__proSqCapStub;
const DOC = {
  id: 'doc', status: 'ready',
  markdown_content: 'مرونة الطلب السعرية تقيس استجابة الكمية المطلوبة للتغير في السعر. '.repeat(20),
  summary: null, summary_generated_at: null, summary_model: null, summary_is_partial: null,
};
function chain(table) {
  let op = 'select';
  let one = false;
  const result = () => {
    if (/subscriptions$/.test(table)) return { data: S().rows[table] || [], error: null };
    // Read as a list: the summaries saved today, which the route counts.
    if (table === 'documents' && op === 'select' && !one) return { data: Array.from({ length: S().kept }, () => ({ summary_generated_at: new Date().toISOString() })), error: null };
    if (table === 'documents') return { data: op === 'select' ? DOC : null, error: null };
    if (table === 'quizzes') {
      return op === 'insert'
        ? { data: { id: 'quiz-1', document_id: 'doc', generated_at: 'now', model: 'm', created_at: 'now', is_partial: false }, error: null }
        : { data: null, error: null };
    }
    if (table === 'quiz_items') {
      return { data: op === 'insert' ? [{ id: 'i1', quiz_id: 'quiz-1', question: 'q', options: ['a', 'b'], position: 0 }] : [], error: null };
    }
    return { data: [], count: 0, error: null };
  };
  const c = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'then') return (res, rej) => Promise.resolve(result()).then(res, rej);
      if (prop === 'single' || prop === 'maybeSingle') return async () => { one = true; return result(); };
      if (prop === 'insert' || prop === 'update' || prop === 'delete') return (row) => { op = prop; if (table === 'documents' && row && row.summary) S().kept++; return c; };
      return () => c;
    },
  });
  return c;
}
export async function createClient() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1', user_metadata: { ai_consent: { version: 1, at: '2026-10-09T00:00:00.000Z' } } } } }) },
    from: (table) => chain(table),
    rpc: async (fn, args) => {
      if (fn === 'increment_usage') {
        const n = (S().usage.get(args.p_kind) || 0) + 1;
        S().usage.set(args.p_kind, n);
        return { data: n, error: null };
      }
      return { data: [], error: null };
    },
  };
}`;

// A quiz call is told it is KnowFlow's quiz writer; its reply is a whole valid
// array (no assistant prefill since big item 7, PR 4, so the stub adds the
// opening "[" itself). Anything else is a summary call.
const ANTHROPIC_STUB = `
export default class Anthropic {
  constructor() {
    this.messages = {
      create: async (req) => {
        globalThis.__proSqCapStub.modelCalls++;
        const last = req.messages[req.messages.length - 1];
        const sys = Array.isArray(req.system) ? req.system.map((b) => b.text).join('') : String(req.system || '');
        const isQuiz = /quiz writer/.test(sys) && last && last.role === 'user';
        const text = isQuiz
          ? '{"question":"ما المرونة؟","options":["أ","ب"],"correct_index":0}]'
          : 'ملخص قصير كامل.';
        return {
          content: [{ type: 'text', text: isQuiz ? '[' + text : text }],
          stop_reason: 'end_turn',
          usage: { input_tokens: 9500, output_tokens: 1000 },
        };
      },
    };
  }
}`;

const STUDY_EVENTS_STUB = `export async function recordStudyEvent() {}`;

const inline = (src) => 'data:text/javascript,' + encodeURIComponent(src);
const withTs = (base) => {
  if (/\.[a-z]+$/i.test(base)) return base;
  if (existsSync(base + '.ts')) return base + '.ts';
  return resolvePath(base, 'index.ts');
};

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@/lib/free-ceiling-server') return { url: FREE_CEILING_OPEN_URL, shortCircuit: true };
    // The AI allowance is proved by scripts/verify-ai-allowance.mjs; here it allows, or is used up, as the check says, and records nothing.
    // Giving a count back is proved by scripts/verify-question-count.mjs; here it takes one off the counter it names.
    if (spec === '@/lib/question-count-server') return { url: inline("export async function giveBackQuestion(_u, _d, column = 'query_count') { const u = globalThis.__proSqCapStub.usage, k = column.replace('_count', ''); u.set(k, u.get(k) - 1); return true; } export function usageDay() { return 'day'; }"), shortCircuit: true };
    if (spec === '@/lib/ai-allowance-server') return { url: inline('export async function checkAiAllowance() { return globalThis.__proSqCapStub.allowanceUsed ? { allowed: false, status: 429, error: "used", code: "ai-allowance-used" } : { allowed: true }; } export async function recordAiSpend() {}'), shortCircuit: true };
    if (spec === 'next/server') return { url: inline(NEXT_SERVER), shortCircuit: true };
    if (spec === '@anthropic-ai/sdk') return { url: inline(ANTHROPIC_STUB), shortCircuit: true };
    if (spec === '@/lib/supabase/server') return { url: inline(SUPABASE_STUB), shortCircuit: true };
    if (spec === '@/lib/study-events') return { url: inline(STUDY_EVENTS_STUB), shortCircuit: true };
    if (spec.startsWith('@/')) {
      return { url: pathToFileURL(withTs(resolvePath(ROOT, 'src', spec.slice(2)))).href, shortCircuit: true };
    }
    if (spec.startsWith('.') && ctx.parentURL && ctx.parentURL.startsWith('file:')) {
      const base = resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec);
      return { url: pathToFileURL(withTs(base)).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

installPlant(ROOT, PLANTS, process.env.KF_CAPS_PLANT);
const summarize = (await import(pathToFileURL(resolvePath(ROOT, 'src/app/api/summarize/route.ts')).href)).POST;
const quiz = (await import(pathToFileURL(resolvePath(ROOT, 'src/app/api/quiz/generate/route.ts')).href)).POST;
const { DAILY_CAPS, DAILY_LIMIT_REFUSAL } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/rate-limit.ts')).href);
const { proFullFilesADay } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/daily-caps.ts')).href);
const { proFigures } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/iap/figures.ts')).href);
const dictionaries = (await import(pathToFileURL(resolvePath(ROOT, 'src/lib/i18n/index.ts')).href)).useTranslation;

const failures = [];
const realLog = console.log;
const realError = console.error;
console.log = () => {};
console.error = () => {};

let docSeq = 0;
async function call(post) {
  const res = await post({ json: async () => ({ document_id: `doc-${++docSeq}`, locale: 'ar' }) });
  return { status: res.status, body: await res.text() };
}

// `n` requests on fresh documents against one route, on the current day's
// counters. Returns the number generated before the first refusal, the refusal,
// and the model calls this route made.
async function run(post, n) {
  const before = state.modelCalls;
  let generated = 0;
  let refusal = null;
  for (let i = 1; i <= n; i++) {
    const r = await call(post);
    if (r.status === 200) {
      if (refusal) failures.push(`request ${i} generated AFTER a refusal`);
      generated++;
    } else if (!refusal) {
      refusal = { at: i, ...r, modelCallsBefore: state.modelCalls - before };
    }
  }
  return { generated, refusal, modelCalls: state.modelCalls - before };
}

function newDay(rows) {
  Object.assign(state, { rows, usage: new Map(), kept: 0, allowanceUsed: false });
}

function expectCap(who, kind, r, cap) {
  realError(`===== ${who}, ${cap + 1} ${kind} of fresh documents: generated=${r.generated}  model calls=${r.modelCalls}  refusal=${r.refusal ? `#${r.refusal.at} HTTP ${r.refusal.status} "${r.refusal.body.slice(0, 70)}"` : '(none)'}`);
  if (r.generated !== cap) failures.push(`${who}: ${r.generated} ${kind} in one day, expected ${cap}`);
  if (!r.refusal || r.refusal.at !== cap + 1) return failures.push(`${who}: ${kind} number ${cap + 1} was not the one refused`);
  if (r.refusal.status !== 429 || !r.refusal.body.includes(`"code":"${DAILY_LIMIT_REFUSAL}"`)) failures.push(`${who}: the ${kind} refusal was HTTP ${r.refusal.status} ${r.refusal.body.slice(0, 90)}, expected a 429 with ${DAILY_LIMIT_REFUSAL}`);
  if (r.modelCalls !== cap) failures.push(`${who}: the model was called ${r.modelCalls} times for ${kind}, expected ${cap}: the refusal must come first`);
}

realError(`DAILY_CAPS.pro = ${JSON.stringify(DAILY_CAPS.pro)}   DAILY_CAPS.free = ${JSON.stringify(DAILY_CAPS.free)}`);

// 1. Every student, one day: the cap plus one of each kind, on the same counters. One more than the approved 20 is asked
// of everyone, so a cap that is too high is counted, not only noticed.
for (const [who, rows, cap] of STUDENTS) {
  newDay(rows);
  for (const [kind, post] of [['summaries', summarize], ['quizzes', quiz]]) expectCap(who, kind, await run(post, PRO_A_DAY + 1), cap);
}

// 2. The allowance is asked first: Pro, nothing made today, the 30 days used up. Refused by it, nothing counted.
newDay(STUDENTS[0][1]);
state.allowanceUsed = true;
for (const [kind, post] of [['summary', summarize], ['quiz', quiz]]) {
  const r = await run(post, 1);
  if (r.modelCalls || !r.refusal || !r.refusal.body.includes('ai-allowance-used') || state.usage.size) failures.push(`a used-up allowance does not stop a Pro ${kind} first (model calls ${r.modelCalls}, tries counted ${state.usage.size}, ${r.refusal?.body.slice(0, 80)})`);
}

// 3. Free uses the day up, presses 15 more times and is refused each time, then buys Pro: 15 more of each, 20 in all.
for (const [kind, post] of [['summaries', summarize], ['quizzes', quiz]]) {
  newDay({});
  const before = await run(post, FREE_A_DAY + 15);
  state.rows = STUDENTS[1][1];
  const after = await run(post, PRO_A_DAY);
  if (before.generated !== FREE_A_DAY || after.generated !== PRO_A_DAY - FREE_A_DAY) failures.push(`Pro bought the same day after 15 refused presses: ${before.generated} + ${after.generated} ${kind}, expected ${FREE_A_DAY} + ${PRO_A_DAY - FREE_A_DAY}`);
}

// 4. The lead's {n}.
{
  const n = proFullFilesADay();
  const { upload, summary, quiz: quizzes } = DAILY_CAPS.pro;
  if (n > Math.min(upload, summary, quizzes)) failures.push(`the lead promises ${n} files a day, more than Pro's ${upload} uploads, ${summary} summaries and ${quizzes} quizzes allow`);
  if (!Number.isInteger(n) || n < 11 || n > 99) failures.push(`the lead says ${n} files a day; its Arabic is right only from 11 to 99, so it needs new approved words`);
  if (n !== PRO_A_DAY || proFigures().fullFiles !== n) failures.push(`the lead's figure is ${n} (the paywall gets ${proFigures().fullFiles}), expected ${PRO_A_DAY}`);
  for (const l of ['en', 'ar']) if ((dictionaries(l).dashboard.iap.lead.match(/\{n\}|\d+/g) || []).join() !== '{n}') failures.push(`the ${l} lead must hold {n} once and no typed number: ${dictionaries(l).dashboard.iap.lead}`);
}

console.log = realLog;
console.error = realError;

if (failures.length === 0) {
  console.log(`PASS: ${STUDENTS.length} students (Paddle, Apple, Free, lapsed) against the real /api/summarize and /api/quiz/generate handlers, the real enforceLimit and the real entitlement read; the allowance refuses first; the lead's ${proFullFilesADay()} is computed and in range.`);
  process.exit(0);
}
console.log(`FAIL: ${failures.length} problem(s)`);
for (const f of failures) console.log('  ! ' + f);
process.exit(1);
