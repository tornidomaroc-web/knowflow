/**
 * BIG ITEM 10, ASK FOLLOW-UP 4 (the owner's approval, 2026-12-13 17:56):
 * under an answer, ONE source pill per file, carrying only the markers the
 * answer cites ("[1] [3] [5] Book 3"); a file the answer never cites shows no
 * pill. Until now every retrieved passage (MATCH_COUNT 8, sent in X-Citations
 * before the answer streams) was a pill of its own: the owner's iPhone showed
 * eight "[n] Book 3" pills under an answer that cited three of them.
 *
 * THE CHANGE (src/lib/cited-sources.ts, MessageBubble.tsx): once the answer is
 * complete, its markers are read from its own text; the cited sources are
 * grouped by file, in the order the answer first cites each file; each pill
 * keeps the answer's numbers (never renumbered, ascending) and the cited
 * sources' known pages merged without repeats. No pill while the answer
 * streams (as before), none under a declined answer (the route's refusal
 * line, dashboard.agent.refused, ends it), and no "Sources" line over an
 * answer that cites nothing.
 *
 * CHECK 45 (askCitedMeasure, both sides; judged on AFTER). Each fixture is a
 * question typed into the real ChatBox (`?view=app`) and answered in the page
 * (askCitedMock: the answer and its X-Citations), so the live path is the one
 * measured; `askc-reopen` measures the reopened conversation `?open=c7` (the
 * owner's case, from the preview's history). Per fixture, the pills' names
 * ("[1] [3] [5] Book 3"), their page runs (data-kf-page-runs), the materials
 * they link to, and whether the "Sources" line is drawn, against FIXTURES'
 * `want`. Main draws one pill per retrieved passage and a pill under a
 * declined answer, so every fixture had to FAIL on BEFORE while #383 was open.
 * That hold is retired now #383 is on main (Ask follow-up 5, render.mjs): main
 * passes them, and check 45 judges AFTER only.
 *
 * The same FIXTURES are rendered with react-dom/server by
 * scripts/verify-ask-cited.mjs (tier 0, the typecheck job).
 */

// A source as the route sends it: [index, document, file, similarity, pages [start, end, kind] or null].
const src = (i, doc, filename, similarity, p = null) => ({ i, doc, filename, similarity, p });

export const FIXTURES = [
  {
    key: 'same-file',
    why: 'eight sources of one file, the answer cites [1], [3] and [5]: one pill',
    question: 'askc: how do supply and demand meet?',
    answer: 'Supply rises as goods sell for more [1]. Demand falls as they cost more [3].\n\nThe market clears where the two meet [5].',
    sources: Array.from({ length: 8 }, (_, k) => src(k + 1, 'b3', 'Book 3.docx', 0.9 - k * 0.02)),
    want: { names: ['[1] [3] [5] Book 3'], runs: [''], docs: ['b3'] },
  },
  {
    key: 'one-uncited',
    why: 'two files, the answer cites only the first (and a [7] that names no source): one pill',
    question: 'askc: what is elasticity?',
    answer: 'Elasticity measures how much demand changes when the cost changes [1]. A value above one is elastic [7].',
    sources: [src(1, 'n2', 'Chapter 2 notes.pdf', 0.91, [4, 4, 'page']), src(2, 'x19', 'Old exam 2019.pdf', 0.74, [2, 2, 'page'])],
    want: { names: ['[1] Chapter 2 notes'], runs: ['4-4'], docs: ['n2'] },
  },
  {
    key: 'no-cite',
    why: 'three sources, the answer cites none: no pill and no "Sources" line',
    question: 'askc: say hello',
    answer: 'Hello. Ask me anything about your files.',
    sources: [src(1, 'a1', 'Chapter 1.pdf', 0.6), src(2, 'a2', 'Chapter 2.pdf', 0.55), src(3, 'a3', 'Chapter 3.pdf', 0.5)],
    want: { names: [] },
  },
  {
    key: 'refused',
    why: 'the model declined after a first sentence that cites [1]: the refusal line ends the answer, no pill',
    question: 'askc: a declined question',
    answer: 'The first part of an answer [1].',
    refused: true,
    sources: [src(1, 'r1', 'Chapter 4.pdf', 0.8, [6, 6, 'page']), src(2, 'r2', 'Chapter 5.pdf', 0.7)],
    want: { names: [] },
  },
  {
    key: 'pages',
    why: 'two files; the second file is cited first; one file cited at pp. 4-5, p. 3 twice and p. 9 (p. 20 not cited): its pages merge to 3-5 and 9',
    question: 'askc: where are the formulas?',
    answer: 'The workbook lists the formulas [6]. The lecture derives them [2][1], with a worked case [3].\n\nThe summary repeats the first one [4].',
    sources: [
      src(1, 'l4', 'Lecture 4.pdf', 0.9, [4, 5, 'page']),
      src(2, 'l4', 'Lecture 4.pdf', 0.88, [3, 3, 'page']),
      src(3, 'l4', 'Lecture 4.pdf', 0.86, [9, 9, 'page']),
      src(4, 'l4', 'Lecture 4.pdf', 0.84, [3, 3, 'page']),
      src(5, 'l4', 'Lecture 4.pdf', 0.82, [20, 20, 'page']),
      src(6, 'wb', 'Formula workbook.pdf', 0.8, [7, 7, 'page']),
    ],
    want: { names: ['[6] Formula workbook', '[1] [2] [3] [4] Lecture 4'], runs: ['7-7', '3-5 9-9'], docs: ['wb', 'l4'] },
  },
];

/** The fixture's sources as the route's X-Citations objects. */
export function citesOf(fx) {
  return fx.sources.map((s) => ({
    index: s.i, document_id: s.doc, chunk_id: `${s.doc}-${s.i}`, filename: s.filename, similarity: s.similarity,
    page_start: s.p ? s.p[0] : null, page_end: s.p ? s.p[1] : null, page_kind: s.p ? s.p[2] : null,
  }));
}

/** The reopened conversation `?open=c7` (the preview's history, page.tsx): the owner's case. */
export const REOPEN = { key: 'reopen', want: { names: ['[1] [3] [5] Book 3'], runs: [''], docs: ['b3'] } };

/** The refusal line, both locales, read from the dictionaries (never typed here). */
export function refusalLines(root, readFileSync, join) {
  const out = {};
  for (const l of ['ar', 'en']) {
    const src = readFileSync(join(root, 'src', 'lib', 'i18n', 'locales', `${l}.ts`), 'utf8');
    const m = /\brefused:\s*(['"])((?:\\.|(?!\1).)*)\1/.exec(src);
    if (!m) throw new Error(`check 45: no dashboard.agent.refused in ${l}.ts`);
    out[l] = m[2].replace(/\\(['"\\])/g, '$1');
  }
  return out;
}

export function askCitedScreens(add, { APP }) {
  const o = (askc) => ({ askc, pr4: 'ask', same: false, grow: true });
  for (const fx of FIXTURES) add(`askc-${fx.key}`, 'preview/ask', { platform: 'native', view: 'app' }, APP, o(fx.key));
  add('askc-reopen', 'preview/ask', { platform: 'native', view: 'app', open: 'c7' }, APP, o('reopen'));
}

/** /api/agent answered in the page for a fixture's question; false for anything else. */
export function askCitedMock(job, r, refusal) {
  if (r.method() !== 'POST' || new URL(r.url()).pathname !== '/api/agent') return false;
  const msg = JSON.parse(r.postData() || '{}').message || '';
  const fx = FIXTURES.find((x) => x.question === msg);
  if (!fx) return false;
  const body = fx.refused ? `${fx.answer}\n\n${refusal[job.locale]}` : fx.answer;
  r.respond({
    status: 200,
    contentType: 'text/plain; charset=utf-8',
    headers: { 'X-Conversation-Id': 'proof-conversation', 'X-Citations': Buffer.from(JSON.stringify(citesOf(fx))).toString('base64') },
    body,
  });
  return true;
}

/** The fixture's question through the real composer; done when the answer has stopped streaming. */
export async function askCitedAct(tab, job) {
  const fx = FIXTURES.find((x) => x.key === job.s.askc);
  if (!fx) return { act: `askc-${job.s.askc}` };
  await tab.evaluate((text) => {
    const t = document.querySelector('[data-kf-composer] textarea');
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    set.call(t, text);
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }, fx.question);
  await tab.waitForFunction(() => { const b = document.querySelector('[data-kf-composer] button'); return b && !b.disabled; }, { timeout: 10000 });
  await tab.evaluate(() => document.querySelector('[data-kf-composer] button').click());
  // The answer card holds the fixture's first words, and the streaming cursor (the pulse) is gone.
  const head = fx.answer.slice(0, 16);
  await tab.waitForFunction((h) => {
    const cards = [...document.querySelectorAll('[data-kf-bubble="answer"]')];
    const last = cards[cards.length - 1];
    return !!last && (last.textContent || '').includes(h) && !document.querySelector('[data-kf-thread] .animate-pulse');
  }, { timeout: 20000 }, head);
  await tab.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
  return { act: `askc-${fx.key}` };
}

/**
 * CHECK 45. Self-contained: serialised into the page with the fixture's `want`.
 * Reads the LAST answer of the conversation (the fixture's, or c7's only one).
 */
export function askCitedMeasure(want) {
  const rows = [...document.querySelectorAll('[data-kf-bubble-row="answer"]')];
  const row = rows[rows.length - 1];
  const findings = [];
  if (!row) return { names: [], runs: [], docs: [], heading: false, findings: ['no answer on the screen'], finding: 'check 45: no answer on the screen' };
  const pills = [...row.querySelectorAll('.flex.flex-wrap[dir="ltr"] > .kf-pill')];
  const names = pills.map((p) => ((p.querySelector('[data-kf-source-name]') || {}).textContent || '').replace(/\s+/g, ' ').trim());
  const runs = pills.map((p) => { const l = p.querySelector('[data-kf-source-page]'); return l ? (l.getAttribute('data-kf-page-runs') || '?') : ''; });
  const docs = pills.map((p) => { const h = p.getAttribute('href') || ''; return h.includes('#material-') ? h.split('#material-')[1] : null; });
  // The "Sources" line is the row's only paragraph of its own (the answer's paragraphs are inside its card).
  const heading = !!row.querySelector(':scope > p');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(names, want.names)) findings.push(`pills ${JSON.stringify(names)}, want ${JSON.stringify(want.names)}`);
  if (want.runs && !same(runs, want.runs)) findings.push(`page runs ${JSON.stringify(runs)}, want ${JSON.stringify(want.runs)}`);
  if (want.docs && !same(docs, want.docs)) findings.push(`links to ${JSON.stringify(docs)}, want ${JSON.stringify(want.docs)}`);
  if (heading !== want.names.length > 0) findings.push(`the "Sources" line is ${heading ? 'drawn' : 'absent'}, want ${want.names.length ? 'drawn' : 'absent'}`);
  return { names, runs, docs, heading, findings, finding: findings.length ? `check 45: ${findings.join('; ')}` : null };
}

/** One line per side for the log. */
export function askCitedLine(m) {
  return `${m.names.length} pill(s) ${JSON.stringify(m.names)}, runs ${JSON.stringify(m.runs)}, "Sources" ${m.heading ? 'drawn' : 'absent'}`;
}
