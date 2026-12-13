/**
 * Executable proof for big item 10, Ask follow-up 4 (the owner's approval,
 * 2026-12-13 17:56): under an answer, ONE source pill per file, carrying only
 * the markers the answer cites ("[1] [3] [5] Book 3"); a file the answer never
 * cites shows no pill; an answer that cites nothing shows no "Sources" line; a
 * declined answer (the route's refusal line) shows no pill.
 *
 * Pure: src/lib/cited-sources.ts on its own, then the REAL MessageBubble
 * through react-dom/server with the five fixtures design-c's check 45 drives
 * in the browser (scripts/design-c/askcited.mjs, the same FIXTURES). On main
 * cited-sources.ts does not exist and MessageBubble draws one pill per
 * retrieved passage, so every fixture fails there.
 *
 * Tier 0: no network, no app, no credential.
 *
 * Usage: node --experimental-strip-types scripts/verify-ask-cited.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { existsSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { FIXTURES, citesOf } from './design-c/askcited.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
installTsxHooks(ROOT);
const failures = [];
let passes = 0;
const check = (ok, msg) => { if (ok) passes++; else failures.push(msg); };
const load = async (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);

const React = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { useTranslation } = await load('src/lib/i18n/index.ts');

// 1. The helper (absent on main).
const libPath = resolvePath(ROOT, 'src/lib/cited-sources.ts');
check(existsSync(libPath), 'src/lib/cited-sources.ts does not exist (main draws every retrieved passage)');
if (existsSync(libPath)) {
  const { citedNumbers, mergePages, citedFiles, endsWithRefusal } = await load('src/lib/cited-sources.ts');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  check(eq(citedNumbers('a [3] b [1][3] c [5].', 8), [3, 1, 5]), 'citedNumbers keeps first-appearance order, each number once');
  check(eq(citedNumbers('a [1, 3] b [2-4] c [6–7] d [8\u060c2]', 8), [1, 3, 2, 4, 6, 7, 8]), 'citedNumbers reads lists (Latin and Arabic comma) and ranges (hyphen, en dash)');
  check(eq(citedNumbers('\u0623 [\u0661] \u0628 [\u06f2]', 8), [1, 2]), 'citedNumbers reads Arabic-Indic and Eastern Arabic-Indic digits');
  check(eq(citedNumbers('in [2026] and [1-2000] and [0]', 8), [2026, 0]), 'a range wider than the sources is not a marker (numbers with no source are dropped later)');
  check(eq(citedNumbers('no markers here (1) {2}', 8), []), 'parentheses and braces are not markers');
  check(eq(citedNumbers('a [1; 3] b [4\u061b5]', 8), [1, 3, 4, 5]), 'citedNumbers reads semicolon lists (Latin and Arabic)');
  check(eq(citedNumbers('on [0, 1] and [7, 9] then [2]', 8), [2]), 'a list with a number naming no source is an interval, not a citation');
  check(eq(mergePages([{ page_start: 4, page_end: 5, page_kind: 'page' }, { page_start: 3, page_end: 3, page_kind: 'page' }, { page_start: 9, page_end: 9, page_kind: 'page' }, { page_start: 3, page_end: 3, page_kind: 'page' }, { page_start: null, page_end: null, page_kind: null }]),
    [{ start: 3, end: 5, kind: 'page' }, { start: 9, end: 9, kind: 'page' }]), 'mergePages joins touching and repeated pages, keeps gaps, drops unknown ones');
  check(eq(mergePages([{ page_start: 2, page_end: 2, page_kind: 'slide' }, { page_start: 1, page_end: 1, page_kind: 'page' }]).map((p) => p.kind), ['slide', 'page']), 'mergePages never joins a slide with a page');
  const s = (i, doc) => ({ index: i, document_id: doc, chunk_id: `c${i}`, filename: `${doc}.pdf`, similarity: 0.9 - i / 100 });
  check(eq(citedFiles('x [9] y [0]', [s(1, 'a'), s(2, 'b')]), []), 'a number with no matching source is no pill');
  check(eq(citedFiles('x', null), []) && eq(citedFiles('x [1]', []), []), 'no sources, no pill');
  const two = citedFiles('x [3] y [1] z [2]', [s(1, 'a'), s(2, 'b'), s(3, 'a')]);
  check(eq(two.map((f) => [f.first.document_id, f.markers]), [['a', [1, 3]], ['b', [2]]]), `files in first-citation order, markers ascending: ${JSON.stringify(two.map((f) => [f.first.document_id, f.markers]))}`);
  check(two[0].first.index === 3 && two[0].similarity === 0.89, 'the pill links to the source the answer cites first, its title shows the best match of the cited ones');
  check(endsWithRefusal('text [1]\n\nNo.  ', 'No.') && !endsWithRefusal('No. then more', 'No.') && !endsWithRefusal('anything', '') && !endsWithRefusal('anything', undefined), 'endsWithRefusal: the line at the very end only; no line, no refusal');
}

// 2. The component, on the five fixtures, in both locales.
const { MessageBubble } = await load('src/components/agent/MessageBubble.tsx');
const tags = (html, attr) => [...html.matchAll(new RegExp(`<(?:a|span)[^>]*${attr}[^>]*>`, 'g'))].length;
const text = (h) => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
for (const locale of ['ar', 'en']) {
  const t = useTranslation(locale);
  const refusal = t.dashboard.agent.refused;
  for (const fx of FIXTURES) {
    const content = fx.refused ? `${fx.answer}\n\n${refusal}` : fx.answer;
    const html = renderToStaticMarkup(React.createElement(MessageBubble, {
      role: 'assistant',
      content,
      citations: citesOf(fx),
      sourceHref: (c) => `/${locale}/dashboard/knowledge/k#material-${c.document_id}`,
      sourcesLabel: t.dashboard.agent.sources,
      pageLabels: t.dashboard.agent,
      readingDir: locale === 'ar' ? 'rtl' : 'ltr',
      refusal,
    }));
    const pills = [...html.matchAll(/<a [^>]*data-kf-source=""[^>]*>([\s\S]*?)<\/a>/g)];
    const names = pills.map((p) => {
      const seg = p[1];
      const a = seg.indexOf('data-kf-source-name');
      if (a < 0) return null;
      const b = seg.indexOf('data-kf-source-page');
      return text(seg.slice(seg.indexOf('>', a) + 1, b < 0 ? seg.length : seg.lastIndexOf('<span', b))).replace(/\s+/g, ' ').trim();
    });
    const runs = pills.map((p) => { const m = p[1].match(/data-kf-page-runs="([^"]*)"/); return m ? m[1] : ''; });
    const hrefs = pills.map((p) => (p[0].match(/href="([^"]*)"/) || [])[1]);
    const heading = html.includes(`>${t.dashboard.agent.sources}</p>`);
    const where = `${locale} ${fx.key}`;
    check(pills.length === fx.want.names.length, `${where}: ${pills.length} pill(s), want ${fx.want.names.length} (${fx.why})`);
    check(JSON.stringify(names) === JSON.stringify(fx.want.names), `${where}: pill names ${JSON.stringify(names)}, want ${JSON.stringify(fx.want.names)}`);
    check(heading === fx.want.names.length > 0, `${where}: the "Sources" line is ${heading ? 'drawn' : 'absent'}, want ${fx.want.names.length ? 'drawn' : 'absent'}`);
    if (fx.want.runs) check(JSON.stringify(runs) === JSON.stringify(fx.want.runs), `${where}: page runs ${JSON.stringify(runs)}, want ${JSON.stringify(fx.want.runs)}`);
    if (fx.want.docs) check(JSON.stringify(hrefs.map((h) => h && h.split('#material-')[1])) === JSON.stringify(fx.want.docs), `${where}: links ${JSON.stringify(hrefs)}, want the materials ${JSON.stringify(fx.want.docs)}`);
    check(tags(html, 'data-kf-source-page') === (fx.want.runs || []).filter(Boolean).length, `${where}: ${tags(html, 'data-kf-source-page')} page label(s), want one per pill with a known page`);
    // While the answer streams: no pill, no "Sources" line (as before this change).
    const live = renderToStaticMarkup(React.createElement(MessageBubble, { role: 'assistant', content, citations: citesOf(fx), sourcesLabel: t.dashboard.agent.sources, isStreaming: true, refusal }));
    check(!live.includes('data-kf-source-name'), `${where}: a pill is drawn while the answer streams`);
  }
}
// 3. ChatBox hands MessageBubble the route's refusal line.
const { readFileSync } = await import('node:fs');
const chat = readFileSync(resolvePath(ROOT, 'src/components/agent/ChatBox.tsx'), 'utf8');
check(chat.includes('refusal={t.dashboard.agent.refused}'), 'ChatBox does not pass dashboard.agent.refused to MessageBubble');

for (const f of failures) console.log(`FAIL ${f}`);
console.log(`\n${passes} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
