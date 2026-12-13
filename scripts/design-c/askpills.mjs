/**
 * BIG ITEM 10, ASK FOLLOW-UP 3 (the owner's iPhone, 2026-12-13 02:36, 393 pt,
 * shell 2, Arabic dark): under an answer whose eight sources all name the same
 * file with no page, pills [1], [2] and [3] put the number on one line and
 * "Book 3" on a second; [4] to [8] kept "[4] Book 3" on one line.
 *
 * THE CAUSE (measured in Chromium; WebKit's share inferred, not measured: no
 * WebKit runs here). Each pill is a flex item of a wrapping row, its width its
 * one-line width, and it could shrink (flex-shrink 1); its name wrapped with
 * text-wrap: balance. Rubik's figures are proportional and "1" is the
 * narrowest, so "[1] Book 3" is the narrowest pill: at 393 in Chromium [1] +
 * [2] + [3] and two gaps come to 322.69 px against a 321 px row (1.69 px
 * over), and any later three are wider still. Chromium puts two pills on the
 * first line and nothing wraps. On the owner's iPhone the three narrowest
 * pills shared the first line, so WebKit found them to fit, then gave them a
 * hair less than their text: each name broke, and balance breaks "[n] Book 3"
 * as "[n]" over "Book 3" (greedy wrapping would have left "3" alone). Pills
 * on the later lines had room and kept one line.
 *
 * THE FIX (MessageBubble.tsx): a pill never shrinks (shrink-0), capped at the
 * row's width (max-w-full, and the row at its column's); its name is one line,
 * "[n] " (white-space: pre) and the name's isolate side by side, the isolate
 * its own box in the name's direction, clipped with an ellipsis where the name
 * ends (left in Arabic, right in English), so its first letter stays next to
 * the number.
 *
 * Screens (ar and en, light and dark; render.mjs makes the four jobs), the
 * conversation `?view=app&open=c8` (eight short files "Book 1" to "Book 8",
 * each cited once, no page). Until big item 10's Ask follow-up 4 they opened
 * c7, eight "Book 3" sources: a pill is now one per cited file, so c7 shows
 * ONE pill "[1] [3] [5] Book 3" (check 45, askcited.mjs) and the eight
 * narrow pills of the owner's iPhone need eight files:
 *   askp-8-360   the web at 360 x 800 (Android Chrome)
 *   askp-8-390   shell 2 at 390 x 844
 *   askp-8-393   shell 1 (build 8) at 393 x 852, the owner's size
 *   askp-8-430   shell 2 at 430 x 932
 * Every one is new (same: false); BEFORE is main's picture of the same URL,
 * which has no c8 (main opens no conversation there).
 *
 * CHECK 44 (askPillsMeasure, both sides, every Ask screen; judged on AFTER):
 *   (a) in every source pill, the "[n]" and the first letter of the name share
 *       one line, and that letter is drawn inside the name's box (not cut off
 *       by the ellipsis);
 *   (b) pills on one line of the row have one height (within 0.5 px);
 *   (c) no pill runs out of its row.
 * askPillsPlant() (after the shot, AFTER, the askp screens) forces three
 * wrong cases and check 44 must flag every one, or the run fails:
 *   'owner'    main's pill rules (the name wraps with balance, the pill may
 *              shrink) and each pill given 0.5 px less than its text, the
 *              shortfall WebKit gave the owner's first three pills: every
 *              pill must be flagged by (a). This is the main code at 393 with
 *              the owner's eight pills; Chromium needs the shortfall planted.
 *   'height'   the first pill of each line 6 px taller: (b) on every line of
 *              two or more pills.
 *   'side'     on a clipped name (where there is one), the isolate's direction
 *              flipped, so the ellipsis eats the name's first letter: (a).
 *
 * CHECK 22, PILL RULES (PILL22_CSS). Every Ask screen check 22 still holds (the
 * desk at 1280) leaves the plain comparison and is held to main's picture WITH
 * the pill rules applied as CSS: main's own markup plus these rules is exactly
 * the new markup, so AFTER must equal it at check 22's tolerance. Why not
 * plain: before an Arabic name, main shaped "[n]" in the name's Arabic run
 * (0.34 px wider at 12 px); as its own box it is shaped as Latin, which moves
 * the pills after it by that much. Nothing else may move.
 */
export const PILL22_CSS = [
  '[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] { max-width: 100% !important; }',
  '[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] > .kf-pill { flex-shrink: 0 !important; max-width: 100% !important; }',
  '[data-kf-source-name] { display: flex !important; min-width: 0 !important; max-width: 100% !important; text-wrap: wrap !important; white-space: pre !important; }',
  '[data-kf-source-name] > [data-filename] { min-width: 0 !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; }',
].join('\n');

/** Main's pill rules, for the 'owner' forced case: what MessageBubble drew before this change. */
export const MAIN_PILL_CSS = [
  '[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] { max-width: none !important; }',
  '[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] > .kf-pill { flex-shrink: 1 !important; max-width: none !important; }',
  '[data-kf-source-name] { display: inline !important; min-width: auto !important; max-width: none !important; white-space: normal !important; text-wrap: balance !important; }',
  '[data-kf-source-name] > [data-filename] { min-width: auto !important; overflow: visible !important; text-overflow: clip !important; white-space: normal !important; }',
].join('\n');

export function askPillsScreens(add, { APP, PHONE, ANDROID, A360 }) {
  const APP2 = APP.replace(/KnowFlowApp\/1$/, 'KnowFlowApp/2');
  const q = (platform) => ({ platform, view: 'app', open: 'c8' });
  const o = (more) => ({ askp: true, pr4: 'ask', same: false, grow: true, ...more });
  add('askp-8-360', 'preview/ask', q('web'), ANDROID, o({ view: A360 }));
  add('askp-8-390', 'preview/ask', q('native'), APP2, o({ native: true }));
  add('askp-8-393', 'preview/ask', q('native'), APP, o({ view: { ...PHONE, width: 393, height: 852 } }));
  add('askp-8-430', 'preview/ask', q('native'), APP2, o({ native: true, view: { ...PHONE, width: 430, height: 932 } }));
}

/**
 * CHECK 44. Self-contained: serialised into the page. Reads every source pill
 * that has a size (scrolled out of the conversation or not).
 */
export function askPillsMeasure() {
  const pills = [...document.querySelectorAll('[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] > .kf-pill')].filter((p) => p.getBoundingClientRect().width > 0);
  const charRect = (node, i) => {
    const r = document.createRange();
    r.setStart(node, i);
    r.setEnd(node, i + 1);
    return [...r.getClientRects()].find((x) => x.width > 0 && x.height > 0) || null;
  };
  const findings = [];
  const shown = [];
  let flaggedA = 0;
  for (const p of pills) {
    const name = p.querySelector('[data-kf-source-name]');
    const file = name && name.querySelector('[data-filename]');
    const label = (p.getAttribute('title') || p.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!name || !file) { flaggedA++; findings.push(`a source pill with no name or no file name: "${label}"`); continue; }
    // "[n]": the first text node of the name, before the file name's isolate.
    let num = null;
    for (const n of name.childNodes) {
      if (n === file) break;
      if (n.nodeType === 3) for (let i = 0; i < n.data.length && !num; i++) if (/[\[\d\]]/.test(n.data[i])) num = charRect(n, i);
      if (num) break;
    }
    // The name's first letter in reading order (logical first non-space character of the isolate).
    let first = null;
    let firstChar = '';
    const tw = document.createTreeWalker(file, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n && !first; n = tw.nextNode()) {
      for (let i = 0; i < n.data.length; i++) {
        if (/\s/.test(n.data[i])) continue;
        first = charRect(n, i);
        firstChar = n.data[i];
        break;
      }
    }
    const box = file.getBoundingClientRect();
    const sameLine = !!(num && first) && Math.abs((num.top + num.bottom) / 2 - (first.top + first.bottom) / 2) < Math.min(num.height, first.height) / 2;
    const inside = !!first && first.left >= box.left - 0.5 && first.right <= box.right + 0.5;
    const clipped = file.scrollWidth > file.clientWidth + 0.5;
    shown.push(`${(name.textContent || '').replace(/\s+/g, ' ').trim()}${clipped ? ' (ellipsis)' : ''}`);
    if (!sameLine || !inside) {
      flaggedA++;
      findings.push(`a source pill's number and the first letter "${firstChar}" of its name ${!sameLine ? 'are not on one line' : 'are on one line, but the letter is cut off by the ellipsis'}: "${label}"`);
    }
  }
  // (b) and (c): the pills by line of the row.
  const rows = new Map();
  for (const p of pills) {
    const row = p.parentElement;
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(p);
  }
  let lines = 0, flaggedB = 0, flaggedC = 0;
  const heights = [];
  for (const [row, ps] of rows) {
    const R = row.getBoundingClientRect();
    const byTop = [];
    for (const p of ps) {
      const r = p.getBoundingClientRect();
      if (r.left < R.left - 0.5 || r.right > R.right + 0.5) { flaggedC++; findings.push(`a source pill runs out of its row: ${r.left.toFixed(1)}..${r.right.toFixed(1)} in ${R.left.toFixed(1)}..${R.right.toFixed(1)}`); }
      let line = byTop.find((l) => Math.abs(l.top - r.top) < 1);
      if (!line) { line = { top: r.top, hs: [] }; byTop.push(line); }
      line.hs.push(r.height);
    }
    for (const l of byTop) {
      lines++;
      heights.push(l.hs.map((h) => Math.round(h * 10) / 10).join('/'));
      if (l.hs.length > 1 && Math.max(...l.hs) - Math.min(...l.hs) > 0.5) { flaggedB++; findings.push(`source pills on one line have different heights: ${l.hs.map((h) => h.toFixed(1)).join(', ')}`); }
    }
  }
  return { pills: pills.length, lines, flaggedA, flaggedB, flaggedC, heights, shown, findings, finding: findings.length ? `check 44: ${findings.join('; ')}` : null };
}

/** Check 44's forced cases, after the shot, the kinds asked for. Each style or change is removed again. */
export function askPillsPlant(mainCss, kinds) {
  const out = [];
  const pills = () => [...document.querySelectorAll('[data-kf-bubble-row] > .flex.flex-wrap[dir="ltr"] > .kf-pill')].filter((p) => p.getBoundingClientRect().width > 0);
  const n = pills().length;
  if (!n) return out;
  const frame = () => document.body.getBoundingClientRect(); // forces a layout after a style change
  // 'owner': main's rules, then 0.5 px less than each pill's own text (WebKit's shortfall on the owner's iPhone).
  if (kinds.includes('owner')) {
    const tag = document.createElement('style');
    tag.textContent = mainCss;
    document.head.appendChild(tag);
    frame();
    const ps = pills();
    const ws = ps.map((p) => p.getBoundingClientRect().width);
    const saved = ps.map((p) => p.getAttribute('style'));
    ps.forEach((p, i) => { p.style.width = `${ws[i] - 0.5}px`; p.style.flexShrink = '0'; });
    let m;
    try { m = window.askPillsMeasure(); } finally {
      ps.forEach((p, i) => { if (saved[i] === null) p.removeAttribute('style'); else p.setAttribute('style', saved[i]); });
      tag.remove();
    }
    out.push({ kind: 'owner', ran: n, caught: m.flaggedA === n, flagged: m.flaggedA, shown: m.shown.slice(0, 3) });
  }
  // 'height': the first pill of each line 6 px taller.
  if (kinds.includes('height')) {
    const firsts = [];
    const byRowLine = [];
    for (const p of pills()) {
      const t = p.getBoundingClientRect().top;
      let l = byRowLine.find((x) => x.row === p.parentElement && Math.abs(x.top - t) < 1);
      if (!l) { l = { row: p.parentElement, top: t, ps: [] }; byRowLine.push(l); }
      l.ps.push(p);
    }
    for (const l of byRowLine) if (l.ps.length > 1) firsts.push(l.ps[0]);
    const multi = firsts.length;
    // The row stops stretching its pills (a line's pills otherwise all take its tallest height).
    const rowsSeen = [...new Set(firsts.map((p) => p.parentElement))];
    const savedRows = rowsSeen.map((r) => r.getAttribute('style'));
    const saved = firsts.map((p) => p.getAttribute('style'));
    rowsSeen.forEach((r) => { r.style.alignItems = 'flex-start'; });
    firsts.forEach((p) => { p.style.minHeight = `${p.getBoundingClientRect().height + 6}px`; });
    let m;
    try { m = window.askPillsMeasure(); } finally {
      firsts.forEach((p, i) => { if (saved[i] === null) p.removeAttribute('style'); else p.setAttribute('style', saved[i]); });
      rowsSeen.forEach((r, i) => { if (savedRows[i] === null) r.removeAttribute('style'); else r.setAttribute('style', savedRows[i]); });
    }
    if (multi) out.push({ kind: 'height', ran: multi, caught: m.flaggedB >= multi, flagged: m.flaggedB });
  }
  // 'side': a clipped name's isolate flipped, so its ellipsis falls on the name's first letter.
  if (kinds.includes('side')) {
    const files = pills().map((p) => p.querySelector('[data-kf-source-name] > [data-filename]')).filter((f) => f && f.scrollWidth > f.clientWidth + 0.5);
    if (files.length) {
      const saved = files.map((f) => f.getAttribute('dir'));
      files.forEach((f) => f.setAttribute('dir', f.getAttribute('dir') === 'rtl' ? 'ltr' : 'rtl'));
      let m;
      try { m = window.askPillsMeasure(); } finally { files.forEach((f, i) => { if (saved[i] === null) f.removeAttribute('dir'); else f.setAttribute('dir', saved[i]); }); }
      out.push({ kind: 'side', ran: files.length, caught: m.flaggedA >= files.length, flagged: m.flaggedA });
    }
  }
  return out;
}

/** One line per side for the log. */
export function askPillsLine(m) {
  return `${m.pills} pill(s) on ${m.lines} line(s), heights ${m.heights.join(' | ') || 'none'}; names ${m.shown.slice(0, 8).join(' | ') || 'none'}`;
}
