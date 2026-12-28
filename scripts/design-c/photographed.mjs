/**
 * CHECK 74: THE PHOTOGRAPHED MATERIAL'S LINE (design-c).
 *
 * The card of a material read from photos says so, and what to check
 * (`dashboard.subjectDetail.photographedLine`; src/lib/photographed.ts).
 *
 * WHAT IS DRAWN: preview/subject?view=scanned, a subject holding one scan and
 * one uploaded file, with the real summary, quiz, rename and delete controls,
 * ar and en, light and dark, at 393 x 852 and 360 x 800, in the app (shell 2)
 * and on the web. New screens: main has no such view, so check 22 does not hold
 * them. Every other screen stays held, so the line is proved to have moved
 * nothing on a card that is not a scan.
 *
 * JUDGED ON AFTER: one line, on the scan's card and not on the other; its words
 * are the dictionary's; it is the last thing above the card's actions; it
 * starts where the card's text starts (the right in Arabic); at most two lines,
 * inside the card, not cut. Contrast, one-word lines and the rest are the
 * generic checks'.
 *
 * FORCED on AFTER, each of which must be flagged (PHOTO_KINDS): gone, leak (on
 * the other card too), below (under the actions), cut (one clipped line),
 * words (other words), side (aligned to the wrong side).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PHOTO_KINDS = ['gone', 'leak', 'below', 'cut', 'words', 'side'];

export function photographedScreens(add, { SAFARI, PHONE, A360 }) {
  const views = { 393: { ...PHONE, width: 393, height: 852 }, 360: A360 };
  for (const [w, view] of Object.entries(views)) {
    add(`scanned-app2-${w}`, 'preview/subject', { platform: 'native', view: 'scanned' }, `${SAFARI} KnowFlowApp/2`, { native: true, view, same: false, photographed: true });
    add(`scanned-web-${w}`, 'preview/subject', { platform: 'web', view: 'scanned' }, SAFARI, { view, same: false, photographed: true });
  }
}

/** The dictionaries' own words, per locale. */
export function photographedWords(root) {
  return Object.fromEntries(['ar', 'en'].map((l) => {
    const m = /^\s*photographedLine: "([^"]+)",\r?$/m.exec(readFileSync(join(root, `src/lib/i18n/locales/${l}.ts`), 'utf8'));
    if (!m) throw new Error(`check 74: no photographedLine in ${l}.ts`);
    return [l, m[1]];
  }));
}

/** CHECK 74. Self-contained: serialised into the page. */
export function photographedCheck(words) {
  const f = [];
  const cards = [...document.querySelectorAll('[data-kf-material]')];
  const all = [...document.querySelectorAll('[data-kf-photographed]')].filter((e) => e.getClientRects().length > 0);
  if (cards.length !== 2) f.push(`${cards.length} card(s), want the scan and one file`);
  const [scan, file] = cards;
  const line = scan && scan.querySelector('[data-kf-photographed]');
  if (file && file.querySelector('[data-kf-photographed]')) f.push('the line is on a card that is not a scan');
  if (!line || !line.getClientRects().length) f.push('the scan\'s card has no line');
  if (!line || !line.getClientRects().length) return { finding: `check 74: ${f.join('; ')}`, measured: { shown: all.length } };
  if (all.length !== 1) f.push(`${all.length} lines on the page, want 1`);
  if (line.textContent !== words) f.push(`it reads "${line.textContent}"`);
  if (line.nextElementSibling !== scan.querySelector('[data-kf-actions]')) f.push('it is not directly above the card\'s actions');
  const r = document.createRange();
  r.selectNodeContents(line);
  const rects = [...r.getClientRects()].filter((x) => x.width > 0);
  const rows = new Set(rects.map((x) => Math.round(x.top))).size;
  if (rows > 2) f.push(`it takes ${rows} lines (at most 2)`);
  const b = line.getBoundingClientRect(), c = scan.getBoundingClientRect();
  if (b.left < c.left - 0.5 || b.right > c.right + 0.5 || line.scrollWidth > line.clientWidth + 1 || line.scrollHeight > line.clientHeight + 1) f.push('it is cut or leaves its card');
  const rtl = document.documentElement.dir === 'rtl';
  const start = rtl ? Math.abs(Math.max(...rects.map((x) => x.right)) - b.right) : Math.abs(Math.min(...rects.map((x) => x.left)) - b.left);
  if (start > 2) f.push(`it starts ${start.toFixed(1)} px from the card's text edge`);
  return { finding: f.length ? `check 74: ${f.join('; ')}` : null, measured: { shown: all.length, rows, width: Math.round(b.width), start: Math.round(start * 10) / 10 } };
}

/** Check 74's forced cases, in the page, each undone after its reading. */
export function photographedPlant(words) {
  const cards = [...document.querySelectorAll('[data-kf-material]')];
  const line = cards[0] && cards[0].querySelector('[data-kf-photographed]');
  if (!line || cards.length < 2) return [];
  const parent = line.parentElement, next = line.nextSibling;
  const styled = (css) => { const old = line.getAttribute('style'); line.style.cssText = css; return () => (old === null ? line.removeAttribute('style') : line.setAttribute('style', old)); };
  const plants = {
    gone: () => { line.remove(); return () => parent.insertBefore(line, next); },
    leak: () => { const twin = line.cloneNode(true); cards[1].insertBefore(twin, cards[1].querySelector('[data-kf-actions]')); return () => twin.remove(); },
    below: () => { parent.appendChild(line); return () => parent.insertBefore(line, next); },
    cut: () => styled('white-space: nowrap; overflow: hidden; width: 120px;'),
    words: () => { const t = line.textContent; line.textContent = `${t} .`; return () => { line.textContent = t; }; },
    side: () => styled('text-align: end;'),
  };
  const out = [];
  for (const [kind, plant] of Object.entries(plants)) {
    const undo = plant();
    let r;
    try { r = window.photographedCheck(words); } finally { undo(); }
    out.push({ kind, caught: !!r.finding, finding: r.finding });
  }
  return out;
}
