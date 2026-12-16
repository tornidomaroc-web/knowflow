/**
 * Executable proof for the 2026-12-16 production failure: an Arabic summary hit
 * the 4,329-token ceiling twice on one student's document (b8d0477d…), nothing
 * was saved, each try used one of the day's 5 summaries, and the red line told
 * the student to "try again shortly" although the same input fails every time.
 *
 * This drives the REAL `POST` of `src/app/api/summarize/route.ts` with the REAL
 * `enforceLimit` (`src/lib/rate-limit.ts`). Stubbed: `NextResponse` (a response
 * reads as data), the Supabase server client (a ready document; the atomic
 * `increment_usage` RPC kept as a counter in memory; today's saved summaries
 * read back from what the route itself saved; every update recorded, never
 * written), `getEntitlement` (Free), the Anthropic SDK (the stop reason is
 * chosen, no network, no cost), the AI allowance and the study event (no-ops).
 *
 * Four things, each failing on main d6a55cf:
 *  (a) THE CEILING is 8,192 output tokens, a safety ceiling: about 1,918 Arabic
 *      words at the 4.27 tokens a word measured on claude-haiku-5-5, 3.2x the
 *      prompt's 600-word budget.
 *  (b) A max_tokens reply is never saved (register #114, kept).
 *  (c) A max_tokens failure does not use one of the day's summaries: after 5
 *      such failures a Free student still gets 5 finished summaries; the 6th
 *      is refused by the day's cap; and the attempts stay bounded (cap + the
 *      failed-try allowance), refused with a message that is not the day's cap.
 *  (d) The failure carries its own code, `summary-too-long`, which the summary
 *      section maps to `dashboard.summary.errors.tooLong`, in both languages,
 *      and that line does not tell the student to try again later.
 *
 * Tier 0: no network, no credential, no database, no model call, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-summary-too-long.mjs
 */
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');

// The evidence this check holds the code to; not read from the code.
const WANTED_CEILING = 8192;
const MEASURED_AR_TOKENS_PER_WORD_55 = 4.27; // study run 2, arm S55c, median of 12 Arabic summaries
const WORD_BUDGET = 600;
const FREE_SUMMARIES_PER_DAY = 5;
const FAILED_TRY_ALLOWANCE = 5;
const TOO_LONG_CODE = 'summary-too-long';

const state = { stop: 'end_turn', request: null, usage: 0, saved: [], updates: 0, modelCalls: 0 };
globalThis.__summaryTooLongStub = state;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return { status: (init && init.status) || 200, body }; },
};`;

const ENTITLEMENT_STUB = `export async function getEntitlement() { return { tier: 'free' }; }`;

// One query-builder chain. The ready document comes back from maybeSingle();
// a chain that is awaited (today's saved summaries) gets the rows the route
// itself saved; update() records.
const SUPABASE_STUB = `
const S = () => globalThis.__summaryTooLongStub;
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
        const S = globalThis.__summaryTooLongStub;
        S.request = req;
        S.modelCalls++;
        const cut = S.stop === 'max_tokens';
        return {
          content: [{ type: 'text', text: cut ? 'ملخص مقرر مبادئ الاقتصاد الجزئي. مرونة الطلب السعرية تقيس استجابة الكمية المطلوبة لتغير السعر، إذا كانت المرونة أك' : 'ملخص مقرر مبادئ الاقتصاد الجزئي.' }],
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

async function ask(stop, locale = 'ar') {
  state.stop = stop;
  quiet();
  try {
    return await POST({ json: async () => ({ document_id: 'doc-1', locale }), headers: new Headers() });
  } finally {
    loud();
  }
}
const reset = () => { state.usage = 0; state.saved = []; state.updates = 0; state.modelCalls = 0; state.request = null; };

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
check(`(d) the failure carries code "${TOO_LONG_CODE}"`, !!cut.body && cut.body.code === TOO_LONG_CODE, `code ${cut.body && cut.body.code}`);

// (c) The day's summaries. Five failures first, then finished summaries.
reset();
console.error('===== five max_tokens failures, then finished summaries (Free, 5 a day)');
for (let i = 0; i < 5; i++) await ask('max_tokens');
const after5 = [];
for (let i = 0; i < FREE_SUMMARIES_PER_DAY; i++) after5.push((await ask('end_turn')).status);
const sixth = await ask('end_turn');
console.error(`  finished after 5 failures: ${after5.join(',')}  then: ${sixth.status} ${sixth.body && sixth.body.code}`);
check(`(c) after 5 max_tokens failures, all ${FREE_SUMMARIES_PER_DAY} of the day's summaries are still there`,
  after5.every((s) => s === 200), after5.join(','));
check(`(c) summary ${FREE_SUMMARIES_PER_DAY + 1} is refused by the day's cap (429 daily-limit)`,
  sixth.status === 429 && sixth.body && sixth.body.code === 'daily-limit', `${sixth.status} ${sixth.body && sixth.body.code}`);

// (c) The attempts stay bounded: failures alone stop at cap + allowance.
reset();
const ceiling = FREE_SUMMARIES_PER_DAY + FAILED_TRY_ALLOWANCE;
const tries = [];
for (let i = 0; i < ceiling + 1; i++) tries.push(await ask('max_tokens'));
const last = tries[tries.length - 1];
const callsAtCeiling = state.modelCalls;
console.error(`===== ${ceiling + 1} max_tokens tries in a row: statuses ${tries.map((t) => t.status).join(',')}  model calls ${callsAtCeiling}`);
check(`(c) the first ${ceiling} failed tries each reach the model`, callsAtCeiling === ceiling, `model calls ${callsAtCeiling}`);
check(`(c) try ${ceiling + 1} is refused before the model (429, not the day's cap)`,
  last.status === 429 && last.body && last.body.code !== 'daily-limit' && typeof last.body.error === 'string',
  `${last.status} ${last.body && last.body.code}`);

// (d, client half): the section maps the code to the new key; both dictionaries have it.
{
  const section = readFileSync(resolvePath(ROOT, 'src/components/summary/SummarySection.tsx'), 'utf8');
  check(`(d) SummarySection maps "${TOO_LONG_CODE}" to s.errors.tooLong`,
    /SUMMARY_TOO_LONG|summary-too-long/.test(section) && /s\.errors\.tooLong/.test(section));
  const { ar } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/i18n/locales/ar.ts')).href);
  const { en } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/i18n/locales/en.ts')).href);
  const arLine = ar?.dashboard?.summary?.errors?.tooLong;
  const enLine = en?.dashboard?.summary?.errors?.tooLong;
  check('(d) dashboard.summary.errors.tooLong exists in ar and en', typeof arLine === 'string' && typeof enLine === 'string', `ar=${JSON.stringify(arLine)} en=${JSON.stringify(enLine)}`);
  const later = /بعد قليل|لاحقًا|لاحقا|مرة أخرى|shortly|later|try again/i;
  check('(d) the tooLong line does not tell the student to try again later',
    typeof arLine === 'string' && typeof enLine === 'string' && !later.test(arLine) && !later.test(enLine));
}

if (failures.length === 0) {
  console.log('PASS: the summary ceiling, no save, the day\'s count and the too-long line, against the real /api/summarize handler.');
  process.exit(0);
}
console.log(`FAIL: ${failures.length} problem(s)`);
for (const f of failures) console.log('  ! ' + f);
process.exit(1);
