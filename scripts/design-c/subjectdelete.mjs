/**
 * CHECK 39: THE SUBJECT SETTINGS SHEET'S "DELETE SUBJECT" BUTTON AND ITS
 * CONFIRM VIEW (big item 6b, PR 2), on the subject page as the app draws it
 * (preview/subject: the real DashboardShell, SubjectHeader and
 * SubjectSettingsControl, not a demo state), with motion ON like check 38.
 *
 * CASES: ar and en, light and dark, 390 x 844, 393 x 852 (the iPhone 14/15/16
 * width, the owner's report on 9298eb8) and 360 x 800, in the app shell and on
 * the web (24 a side). DELETE /api/subjects/... is answered IN THE
 * BROWSER (request interception): nothing reaches a server, and every such
 * request is counted.
 *
 * STEPS, per case:
 *   A. the header's tile is TAPPED; the form: the delete button is inside the
 *      portal sheet (the sheet's layer a child of <body>), at least 44 px
 *      tall, as wide as the form's content, its label on one line, nothing
 *      clipped. The picture: the form scrolled to its end (`-form.png`).
 *   B. the button is tapped: the confirm view REPLACES the form (no
 *      [data-kf-subject-sheet] left in the sheet), the sheet is named by the
 *      confirm title, focus is ON the title; the title, warning and kept line
 *      are the approved strings, none clipped; each of the two buttons on one
 *      line, at least 44 px, not clipped; every KEEP_TOGETHER_SUBJECT_DELETE
 *      phrase present on one line; the warning's last line holds at least
 *      three words, and its whole last sentence sits on one line (no line
 *      ends inside it; keepLastSentence); no line of the warning or the kept
 *      line but its last ends with a one- or two-letter word that has no
 *      punctuation after it (a lone particle; glueShortWords). The picture
 *      (`-confirm.png`).
 *   C. "Keep subject": the form is back and focus is on the delete button.
 *   D. delete button, then Escape: the sheet closes, 0 DELETE requests; again
 *      with a tap on the backdrop: closes, 0 requests.
 *   E. the sheet again, delete, the answer held 2.5 s then 500: "Delete
 *      permanently" pressed TWICE in one task (two clicks, before React can
 *      commit) and tapped once more: while it runs the button reads the
 *      deleting label with aria-busy, Keep is disabled, Escape and a backdrop
 *      tap do NOT close the sheet; then the failed line, both buttons working;
 *      exactly ONE DELETE request.
 *   F. the answer 200: one more press, exactly one more request, and the
 *      page asks for /{locale}/dashboard.
 *
 * FORCED CASES (AFTER only, each undone, each must be caught on every case it
 * ran on, or the run fails):
 *   short   the delete button made 36 px tall          (A must flag it)
 *   outside the delete button moved out of the sheet    (A)
 *   form    a form planted back beside the confirm view (B)
 *   focus   focus taken off the title                   (B)
 *   wrap    "Delete permanently" squeezed to 70 px      (B)
 *   glue    ar only: a kept phrase's no-break space made plain and its
 *           button squeezed so it breaks                (B)
 *   tail    the warning's glue removed (the text 90b268a drew): required on
 *           every Arabic case and English 390, where it orphaned in a539370's
 *           run (sdRequired); "tail-witness" on English 360.
 *   three   a539370's glue (the last three words only), which ended the
 *           Arabic middle line on the last sentence's first word (the
 *           owner's review of #370 at e518694): required on every Arabic
 *           case; "three-witness" on English.
 *           At 393 both run as witnesses only: no run has shown where they break there.
 *   ask     the 9298eb8 text (the page name not glued), the warning narrowed a
 *           pixel at a time until a line ends inside "Ask page" (ar) or "Ask
 *           conversations" (en): required on every case (B)
 *   particle the 9298eb8 text, the warning narrowed until a line (not the
 *           last) ends with a one- or two-letter word: required on every case
 *   particle-kept the same on the kept line, plain: required on every case
 *   ask-witness, particle-witness  the 9298eb8 text at the case's own width:
 *           reported, not required (the owner saw the split on WebKit; this
 *           is Chromium with the pinned font)
 *   clip    the title cut to 10 px with overflow hidden (B)
 *   back    focus taken off the delete button after Keep (C)
 *   escape  a DELETE sent after Escape                  (D must count it)
 *   double  a second DELETE planted after the one press (E must count it)
 *
 * BEFORE (main) is the witness, never judged: it has no delete button, so
 * step A reports that and the case stops (its form is still pictured).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const SD_KINDS = ['short', 'outside', 'form', 'focus', 'wrap', 'glue', 'tail', 'three', 'ask', 'particle', 'particle-kept', 'clip', 'back', 'escape', 'double'];
/** Run on every AFTER case and reported, never required. */
export const SD_WITNESSES = ['tail-witness', 'three-witness', 'ask-witness', 'particle-witness'];

/**
 * Where a warning plant MUST be flagged (a539370's run, design-c 47584540806, is the evidence):
 * no glue orphaned the warning on every Arabic case and on English at 390; a539370's three-word glue
 * split the Arabic last sentence. Elsewhere the plant runs as "<kind>-witness": reported, not required.
 */
export const sdRequired = (kind, c) => (c.view.width === 393 ? false : kind === 'tail' ? c.locale === 'ar' || c.view.width === 390 : c.locale === 'ar');

/** KEEP_TOGETHER_SUBJECT_DELETE, read from src/lib/keep-together.ts (its entries are written as \u escapes). */
export function keepSubjectDeleteList(root) {
  const src = readFileSync(join(root, 'src/lib/keep-together.ts'), 'utf8');
  const body = /KEEP_TOGETHER_SUBJECT_DELETE = \[([^\]]*)\]/.exec(src)?.[1] || '';
  return [...body.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => JSON.parse(`"${m[1]}"`));
}

/** Steps A-C, IN THE PAGE. Self-contained (passed to evaluate as source). `e.step`: 'form' | 'confirm' | 'back'. */
export function subjectDeleteRead(e) {
  const f = [];
  const m = {};
  const T = 'check 39';
  const r1 = (n) => Math.round(n * 10) / 10;
  const norm = (s) => (s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  const nm = (n) => (n ? `${n.tagName.toLowerCase()}${n.getAttribute('data-kf-subject-delete-title') !== null ? '[title]' : ''}${[...n.attributes].filter((a) => a.name.startsWith('data-kf')).map((a) => `[${a.name}]`).join('')}` : 'nothing');
  // The lines a block's text sits on (distinct tops of its text rects).
  const lines = (el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const tops = [];
    for (const q of r.getClientRects()) {
      if (q.width < 1 || q.height < 1) continue;
      const mid = (q.top + q.bottom) / 2;
      if (!tops.some((t) => Math.abs(t - mid) < q.height / 2)) tops.push(mid);
    }
    return tops.length;
  };
  const clipped = (el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
  const btn = (el, what, minW) => {
    if (!el) { f.push(`${T}: no ${what}`); return; }
    const b = el.getBoundingClientRect();
    const n = lines(el);
    m[what] = { h: r1(b.height), w: r1(b.width), lines: n, text: norm(el.textContent).slice(0, 40) };
    if (b.height < 44 - 0.5) f.push(`${T}: the ${what} is ${r1(b.height)} px tall, want at least 44`);
    if (n !== 1) f.push(`${T}: the ${what}'s label is on ${n} lines, want 1`);
    if (clipped(el)) f.push(`${T}: the ${what}'s label overflows its button (${el.scrollWidth} x ${el.scrollHeight} in ${el.clientWidth} x ${el.clientHeight})`);
    if (minW && b.width < minW - 1) f.push(`${T}: the ${what} is ${r1(b.width)} px wide, want the content's ${r1(minW)} (full width)`);
  };
  // The KEEP_TOGETHER_SUBJECT_DELETE phrases inside `root`: each occurrence on one line.
  const glued = (root) => {
    for (const p of e.keep) {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let t = walk.nextNode(); t; t = walk.nextNode()) {
        const at = norm(t.data).indexOf(p);
        if (at < 0) continue;
        // norm() may shorten runs of space; find the phrase in the raw text with either space.
        const re = new RegExp(p.split(' ').join('[ \\u00A0]+'));
        const hit = re.exec(t.data);
        if (!hit) continue;
        const r = document.createRange();
        r.setStart(t, hit.index);
        r.setEnd(t, hit.index + hit[0].length);
        const tops = [];
        for (const q of r.getClientRects()) if (q.width > 0 && !tops.some((t) => Math.abs(t - q.top) < 4)) tops.push(q.top);
        m.glued = (m.glued || 0) + 1;
        if (tops.length > 1) f.push(`${T}: the keep-together phrase "${p}" spans ${tops.length} lines`);
      }
    }
  };
  const W = window.innerWidth;
  const H = window.innerHeight;
  m.screen = `${W}x${H}`;
  const anyDialog = [...document.querySelectorAll('[role="dialog"]')].find((d) => d.querySelector('[data-kf-subject-sheet], [data-kf-subject-delete]'));
  if (!anyDialog) return { finding: `${T}: no subject settings sheet open`, measured: m };
  const layer = anyDialog.parentElement;
  if (layer.getAttribute('aria-hidden') === 'true') return { finding: `${T}: the sheet is closed`, measured: m };
  if (layer.parentElement !== document.body) f.push(`${T}: the sheet's layer is in ${nm(layer.parentElement)}, not <body> (not the portal sheet)`);

  if (e.step === 'form' || e.step === 'back') {
    const form = anyDialog.querySelector('[data-kf-subject-sheet]');
    if (!form) return { finding: `${T}: the form is not in the sheet`, measured: m };
    const del = document.querySelector('[data-kf-subject-delete-open]');
    if (!del) return { finding: `${T}: no delete button in the form`, measured: m };
    if (!anyDialog.contains(del)) f.push(`${T}: the delete button is not inside the sheet`);
    if (anyDialog.querySelector('[data-kf-subject-delete]')) f.push(`${T}: the confirm view is still in the sheet beside the form`);
    if (anyDialog.getAttribute('aria-label') !== e.S.title) f.push(`${T}: the sheet is named ${JSON.stringify(anyDialog.getAttribute('aria-label'))}, want the settings title`);
    const cs = getComputedStyle(form);
    const content = form.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    btn(del, 'delete button', content);
    if (norm(del.textContent) !== e.S.deleteOpen) f.push(`${T}: the delete button reads ${JSON.stringify(norm(del.textContent))}`);
    glued(del);
    if (e.step === 'back') {
      m.focus = nm(document.activeElement);
      if (document.activeElement !== del) f.push(`${T}: back on the form, focus is on ${m.focus}, not the delete button`);
    }
    return { finding: f.length ? f.join('; ') : null, measured: m };
  }

  // e.step === 'confirm'
  const view = anyDialog.querySelector('[data-kf-subject-delete]');
  if (!view) return { finding: `${T}: no confirm view in the sheet`, measured: m };
  m.state = view.getAttribute('data-kf-subject-delete');
  if (anyDialog.querySelector('[data-kf-subject-sheet], form, [data-kf-subject-name], fieldset')) f.push(`${T}: the confirm view does not replace the form (the form is still in the sheet)`);
  if (anyDialog.getAttribute('aria-label') !== e.S.deleteTitle) f.push(`${T}: the sheet is named ${JSON.stringify(anyDialog.getAttribute('aria-label'))}, want the confirm title`);
  const title = view.querySelector('[data-kf-subject-delete-title]');
  m.focus = nm(document.activeElement);
  if (e.focus && document.activeElement !== title) f.push(`${T}: focus is on ${m.focus}, not the confirm title`);
  const blocks = [[title, 'title', e.S.deleteTitle], [title && title.nextElementSibling, 'warning', e.S.deleteWarning], [view.querySelector('[data-kf-subject-delete-kept]'), 'kept line', e.S.deleteKept]];
  if (e.failed) blocks.push([view.querySelector('[data-kf-subject-delete-failed]'), 'failed line', e.S.deleteFailed]);
  const db = anyDialog.getBoundingClientRect();
  for (const [el, what, want] of blocks) {
    if (!el) { f.push(`${T}: no ${what}`); continue; }
    if (norm(el.textContent) !== want) f.push(`${T}: the ${what} reads ${JSON.stringify(norm(el.textContent).slice(0, 60))}, not the approved string`);
    if (clipped(el)) f.push(`${T}: the ${what} is clipped (${el.scrollWidth} x ${el.scrollHeight} in ${el.clientWidth} x ${el.clientHeight})`);
    const r = document.createRange();
    r.selectNodeContents(el);
    const t = r.getBoundingClientRect();
    if (t.left < db.left - 0.5 || t.right > db.right + 0.5 || t.left < -0.5 || t.right > W + 0.5) f.push(`${T}: the ${what}'s text runs outside the sheet (${r1(t.left)} to ${r1(t.right)})`);
  }
  // Each word of a block, in text order: its line (the middle of its last box), where it starts in
  // the block's whole text, and the word itself. \S: \s takes the no-break space too, so a glued run
  // counts as its words.
  const wordsOf = (el) => {
    const out = [];
    let base = 0;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      for (const w of t.data.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(t, w.index);
        r.setEnd(t, w.index + w[0].length);
        const q = [...r.getClientRects()].filter((x) => x.width > 0 && x.height > 0).pop();
        if (q) out.push({ y: (q.top + q.bottom) / 2, at: base + w.index, word: w[0] });
      }
      base += t.data.length;
    }
    return out;
  };
  const rowsOf = (ws, lh) => ws.reduce((acc, w) => {
    const row = acc.find((a) => Math.abs(a.y - w.y) < lh / 2);
    if (row) row.words.push(w); else acc.push({ y: w.y, words: [w] });
    return acc;
  }, []).sort((a, b) => a.y - b.y);
  // A lone particle: one or two letters (marks not counted), no punctuation after it (isLoneParticle()
  // in src/lib/keep-together.ts; a word ending a clause with a comma or a stop may end a line).
  const particle = (w) => { if (/\p{P}$/u.test(w)) return false; const n = (w.match(/\p{L}/gu) || []).length; return n >= 1 && n <= 2; };
  // The owner's iPhone report on 9298eb8: no line of the warning or the kept line, but the block's
  // last, ends with a lone particle.
  const noParticleEnd = (el, what) => {
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 20;
    const rows = rowsOf(wordsOf(el), lh);
    const bad = rows.slice(0, -1).map((r, i) => ({ i, w: r.words[r.words.length - 1].word })).filter((x) => particle(x.w));
    m[`${what}LineEnds`] = rows.slice(0, -1).map((r) => (r.words[r.words.length - 1].word.match(/\p{L}/gu) || []).length);
    for (const b of bad) f.push(`${T}: the ${what}'s line ${b.i + 1} of ${rows.length} ends with a one- or two-letter word (a lone particle)`);
  };
  // The warning's last line holds at least three words (the owner's review of #370 at 90b268a:
  // the Arabic warning ended with two words alone). Each word's box; the last line is the lowest.
  const warn = view.querySelector('[data-kf-subject-delete-warning]') || (title && title.nextElementSibling);
  if (warn) {
    const ws = wordsOf(warn);
    const boxes = ws.map((w) => w.y);
    const starts = ws.map((w) => w.at);
    const lh = parseFloat(getComputedStyle(warn).lineHeight) || 20;
    const lastMid = Math.max(...boxes);
    const onLast = boxes.filter((y) => Math.abs(y - lastMid) < lh / 2).length;
    const nLines = rowsOf(ws, lh).length;
    m.warningLastLine = { words: onLast, lines: nLines, of: boxes.length };
    if (boxes.length >= 3 && onLast < 3) f.push(`${T}: the warning's last line holds ${onLast} word(s), want at least 3`);
    // The owner's review of #370 at e518694: the whole last sentence sits on one line (no line ends
    // inside it). The sentence: what follows the last stop (. ! ? or U+061F), closing quotes or
    // brackets after it allowed, that a space follows: the rule keepLastSentence() uses; written as
    // char codes so no Arabic is typed here. A sentence of more than six words is not held whole
    // (keepLastSentence falls back to the last three words; the last-line rule above covers it).
    const text = warn.textContent;
    const stops = ['.', '!', '?', String.fromCharCode(0x61f)];
    const closers = ['"', "'", String.fromCharCode(0x2019), String.fromCharCode(0x201d), String.fromCharCode(0xbb), String.fromCharCode(0xab), ')', ']', '}'];
    let from = -1;
    for (let i = text.length - 2; i >= 0 && from < 0; i--) {
      if (!stops.includes(text[i])) continue;
      let j = i + 1;
      while (j < text.length && closers.includes(text[j])) j++;
      if (j < text.length && /\s/.test(text[j])) from = j;
    }
    const ys = from > 0 ? boxes.filter((_, k) => starts[k] >= from) : [];
    if (from > 0 && ys.length <= 6) {
      const sLines = ys.reduce((acc, y) => (acc.some((a) => Math.abs(a - y) < lh / 2) ? acc : [...acc, y]), []).length;
      m.warningLastSentence = { words: ys.length, lines: sLines };
      if (sLines > 1) f.push(`${T}: the warning's last sentence (${ys.length} words) spans ${sLines} lines: a line ends inside it`);
    } else m.warningLastSentence = { words: ys.length, lines: 0, held: false };
    noParticleEnd(warn, 'warning');
  } else f.push(`${T}: no warning`);
  const kept = view.querySelector('[data-kf-subject-delete-kept]');
  if (kept) noParticleEnd(kept, 'kept line');
  if (!e.failed && view.querySelector('[data-kf-subject-delete-failed]')) f.push(`${T}: the failed line shows before any failure`);
  const cs = getComputedStyle(view);
  const content = view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const go = view.querySelector('[data-kf-subject-delete-confirm]');
  const keep = view.querySelector('[data-kf-subject-delete-keep]');
  btn(go, 'confirm button', content);
  btn(keep, 'keep button', content);
  if (go && !e.busy && norm(go.textContent) !== e.S.deleteConfirm) f.push(`${T}: the confirm button reads ${JSON.stringify(norm(go.textContent))}`);
  if (keep && norm(keep.textContent) !== e.S.deleteKeep) f.push(`${T}: the keep button reads ${JSON.stringify(norm(keep.textContent))}`);
  if (go && keep && go.getBoundingClientRect().top > keep.getBoundingClientRect().top) f.push(`${T}: "Keep subject" comes before "Delete permanently"`);
  glued(view);
  // The busy state (E), and its end.
  if (go && keep) {
    m.busy = go.getAttribute('aria-busy');
    m.keepDisabled = keep.disabled;
    if (e.busy) {
      if (m.state !== 'deleting') f.push(`${T}: while the request runs the view reads ${JSON.stringify(m.state)}`);
      if (norm(go.textContent) !== norm(e.S.deleting)) f.push(`${T}: while the request runs the button reads ${JSON.stringify(norm(go.textContent))}, want the deleting label`);
      if (m.busy !== 'true') f.push(`${T}: while the request runs the button is not aria-busy`);
      if (!keep.disabled) f.push(`${T}: while the request runs "Keep subject" is not disabled`);
    } else {
      if (m.busy === 'true') f.push(`${T}: the button is aria-busy with no request running`);
      if (keep.disabled) f.push(`${T}: "Keep subject" is disabled with no request running`);
      if (go.disabled) f.push(`${T}: "Delete permanently" is disabled`);
    }
  }
  return { finding: f.length ? f.join('; ') : null, measured: m };
}

/** One forced case for A-C, IN THE PAGE. Needs window.subjectDeleteRead. Returns the finding or null. */
export function subjectDeleteForce(kind, e) {
  const keepStyle = (el) => { const s = el.getAttribute('style'); return () => { if (s === null) el.removeAttribute('style'); else el.setAttribute('style', s); }; };
  const read = (ee) => window.subjectDeleteRead(ee).finding;
  if (kind === 'short') {
    const b = document.querySelector('[data-kf-subject-delete-open]');
    const undo = keepStyle(b);
    b.style.height = '36px';
    b.style.minHeight = '0';
    try { return read({ ...e, step: 'form' }); } finally { undo(); }
  }
  if (kind === 'outside') {
    const b = document.querySelector('[data-kf-subject-delete-open]');
    const home = b.parentElement;
    const next = b.nextSibling;
    document.body.appendChild(b);
    try { return read({ ...e, step: 'form' }); } finally { home.insertBefore(b, next); }
  }
  if (kind === 'form') {
    const view = document.querySelector('[data-kf-subject-delete]');
    const fake = document.createElement('div');
    fake.setAttribute('data-kf-subject-sheet', 'open');
    view.parentElement.appendChild(fake);
    try { return read({ ...e, step: 'confirm' }); } finally { fake.remove(); }
  }
  if (kind === 'focus') {
    const was = document.activeElement;
    was.blur();
    try { return read({ ...e, step: 'confirm', focus: true }); } finally { if (was && was.focus) was.focus(); }
  }
  if (kind === 'wrap' || kind === 'glue') {
    const b = document.querySelector('[data-kf-subject-delete-confirm]');
    const undo = keepStyle(b);
    const t = [...b.childNodes].find((n) => n.nodeType === 3);
    const was = t ? t.data : null;
    if (kind === 'glue' && t) t.data = t.data.replace(/ /g, ' ');
    const r = document.createRange();
    r.selectNodeContents(b);
    const w = r.getBoundingClientRect().width;
    b.style.width = kind === 'wrap' ? '70px' : `${Math.ceil(w * 0.7) + 40}px`;
    b.style.whiteSpace = 'normal';
    b.style.height = 'auto';
    try { return read({ ...e, step: 'confirm' }); } finally { if (t) t.data = was; undo(); }
  }
  if (kind === 'tail' || kind === 'three') {
    // tail: the glue removed (the warning as 90b268a drew it, its no-break spaces made plain).
    // three: a539370's glue (only the last three words joined), which split the Arabic last sentence.
    const p = document.querySelector('[data-kf-subject-delete-warning]');
    const t = p && [...p.childNodes].find((n) => n.nodeType === 3);
    if (!t) return 'ERR no warning text';
    const was = t.data;
    const nb = String.fromCharCode(160);
    const plain = was.split(nb).join(' ');
    let next = plain;
    if (kind === 'three') {
      const parts = plain.split(/( +)/);
      for (let i = parts.length - 2, g = 0; i > 0 && g < 2; i -= 2) if (/^ +$/.test(parts[i])) { parts[i] = nb; g++; }
      next = parts.join('');
    }
    t.data = next;
    try {
      const said = read({ ...e, step: 'confirm' });
      return said && /warning's last (line|sentence)/.test(said) ? said : null;
    } finally { t.data = was; }
  }
  if (/^(ask|particle)/.test(kind)) {
    // The text 9298eb8 drew (#370 as merged: only the warning's last sentence glued; the kept line
    // plain), the layout the owner's iPhone showed at 393. "ask" and "particle" then narrow the warning
    // (and "particle-kept" the kept line) one pixel at a time until the rule fires, so each rule is
    // proven able to fail on every case; "-witness" reads the 9298eb8 text at the case's own width,
    // reported only (Chromium with the pinned font need not break where the iPhone did).
    const nb = String.fromCharCode(160);
    const onKept = kind === 'particle-kept';
    const p = document.querySelector(onKept ? '[data-kf-subject-delete-kept]' : '[data-kf-subject-delete-warning]');
    const t = p && [...p.childNodes].find((n) => n.nodeType === 3);
    if (!t) return 'ERR no text';
    const was = t.data;
    let next = was.split(nb).join(' ');
    if (!onKept) {
      // 9298eb8's keepLastSentence: every space after the last stop that a space follows.
      const stops = ['.', '!', '?', String.fromCharCode(0x61f)];
      for (let i = next.length - 2; i >= 0; i--) {
        if (stops.includes(next[i]) && /\s/.test(next[i + 1])) { next = next.slice(0, i + 2) + next.slice(i + 2).replace(/ +/g, nb); break; }
      }
    }
    // "ask" is caught only by the page-name phrases (the list's fourth and fifth entries), never by the
    // warning's opening words, which the plain text frees too.
    const asks = (e.keep || []).slice(3).map((x) => `phrase "${x}" spans`);
    const test = /^ask/.test(kind) ? { test: (x) => asks.some((a) => x.includes(a)) } : onKept ? /the kept line's line \d+ of \d+ ends with a one- or two-letter/ : /the warning's line \d+ of \d+ ends with a one- or two-letter/;
    const pick = (said) => (said ? said.split('; ').filter((x) => test.test(x)).join('; ') : '') || null;
    const undo = keepStyle(p);
    t.data = next;
    try {
      if (/-witness$/.test(kind)) return pick(read({ ...e, step: 'confirm' }));
      const w0 = Math.floor(p.getBoundingClientRect().width);
      for (let w = w0; w >= 120; w--) {
        p.style.width = `${w}px`;
        p.style.maxWidth = 'none';
        const got = pick(read({ ...e, step: 'confirm' }));
        if (got) return `${got} [at ${w} px of ${w0}]`;
      }
      return null;
    } finally { t.data = was; undo(); }
  }
  if (kind === 'clip') {
    const h = document.querySelector('[data-kf-subject-delete-title]');
    const undo = keepStyle(h);
    h.style.height = '10px';
    h.style.overflow = 'hidden';
    try { return read({ ...e, step: 'confirm' }); } finally { undo(); }
  }
  if (kind === 'back') {
    const was = document.activeElement;
    was.blur();
    try { return read({ ...e, step: 'back' }); } finally { if (was && was.focus) was.focus(); }
  }
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Finite animations end by themselves; an infinite one is held at its first frame (as check 38). */
const settle = (tab) => tab.evaluate(async () => {
  const all = document.getAnimations();
  const finite = all.filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
  for (const a of all) if (!finite.includes(a)) { try { a.pause(); a.currentTime = 0; } catch {} }
  await Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 4000))]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
});

async function one(browser, base, c, font, S, keep) {
  const findings = [];
  const measured = {};
  const forced = [];
  const pngs = [];
  const ctx = await browser.createBrowserContext();
  const tab = await ctx.newPage();
  // The stubbed answer to DELETE /api/subjects/..., and what was asked.
  const stub = { status: 500, delay: 0 };
  const seen = { del: 0, home: 0 };
  const homePath = `/${c.locale}/dashboard`;
  // Every phrase is read on both languages: the list now holds the English "Ask conversations".
  const E = { S, keep };
  const isOpen = () => tab.evaluate(() => {
    const d = [...document.querySelectorAll('[role="dialog"]')].find((x) => x.querySelector('[data-kf-subject-sheet], [data-kf-subject-delete]'));
    return !!d && d.parentElement.getAttribute('aria-hidden') !== 'true';
  });
  const waitClosed = () => tab.waitForFunction(() => !document.querySelector('[data-kf-subject-sheet], [data-kf-subject-delete]') || [...document.querySelectorAll('[role="dialog"]')].every((d) => d.parentElement.getAttribute('aria-hidden') === 'true'), { timeout: 5000 }).then(() => true, () => false);
  const read = async (ee) => {
    const r = await tab.evaluate((x) => window.subjectDeleteRead(x), { ...E, ...ee });
    Object.assign(measured, { [ee.step + (ee.busy ? '-busy' : ee.failed ? '-failed' : '')]: r.measured });
    if (r.finding) findings.push(`${r.finding} [step ${ee.step}${ee.busy ? ', busy' : ''}${ee.failed ? ', failed' : ''}]`);
    return r;
  };
  const force = async (kind, ee, label = kind) => {
    if (!c.force) return;
    const said = await tab.evaluate((k, x) => window.subjectDeleteForce(k, x), kind, { ...E, ...ee }).catch((err) => `ERR ${err}`);
    forced.push({ kind: label, caught: !!said && !/^ERR/.test(said), said: (said || '').slice(0, 300) });
  };
  const openSheet = async () => {
    await tab.evaluate(() => window.scrollTo(0, 0));
    await tab.tap('[data-kf-subject-settings]');
    await tab.waitForSelector('[role="dialog"] [data-kf-subject-sheet]', { timeout: 10000 });
    await settle(tab);
  };
  const tapDelete = async () => {
    await tab.evaluate(() => document.querySelector('[data-kf-subject-delete-open]').scrollIntoView({ block: 'nearest' }));
    await tab.tap('[data-kf-subject-delete-open]');
    await tab.waitForSelector('[role="dialog"] [data-kf-subject-delete]', { timeout: 10000 });
    await settle(tab);
  };
  const backdrop = async () => {
    // A finger on the dimmed page above the sheet.
    await tab.touchscreen.tap(Math.round(c.view.width / 2), 16);
    await sleep(300);
  };
  try {
    await tab.setUserAgent(c.ua);
    await tab.setViewport(c.view);
    await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await tab.setRequestInterception(true);
    tab.on('request', (r) => {
      const u = new URL(r.url());
      if (r.method() === 'DELETE' && u.pathname.startsWith('/api/subjects/')) {
        seen.del++;
        const { status, delay } = stub;
        setTimeout(() => r.respond({ status, contentType: 'application/json', body: JSON.stringify(status === 200 ? { deleted: true } : { error: 'DeletionFailed', stage: 'storage' }) }).catch(() => {}), delay);
        return;
      }
      if (u.pathname === homePath) seen.home++;
      if (font && r.url().startsWith(font.FONT_HOST)) {
        const body = font.fontFiles.get(r.url().slice(font.FONT_HOST.length));
        return body ? r.respond({ status: 200, contentType: 'font/woff2', body, headers: { 'access-control-allow-origin': '*' } }) : r.respond({ status: 404, body: '' });
      }
      return r.continue();
    });
    const q = new URLSearchParams({ platform: c.platform, theme: c.theme }).toString();
    const res = await tab.goto(`${base}/${c.locale}/preview/subject?${q}`, { waitUntil: 'networkidle0', timeout: 90000 });
    if (!res || res.status() !== 200) throw new Error(`preview/subject answered ${res ? res.status() : 'nothing'}`);
    if (font) {
      await tab.addStyleTag({ content: font.PIN });
      await tab.evaluate(async (family, weights) => {
        await Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, 'اب ab')));
        await document.fonts.ready;
      }, font.FAMILY, font.WEIGHTS);
    }
    await settle(tab);
    await tab.evaluate(`window.subjectDeleteRead = ${subjectDeleteRead.toString()}; window.subjectDeleteForce = ${subjectDeleteForce.toString()};`);

    // A. The form.
    await tab.waitForSelector('[data-kf-subject-settings]', { timeout: 10000 });
    await openSheet();
    const a = await read({ step: 'form' });
    // The picture: the form scrolled to its end, where the button is.
    await tab.evaluate(() => { const f = document.querySelector('[data-kf-subject-sheet]'); if (f) f.scrollTop = f.scrollHeight; });
    await sleep(150);
    if (c.dir) { const p = join(c.dir, `${c.name}-form.png`); await tab.screenshot({ path: p, type: 'png' }); pngs.push(p); }
    if (a.finding && /no delete button/.test(a.finding)) return { name: c.name, findings, measured, forced, pngs, seen };
    await force('short', {});
    await force('outside', {});

    // B. The confirm view.
    await tapDelete();
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await read({ step: 'confirm', focus: true });
    if (c.dir) { const p = join(c.dir, `${c.name}-confirm.png`); await tab.screenshot({ path: p, type: 'png' }); pngs.push(p); }
    for (const k of ['form', 'focus', 'wrap', 'clip']) await force(k, {});
    if (c.locale === 'ar') await force('glue', {});
    for (const k of ['tail', 'three']) await force(k, {}, sdRequired(k, c) ? k : `${k}-witness`);
    for (const k of ['ask', 'particle', 'particle-kept', 'ask-witness', 'particle-witness']) await force(k, {});

    // C. Keep: the form is back, focus on the delete button.
    await tab.tap('[data-kf-subject-delete-keep]');
    await tab.waitForSelector('[role="dialog"] [data-kf-subject-sheet]', { timeout: 10000 });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await read({ step: 'back' });
    await force('back', {});

    // D. Escape, then the backdrop: closed, nothing sent.
    await tapDelete();
    await tab.keyboard.press('Escape');
    if (!(await waitClosed())) findings.push('check 39: Escape did not close the sheet from the confirm view');
    await settle(tab);
    await openSheet();
    await tapDelete();
    await backdrop();
    if (!(await waitClosed())) findings.push('check 39: a tap on the backdrop did not close the sheet from the confirm view');
    await settle(tab);
    measured.deleteAfterClose = seen.del;
    if (seen.del !== 0) findings.push(`check 39: closing the confirm view sent ${seen.del} DELETE request(s), want 0`);
    if (c.force) {
      await tab.evaluate(() => fetch('/api/subjects/00000000-0000-0000-0000-000000000000', { method: 'DELETE' }).catch(() => {}));
      await sleep(200);
      forced.push({ kind: 'escape', caught: seen.del !== 0, said: `${seen.del} counted` });
    }
    const base0 = seen.del;

    // E. One press, held 2.5 s, then 500.
    stub.status = 500;
    stub.delay = 2500;
    await openSheet();
    await tapDelete();
    await tab.evaluate(() => { const b = document.querySelector('[data-kf-subject-delete-confirm]'); b.click(); b.click(); });
    await tab.waitForSelector('[data-kf-subject-delete="deleting"]', { timeout: 3000 }).catch(() => {});
    await tab.tap('[data-kf-subject-delete-confirm]').catch(() => {});
    await read({ step: 'confirm', busy: true });
    await tab.keyboard.press('Escape');
    await sleep(150);
    if (!(await isOpen())) findings.push('check 39: Escape closed the sheet while the request ran');
    else {
      await backdrop();
      if (!(await isOpen())) findings.push('check 39: a backdrop tap closed the sheet while the request ran');
    }
    const done = await tab.waitForSelector('[data-kf-subject-delete="failed"]', { timeout: 8000 }).then(() => true, () => false);
    if (!done) findings.push('check 39: after a 500 the failed line never showed');
    else await read({ step: 'confirm', failed: true });
    measured.deleteOnePress = seen.del - base0;
    if (seen.del - base0 !== 1) findings.push(`check 39: one press (two clicks and a tap while it ran) sent ${seen.del - base0} DELETE request(s), want 1`);
    if (c.force) {
      const before = seen.del;
      await tab.evaluate(() => fetch('/api/subjects/00000000-0000-0000-0000-000000000000', { method: 'DELETE' }).catch(() => {}));
      await sleep(2800);
      forced.push({ kind: 'double', caught: seen.del - base0 !== 1, said: `${seen.del - base0} counted (planted 1 on top of ${before - base0})` });
    }
    const base1 = seen.del;

    // F. 200: home.
    if (done) {
      stub.status = 200;
      stub.delay = 0;
      const home0 = seen.home;
      await tab.tap('[data-kf-subject-delete-confirm]');
      const went = await (async () => { for (let i = 0; i < 50; i++) { if (seen.home > home0) return true; await sleep(200); } return false; })();
      measured.deleteOn200 = seen.del - base1;
      if (seen.del - base1 !== 1) findings.push(`check 39: the press after the failure sent ${seen.del - base1} DELETE request(s), want 1`);
      if (!went) findings.push(`check 39: after a 200 the page did not ask for ${homePath}`);
      measured.wentHome = went;
    }
  } catch (err) {
    findings.push(`check 39: the case stopped: ${String(err && err.message ? err.message : err).slice(0, 300)}`);
  } finally {
    await ctx.close().catch(() => {});
  }
  return { name: c.name, findings, measured, forced, pngs, seen };
}

/**
 * Runs the 24 cases on AFTER (judged, forced cases, pictures) and on BEFORE (the witness).
 * Returns { failures, rows, forced }; prints one line a case.
 */
export async function subjectDeleteRun({ browser, sides, out, font, ua, views, strings, keep, only }) {
  const dir = join(out, 'subject-delete');
  const cases = [];
  for (const locale of ['ar', 'en']) {
    for (const theme of ['light', 'dark']) {
      for (const [shell, platform] of [['app', 'native'], ['web', 'web']]) {
        for (const [w, view] of [[390, views.PHONE], [393, views.P393], [360, views.A360]]) {
          const agent = shell === 'app' ? ua.APP : w === 360 ? ua.ANDROID : ua.SAFARI;
          cases.push({ name: `${locale}-${theme}-subject-delete-${shell}-${w}`, locale, theme, platform, view, ua: agent });
        }
      }
    }
  }
  const rows = [];
  const forced = Object.fromEntries([...SD_KINDS, ...SD_WITNESSES].map((k) => [k, { ran: 0, caught: 0 }]));
  let failures = 0;
  for (const side of ['before', 'after']) {
    mkdirSync(join(dir, side), { recursive: true });
    for (const c of cases) {
      if (only && !only.test(c.name)) continue;
      const r = await one(browser, sides[side], { ...c, force: side === 'after', dir: join(dir, side) }, font, strings[c.locale], keep);
      rows.push({ side, ...r, pngs: r.pngs.map((p) => `subject-delete/${side}/${p.split(/[\\/]/).pop()}`) });
      const ms = r.measured;
      const facts = `warning last line ${ms.confirm?.warningLastLine ? `${ms.confirm.warningLastLine.words} of ${ms.confirm.warningLastLine.of} words, ${ms.confirm.warningLastLine.lines} lines` : '-'}; last sentence ${ms.confirm?.warningLastSentence ? `${ms.confirm.warningLastSentence.words} words on ${ms.confirm.warningLastSentence.lines} line(s)` : '-'}; line-end letters warning [${ms.confirm?.warningLineEnds ?? '-'}] kept [${ms.confirm?.['kept lineLineEnds'] ?? '-'}]; forced ${r.forced.filter((x) => /^(tail|three|ask|particle)/.test(x.kind)).map((x) => `${x.kind} ${x.caught ? 'flagged' : 'not flagged'}`).join(', ') || '-'}; button ${ms.form?.['delete button'] ? `${ms.form['delete button'].h} px` : '-'}; confirm focus ${ms.confirm?.focus ?? '-'}; back focus ${ms.back?.focus ?? '-'}; DELETE on close ${ms.deleteAfterClose ?? '-'}, one press ${ms.deleteOnePress ?? '-'}, on 200 ${ms.deleteOn200 ?? '-'}; home ${ms.wentHome ?? '-'}`;
      if (side === 'after') {
        for (const x of r.forced) { forced[x.kind].ran++; if (x.caught) forced[x.kind].caught++; else console.log(`  forced "${x.kind}" ${/-witness$/.test(x.kind) ? 'not flagged (witness, not required)' : 'NOT caught'} on ${c.name}: ${x.said}`); }
        if (r.findings.length) { failures += r.findings.length; console.log(`FAIL check 39 after  ${c.name}: ${r.findings.join('; ')} [${facts}]`); }
        else console.log(`ok   check 39 after  ${c.name}: ${facts}`);
      } else {
        console.log(`${r.findings.length ? 'witness (not judged), check 39 FAILS on before' : 'witness (not judged), check 39 passes on before'} ${c.name}: ${r.findings.join('; ') || 'no finding'}`);
      }
    }
  }
  return { failures, rows, forced };
}
