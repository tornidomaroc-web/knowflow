/**
 * BIG ITEM 10, ASK FOLLOW-UP 5: a source pill's name ends with an ellipsis
 * only when it is truly too long for the pill.
 *
 * The owner's iPhone (2026-12-13 22:09, 393 pt, shell 2, Arabic dark): ONE
 * pill under an answer read "[1] Book..." although it had room for "[1] Book
 * 3". The pill has no width of its own: it is as wide as its content
 * (inline-flex, shrink-0, capped at its row), and the name's isolate (the box
 * that clips, `text-overflow: ellipsis`) is as wide as that layout makes it.
 * WebKit on the phone made it a hair narrower than its own text, as it made
 * #382's narrowest pills a hair narrower (they wrapped then; since #382 the
 * name is one line, so the same shortfall draws an ellipsis instead). An
 * ellipsis is drawn at the first fraction of a pixel the text overflows its
 * box, and it needs room for itself, so a shortfall too small to see takes the
 * name's last glyphs ("3" and its space). Chromium, and WebKit on Linux and
 * Windows with the same CSS and fonts, give the name its whole width (check
 * 46, scripts/design-c/askpills-webkit.mjs).
 *
 * THE RULE. A name whose laid-out text runs past its box by more than 0 and at
 * most FIT_SLACK px fits: the engine measured it a hair short. It is marked
 * `data-kf-fits`, and the isolate then clips nothing (`overflow: visible`,
 * `text-overflow: clip`, MessageBubble.tsx), so the whole name is drawn; what
 * runs past the box is at most FIT_SLACK px and lies in the pill's own padding
 * (English) or in the space after "[n]" (Arabic, about 3.4 px at 12 px). A
 * name longer than that is too long for the pill's widest width and keeps its
 * ellipsis, exactly as before. No box changes size, so the reading cannot feed
 * itself; it is taken again whenever a name's box changes size (the row
 * reflowing) or a font finishes loading.
 *
 * The overflow is read with the clip lifted for the reading: the text's own
 * laid-out width (a Range over it) against its box, not its max-content, so a
 * shortfall from either place (the flex layout or the text's own measure) is
 * seen. Where the name has its whole width (every engine design-c runs) the
 * text never overflows its box, the attribute is never set, and nothing
 * changes.
 */
export const FIT_SLACK = 2;

const NAME = '[data-kf-source-name] > [data-filename]';

/** How far the name's laid-out text runs past its box, in CSS px (0 or less when it fits). */
export function nameOverflow(box: HTMLElement): number {
  const { overflow, textOverflow } = box.style;
  box.style.overflow = 'visible';
  box.style.textOverflow = 'clip';
  const range = document.createRange();
  range.selectNodeContents(box);
  const text = range.getBoundingClientRect().width;
  const room = box.getBoundingClientRect().width;
  box.style.overflow = overflow;
  box.style.textOverflow = textOverflow;
  return text - room;
}

function check(row: HTMLElement) {
  for (const box of row.querySelectorAll<HTMLElement>(NAME)) {
    const over = nameOverflow(box);
    const fits = over > 0 && over <= FIT_SLACK;
    if (fits !== box.hasAttribute('data-kf-fits')) box.toggleAttribute('data-kf-fits', fits);
  }
}

/**
 * The pill row's ref (React 19 runs the returned cleanup): reads every name
 * now, whenever one of their boxes changes size, and whenever fonts finish
 * loading (a name capped at the row's width keeps its box when a font swaps
 * in, so the observer alone would not see its text change). Never runs on the
 * server. MessageBubble passes it through a callback keyed on its pills, so a
 * re-render (every streamed chunk re-renders the whole thread) does not read
 * again.
 */
export function fitPillNames(row: HTMLElement | null): (() => void) | undefined {
  if (!row || typeof ResizeObserver === 'undefined') return undefined;
  const again = () => check(row);
  const ro = new ResizeObserver(again);
  for (const box of row.querySelectorAll<HTMLElement>(NAME)) ro.observe(box);
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  fonts?.addEventListener('loadingdone', again);
  check(row);
  return () => {
    ro.disconnect();
    fonts?.removeEventListener('loadingdone', again);
  };
}
