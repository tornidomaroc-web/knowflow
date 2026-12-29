/**
 * Executable proof for register #114, at the ROUTE level: a summary that the
 * model did not finish is never saved as if it were complete.
 *
 * Found by the 2026-09-24 cost measurement. An Arabic summary of a 13,421-char
 * document hit the old 1,024-token ceiling, stopped mid-word with
 * `stop_reason: "max_tokens"`, and was saved. Summaries are generate-once with no
 * regenerate path (register #26), so that student could never get a whole one.
 *
 * This imports the REAL `POST` from `src/app/api/summarize/route.ts` and drives
 * it with a stubbed model reply. What is stubbed, and why that is honest:
 * `NextResponse` (so a response reads as data), the Supabase server client (so a
 * ready document exists and every `update` is recorded instead of written), the
 * Anthropic SDK (so the stop reason is chosen, with no network call and no
 * cost), `enforceLimit` (always allows) and `recordStudyEvent` (no-op). The
 * route's own logic -- what it sends the model, what it keeps, what it answers
 * -- is the real thing, unmodified. `@/lib/usage-cost` is real too.
 *
 * Tier 0: no network, no credential, no database, no model call, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-summary-cutoff.mjs
 */
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { FREE_CEILING_OPEN_URL } from './lib/free-ceiling-stub.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');

// Arabic output density MEASURED on production, 2026-09-24: the cut-off summary
// spent 1,024 output tokens on 1,628 characters (0.63 tokens/char), and Arabic
// prose here runs 5.83 characters a word, so about 3.7 tokens a word. The
// ceiling must hold the word budget the prompt sets, written in Arabic, or an
// obedient Arabic summary is still cut off. This number is the evidence the
// check holds the route to; it is not read from the route.
//
// IT WAS MEASURED ON HAIKU 4.5's TOKENIZER. Haiku 5.5 counts the same Arabic in
// MORE tokens, so a route that moved to it needs a BIGGER ceiling for the same
// 600 words, and checking it against 3.7 would pass a route that truncates. The
// factor is applied per model, from the id the route actually sent (big item 7,
// PR 3 moved /api/summarize to claude-haiku-5-5). An id listed in neither map
// fails the check rather than being waved through: an unmeasured model is not a
// model whose ceiling this file can vouch for.
const MEASURED_AR_TOKENS_PER_WORD = 3.7;
const TOKENIZER_FACTOR = {
  'claude-haiku-4-5-20251001': 1,
  'claude-haiku-4-5': 1,
  // 4.27 / 3.7: the Arabic rate MEASURED on this model (big item 7 study run 2,
  // arm S55c, median of 12 Arabic summaries), not the 1.3 assumed before it.
  'claude-haiku-5-5': 4.27 / 3.7,
};

const state = { reply: null, request: null, updates: [] };
globalThis.__summaryCutoffStub = state;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return { status: (init && init.status) || 200, body }; },
};`;

// A ready document with no summary yet, owned by the caller. Every update is
// recorded, never written.
const SUPABASE_STUB = `
const S = () => globalThis.__summaryCutoffStub;
export async function createClient() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1', user_metadata: { ai_consent: { version: 1, at: '2026-10-09T00:00:00.000Z' } } } } }) },
    from() {
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => ({
                  data: {
                    id: 'doc-1', status: 'ready',
                    markdown_content: 'الطلب هو الكمّيّات التي يرغب المستهلك في شرائها. '.repeat(40),
                    summary: null, summary_generated_at: null, summary_model: null, summary_is_partial: false,
                  },
                  error: null,
                }),
              };
            },
          };
        },
        update(values) {
          return { eq: async () => { S().updates.push(values); return { error: null }; } };
        },
      };
    },
  };
}`;

const ANTHROPIC_STUB = `
export default class Anthropic {
  constructor() {
    this.messages = {
      create: async (req) => {
        globalThis.__summaryCutoffStub.request = req;
        return globalThis.__summaryCutoffStub.reply;
      },
    };
  }
}`;

const RATE_LIMIT_STUB = `export async function enforceLimit() { return { allowed: true, count: 1 }; }`;
const STUDY_EVENTS_STUB = `export async function recordStudyEvent() {}`;

const inline = (src) => 'data:text/javascript,' + encodeURIComponent(src);

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@/lib/free-ceiling-server') return { url: FREE_CEILING_OPEN_URL, shortCircuit: true };
    // The AI allowance is proved by scripts/verify-ai-allowance.mjs; here it always allows and records nothing.
    if (spec === '@/lib/ai-allowance-server') return { url: inline('export async function checkAiAllowance() { return { allowed: true }; } export async function recordAiSpend() {}'), shortCircuit: true };
    if (spec === 'next/server') return { url: inline(NEXT_SERVER), shortCircuit: true };
    if (spec === '@anthropic-ai/sdk') return { url: inline(ANTHROPIC_STUB), shortCircuit: true };
    if (spec === '@/lib/supabase/server') return { url: inline(SUPABASE_STUB), shortCircuit: true };
    if (spec === '@/lib/rate-limit') return { url: inline(RATE_LIMIT_STUB), shortCircuit: true };
    if (spec === '@/lib/study-events') return { url: inline(STUDY_EVENTS_STUB), shortCircuit: true };
    if (spec.startsWith('@/')) {
      const base = resolvePath(ROOT, 'src', spec.slice(2));
      // A bare path may be a file or a folder with an index (`@/lib/i18n` became one, #83).
      const ts = /\.[a-z]+$/i.test(base) ? base : existsSync(base + '.ts') ? base + '.ts' : resolvePath(base, 'index.ts');
      return { url: pathToFileURL(ts).href, shortCircuit: true };
    }
    // A relative import inside a real module (the i18n index imports its two
    // dictionaries this way) needs the same .ts / index.ts rule.
    if (spec.startsWith('.') && ctx.parentURL && ctx.parentURL.startsWith('file:')) {
      const base = resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec);
      const ts = /\.[a-z]+$/i.test(base) ? base : existsSync(base + '.ts') ? base + '.ts' : resolvePath(base, 'index.ts');
      return { url: pathToFileURL(ts).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

const { POST } = await import(
  pathToFileURL(resolvePath(ROOT, 'src/app/api/summarize/route.ts')).href
);

// The model's words, as the SDK returns them. The cut-off text is the real tail
// of the summary saved on production, ending mid-word.
const CUT_OFF_TEXT = 'ملخص مقرر مبادئ الاقتصاد الجزئي. مرونة الطلب السعرية تقيس استجابة الكمية المطلوبة لتغير السعر، إذا كانت المرونة أك';
const WHOLE_TEXT = 'ملخص مقرر مبادئ الاقتصاد الجزئي. يدرس المقرر سلوك المستهلك والمنتج والسوق الواحد.';
const reply = (text, stop_reason) => ({
  content: [{ type: 'text', text }],
  stop_reason,
  usage: { input_tokens: 9536, output_tokens: stop_reason === 'max_tokens' ? 1024 : 300 },
});

const failures = [];
const logs = [];
const realLog = console.log;
const realError = console.error;
console.log = (...a) => logs.push(a.map(String).join(' '));
console.error = (...a) => logs.push(a.map(String).join(' '));

async function check(label, modelReply, expect) {
  state.reply = modelReply;
  state.request = null;
  state.updates = [];
  logs.length = 0;
  const res = await POST({ json: async () => ({ document_id: 'doc-1', locale: 'ar' }) });

  realError(`===== ${label}`);
  realError(`  HTTP ${res.status}  saved=${state.updates.length}  body=${JSON.stringify(res.body).slice(0, 140)}`);

  if (expect.saved && res.status !== 200) failures.push(`${label}: status ${res.status}, expected 200`);
  if (!expect.saved && res.status === 200) failures.push(`${label}: answered 200, expected a refusal`);
  if (expect.saved && state.updates.length !== 1) failures.push(`${label}: saved ${state.updates.length} times, expected once`);
  if (!expect.saved && state.updates.length !== 0) {
    failures.push(`${label}: SAVED a summary the model did not finish: ${JSON.stringify(state.updates[0].summary).slice(0, 80)}`);
  }
  if (!expect.saved && res.body && typeof res.body.summary === 'string') {
    failures.push(`${label}: returned the unfinished summary to the student`);
  }
  if (!expect.saved && expect.logContains && !logs.join(' | ').includes(expect.logContains)) {
    failures.push(`${label}: log missing ${expect.logContains}`);
  }
}

// 1. The case found on production.
await check('cut off at the output ceiling (max_tokens)', reply(CUT_OFF_TEXT, 'max_tokens'), {
  saved: false,
  logContains: '[summary-incomplete]',
});
// 2. Any other unfinished stop is not a finished summary either.
await check('stopped for any other reason (refusal)', reply(WHOLE_TEXT, 'refusal'), {
  saved: false,
  logContains: '[summary-incomplete]',
});
// 3. Control: a finished summary is still saved exactly once. Without this, a
//    route that refused everything would pass checks 1 and 2.
await check('finished (end_turn)', reply(WHOLE_TEXT, 'end_turn'), { saved: true });

// 4. The ceiling holds the length the prompt asks for, written in Arabic.
{
  const req = state.request;
  const system = Array.isArray(req.system) ? req.system.map((b) => b.text).join('\n') : String(req.system);
  const m = system.match(/at most (\d[\d,]*) words/i);
  const factor = TOKENIZER_FACTOR[req.model];
  realError('===== the ceiling holds the prompt\'s word budget in Arabic');
  if (factor === undefined) {
    failures.push(`the route sent ${req.model}, whose Arabic token density this check has never measured, so no ceiling can be checked against it`);
    realError(`  max_tokens=${req.max_tokens}  model=${req.model}  tokenizer factor=(unmeasured)`);
  } else if (!m) {
    failures.push('prompt sets no word budget ("at most N words"), so no ceiling can be sized to it');
    realError(`  max_tokens=${req.max_tokens}  word budget=(none)`);
  } else {
    const words = Number(m[1].replace(/,/g, ''));
    const perWord = MEASURED_AR_TOKENS_PER_WORD * factor;
    const needed = Math.ceil(words * perWord);
    realError(`  max_tokens=${req.max_tokens}  model=${req.model}  word budget=${words}  tokens/word=${perWord}  Arabic tokens needed=${needed}`);
    if (req.max_tokens < needed) {
      failures.push(`max_tokens ${req.max_tokens} < ${needed} (${words} words x ${MEASURED_AR_TOKENS_PER_WORD} measured Arabic tokens/word x ${factor} for ${req.model})`);
    }
  }
}

console.log = realLog;
console.error = realError;

if (failures.length === 0) {
  console.log('PASS: 4 checks against the real /api/summarize handler.');
  process.exit(0);
}
console.log(`FAIL: ${failures.length} problem(s)`);
for (const f of failures) console.log('  ! ' + f);
process.exit(1);
