import { Children, Fragment, useCallback, type ReactNode } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import { readsRightToLeft, splitLatinGroups } from '@/lib/latin-groups';
import { keepLastCitedWord, keepMarkersWithBefore, leadingMarkers } from '@/lib/separator';
import { keepIndexMarks } from '@/lib/plain-formulas';
import { FileName } from '@/components/ui/FileName';
import { ClayChipFile } from '@/components/clay/ClayIcons';
import { isolatedPageLabel, pageLabelParts, type ChunkPages, type PageLabelStrings } from '@/lib/citation-pages';
import { citedFiles, endsWithRefusal } from '@/lib/cited-sources';
import { fitPillNames } from '@/components/agent/pill-name-fit';

export interface Citation extends ChunkPages {
  index: number;
  document_id: string;
  chunk_id: string;
  filename: string;
  similarity: number;
}

interface MessageBubbleProps {
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
  citations?: Citation[];
  /**
   * Step Redesign-2: where a source pill goes, the material's card on its
   * subject page (`/dashboard/knowledge/<kb>#material-<document id>`). Without
   * it the pills stay labels, as before.
   */
  sourceHref?: (c: Citation) => string;
  /** The heading over the source pills ("Sources" / "المصادر"). */
  sourcesLabel?: string;
  /** G2: the words of a pill's page or slide label; without them no label is drawn. */
  pageLabels?: PageLabelStrings;
  /**
   * The locale's reading direction (the layout's <html dir> rule). The pill row
   * stays dir="ltr" (#124); only the page label's edge follows it: under the
   * name's right edge in Arabic, its left edge in English.
   */
  readingDir?: 'ltr' | 'rtl';
  /**
   * The route's refusal line (dashboard.agent.refused). An answer that ends
   * with it was declined, and shows no source pill (big item 10, Ask
   * follow-up 4).
   */
  refusal?: string;
}

/**
 * One turn of the conversation. The student's bubble is gold and sits at the
 * end of the line; the answer is a clay card at the start, with its sources
 * under it as pills that open the material (Step Redesign-2). The pill row
 * stays dir="ltr" (register #124): the "[1]" index sits left of the name in
 * both languages, and FileName keeps the name one unit. The pill shows the
 * name without its extension (Step Store-Fix-1); its title keeps the full name.
 *
 * Whitespace (Step Store-Fix-2). ReactMarkdown puts a newline text node
 * between every two blocks; under `whitespace-pre-wrap` each of those drew a
 * blank line, so an answer's heading and paragraphs sat a whole empty line
 * apart on top of their margins (ar/04 of run 38618442205). The answer's
 * bubble now wraps whitespace normally; inside a paragraph a single newline
 * still breaks the line (`whitespace-pre-line`), as it did. Not on a list
 * item: a loose item holds its paragraphs between newline nodes too. The
 * student's own bubble keeps `pre-wrap`: what they typed is shown as typed.
 */
/**
 * Finding (b), 2026-11-07: in an answer that reads right to left, each
 * bracketed Latin group in the text ("(Aerobic Respiration)") becomes its own
 * left-to-right isolate, so its brackets are never mirrored or left alone at
 * a line's edge; a short one is one unbreakable piece no wider than the line
 * (src/lib/latin-groups.ts). Only text children are touched: citation markers
 * "[1]" are plain text outside any group, and `code` and the source pills
 * never pass through here.
 *
 * The review of PR #310 (2026-11-07): in EVERY answer, either direction, a
 * citation marker "[1]" / "[1][2]" and its punctuation never start a line
 * (keepMarkersWithBefore, src/lib/separator.ts): it stays with the word
 * before it. After a short Latin group the marker joins the group's closing
 * bracket inside the group's one box, so the two move to the next line
 * together. design-c's check 11 (pr4.mjs, markerLines) reads it.
 */
const SHORT_BOX = 'inline-block max-w-full whitespace-normal [overflow-wrap:anywhere]';

function answerText(children: ReactNode, rtl: boolean, block = false): ReactNode {
  const last = Children.count(children) - 1;
  return Children.map(children, (raw, at) => {
    if (typeof raw !== 'string') return raw;
    // A paragraph's or item's last text: its last cited word keeps the word
    // before it (keepLastCitedWord, big item 10).
    const child = block && at === last ? keepLastCitedWord(keepMarkersWithBefore(raw)) : raw;
    const pieces = rtl ? splitLatinGroups(child) : [child];
    if (pieces.length === 1 && typeof pieces[0] === 'string') return keepMarkersWithBefore(child);
    const out: ReactNode[] = [];
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (typeof p === 'string') {
        if (p) out.push(keepMarkersWithBefore(p));
        continue;
      }
      const next = pieces[i + 1];
      const lead = p.short && typeof next === 'string' ? leadingMarkers(next) : null;
      if (lead) {
        out.push(
          <span key={i} data-kf-latin-group="short" className={SHORT_BOX}>
            <bdi dir="ltr">{p.group}</bdi>
            {` ${keepMarkersWithBefore(lead.markers)}`}
          </span>,
        );
        pieces[i + 1] = lead.rest;
        continue;
      }
      out.push(
        <bdi
          key={i}
          dir="ltr"
          data-kf-latin-group={p.short ? 'short' : 'long'}
          className={p.short ? SHORT_BOX : '[overflow-wrap:anywhere]'}
        >
          {p.group}
        </bdi>,
      );
    }
    return out;
  });
}

export function MessageBubble({ role, content, isStreaming, citations, sourceHref, sourcesLabel, pageLabels, readingDir = 'ltr', refusal }: MessageBubbleProps) {
  const isUser = role === 'user';
  // Big item 10, Ask follow-up 4: one pill per file the answer cites, with the
  // markers it cites, once the answer is complete (src/lib/cited-sources.ts).
  // None while it streams (the markers are still arriving and the refusal
  // line comes last), none for a declined answer, and no "Sources" line over
  // an answer that cites nothing.
  const files = isUser || isStreaming || endsWithRefusal(content, refusal) ? [] : citedFiles(content, citations);
  const rtl = readsRightToLeft(content);
  // Follow-up 5: the pill row's ref, the same function while the pills stay the same, so
  // the re-render every streamed chunk causes does not read every pill again.
  const pillsKey = files.map((f) => `${f.first.chunk_id}:${f.first.filename}:${f.markers.join(',')}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the pills, not on the files array (a new array every render)
  const fitRef = useCallback((row: HTMLDivElement | null) => fitPillNames(row), [pillsKey]);
  const iso = isUser ? (c: ReactNode) => c : (c: ReactNode) => answerText(c, rtl);
  const isoBlock = isUser ? (c: ReactNode) => c : (c: ReactNode) => answerText(c, rtl, true);
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      {/* Big item 10: on a phone an answer is reading material, not a chat
          line, so it takes the conversation's full width; the question keeps
          85%. From md both keep 75% (the desk is unchanged). */}
      <div data-kf-bubble-row={isUser ? 'question' : 'answer'} className={`flex flex-col gap-2 md:max-w-[75%] ${isUser ? 'max-w-[85%] items-end' : 'w-full max-w-full items-start md:w-auto'}`}>
        {/* Design "C", PR 4: the question a gold clay bubble at the end, the
            answer a clay card at the start, each with its tail corner on
            the side it speaks from (the landing's answer card, Landing.dc.html).
            The card's padding and margins are the same as before, so the
            blocks inside it keep their 8 px rhythm (render-fix2's gap check). */}
        <div
          dir="auto"
          data-kf-bubble={isUser ? 'question' : 'answer'}
          className={`rounded-[1.25rem] p-4 text-sm ${isUser ? '' : 'w-full md:w-auto'} ${
            isUser ? 'whitespace-pre-wrap' : ''
          } ${
            isUser
              ? 'kf-bubble-user rounded-ee-md bg-primary text-primary-foreground'
              : 'kf-card !rounded-[1.25rem] !rounded-es-md bg-surface text-foreground'
          }`}
        >
          {/* Markdown marks inherit the bubble's text color so they read on both
              the gold user bubble and the surface assistant bubble. */}
          <ReactMarkdown
            components={{
              // The deferred "ATP [1]." case (2026-11-10): an answer's paragraph
              // and list item wrap with text-wrap: pretty, so the last line is
              // not one word and its citation alone under a full line (check
              // 12, scripts/design-c/pr4.mjs). Engines without it wrap as before.
              p: ({ children }) => <p className={`mb-2 last:mb-0 ${isUser ? '' : 'whitespace-pre-line [text-wrap:pretty]'}`}>{isoBlock(children)}</p>,
              strong: ({ children }) => <strong className="font-semibold">{iso(children)}</strong>,
              em: ({ children }) => <em>{iso(children)}</em>,
              ul: ({ children }) => <ul className="mb-2 list-inside list-disc space-y-1">{children}</ul>,
              ol: ({ children }) => <ol className="mb-2 list-inside list-decimal space-y-1">{children}</ol>,
              li: ({ children }) => <li className={`text-sm ${isUser ? '' : '[text-wrap:pretty]'}`}>{isoBlock(children)}</li>,
              // `font-mono` DROPPED, not remapped. Tailwind's stock mono stack is
              // Latin-only, and this span holds arbitrary model output — in an
              // Arabic-first product that is frequently Arabic, which would render
              // in an arbitrary system fallback. Unlike the landing terminal the
              // content is unknown, so it cannot be scoped; and no theme `mono`
              // ordering is correct on every platform (see page.tsx). The span keeps
              // its fill, padding and size, so code still reads as code. Register #92.
              code: ({ children }) => (
                <code className="rounded bg-muted px-1 py-0.5 text-xs">{children}</code>
              ),
              h1: ({ children }) => <h1 className="mb-2 text-lg font-bold">{iso(children)}</h1>,
              h2: ({ children }) => <h2 className="mb-2 text-base font-bold">{iso(children)}</h2>,
              h3: ({ children }) => <h3 className="mb-1 text-sm font-bold">{iso(children)}</h3>,
            }}
          >
            {keepIndexMarks(content)}
          </ReactMarkdown>
          {isStreaming && (
            <span className="mt-2 inline-block animate-pulse font-bold text-primary">▋</span>
          )}
        </div>
        {files.length > 0 && (
          <>
            {sourcesLabel && <p className="px-1 text-[11px] font-semibold text-muted-foreground">{sourcesLabel}</p>}
            {/* Each source a clay pill with a small file chip, as the landing's
                answer card draws them; 44 pt tall when it is a link. The row
                stays dir="ltr" (register #124): "[1]" sits left of the name in
                both languages, and FileName keeps the name one unit. */}
            {/* max-w-full: a name that does not wrap must not widen the row past
                the answer's column (it ends with an ellipsis instead).
                Follow-up 5: fitPillNames (pill-name-fit.ts) keeps a name whole
                when the engine gave its box a hair less than its text, as
                WebKit on the owner's iPhone did ("[1] Book..."). */}
            <div className="max-w-full flex flex-wrap gap-2 px-1" dir="ltr" ref={fitRef}>
              {files.map((f, i) => {
                // Follow-up 4: the pill is the file's; its link, name and chip
                // are those of the source the answer cites first. Its markers
                // are the answer's own numbers ("[1] [3] [5]"), ascending; its
                // pages are the cited sources' known pages, merged.
                const c = f.first;
                // G2: the page or slide, only when it is known (never a guess).
                // The label sits on line 2 under the name, smaller and muted, at
                // the edge where the locale's reading starts (right in Arabic,
                // left in English), with no separator. Its own run (dir="auto":
                // "ص 12" reads right to left) with the range in a left-to-right
                // isolate, so "3-4" never shows as "4-3" after an Arabic word.
                // design-c's check 9 reads all of it (pr4.mjs).
                //
                // Big item 10, Ask follow-up 3 (the owner's iPhone, 393 pt, eight
                // "[n] Book 3" pills): the name is ONE line, "[n] " and the name
                // side by side. "[n] " never shrinks (`pre`: its space is kept);
                // a name too long for the pill's widest width (the row's) ends
                // with an ellipsis on that line, on the side where it ends: the
                // name's isolate is its own box in the name's direction (left in
                // Arabic, right in English), so its first letter stays in view.
                // The isolate is laid out as before, so a name that fits draws
                // the same glyphs at the same places as before. Before, the name
                // wrapped with text-wrap: balance and the pill could shrink: on
                // the iPhone the three narrowest pills ("1" is the narrowest
                // figure) shared a line they only just fit, were given a hair
                // less than their text (inferred: Chromium does not do it), and
                // each broke into "[n]" over "Book 3". The pill never shrinks now (`shrink-0`,
                // capped at the row's width), and a name never wraps. design-c's
                // check 44 reads it (askpills.mjs).
                //
                // Follow-up 4: several known pages are several labels on that
                // line ("p. 3 p. 9", "pp. 3-5"), each one its own unbroken
                // run, a space between them: no new word and no separator
                // (check 9 (c) refuses a dot in a pill). A list too long for
                // the pill wraps between runs, never inside one. One page or
                // range is drawn exactly as before (data-kf-page-runs aside).
                const asChunk = (p: (typeof f.pages)[number]): ChunkPages => ({ page_start: p.start, page_end: p.end, page_kind: p.kind });
                const runs = pageLabels ? f.pages.map((p) => pageLabelParts(asChunk(p), pageLabels)).filter((p): p is NonNullable<typeof p> => !!p) : [];
                const runsAttr = runs.map((p) => `${p.from}-${p.to}`).join(' ');
                const name = (
                  <span data-kf-source-name="" className="flex min-w-0 max-w-full whitespace-pre">
                    {/* The same text nodes as before ("[", n, "] "), so a pill with one
                        marker draws exactly as main did: one node "[1] " moves Latin
                        names by a sub-pixel (design-c check 22, ask-latin-desk). */}
                    {f.markers.map((n, k) => <Fragment key={n}>{k ? ' [' : '['}{n}{k === f.markers.length - 1 ? '] ' : ']'}</Fragment>)}<FileName name={c.filename} inline withoutExtension className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap data-[kf-fits]:overflow-visible data-[kf-fits]:[text-overflow:clip]" />
                  </span>
                );
                const page = runs.length === 1 ? runs[0] : null;
                const body = (
                  <>
                    <ClayChipFile tone={i % 2 ? 'blue' : 'peach'} />
                    {runs.length ? (
                      <span className={`flex min-w-0 flex-col ${readingDir === 'rtl' ? 'items-end' : 'items-start'} py-1.5 leading-tight`}>
                        {name}
                        {page ? (
                          <span
                            data-kf-source-page=""
                            data-kf-page-runs={runsAttr}
                            data-kf-page-from={page.range ? page.from : undefined}
                            data-kf-page-to={page.range ? page.to : undefined}
                            dir="auto"
                            className="whitespace-nowrap text-[0.917em] font-medium text-muted-foreground"
                          >
                            {page.before}
                            {page.range && <bdi dir="ltr">{page.range}</bdi>}
                            {page.after}
                          </span>
                        ) : (
                          <span data-kf-source-page="" data-kf-page-runs={runsAttr} dir="auto" className="text-[0.917em] font-medium text-muted-foreground">
                            {runs.map((p, k) => (
                              <span key={`${p.from}-${p.to}`}>
                                {k > 0 && ' '}
                                <span
                                  data-kf-page-from={p.range ? p.from : undefined}
                                  data-kf-page-to={p.range ? p.to : undefined}
                                  className="whitespace-nowrap"
                                >
                                  {p.before}
                                  {p.range && <bdi dir="ltr">{p.range}</bdi>}
                                  {p.after}
                                </span>
                              </span>
                            ))}
                          </span>
                        )}
                      </span>
                    ) : (
                      name
                    )}
                  </>
                );
                const pageTexts = pageLabels ? f.pages.map((p) => isolatedPageLabel(asChunk(p), pageLabels)).filter(Boolean) : [];
                const title = `${c.filename}${pageTexts.length ? ` · ${pageTexts.join(' · ')}` : ''} · ${(f.similarity * 100).toFixed(0)}% match`;
                // With a destination the pill is a link to the material.
                return sourceHref ? (
                  <Link key={c.chunk_id} href={sourceHref(c)} title={title} data-kf-source="" className="kf-pill inline-flex min-h-[2.75rem] max-w-full shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {body}
                  </Link>
                ) : (
                  <span key={c.chunk_id} title={title} className="kf-pill inline-flex min-h-8 max-w-full shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold text-muted-foreground">
                    {body}
                  </span>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
