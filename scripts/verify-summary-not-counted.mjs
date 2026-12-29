/**
 * Executable proof for the 2026-12-16 production failure: one student's Arabic
 * summary of a 24,912-character document (b8d0477d…) hit the 4,329-token
 * ceiling twice, nothing was saved, each try used one of the day's 5
 * summaries, and the third try finished (about 1,840 output tokens). The
 * overshoot is the model running past its word budget at random, not a
 * document too long for one summary: a retry can work, so the student is told
 * this try was not counted and to try again now, never to split the file.
 *
 * This drives the REAL `POST` of `src/app/api/summarize/route.ts` with the REAL
 * `enforceLimit` (`src/lib/rate-limit.ts`). Stubbed: `NextResponse` (a response
 * reads as data), the Supabase server client (a ready document; the atomic
 * `increment_usage` RPC kept as a counter in memory; today's saved summaries
 * read back from what the route itself saved, or the read made to fail; every
 * update recorded, never written), `getEntitlement` (Free), the Anthropic SDK
 * (the stop reason is chosen, or the call throws; no network, no cost), the AI
 * allowance and the study event (no-ops).
 *
 * Each of these fails on main d6a55cf:
 *  (a) THE CEILING is 8,192 output tokens, a safety ceiling: about 1,918 Arabic
 *      words at the 4.27 tokens a word measured on claude-haiku-5-5, 3.2x the
 *      prompt's 600-word budget.
 *  (b) A max_tokens reply is never saved (register #114, kept).
 *  (c) An unsaved try does not use one of the day's summaries: after 5
 *      max_tokens failures a Free student still gets 5 finished summaries; the
 *      6th is refused by the day's cap; the attempts stay bounded (cap + the
 *      failed-try allowance), refused with a pause that is not the day's cap.
 *  (d) Every unsaved try (max_tokens, a refusal, an empty reply, a failed call)
 *      answers 502 with code `summary-not-counted`, which the summary section
 *      maps to `dashboard.summary.errors.notCounted` in both languages; the
 *      line holds the copy rules.
 *  (e) The code is sent ONLY when the server knows: not when today's saved
 *      summaries could not be read (the old rule counted that try), and not
 *      on the try after which the next one would be paused. Without the code
 *      the section shows the old `dashboard.summary.errors.temporary`.
 *  (f) The summary-too-long path is gone: no 422 for max_tokens, no
 *      `tooLong` key, no `summary-too-long` code anywhere in src.
 *
 * Tier 0: no network, no credential, no database, no model call, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-summary-not-counted.mjs
 */
import { registerHooks } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath, join } from 'node:path';
import { FREE_CEILING_OPEN_URL } from './lib/free-ceiling-stub.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');

// The evidence this check holds the code to; not read from the code.
const WANTED_CEILING = 8192;
const MEASURED_AR_TOKENS_PER_WORD_55 = 4.27; // study run 2, arm S55c, median of 12 Arabic summaries
const WORD_BUDGET = 600;
const FREE_SUMMARIES_PER_DAY = 5;
const FAILED_TRY_ALLOWANCE = 5;
const NOT_COUNTED_CODE = 'summary-not-counted';

const state = { stop: 'end_turn', throws: false, empty: false, readFails: false, request: null, usage: 0, saved: [], updates: 0, modelCalls: 0 };
globalThis.__summaryNotCountedStub = state;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return { status: (init && init.status) || 200, body }; },
};`;

const ENTITLEMENT_STUB = `export async function getEntitlement() { return { tier: 'free' }; }`;

// One query-builder chain. The ready document comes back from maybeSingle();
// a chain that is awaited (today's saved summaries) gets the rows the route
// itself saved, or an error when the read is made to fail; update() records.
const SUPABASE_STUB = `
const S = () => globalThis.__summaryNotCountedStub;
const DOC = {
  id: 'doc-1', status: 'ready',
  markdown_content: 'الطلب هو الكمّيّات التي يرغب المستهلك في شرائها. '.repeat(40),
  summary: null, summary_generated_at: null, summary_model: null, summary_is_partial: false,
};
function chain() {
  let op = 'select';
  let values = null;
  const c = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'then') {
        return (res, rej) => {
          if (op === 'update') { S().updates++; S().saved.push({ summary_generated_at: values.summary_generated_at }); return Promise.resolve({ error: null }).then(res, rej); }
          if (S().readFails) return Promise.resolve({ data: null, error: { message: 'read failed (stub)' } }).then(res, rej);
          return Promise.resolve({ data: S().saved.slice(), error: null }).then(res, rej);
        };
      }
      if (prop === 'maybeSingle' || prop === 'single') return async () => ({ data: { ...DOC }, error: null });
      if (prop === 'update') return (v) => { op = 'update'; values = v; return c; };
      return () => c;
    },
  });
  return c;
}
export async function createClient() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1', user_metadata: { ai_consent: { version: 1, at: '2026-10-09T00:00:00.000Z' } } } } }) },
    from: () => chain(),
    rpc: async (fn) => {
      if (fn === 'increment_usage') { S().usage++; return { data: S().usage, error: null }; }
      return { data: null, error: null };
    },
  };
}`;

const ANTHROPIC_STUB = `
export default class Anthropic {
  constructor() {
    this.messages = {
      create: async (req) => {
        const S = globalThis.__summaryNotCountedStub;
        S.request = req;
        S.modelCalls++;
        if (S.throws) throw new Error('overloaded (stub)');
        const cut = S.stop === 'max_tokens';
        const text = S.empty ? '' : cut ? 'ملخص مقرر مبادئ الاقتصاد الجزئي. مرونة الطلب السعرية تقيس استجابة الكمية المطلوبة لتغير السعر، إذا كانت المرونة أك' : 'ملخص مقرر مبادئ الاقتصاد الجزئي.';
        return {
          content: [{ type: 'text', text }],
          stop_reason: S.stop,
          usage: { input_tokens: 9536, output_tokens: cut ? req.max_tokens : 300 },
        };
      },
    };
  }
}`;

const inline = (src) => 'data:text/javascript,' + encodeURIComponent(src);
const withTs = (base) => (/\.[a-z]+$/i.test(base) ? base : existsSync(base + '.ts') ? base + '.ts' : resolvePath(base, 'index.ts'));

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@/lib/free-ceiling-server') return { url: FREE_CEILING_OPEN_URL, shortCircuit: true };
    // Giving a question back is proved by scripts/verify-question-count.mjs; here it does nothing.
    if (spec === '@/lib/question-count-server') return { url: inline("export async function giveBackQuestion() { return true; } export function usageDay() { return 'day'; }"), shortCircuit: true };
    if (spec === '@/lib/ai-allowance-server') return { url: inline('export async function checkAiAllowance() { return { allowed: true }; } export async function recordAiSpend() {}'), shortCircuit: true };
    if (spec === 'next/server') return { url: inline(NEXT_SERVER), shortCircuit: true };
    if (spec === '@anthropic-ai/sdk') return { url: inline(ANTHROPIC_STUB), shortCircuit: true };
    if (spec === '@/lib/supabase/server') return { url: inline(SUPABASE_STUB), shortCircuit: true };
    if (spec === '@/lib/entitlement') return { url: inline(ENTITLEMENT_STUB), shortCircuit: true };
    if (spec === '@/lib/study-events') return { url: inline('export async function recordStudyEvent() {}'), shortCircuit: true };
    if (spec.startsWith('@/')) return { url: pathToFileURL(withTs(resolvePath(ROOT, 'src', spec.slice(2)))).href, shortCircuit: true };
    if (spec.startsWith('.') && ctx.parentURL && ctx.parentURL.startsWith('file:')) {
      return { url: pathToFileURL(withTs(resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec))).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

const { POST } = await import(pathToFileURL(resolvePath(ROOT, 'src/app/api/summarize/route.ts')).href);

const failures = [];
const check = (label, ok, detail) => {
  console.error(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures.push(label);
};

const realLog = console.log;
const realError = console.error;
const quiet = () => { console.log = () => {}; console.error = () => {}; };
const loud = () => { console.log = realLog; console.error = realError; };

async function ask(stop, { throws = false, empty = false, locale = 'ar' } = {}) {
  state.stop = stop; state.throws = throws; state.empty = empty;
  quiet();
  try {
    return await POST({ json: async () => ({ document_id: 'doc-1', locale }), headers: new Headers() });
  } finally {
    loud();
  }
}
const reset = () => { state.usage = 0; state.saved = []; state.updates = 0; state.modelCalls = 0; state.request = null; state.readFails = false; };
const codeOf = (r) => (r && r.body && r.body.code) || null;

// (a) + (b) + (d, route half): one max_tokens reply.
reset();
const cut = await ask('max_tokens');
console.error('===== one reply stopped at the ceiling (max_tokens)');
console.error(`  HTTP ${cut.status}  saved=${state.updates}  body=${JSON.stringify(cut.body).slice(0, 160)}`);
const sent = state.request && state.request.max_tokens;
check(`(a) the route sends max_tokens ${WANTED_CEILING}`, sent === WANTED_CEILING, `sent ${sent}`);
check(`(a) ${WANTED_CEILING} holds ${WORD_BUDGET} Arabic words x 3 at ${MEASURED_AR_TOKENS_PER_WORD_55} tokens a word`,
  typeof sent === 'number' && sent / MEASURED_AR_TOKENS_PER_WORD_55 >= WORD_BUDGET * 3,
  `${sent} / ${MEASURED_AR_TOKENS_PER_WORD_55} = ${typeof sent === 'number' ? Math.floor(sent / MEASURED_AR_TOKENS_PER_WORD_55) : '?'} words`);
check('(b) a max_tokens reply is not saved', state.updates === 0 && cut.status !== 200, `status ${cut.status}, saved ${state.updates}`);
check('(b) the unfinished text is not returned', !(cut.body && typeof cut.body.summary === 'string'));
check(`(d) max_tokens answers 502 with code "${NOT_COUNTED_CODE}" (not the removed 422)`,
  cut.status === 502 && codeOf(cut) === NOT_COUNTED_CODE, `${cut.status} ${codeOf(cut)}`);

// (d) Every other unsaved try carries the same code.
for (const [label, stop, opts] of [
  ['a refusal', 'refusal', {}],
  ['an empty reply', 'end_turn', { empty: true }],
  ['a failed call', 'end_turn', { throws: true }],
]) {
  reset();
  const r = await ask(stop, opts);
  check(`(d) ${label}: 502, not saved, code "${NOT_COUNTED_CODE}"`,
    r.status === 502 && state.updates === 0 && codeOf(r) === NOT_COUNTED_CODE, `${r.status} saved=${state.updates} ${codeOf(r)}`);
}

// (c) The day's summaries. Five failures first, then finished summaries.
reset();
console.error('===== five max_tokens failures, then finished summaries (Free, 5 a day)');
for (let i = 0; i < 5; i++) await ask('max_tokens');
const after5 = [];
for (let i = 0; i < FREE_SUMMARIES_PER_DAY; i++) after5.push((await ask('end_turn')).status);
const sixth = await ask('end_turn');
console.error(`  finished after 5 failures: ${after5.join(',')}  then: ${sixth.status} ${codeOf(sixth)}`);
check(`(c) after 5 max_tokens failures, all ${FREE_SUMMARIES_PER_DAY} of the day's summaries are still there`,
  after5.every((s) => s === 200), after5.join(','));
check(`(c) summary ${FREE_SUMMARIES_PER_DAY + 1} is refused by the day's cap (429 daily-limit)`,
  sixth.status === 429 && codeOf(sixth) === 'daily-limit', `${sixth.status} ${codeOf(sixth)}`);

// (c) + (e) The attempts stay bounded, and the try before the pause does not promise a retry.
reset();
const ceiling = FREE_SUMMARIES_PER_DAY + FAILED_TRY_ALLOWANCE;
const tries = [];
for (let i = 0; i < ceiling + 1; i++) tries.push(await ask('max_tokens'));
const last = tries[tries.length - 1];
const callsAtCeiling = state.modelCalls;
console.error(`===== ${ceiling + 1} max_tokens tries in a row: ${tries.map((t) => `${t.status}${codeOf(t) === NOT_COUNTED_CODE ? '+nc' : ''}`).join(',')}  model calls ${callsAtCeiling}`);
check(`(c) the first ${ceiling} failed tries each reach the model`, callsAtCeiling === ceiling, `model calls ${callsAtCeiling}`);
check(`(c) try ${ceiling + 1} is refused before the model (429, not the day's cap)`,
  last.status === 429 && codeOf(last) !== 'daily-limit' && typeof (last.body && last.body.error) === 'string',
  `${last.status} ${codeOf(last)}`);
check(`(d) tries 1 to ${ceiling - 1} carry "${NOT_COUNTED_CODE}"`,
  tries.slice(0, ceiling - 1).every((t) => t.status === 502 && codeOf(t) === NOT_COUNTED_CODE));
check(`(e) try ${ceiling} (the next one is paused) carries no code: the old temporary line`,
  tries[ceiling - 1].status === 502 && codeOf(tries[ceiling - 1]) === null, `${tries[ceiling - 1].status} ${codeOf(tries[ceiling - 1])}`);

// (e) Today's saved summaries cannot be read: the old rule counted the try, so no code.
reset();
state.readFails = true;
const blind = await ask('max_tokens');
console.error(`===== the kept-summaries read fails: HTTP ${blind.status} code ${codeOf(blind)}`);
check('(e) read failed: max_tokens still not saved, 502 with NO code (old temporary line)',
  blind.status === 502 && state.updates === 0 && codeOf(blind) === null, `${blind.status} ${codeOf(blind)}`);

// (d, client half) + (e, client half) + (f).
{
  const section = readFileSync(resolvePath(ROOT, 'src/components/summary/SummarySection.tsx'), 'utf8');
  check(`(d) SummarySection maps "${NOT_COUNTED_CODE}" to s.errors.notCounted`,
    /code === SUMMARY_NOT_COUNTED \? s\.errors\.notCounted/.test(section) && /readRefusalCode\(res\)/.test(section));
  check('(e) SummarySection keeps s.errors.temporary for a 5xx without the code',
    /s\.errors\.temporary;/.test(section));
  const { ar } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/i18n/locales/ar.ts')).href);
  const { en } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/i18n/locales/en.ts')).href);
  const arLine = ar?.dashboard?.summary?.errors?.notCounted;
  const enLine = en?.dashboard?.summary?.errors?.notCounted;
  check('(d) dashboard.summary.errors.notCounted exists in ar and en', typeof arLine === 'string' && typeof enLine === 'string', `ar=${JSON.stringify(arLine)} en=${JSON.stringify(enLine)}`);
  const both = [arLine, enLine].filter((x) => typeof x === 'string');
  check('(d) notCounted has no number and no em dash', both.length === 2 && both.every((x) => !/[0-9٠-٩—]/.test(x)));
  check('(d) notCounted has no plan, upgrade, price or Pro word',
    both.length === 2 && both.every((x) => !/\b(pro|plan|upgrade|price|free|subscri)/i.test(x) && !/(اشتراك|ترقية|سعر|مجان|خطة|باقة)/.test(x)));
  check('(d) the Arabic notCounted has no Latin letter', typeof arLine === 'string' && !/[A-Za-z]/.test(arLine));
  check('(d) notCounted says the try did not count and a retry can go now',
    typeof arLine === 'string' && /لم تُحسب/.test(arLine) && /الآن/.test(arLine) && typeof enLine === 'string' && /didn't count/.test(enLine) && /now/.test(enLine));
  const errs = (o) => Object.keys(o?.dashboard?.summary?.errors ?? {});
  check('(f) no tooLong key in ar or en', !errs(ar).includes('tooLong') && !errs(en).includes('tooLong'), `ar: ${errs(ar).join(',')}`);
  const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const hits = walk(resolvePath(ROOT, 'src')).filter((p) => /\.(ts|tsx)$/.test(p) && /summary-too-long|SUMMARY_TOO_LONG|errors\.tooLong/.test(readFileSync(p, 'utf8')));
  check('(f) no summary-too-long code, constant or errors.tooLong left in src', hits.length === 0, hits.join(', '));
}

if (failures.length === 0) {
  console.log('PASS: the summary ceiling, no save, the day\'s count and the not-counted line, against the real /api/summarize handler.');
  process.exit(0);
}
console.log(`FAIL: ${failures.length} problem(s)`);
for (const f of failures) console.log('  ! ' + f);
process.exit(1);
