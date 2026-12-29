/**
 * Executable proof for G2 (page or slide numbers in citations) and G4 (the
 * file's own language and terms), at the PROMPT and at the ROUTE.
 *
 * 1. THE PROMPT BUILDER (src/lib/answer-prompt.ts): the system rules carry G4
 *    (a term as the file writes it, once, beside the translation; names,
 *    formulas, code, units and quoted lines never translated) and G2 (a page
 *    named only from a passage's label, never invented); a passage is
 *    labelled "(file, p. 12)", "(file, pp. 3-4)", "(file, slide 5)", or
 *    "(file)" when the page is unknown, and a set of chunks without pages
 *    builds BYTE-FOR-BYTE the context and user turn the route built before G2.
 *    Big item 7 PR 1: the last rule forbids file names, pages and talk of
 *    passages in the answer, and the whole prompt is pinned by sha256 to the
 *    bytes the A45p arm of run 2 sent.
 * 2. THE PAGE RULE (src/lib/citation-pages.ts): only a valid triple is a
 *    page; anything partial or out of range is no page; the pill's words come
 *    from the real dictionaries, with Western digits.
 * 3. THE ROUTE (the REAL POST of src/app/api/agent/route.ts): with the page
 *    columns read, the model's user turn names each passage's page and the
 *    X-Citations header carries them; with the columns MISSING (the read
 *    answers 42703 / PGRST204, as production does before the migration) the
 *    answer still comes, every label is the file alone and every citation's
 *    page is null; with invalid stored values, no page is invented.
 *
 * Stubbed exactly as scripts/verify-pro-question-cap.mjs stubs them:
 * NextResponse, the Supabase server client, the Anthropic SDK (each call is
 * captured; none leaves the machine), embedQuery, recordStudyEvent and the
 * entitlement. Tier 0: no network, no credential, no database, no model call.
 *
 * Usage: node --experimental-strip-types scripts/verify-answer-prompt.mjs
 */
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { FREE_CEILING_OPEN_URL } from './lib/free-ceiling-stub.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const state = { chunks: [], pageRows: [], pageError: null, calls: [], pageReads: 0 };
globalThis.__answerPromptStub = state;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200 }); },
};`;
const ENTITLEMENT_STUB = `export async function getEntitlement() { return { tier: 'pro' }; }`;
const SUPABASE_STUB = `
const S = () => globalThis.__answerPromptStub;
function chain(table) {
  let result;
  if (table === 'chunks') { S().pageReads++; result = S().pageError ? { data: null, error: S().pageError } : { data: S().pageRows, error: null }; }
  else if (table === 'conversations') result = { data: { id: 'conv-new' }, count: 1, error: null };
  // Activation 5: the subject holds a ready file with text, so the route's no-material guard lets the question through.
  else if (table === 'documents') result = { data: [{ status: 'ready', embedding_status: 'ready', chunk_count: 4 }], error: null };
  else result = { data: [], count: 0, error: null };
  const c = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'then') return (res, rej) => Promise.resolve(result).then(res, rej);
      if (prop === 'single' || prop === 'maybeSingle') return async () => result;
      return () => c;
    },
  });
  return c;
}
export async function createClient() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1', user_metadata: { ai_consent: { version: 1, at: '2026-10-09T00:00:00.000Z' } } } } }) },
    from: (table) => chain(table),
    rpc: async (fn) => (fn === 'increment_usage' ? { data: 1, error: null } : { data: S().chunks, error: null }),
  };
}`;
const ANTHROPIC_STUB = `
export default class Anthropic {
  constructor() {
    this.messages = {
      create: async (args) => {
        globalThis.__answerPromptStub.calls.push(args);
        return (async function* () {
          yield { type: 'message_start', message: { usage: { input_tokens: 10, output_tokens: 0 } } };
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'answer' } };
          yield { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } };
        })();
      },
    };
  }
}`;
const inline = (src) => 'data:text/javascript,' + encodeURIComponent(src);
const withTs = (base) => (/\.[a-z]+$/i.test(base) ? base : existsSync(base + '.ts') ? base + '.ts' : resolvePath(base, 'index.ts'));
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@/lib/free-ceiling-server') return { url: FREE_CEILING_OPEN_URL, shortCircuit: true };
    // The AI allowance is proved by scripts/verify-ai-allowance.mjs; here it always allows and records nothing.
    // Giving a question back is proved by scripts/verify-question-count.mjs; here it does nothing.
    if (spec === '@/lib/question-count-server') return { url: inline("export async function giveBackQuestion() { return true; } export function usageDay() { return 'day'; }"), shortCircuit: true };
    if (spec === '@/lib/ai-allowance-server') return { url: inline('export async function checkAiAllowance() { return { allowed: true }; } export async function recordAiSpend() {}'), shortCircuit: true };
    if (spec === 'next/server') return { url: inline(NEXT_SERVER), shortCircuit: true };
    if (spec === '@anthropic-ai/sdk') return { url: inline(ANTHROPIC_STUB), shortCircuit: true };
    if (spec === '@/lib/supabase/server') return { url: inline(SUPABASE_STUB), shortCircuit: true };
    if (spec === '@/lib/entitlement') return { url: inline(ENTITLEMENT_STUB), shortCircuit: true };
    if (spec === '@/lib/ingestion') return { url: inline('export async function embedQuery() { return [0]; }'), shortCircuit: true };
    if (spec === '@/lib/study-events') return { url: inline('export async function recordStudyEvent() {}'), shortCircuit: true };
    if (spec.startsWith('@/')) return { url: pathToFileURL(withTs(resolvePath(ROOT, 'src', spec.slice(2)))).href, shortCircuit: true };
    if (spec.startsWith('.') && ctx.parentURL && ctx.parentURL.startsWith('file:')) {
      return { url: pathToFileURL(withTs(resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec))).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

// The route's 2-second burst guard is not under test: the clock moves 3 s per call, as in the cap proof.
let clock = Date.UTC(2026, 10, 6, 12, 0, 0);
Date.now = () => (clock += 3000);

const imp = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const { SYSTEM_INSTRUCTIONS, buildContextBlock, buildUserTurn, passageLabel } = await imp('src/lib/answer-prompt.ts');
const { knownPages, pageLabel, pageLabelParts, isolatedPageLabel } = await imp('src/lib/citation-pages.ts');
const { en } = await imp('src/lib/i18n/locales/en.ts');
const { ar } = await imp('src/lib/i18n/locales/ar.ts');

const fails = [];
let passed = 0;
const need = (ok, msg) => { (ok ? passed++ : fails.push(msg)); console.log((ok ? 'ok   ' : 'FAIL ') + msg); };

// ── 1. the prompt builder ───────────────────────────────────────────────────
const RULES = [
  [/write each technical term as the passage writes it, once, beside your translation/, 'G4: a term as the file writes it, once, beside the translation'],
  [/Never translate names of people, places or files, formulas, equations, code, units or quoted lines; copy them exactly/, 'G4: names, formulas, code, units and quoted lines are never translated'],
  [/Always answer in the same language the user used/, 'the answer stays in the student\'s language (unchanged rule)'],
  // Kept word for word (item 7 PR 1 pins the measured bytes); the last rule now overrides its first sentence.
  [/You may name that page or slide when you cite it\. Never give a page or slide number for a passage whose label has none, and never guess one\./, 'G2: a page only from the label, never invented (its permission overridden by the last rule)'],
  [/Cite the passages you use with bracketed numbers like \[1\], \[2\]/, 'the [n] citation rule (unchanged)'],
  [/If the answer is not present in the passages, say so clearly\. Do not fabricate\./, 'the no-fabrication rule (unchanged)'],
];
for (const [re, what] of RULES) need(re.test(SYSTEM_INSTRUCTIONS), `system rules: ${what}`);

// Finding (b), 2026-11-07: no talk of passages or retrieval, and no foreign term the file does not hold.
const NEW_RULES = [
  [/never mention passages, retrieval, context, chunks or labels/, '(b) never mention passages, retrieval, context, chunks or labels'],
  [/Call the source the student's file, by its name when that helps, or simply answer\./, '(b) the source is the student\'s file (the "by name" part overridden by the last rule, kept word for word)'],
  [/Add a term in another language ONLY when that exact term appears in a passage you cite; never add one from general knowledge, never invent a translation and never add a term the file does not contain\./, '(b) G4 narrowed: a foreign term only when that exact term is in a cited passage, never from general knowledge'],
];
for (const [re, what] of NEW_RULES) need(re.test(SYSTEM_INSTRUCTIONS), `system rules: ${what}`);
// The words the model echoed ("المقطع المسترجع", the retrieved passage) are gone from everything it reads.
need(!/retriev/i.test(SYSTEM_INSTRUCTIONS.replace(/never mention passages, retrieval,/, '')), '(b) the system rules call nothing "retrieved" (only the rule that forbids the word names it)');
need(!/retriev/i.test(buildUserTurn('CTX', 'q')), '(b) the user turn calls nothing "retrieved"');
// The G4 leak (open defect from #310, decided 2026-11-10): the example "الميتوكوندريا (mitochondria)"
// was itself a term from general knowledge beside a translation, the very thing the rule forbids, and
// the model copied its shape. No concrete term example at all: the rule is in words only.
need(!/mitochondria|الميتوكوندريا/i.test(SYSTEM_INSTRUCTIONS), 'G4: the example "الميتوكوندريا (mitochondria)" is gone');
need(/when you answer in a different language from the passage/.test(SYSTEM_INSTRUCTIONS)
  && /Add a term in another language ONLY when that exact term appears in a passage you cite; never add one from general knowledge/.test(SYSTEM_INSTRUCTIONS),
  'G4 in words only: a term in another language only when that exact term is in a cited passage, never from general knowledge');
// Every example the prompt gives: each quoted span, and what follows "for example" / "like" / "such as"
// up to the end of its sentence. None may hold a Latin word in parentheses (a term beside a
// translation) or any Arabic. A file label is the passage label's own format, "(notes.pdf, p. 12)":
// it names a file (a dot and an extension), not a term, and stays.
const EXAMPLES = [
  ...[...SYSTEM_INSTRUCTIONS.matchAll(/"([^"\n]+)"/g)].map((m) => m[1]),
  ...[...SYSTEM_INSTRUCTIONS.matchAll(/\b(?:for example|e\.g\.|such as|like)\b([^\n]*?)(?:\.(?:\s|$)|$)/gi)].map((m) => m[1]),
];
const LATIN_TERM = /\((?![^()]*\.[A-Za-z0-9]{2,5}\b)[^()]*[A-Za-z][^()]*\)/;
const termExamples = EXAMPLES.filter((e) => LATIN_TERM.test(e) || /[؀-ۿ]/.test(e));
need(EXAMPLES.length >= 3 && termExamples.length === 0, `no example in the prompt holds a Latin word in parentheses or an Arabic term (${EXAMPLES.length} example spans read): ${JSON.stringify(termExamples)}`);
// The reader is not blind: it flags the old example and passes the file labels.
need(LATIN_TERM.test('"الميتوكوندريا (mitochondria)"') && !LATIN_TERM.test('"(notes.pdf, p. 12)"') && !LATIN_TERM.test('"(lecture.pptx, slide 5)"'), 'the example reader flags a Latin term in parentheses and passes a file label');
// Small: the rules grow by a bounded amount (measured in characters; the report gives the token estimate).
// Bound raised 1700 -> 1950 by big item 7 PR 1: the measured A45p prompt is 1889 characters (1531 + the
// appended rule, about 78 input tokens in run 2); the bound still catches any further growth.
need(SYSTEM_INSTRUCTIONS.length <= 1950, `the system rules stay small: ${SYSTEM_INSTRUCTIONS.length} characters (was 1137, then 1531)`);

// Big item 7, PR 1 (owner decision 2026-12-07): no file name, extension, page or slide number and no
// talk of passages in the answer; the source pills show them. The rule is the LAST rule and overrides
// the ones above (G2's "You may name that page" and (b)'s "by its name when that helps" stay word for
// word, because the prompt is pinned to the bytes run 2's A45p arm sent; their checks above stay green
// and no longer describe what the model may do: this rule wins).
const NO_NAMES_RULE = 'This rule overrides any rule above: never write a file name, a file extension or a page or slide number to say where something comes from, and never mention passages, excerpts, context or how the material was given to you; the bracketed numbers like [1] are your only citation, because the app already shows each source\'s file and page beside your answer.';
const ruleLines = SYSTEM_INSTRUCTIONS.split('\n').filter((l) => l.startsWith('- '));
need(SYSTEM_INSTRUCTIONS.includes(NO_NAMES_RULE), 'item 7: the no-file-name, no-page, no-passages rule is present');
need(ruleLines.at(-1) === `- ${NO_NAMES_RULE}` && SYSTEM_INSTRUCTIONS.endsWith(`\n- ${NO_NAMES_RULE}`), 'item 7: that rule is the LAST rule, so it overrides the G2 and (b) wording above it');
// sha256 of the system prompt the A45p arm of run 2 sent (haiku55-compare.mjs sha256 b9c1dc6b...:
// the prompt at 5633f95 + "\n- " + the sentence). Any edit to any rule fails here: re-measure first.
const { createHash } = await import('node:crypto');
const A45P_SHA256 = 'f57b3565f265bbd6862b85c6b5a0c8e20f309d749672b18a2c2bc865bd66dc06';
const promptSha = createHash('sha256').update(SYSTEM_INSTRUCTIONS, 'utf8').digest('hex');
need(promptSha === A45P_SHA256, `item 7: the prompt is byte for byte the measured A45p prompt (sha256 ${promptSha.slice(0, 12)}, want ${A45P_SHA256.slice(0, 12)})`);

const P = (filename, content, s, e, k) => ({ filename, content, page_start: s, page_end: e, page_kind: k });
const four = [P('sum.pdf', 'A', 12, 12, 'page'), P('cheat.pdf', 'B', 3, 4, 'page'), P('deck.pptx', 'C', 5, 5, 'slide'), P('notes.docx', 'D', null, null, null)];
need(JSON.stringify(four.map(passageLabel)) === JSON.stringify(['(sum.pdf, p. 12)', '(cheat.pdf, pp. 3-4)', '(deck.pptx, slide 5)', '(notes.docx)']),
  `passage labels: ${four.map(passageLabel).join(' ')}`);
need(passageLabel(P('deck.pptx', 'x', 5, 6, 'slide')) === '(deck.pptx, slides 5-6)', 'a slide range: (deck.pptx, slides 5-6)');

// Byte-for-byte what the route built before G2 (8ac7948, route.ts), for chunks without pages.
const old = (chunks) => chunks.length ? chunks.map((c, i) => `[${i + 1}] (${c.filename})\n${c.content}`).join('\n\n---\n\n') : '(no relevant passages found)';
// Finding (b): only the heading changed ("Retrieved passages:" became "Passages from the student's files:").
const oldTurn = (ctx, m) => `Passages from the student's files:\n\n${ctx}\n\n---\n\nQuestion: ${m}`;
const plain = [{ filename: 'a.pdf', content: 'one' }, { filename: 'ملف.docx', content: 'اثنان' }];
need(buildContextBlock(plain) === old(plain), 'a context of chunks with no page is byte-identical to the pre-G2 context');
need(buildContextBlock([]) === old([]), 'no passages: "(no relevant passages found)", as before');
need(buildUserTurn('CTX', 'سؤال') === oldTurn('CTX', 'سؤال'), 'the user turn is the pre-G2 template with only its heading renamed');

// Finding (b), rendering: which bracketed groups the answer card isolates (src/lib/latin-groups.ts).
const { splitLatinGroups, readsRightToLeft, SHORT_GROUP } = await imp('src/lib/latin-groups.ts');
const groups = (s) => splitLatinGroups(s).filter((p) => typeof p !== 'string');
need(JSON.stringify(groups('التنفس الهوائي (Aerobic Respiration) يحدث [1].')) === JSON.stringify([{ group: '(Aerobic Respiration)', short: true }]), 'a short Latin group is found, brackets included, marked short');
need(groups(`المرحلة (${'x'.repeat(SHORT_GROUP + 1)})`)[0]?.short === false && groups(`المرحلة (${'x'.repeat(SHORT_GROUP)})`)[0]?.short === true, `the short cap is ${SHORT_GROUP} characters inside the brackets`);
need(groups('انظر [1] و(2) و(ص 3) و(الفصل Two) و[ATP]').length === 0, 'no group from a citation, digits only, an Arabic group, a mixed group or square brackets');
need(splitLatinGroups('أ (ATP) ب (NADH) ج').map((p) => (typeof p === 'string' ? p : p.group)).join('') === 'أ (ATP) ب (NADH) ج', 'the pieces join back to the text exactly');
need(readsRightToLeft('  1. الميتوكوندريا (mitochondria)') && !readsRightToLeft('ATP هو') && !readsRightToLeft('123'), 'the answer reads right to left exactly when its first strong letter is Arabic');

// The review of PR #310: a citation marker never starts a line (src/lib/separator.ts, used by MessageBubble).
const { keepMarkersWithBefore, leadingMarkers } = await imp('src/lib/separator.ts');
const NB = ' ', WJ = '⁠';
need(keepMarkersWithBefore('ينتج نحو 32 جزيئة ATP [1].') === `ينتج نحو 32 جزيئة ATP${NB}[1]${WJ}.`, 'a marker after a space is glued to the word before, and its full stop to it');
need(keepMarkersWithBefore('دورة كريبس [1][2]، ثم') === `دورة كريبس${NB}[1]${WJ}[2]${WJ}، ثم`, 'two markers together stay together, and the Arabic comma after them');
need(keepMarkersWithBefore('see the notes[3]') === `see the notes${WJ}[3]` && keepMarkersWithBefore('[1] أول') === '[1] أول', 'a marker touching a word is joined to it; a marker opening the text is left as it is');
need(keepMarkersWithBefore('سطر\n[1]') === 'سطر\n[1]' && keepMarkersWithBefore('[ATP] و [x]') === '[ATP] و [x]', 'a newline before a marker and square brackets that are not a marker are left alone');
need(keepMarkersWithBefore('المصدر [١]') === `المصدر${NB}[١]`, 'Arabic-Indic digits are a marker too');
need(keepMarkersWithBefore('ATP [1][2]، و').replace(/ /g, ' ').replace(/⁠/g, '') === 'ATP [1][2]، و', 'the glue only turns a space into a no-break space and adds invisible joiners: the text reads back unchanged');
need(JSON.stringify(leadingMarkers(' [1][2]، ثم')) === JSON.stringify({ markers: '[1][2]،', rest: ' ثم' }) && leadingMarkers(' و [1]') === null, 'the markers right after a short group are taken into its box; anything else is not');
const bubble = readFileSync(resolvePath(ROOT, 'src/components/agent/MessageBubble.tsx'), 'utf8');
need(bubble.includes('isUser ? (c: ReactNode) => c : (c: ReactNode) => answerText(c, rtl)') && bubble.includes('keepMarkersWithBefore(child)'), "MessageBubble glues markers in every answer (either direction), never in the student's own bubble");
// The deferred "ATP [1]." case (2026-11-10): an answer's paragraphs and list items wrap with
// text-wrap: pretty (the student's bubble does not). Check 12 in scripts/design-c/pr4.mjs reads the result.
need(/p: \(\{ children \}\) => <p className=\{`[^`]*\$\{isUser \? '' : '[^']*\[text-wrap:pretty\][^']*'\}`\}/.test(bubble)
  && /li: \(\{ children \}\) => <li className=\{`[^`]*\$\{isUser \? '' : '\[text-wrap:pretty\]'\}`\}/.test(bubble),
  "MessageBubble: an answer's paragraphs and list items wrap with text-wrap: pretty, the student's bubble as before");

// ── 2. the page rule ────────────────────────────────────────────────────────
const bad = [
  ['page_start 0', { page_start: 0, page_end: 1, page_kind: 'page' }], ['end before start', { page_start: 4, page_end: 3, page_kind: 'page' }],
  ["kind 'sheet'", { page_start: 1, page_end: 1, page_kind: 'sheet' }], ['no kind', { page_start: 1, page_end: 1 }],
  ['kind only', { page_kind: 'slide' }], ['a fraction', { page_start: 1.5, page_end: 2, page_kind: 'page' }],
  ['a string', { page_start: '3', page_end: '3', page_kind: 'page' }], ['all null', { page_start: null, page_end: null, page_kind: null }],
];
for (const [label, row] of bad) need(knownPages(row) === null && pageLabel(row, en.dashboard.agent) === null, `no page from ${label}`);
const labels = (dict) => four.map((c) => pageLabel(c, dict.dashboard.agent));
need(JSON.stringify(labels(en)) === JSON.stringify(['p. 12', 'pp. 3-4', 'slide 5', null]), `English pill labels: ${JSON.stringify(labels(en))}`);
need(JSON.stringify(labels(ar)) === JSON.stringify(['ص 12', 'ص 3-4', 'شريحة 5', null]), `Arabic pill labels: ${JSON.stringify(labels(ar))}`);
need(pageLabel(P('d.pptx', '', 5, 6, 'slide'), ar.dashboard.agent) === 'شرائح 5-6', 'Arabic slide range: شرائح 5-6 (approved app v7)');
need(pageLabel(P('d.pptx', '', 5, 6, 'slide'), en.dashboard.agent) === 'slides 5-6', 'English slide range: slides 5-6');
need(!labels(ar).concat(labels(en)).join('').match(/[٠-٩۰-۹]/), 'Western digits only');
// #307 review: the pill draws the range in its own left-to-right isolate; the pieces join to the approved words.
const joined = (q) => (q ? q.before + (q.range ?? '') + q.after : null);
for (const dict of [en, ar]) {
  const cases = [...four, P('d.pptx', '', 5, 6, 'slide'), P('e.pptx', '', 7, 7, 'slide')];
  need(cases.every((c) => joined(pageLabelParts(c, dict.dashboard.agent)) === pageLabel(c, dict.dashboard.agent)), `${dict === en ? 'English' : 'Arabic'}: the label's pieces join to pageLabel() exactly`);
}
need(JSON.stringify(pageLabelParts(P('c.pdf', '', 3, 4, 'page'), ar.dashboard.agent)) === JSON.stringify({ before: 'ص ', range: '3-4', after: '', from: 3, to: 4 }), 'Arabic page range in pieces: "ص " + isolate "3-4"');
need(pageLabelParts(P('c.pdf', '', 12, 12, 'page'), ar.dashboard.agent)?.range === null, 'a single page has no range to isolate');
need(isolatedPageLabel(P('d.pptx', '', 7, 8, 'slide'), ar.dashboard.agent) === 'شرائح ⁦7-8⁩', 'the title text: the range inside LRI ... PDI');

// ── 3. the route ────────────────────────────────────────────────────────────
const { POST } = await imp('src/app/api/agent/route.ts');
const quiet = { log: console.log, error: console.error, warn: console.warn };
const warns = [];
async function ask() {
  state.calls = [];
  console.log = () => {}; console.error = () => {}; console.warn = (...a) => warns.push(a.join(' '));
  try {
    const res = await POST({ json: async () => ({ message: 'ما هي مرونة الطلب؟', kb_id: 'kb-1', locale: 'ar' }) });
    const body = await res.text();
    const header = res.headers.get('X-Citations');
    return { status: res.status, body, cites: header ? JSON.parse(Buffer.from(header, 'base64').toString()) : null, call: state.calls[0] };
  } finally { Object.assign(console, quiet); }
}
state.chunks = [
  { id: 'c1', document_id: 'd1', chunk_index: 0, content: 'Elasticity...', filename: 'sum.pdf', similarity: 0.9 },
  { id: 'c2', document_id: 'd2', chunk_index: 3, content: 'Income...', filename: 'cheat.pdf', similarity: 0.8 },
  { id: 'c3', document_id: 'd3', chunk_index: 1, content: 'Slide text', filename: 'deck.pptx', similarity: 0.7 },
  { id: 'c4', document_id: 'd4', chunk_index: 0, content: 'Notes', filename: 'notes.docx', similarity: 0.6 },
];
const turnOf = (r) => r.call?.messages?.at(-1)?.content || '';
const pagesOf = (r) => (r.cites || []).map((c) => [c.page_start, c.page_end, c.page_kind]);

state.pageRows = [
  { id: 'c1', page_start: 12, page_end: 12, page_kind: 'page' }, { id: 'c2', page_start: 3, page_end: 4, page_kind: 'page' },
  { id: 'c3', page_start: 5, page_end: 5, page_kind: 'slide' }, { id: 'c4', page_start: null, page_end: null, page_kind: null },
];
state.pageError = null;
let r = await ask();
need(r.status === 200 && r.call?.system === SYSTEM_INSTRUCTIONS, 'route, pages read: answered, with the builder\'s system rules');
need(['[1] (sum.pdf, p. 12)', '[2] (cheat.pdf, pp. 3-4)', '[3] (deck.pptx, slide 5)', '[4] (notes.docx)'].every((l) => turnOf(r).includes(l)), 'route, pages read: the model\'s passages are labelled p. 12, pp. 3-4, slide 5, and the .docx by name alone');
need(JSON.stringify(pagesOf(r)) === JSON.stringify([[12, 12, 'page'], [3, 4, 'page'], [5, 5, 'slide'], [null, null, null]]), `route, pages read: X-Citations pages ${JSON.stringify(pagesOf(r))}`);

state.pageError = { code: '42703', message: 'column chunks.page_start does not exist' };
warns.length = 0;
r = await ask();
need(r.status === 200 && r.body === 'answer', 'route, columns MISSING (before the migration): the answer still comes');
need(turnOf(r).includes('[1] (sum.pdf)\nElasticity...') && !/p\. \d|pp\. |slide \d/.test(turnOf(r)), 'route, columns missing: every passage is labelled by its file alone, no page anywhere');
need(pagesOf(r).every((p) => p.every((v) => v === null)), 'route, columns missing: every citation\'s page is null');
need(warns.some((w) => w.includes('[chunk-pages]') && w.includes('42703')), 'route, columns missing: one [chunk-pages] warning names the code');

state.pageError = null;
state.pageRows = [{ id: 'c1', page_start: 0, page_end: 2, page_kind: 'page' }, { id: 'c2', page_start: 3, page_end: 3, page_kind: 'sheet' }, { id: 'c3', page_start: 5, page_end: null, page_kind: 'slide' }];
r = await ask();
need(!/p\. \d|pp\. |slide \d/.test(turnOf(r)) && pagesOf(r).every((p) => p.every((v) => v === null)), 'route, invalid stored values: no page invented, in the passages or the header');

state.chunks = [];
const before = state.pageReads;
r = await ask();
need(r.status === 200 && state.pageReads === before && turnOf(r).includes('(no relevant passages found)'), 'route, nothing retrieved: no page read at all, the context as before');

const route = readFileSync(resolvePath(ROOT, 'src/app/api/agent/route.ts'), 'utf8');
need(!/const SYSTEM_INSTRUCTIONS\s*=/.test(route) && /from '@\/lib\/answer-prompt'/.test(route), 'route.ts keeps no copy of the rules: it imports them from answer-prompt.ts');

console.log(`\n${passed} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
