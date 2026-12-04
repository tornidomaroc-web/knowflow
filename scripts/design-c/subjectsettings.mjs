/**
 * SUBJECT SETTINGS (big item 6, PR 2) in design-c: the sheet that renames a
 * subject and picks its icon, the chosen icons where a subject tile is drawn,
 * and the new-subject form's blank name.
 *
 * WHAT IS DRAWN, ar and en, light and dark. Every one is a NEW screen
 * (same: false): main has no sheet, no chosen icon and no sentence for a
 * blank name. The screens with null icons that existed before (the home, the
 * subjects list, Ask, the new-subject form) stay held to main's picture by
 * check 22; every preview/subject screen leaves check 22 on purpose (render.mjs
 * marks them), because the header now shows the subject's tile at every width.
 *   - the sheet open on preview/subject (`?sheet=`), in four states: a tile
 *     chosen ("selected"), the blank-name sentence ("empty"), "saving",
 *     "failed"; at 390 in the app, 360 on the web (Android), 1280;
 *   - chosen icons (`?icon=` / `?icons=1`): the subject header (390, 360,
 *     1280), the home and the subjects list (390, 360, 1280; one subject of
 *     each keeps the book, on its position's tint), the Ask header (390, 1280);
 *   - the new-subject form after a name of three spaces is submitted (an act,
 *     AFTER only, no request leaves: the form answers before any), 390, 1280.
 *
 * CHECK 37 (subjectSettingsCheck, AFTER, at the screen's own size):
 *   sheet: the dialog named by the approved title; the root's state; the name
 *     field labelled, maxLength 60, at least 16 px below 768; ONE fieldset
 *     with the icon legend and 12 radios of one name, in the order book then
 *     the eleven keys, each named by its approved icon name; exactly one
 *     checked, the expected one; the caption its name; the twelve tiles of
 *     one size, each at least 44 x 44, 4 columns at <= 390 and 6 at 1280; the
 *     checked tile's edge at least 3:1 against the sheet and no other tile
 *     with an edge or the check coin; Save and Cancel on one row; per state,
 *     the blank-name sentence (and aria-invalid), the saving label (aria-busy,
 *     not disabled), the failed line (role alert); and NO WORD ALONE: no
 *     line of the sheet's text (title, hint or sentence, caption, failed
 *     line, buttons) that wraps leaves one word on its last line.
 *   icons: every subject tile in order (the key, or the book): a chosen one
 *     draws its glyph (data-kf-subject-glyph) on its FIXED tint, the book
 *     draws no glyph mark on the position's tint (Ask's book: kf-tile); every
 *     tile 52 x 52 with a 34 x 34 glyph (Ask 36 / 22), all of one size; the
 *     subject header's tile is the settings button, visible, named; its name
 *     inside the card, no word of it split across lines, and NO WORD ALONE:
 *     a name of three words or more that wraps keeps two on its last line (a
 *     two-word name that wraps has no other way, so it is not asked).
 *   blank: the approved sentence under the field, aria-invalid, still on the
 *     form, no other error box.
 * subjectSettingsPlant() then forces, on every AFTER render where it applies
 * (each undone before the next): a tile's name emptied ("unnamed"), nothing
 * checked ("unchecked"), one tile made narrower ("size"), the checked edge
 * painted the sheet's colour ("faint"), the caption made to leave one word
 * alone ("orphan"); a chosen tile given another tint ("tint"), a chosen
 * glyph's mark removed ("glyph"); the sentence removed ("sentence"); on the
 * subject header, a name of one unbreakable 60-letter word ("spill"), the
 * name squeezed to 60 px so its words break mid-word ("split"), and a name
 * of three short words made to wrap with its last word alone, as the Arabic
 * preview name did before UserName keepEnd ("alone"). Check 37
 * must flag every one, on every render it ran on, or the run fails.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { A360 } from './android360.mjs';

export const SS_KINDS = ['unnamed', 'unchecked', 'size', 'faint', 'orphan', 'tint', 'glyph', 'sentence', 'spill', 'split', 'alone'];

const KEYS = ['science', 'maths', 'physics', 'chemistry', 'languages', 'literature', 'social', 'islamic', 'philosophy', 'economics', 'computing'];
// The preview fixtures' icons, in the order each screen draws its tiles.
const HOME = [null, 'chemistry', 'maths', 'philosophy']; // preview/student-home ?icons=1 (s1..s4)
const LIST = ['economics', 'chemistry', 'maths', 'philosophy', null]; // preview/subjects ?icons=1 (s1..s5)
const DEMO_PICK = 'economics'; // SubjectSettings.tsx DEMO_PICK

export function subjectSettingsScreens(add, { APP, SAFARI, DESK, DESKTOP }) {
  const S = 'preview/subject';
  const sheet = (state) => ({ ss: { kind: 'sheet', state }, same: false });
  for (const state of ['selected', 'empty', 'saving', 'failed']) {
    const q = (pf) => ({ platform: pf, view: 'empty', sheet: state });
    add(`ss-sheet-${state}-app`, S, q('native'), APP, sheet(state));
    add(`ss-sheet-${state}-web-360`, S, q('web'), SAFARI, { view: A360, ...sheet(state) });
    add(`ss-sheet-${state}-desk`, S, q('web'), DESK, { view: DESKTOP, targets: false, ...sheet(state) });
  }
  const icons = (where) => ({ ss: { kind: 'icons', where }, same: false });
  const three = (key, path, q, where) => {
    add(`ss-icons-${key}-app`, path, { platform: 'native', ...q }, APP, icons(where));
    add(`ss-icons-${key}-web-360`, path, { platform: 'web', ...q }, SAFARI, { view: A360, ...icons(where) });
    add(`ss-icons-${key}-desk`, path, { platform: 'web', ...q }, DESK, { view: DESKTOP, targets: false, ...icons(where) });
  };
  three('subject', S, { icon: DEMO_PICK }, 'subject');
  three('home', 'preview/student-home', { state: 'full', icons: '1' }, 'home');
  three('subjects', 'preview/subjects', { icons: '1' }, 'subjects');
  add('ss-icons-ask-app', 'preview/ask', { platform: 'native', view: 'app', icons: '1' }, APP, icons('ask'));
  add('ss-icons-ask-desk', 'preview/ask', { platform: 'web', view: 'app', icons: '1' }, DESK, { view: DESKTOP, targets: false, ...icons('ask') });
  const blank = { ss: { kind: 'blank' }, same: false };
  add('ss-new-blank-app', 'preview/new-subject', { platform: 'native' }, APP, blank);
  add('ss-new-blank-desk', 'preview/new-subject', { platform: 'web' }, DESK, { view: DESKTOP, targets: false, ...blank });
}

/** The approved strings and the fixed tints, read from the files the app reads. */
export function subjectSettingsData(root) {
  const strings = {};
  for (const lang of ['en', 'ar']) {
    const src = readFileSync(join(root, `src/lib/i18n/locales/${lang}.ts`), 'utf8');
    const start = src.indexOf('\n    subjectSettings: {\n');
    const end = src.indexOf('\n    },\n', start);
    if (start < 0 || end < 0) throw new Error(`subjectsettings.mjs: no dashboard.subjectSettings in ${lang}.ts`);
    const block = src.slice(start, end);
    const S = { icons: {} };
    for (const m of block.matchAll(/^ {6}([A-Za-z]+): ("(?:[^"\\]|\\.)*"),?$/gm)) S[m[1]] = JSON.parse(m[2]);
    for (const m of block.matchAll(/^ {8}([a-z]+): ("(?:[^"\\]|\\.)*"),?$/gm)) S.icons[m[1]] = JSON.parse(m[2]);
    strings[lang] = S;
  }
  const keysSrc = readFileSync(join(root, 'src/lib/subject-icons.ts'), 'utf8');
  const tint = {};
  for (const m of keysSrc.matchAll(/^ {2}([a-z]+): ([123]),/gm)) tint[m[1]] = Number(m[2]);
  for (const k of KEYS) if (!tint[k]) throw new Error(`subjectsettings.mjs: no tint for ${k}`);
  return { strings, tint };
}

export function subjectSettingsExpect(job, data) {
  const ss = job.s.ss;
  if (!ss) return null;
  const S = data.strings[job.locale];
  const narrow = job.s.view.width <= 390;
  const base = { kind: ss.kind, locale: job.locale, width: job.s.view.width, S, tint: data.tint, keys: KEYS };
  if (ss.kind === 'sheet') {
    return { ...base, state: ss.state, rootState: ss.state === 'selected' ? 'open' : ss.state, checked: ss.state === 'empty' ? 'book' : DEMO_PICK, cols: narrow ? 4 : 6 };
  }
  if (ss.kind === 'icons') {
    const order = ss.where === 'home' ? HOME : ss.where === 'subjects' ? LIST : ss.where === 'subject' ? [DEMO_PICK] : null;
    return { ...base, where: ss.where, order, tile: ss.where === 'ask' ? 36 : 52, glyph: ss.where === 'ask' ? 22 : 34 };
  }
  return base;
}

/** The blank name, through the real field and the real button (AFTER only). */
export async function subjectSettingsAct(tab) {
  await tab.waitForSelector('#kf-new-subject-name', { timeout: 10000 });
  await tab.type('#kf-new-subject-name', '   ');
  await tab.evaluate(() => document.querySelector('form button[type="submit"]').click());
  await tab.waitForSelector('[data-kf-subject-name-error]', { timeout: 10000 });
  return { act: 'blank-name' };
}

/** CHECK 37, in the page. Self-contained (passed to evaluate as source). */
export function subjectSettingsCheck(e) {
  const f = [];
  const m = {};
  const T = 'check 37';
  const box = (el) => el.getBoundingClientRect();
  const r1 = (n) => Math.round(n * 10) / 10;
  const text = (el) => (el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : null);
  // Colour helpers (the contrast of the checked edge against the sheet).
  const parse = (c) => {
    const x = (c || '').match(/rgba?\(([^)]+)\)/);
    if (!x) return null;
    const [r, g, b, a = 1] = x[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const lum = ({ r, g, b }) => {
    const f2 = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f2(r) + 0.7152 * f2(g) + 0.0722 * f2(b);
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const ground = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0.5) return c;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  // NO WORD ALONE: the words of an element by line; a wrapped block must not
  // leave one word on its last line.
  const lastLineWords = (el) => {
    const words = [];
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (n.parentElement.closest('.sr-only, [aria-hidden="true"]:not([data-kf-icon-caption])')) continue;
      const re = /\S+/g;
      let w;
      while ((w = re.exec(n.data))) {
        const r = document.createRange();
        r.setStart(n, w.index);
        r.setEnd(n, w.index + w[0].length);
        const rc = [...r.getClientRects()].filter((x) => x.width > 0 && x.height > 0);
        if (rc.length) words.push((rc[0].top + rc[0].bottom) / 2);
      }
    }
    const lines = [];
    for (const mid of words) {
      const l = lines.find((x) => Math.abs(x.mid - mid) < 6);
      if (l) l.n++;
      else lines.push({ mid, n: 1 });
    }
    lines.sort((a, b) => a.mid - b.mid);
    return { lines: lines.length, last: lines.length ? lines[lines.length - 1].n : 0 };
  };

  if (e.kind === 'sheet') {
    const root = document.querySelector('[data-kf-subject-sheet]');
    const dialog = root && root.closest('[role="dialog"]');
    m.state = root ? root.getAttribute('data-kf-subject-sheet') : null;
    if (!root || !dialog) return { finding: `${T}: no subject settings sheet open`, measured: m };
    if (m.state !== e.rootState) f.push(`${T}: the sheet reads ${JSON.stringify(m.state)}, want ${JSON.stringify(e.rootState)}`);
    if (dialog.getAttribute('aria-label') !== e.S.title) f.push(`${T}: the dialog is named ${JSON.stringify(dialog.getAttribute('aria-label'))}, want the title`);
    if (dialog.getAttribute('aria-modal') !== 'true') f.push(`${T}: the dialog is not aria-modal`);
    const pb = box(dialog);
    m.panel = { top: r1(pb.top), height: r1(pb.height) };
    if (pb.top < 0) f.push(`${T}: the sheet starts ${r1(-pb.top)} px above the screen`);
    if (text(root.querySelector('h2')) !== e.S.title) f.push(`${T}: the sheet's title is not the approved title`);
    // The name field.
    const input = root.querySelector('[data-kf-subject-name]');
    const lab = input && input.id ? root.querySelector(`label[for="${input.id}"]`) : null;
    if (!input) f.push(`${T}: no name field`);
    else {
      m.fieldPx = parseFloat(getComputedStyle(input).fontSize);
      if (text(lab) !== e.S.nameLabel) f.push(`${T}: the name field is not labelled by the approved label`);
      if (input.maxLength !== 60) f.push(`${T}: the name field's maxLength is ${input.maxLength}, want 60`);
      if (window.innerWidth < 768 && m.fieldPx < 16) f.push(`${T}: the name field is ${m.fieldPx} px below 768 (iOS zooms under 16)`);
    }
    // The icon group.
    const sets = root.querySelectorAll('fieldset');
    const fs = sets[0];
    if (sets.length !== 1) f.push(`${T}: ${sets.length} fieldsets, want 1`);
    if (fs && text(fs.querySelector('legend')) !== e.S.iconLabel) f.push(`${T}: the icon group's legend is not the approved label`);
    const radios = fs ? [...fs.querySelectorAll('input[type="radio"]')] : [];
    const tiles = fs ? [...fs.querySelectorAll('[data-kf-icon-tile]')] : [];
    m.radios = radios.length;
    if (radios.length !== 12) f.push(`${T}: ${radios.length} radios, want 12`);
    if (new Set(radios.map((r) => r.name)).size !== 1) f.push(`${T}: the radios are not one group`);
    const order = tiles.map((t) => t.getAttribute('data-kf-icon-tile'));
    if (JSON.stringify(order) !== JSON.stringify(['book', ...e.keys])) f.push(`${T}: the tiles read ${order.join(',')}, want book then the keys`);
    // Each radio's name: its label's visually hidden span, the approved icon name.
    const unnamed = tiles.filter((t) => {
      const want = e.S.icons[t.getAttribute('data-kf-icon-tile')];
      const span = t.querySelector('.sr-only:not(input)');
      return !want || !span || text(span) !== want || !t.querySelector('input[type="radio"]');
    }).map((t) => t.getAttribute('data-kf-icon-tile'));
    if (unnamed.length) f.push(`${T}: tile(s) not named by the approved name: ${unnamed.join(', ')}`);
    const checked = radios.filter((r) => r.checked);
    m.checked = checked.map((r) => r.closest('[data-kf-icon-tile]').getAttribute('data-kf-icon-tile'));
    if (checked.length !== 1) f.push(`${T}: ${checked.length} radios checked, want 1`);
    else if (m.checked[0] !== e.checked) f.push(`${T}: ${m.checked[0]} is checked, want ${e.checked}`);
    const cap = root.querySelector('[data-kf-icon-caption]');
    if (m.checked.length === 1 && text(cap) !== e.S.icons[m.checked[0]]) f.push(`${T}: the caption reads ${JSON.stringify(text(cap))}, not the checked icon's name`);
    // The tiles: one size, at least 44 x 44, the columns.
    const sizes = tiles.map((t) => { const b = box(t); return [r1(b.width), r1(b.height)]; });
    m.tile = sizes[0];
    if (sizes.some(([w, h]) => Math.abs(w - sizes[0][0]) > 0.5 || Math.abs(h - sizes[0][1]) > 0.5)) f.push(`${T}: the tiles are not one size (${[...new Set(sizes.map((s) => s.join('x')))].join(', ')})`);
    if (sizes.some(([w, h]) => w < 44 || h < 44)) f.push(`${T}: a tile under 44 x 44 (${sizes.find(([w, h]) => w < 44 || h < 44).join(' x ')})`);
    const firstTop = tiles.length ? box(tiles[0]).top : 0;
    m.cols = tiles.filter((t) => Math.abs(box(t).top - firstTop) < 2).length;
    if (m.cols !== e.cols) f.push(`${T}: ${m.cols} columns, want ${e.cols} at ${e.width}`);
    // The checked state: the gold edge (>= 3:1 against the sheet) and the coin, on it only.
    const sheetBg = ground(dialog);
    const edged = tiles.filter((t) => { const c = parse(getComputedStyle(t).borderTopColor); return c && c.a > 0.1 && parseFloat(getComputedStyle(t).borderTopWidth) >= 1; });
    m.edged = edged.map((t) => t.getAttribute('data-kf-icon-tile'));
    if (m.checked.length === 1) {
      const ct = tiles.find((t) => t.getAttribute('data-kf-icon-tile') === m.checked[0]);
      const c = parse(getComputedStyle(ct).borderTopColor);
      m.edgeRatio = c ? r1(ratio(c, sheetBg)) : 0;
      if (!c || c.a < 0.9 || m.edgeRatio < 3) f.push(`${T}: the checked tile's edge is ${m.edgeRatio}:1 against the sheet, want >= 3`);
      if (JSON.stringify(m.edged) !== JSON.stringify([m.checked[0]])) f.push(`${T}: edges on ${m.edged.join(',') || 'no tile'}, want the checked tile only`);
      if (!ct.querySelectorAll('svg')[1]) f.push(`${T}: no check coin on the checked tile`);
    }
    if (tiles.filter((t) => t.querySelectorAll('svg').length > 1).length > 1) f.push(`${T}: a check coin on more than one tile`);
    // Save and Cancel, one row.
    const save = root.querySelector('[data-kf-subject-save]');
    const cancel = [...root.querySelectorAll('button[type="button"]')].find((b) => text(b) === e.S.cancel);
    if (!save || !cancel) f.push(`${T}: no Save or no Cancel`);
    else {
      if (Math.abs(box(save).top - box(cancel).top) > 1) f.push(`${T}: Save and Cancel are not on one row`);
      if (save.disabled) f.push(`${T}: Save is disabled (its label would lose contrast)`);
    }
    // Per state.
    const err = root.querySelector('[data-kf-subject-name-error]');
    const failed = root.querySelector('[data-kf-subject-failed]');
    if (e.state === 'empty') {
      if (text(err) !== e.S.nameEmpty) f.push(`${T}: the blank-name sentence is ${JSON.stringify(text(err))}`);
      if (input && input.getAttribute('aria-invalid') !== 'true') f.push(`${T}: the empty field is not aria-invalid`);
      if (input && err && input.getAttribute('aria-describedby') !== err.id) f.push(`${T}: the field is not described by the sentence`);
    } else if (err) f.push(`${T}: the blank-name sentence shows in "${e.state}"`);
    if (save) {
      const want = e.state === 'saving' ? e.S.saving : e.S.save;
      if (text(save) !== want) f.push(`${T}: Save reads ${JSON.stringify(text(save))}, want ${JSON.stringify(want)}`);
      if ((e.state === 'saving') !== (save.getAttribute('aria-busy') === 'true')) f.push(`${T}: aria-busy is ${save.getAttribute('aria-busy')} in "${e.state}"`);
    }
    if (e.state === 'failed') {
      if (text(failed) !== e.S.failed || failed.getAttribute('role') !== 'alert') f.push(`${T}: the failed line is ${JSON.stringify(text(failed))} (role ${failed && failed.getAttribute('role')})`);
    } else if (failed) f.push(`${T}: the failed line shows in "${e.state}"`);
    // No word alone.
    const blocks = [root.querySelector('h2'), err, root.querySelector(`#${CSS.escape((input && input.getAttribute('aria-describedby')) || 'none')}`), cap, failed, save, cancel, lab, fs && fs.querySelector('legend')].filter(Boolean);
    m.lines = {};
    for (const b of new Set(blocks)) {
      const w = lastLineWords(b);
      m.lines[text(b).slice(0, 24)] = `${w.lines}/${w.last}`;
      if (w.lines > 1 && w.last === 1) f.push(`${T}: "${text(b).slice(0, 40)}" leaves one word alone on its last line`);
    }
  } else if (e.kind === 'icons') {
    const tiles = [...document.querySelectorAll(e.where === 'subject' ? '[data-kf-subject-settings]' : '[data-kf-subject-tile]')];
    m.tiles = tiles.map((t) => t.getAttribute(e.where === 'subject' ? 'data-kf-subject-settings' : 'data-kf-subject-tile'));
    if (e.order && JSON.stringify(m.tiles) !== JSON.stringify(e.order.map((k) => k ?? 'book'))) f.push(`${T}: the tiles read ${m.tiles.join(',')}, want ${e.order.map((k) => k ?? 'book').join(',')}`);
    if (e.where === 'ask' && (tiles.length !== 1 || !e.keys.includes(m.tiles[0]))) f.push(`${T}: the Ask header's tile reads ${m.tiles.join(',') || 'nothing'}, want one chosen icon`);
    m.sizes = [];
    tiles.forEach((t, i) => {
      const key = e.keys.includes(m.tiles[i]) ? m.tiles[i] : null;
      const b = box(t);
      const glyph = t.querySelector('svg');
      const g = glyph ? box(glyph) : { width: 0, height: 0 };
      m.sizes.push(`${r1(b.width)}x${r1(b.height)}/${r1(g.width)}x${r1(g.height)}`);
      const name = `tile ${i + 1} (${m.tiles[i]})`;
      if (b.width === 0 || getComputedStyle(t).display === 'none' || getComputedStyle(t).visibility === 'hidden') f.push(`${T}: ${name} is not drawn at ${e.width}`);
      if (Math.abs(b.width - e.tile) > 0.5 || Math.abs(b.height - e.tile) > 0.5) f.push(`${T}: ${name} is ${r1(b.width)} x ${r1(b.height)}, want ${e.tile}`);
      if (Math.abs(g.width - e.glyph) > 0.5 || Math.abs(g.height - e.glyph) > 0.5) f.push(`${T}: ${name}'s glyph is ${r1(g.width)} x ${r1(g.height)}, want ${e.glyph}`);
      const cls = t.className.baseVal ?? t.className;
      if (key) {
        if (!glyph || glyph.getAttribute('data-kf-subject-glyph') !== key) f.push(`${T}: ${name} does not draw its own glyph`);
        if (!new RegExp(`(^|\\s)kf-tint-${e.tint[key]}(\\s|$)`).test(cls)) f.push(`${T}: ${name} is not on its fixed tint kf-tint-${e.tint[key]}`);
      } else {
        if (glyph && glyph.hasAttribute('data-kf-subject-glyph')) f.push(`${T}: ${name} is the book but carries a glyph mark`);
        const want = e.where === 'subject' ? 'kf-tint-1' : `kf-tint-${(i % 3) + 1}`;
        if (!new RegExp(`(^|\\s)${want}(\\s|$)`).test(cls)) f.push(`${T}: ${name} (the book) is not on ${want}`);
      }
    });
    if (e.where === 'subject') {
      // The name stays inside its card, and the page no wider than the phone
      // (design-c 47179670337: "Microeconomics" ran off the card at 360).
      const h1 = document.querySelector('[data-kf-subject-settings]')?.closest('header')?.querySelector('h1');
      const card = h1 && h1.closest('header');
      if (h1 && card) {
        const r = document.createRange();
        r.selectNodeContents(h1);
        const t = r.getBoundingClientRect();
        const c = box(card);
        m.titleSpill = r1(Math.max(0, t.right - c.right, c.left - t.left));
        if (m.titleSpill > 1) f.push(`${T}: the subject's name runs ${m.titleSpill} px outside its card at ${e.width}`);
        // No word of the name split across two lines (redesign-built 47197852006: at 393 the
        // 34 px "Microeconomics" broke as "Microeconomi / cs", inside the card, so the spill
        // test above passed). Each word's own rects must sit on one line.
        const split = [];
        const walk = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          for (const w of n.data.matchAll(/\S+/g)) {
            const wr = document.createRange();
            wr.setStart(n, w.index);
            wr.setEnd(n, w.index + w[0].length);
            const tops = new Set([...wr.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top)));
            if (tops.size > 1) split.push(w[0]);
          }
        }
        m.titleSplit = split;
        if (split.length) f.push(`${T}: a word of the subject's name is split across lines at ${e.width}: ${JSON.stringify(split)}`);
        // No word alone: the Arabic preview name left its last word alone on line 2 (PR #366
        // review); the header balances the name and keeps its last two words together.
        const words = (h1.textContent.match(/\S+/g) || []).length;
        const wl = lastLineWords(h1);
        m.titleLines = `${words}w ${wl.lines}/${wl.last}`;
        if (words >= 3 && wl.lines > 1 && wl.last === 1) f.push(`${T}: the subject's name leaves one word alone on its last line at ${e.width}`);
      }
      m.pageWidth = document.documentElement.scrollWidth;
      if (m.pageWidth > window.innerWidth + 1) f.push(`${T}: the page is ${m.pageWidth} px wide on a ${window.innerWidth} px screen`);
      const b = tiles[0];
      if (b && (b.tagName !== 'BUTTON' || b.getAttribute('aria-label') !== e.S.open)) f.push(`${T}: the header's tile is not the "${e.S.open}" button`);
    }
  } else if (e.kind === 'blank') {
    const err = document.querySelector('[data-kf-subject-name-error]');
    const input = document.querySelector('#kf-new-subject-name');
    m.sentence = text(err);
    if (m.sentence !== e.S.nameEmpty) f.push(`${T}: the blank name shows ${JSON.stringify(m.sentence)}, want the approved sentence`);
    if (!input || input.getAttribute('aria-invalid') !== 'true') f.push(`${T}: the name field is not aria-invalid`);
    if (document.querySelector('form .bg-danger-subtle')) f.push(`${T}: an error box (the raw message's) shows for a blank name`);
    if (!/\/preview\/new-subject$/.test(location.pathname)) f.push(`${T}: the form left for ${location.pathname}`);
  }
  return { finding: f.length ? f.join('; ') : null, measured: m };
}

/** Check 37's forced cases, after the shot, on AFTER. Self-contained; needs window.subjectSettingsCheck. */
export function subjectSettingsPlant(e) {
  const out = [];
  // `want`, when given, is what the finding must say: the case is caught by its own rule, not by another one it set off.
  const run = (kind, apply, undo, want) => {
    apply();
    try {
      const fd = window.subjectSettingsCheck(e).finding;
      out.push({ kind, caught: !!fd && (!want || want.test(fd)) });
    } finally { undo(); }
  };
  const keepStyle = (el) => { const s = el.getAttribute('style'); return () => { if (s === null) el.removeAttribute('style'); else el.setAttribute('style', s); }; };
  if (e.kind === 'sheet') {
    const root = document.querySelector('[data-kf-subject-sheet]');
    if (!root) return out;
    const tiles = [...root.querySelectorAll('[data-kf-icon-tile]')];
    const other = tiles.find((t) => !t.querySelector('input:checked'));
    const span = other && other.querySelector('.sr-only:not(input)');
    if (span) { const was = span.textContent; run('unnamed', () => { span.textContent = ''; }, () => { span.textContent = was; }); }
    const on = root.querySelector('input[type="radio"]:checked');
    if (on) run('unchecked', () => { on.checked = false; }, () => { on.checked = true; });
    if (other) { const undo = keepStyle(other); run('size', () => { other.style.width = '40px'; }, undo); }
    const ct = on && on.closest('[data-kf-icon-tile]');
    if (ct) {
      const undo = keepStyle(ct);
      const dialog = root.closest('[role="dialog"]');
      let bg = 'rgb(255, 255, 255)';
      for (let n = dialog; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) { bg = c; break; } }
      // .pressable animates border-color over 160 ms: without transition: none the colour read at once is still the gold (design-c 47179670337).
      run('faint', () => { ct.style.transition = 'none'; ct.style.borderColor = bg; }, undo);
    }
    const cap = root.querySelector('[data-kf-icon-caption]');
    if (cap) {
      const undo = keepStyle(cap);
      const was = cap.textContent;
      run('orphan', () => {
        const r = document.createRange();
        r.selectNodeContents(cap);
        const w = r.getBoundingClientRect().width;
        cap.textContent = `${was} Wm`;
        cap.style.width = `${Math.ceil(w) + 2}px`;
        cap.style.whiteSpace = 'normal';
        // The sheet asks for text-wrap: pretty, which would move a word down to keep this one company.
        cap.style.textWrap = 'wrap';
      }, () => { cap.textContent = was; undo(); });
    }
  } else if (e.kind === 'icons') {
    const tiles = [...document.querySelectorAll(e.where === 'subject' ? '[data-kf-subject-settings]' : '[data-kf-subject-tile]')];
    const chosen = tiles.find((t) => t.querySelector('svg[data-kf-subject-glyph]'));
    if (chosen) {
      const cls = chosen.getAttribute('class');
      const key = chosen.querySelector('svg[data-kf-subject-glyph]').getAttribute('data-kf-subject-glyph');
      const wrong = (e.tint[key] % 3) + 1;
      run('tint', () => chosen.setAttribute('class', cls.replace(/kf-tint-[123]/, `kf-tint-${wrong}`)), () => chosen.setAttribute('class', cls));
      const g = chosen.querySelector('svg[data-kf-subject-glyph]');
      run('glyph', () => g.removeAttribute('data-kf-subject-glyph'), () => g.setAttribute('data-kf-subject-glyph', key));
    }
    if (tiles[0]) { const undo = keepStyle(tiles[0]); run('size', () => { tiles[0].style.width = `${e.tile - 8}px`; }, undo); }
    const h1 = e.where === 'subject' && document.querySelector('[data-kf-subject-settings]')?.closest('header')?.querySelector('h1');
    if (h1) {
      const undo = keepStyle(h1);
      const was = h1.innerHTML;
      run('spill', () => { h1.textContent = 'W'.repeat(60); h1.style.overflowWrap = 'normal'; h1.style.wordBreak = 'normal'; }, () => { h1.innerHTML = was; undo(); });
      run('split', () => { h1.style.width = '60px'; h1.style.overflowWrap = 'anywhere'; }, undo);
      // Three short plain words (no kf-keep-end), the box as wide as the first two: the third drops alone.
      run('alone', () => {
        h1.textContent = 'Wm Wm';
        h1.style.whiteSpace = 'nowrap';
        h1.style.width = 'max-content';
        const w = h1.getBoundingClientRect().width;
        h1.textContent = 'Wm Wm Wm';
        h1.style.width = `${Math.ceil(w) + 2}px`;
        h1.style.whiteSpace = 'normal';
        h1.style.textWrap = 'wrap';
        h1.style.overflowWrap = 'normal';
      }, () => { h1.innerHTML = was; undo(); }, /one word alone/);
    }
  } else if (e.kind === 'blank') {
    const err = document.querySelector('[data-kf-subject-name-error]');
    if (err) {
      const parent = err.parentElement;
      const next = err.nextSibling;
      run('sentence', () => err.remove(), () => parent.insertBefore(err, next));
    }
  }
  return out;
}
