/**
 * G3 PR 2, TODAY'S REVIEW OF PAST MISTAKES, in design-c.
 *
 * WHAT IS DRAWN, ar and en, light and dark (none held to main: main has no
 * card and no review screen; every screen that existed stays held, check 22):
 *   - the home with mistakes due (preview/student-home `?due=`): 3 due in the
 *     app at 390, on the web at 360 (Android) and at 1280; and a 3-digit
 *     count, 111 (the Arabic "many" form, the widest pill), at 360;
 *   - the review screen (preview/mistakes) at 390 (app), 360 (web), 1280:
 *     the questions (two in the page's language, two in the other), the
 *     result (the grading route answered in the page: question 1 right on
 *     option 0, question 2 wrong on 1 with 2 right, question 3, in the other
 *     language, left blank, question 4, in the other language, wrong on 1
 *     with 2 right), and the empty state (`?view=empty`).
 * The home screens' keys start with "home", so homeChecks() (check 3: the
 * two-up row, two cards of one structure) runs on them too.
 *
 * CHECK 36 (mistakesCheck, AFTER), on EVERY home screen (0 due included) and
 * on every review screen:
 *   home: the card present iff due >= 1, once; outside the two-up row, which
 *   keeps exactly two cards (the streak and New subject, linking to
 *   /dashboard/knowledge/new); the subjects header's New subject pill always
 *   there; the card links to /<locale>/dashboard/mistakes; its pill holds the
 *   count, on ONE line, 26 px tall; its title row one row (<= 27 px) at every
 *   width, 360 included; two paragraphs (the title row and the line).
 *   review: the root's state (taking, result, empty); four questions, each
 *   with lang and the matching dir, two of them in the other language; in the
 *   result the choice states of PR 4's quiz result (right, wrong, the blank
 *   one's sentence, the "Correct answer" line of each wrong one); the empty
 *   state with its link home; no data-kf-review.
 *   APP TEXT in a card (the result; #364 fix): every paragraph of a card but
 *   its question (the blank one's sentence, the "Correct answer" line) is the
 *   app's, not the question's: its lang is the page's, its computed direction
 *   the page's, its first line starts at the card's reading start (2 px), and
 *   no line of it starts, in the page's reading order, with a full stop or
 *   other closing mark. The answer quoted in "Correct answer" sits in a <bdi>
 *   of the card's lang and direction. Found by structure, not by a marker, so
 *   the same check reads 632138b's markup (where it fails: the sentence took
 *   the card's direction and drew its full stop first).
 * mistakesPlant() then forces, on every AFTER render where it applies (each
 * undone before the next): the pill made to wrap ("wrap", due homes), a card
 * planted on a home with nothing due ("planted", 0-due homes), a third card
 * added to the two-up row ("third", every home), and a rating reading on the
 * review root ("reading", every review screen); on every result: the blank
 * one's sentence given its card's lang and dir, 632138b's markup ("app-dir"),
 * a full stop put first on that sentence's line ("app-stop"), the sentence
 * aligned to the card's other side ("app-align"), and the quoted answer's
 * isolate unwrapped ("isolate"). Check 36 must flag every one, on every render
 * it ran on, or the run fails.
 */
import { A360 } from './android360.mjs';

export const MISTAKES_KINDS = ['wrap', 'planted', 'third', 'reading', 'app-dir', 'app-stop', 'app-align', 'isolate'];

// The preview fixture's ids (src/app/[locale]/preview/mistakes/fixture.ts).
const IDS = ['7d3f0c1a-2b4e-4c6d-8e9f-0a1b2c3d4e51', '7d3f0c1a-2b4e-4c6d-8e9f-0a1b2c3d4e52', '7d3f0c1a-2b4e-4c6d-8e9f-0a1b2c3d4e53', '7d3f0c1a-2b4e-4c6d-8e9f-0a1b2c3d4e54'];
const RESULTS = [
  { item_id: IDS[0], selected_index: 0, is_correct: true, correct_index: 0 },
  { item_id: IDS[1], selected_index: 1, is_correct: false, correct_index: 2 },
  { item_id: IDS[2], selected_index: null, is_correct: false },
  { item_id: IDS[3], selected_index: 1, is_correct: false, correct_index: 2 },
];

export function mistakesScreens(add, { APP, SAFARI, DESK, DESKTOP }) {
  const H = 'preview/student-home';
  const M = 'preview/mistakes';
  const home = (due) => ({ mistakes: { kind: 'home', due }, same: false });
  add('home-due-app', H, { platform: 'native', state: 'full', due: '3' }, APP, home(3));
  add('home-due-web-360', H, { platform: 'web', state: 'full', due: '3' }, SAFARI, { view: A360, ...home(3) });
  add('home-due-desk', H, { platform: 'web', state: 'full', due: '3' }, DESK, { view: DESKTOP, targets: false, ...home(3) });
  add('home-due-111-360', H, { platform: 'web', state: 'full', due: '111' }, SAFARI, { view: A360, ...home(111) });
  const rev = (view, act) => ({ mistakes: { kind: 'review', view, act }, same: false });
  for (const [view, q, act] of [['session', {}, null], ['result', {}, 'result'], ['empty', { view: 'empty' }, null]]) {
    const k = view === 'session' ? 'mistakes' : `mistakes-${view}`;
    add(`${k}-app`, M, { platform: 'native', ...q }, APP, rev(view, act));
    add(`${k}-web-360`, M, { platform: 'web', ...q }, SAFARI, { view: A360, ...rev(view, act) });
    add(`${k}-desk`, M, { platform: 'web', ...q }, DESK, { view: DESKTOP, targets: false, ...rev(view, act) });
  }
}

/** Every home screen gets check 36 (a home without `mistakes` has 0 due). */
export function mistakesExpect(job) {
  const m = job.s.mistakes;
  const isHome = job.s.key.startsWith('home');
  if (!m && !isHome) return null;
  const kind = m ? m.kind : 'home';
  return {
    kind,
    due: kind === 'home' ? Number(job.s.q.due || 0) : 0,
    view: m?.view ?? null,
    locale: job.locale,
    href: `/${job.locale}/dashboard/mistakes`,
    newSubject: `/${job.locale}/dashboard/knowledge/new`,
    home: `/${job.locale}/dashboard`,
  };
}

/** The grading route, answered in the page (the preview has no session). */
export function mistakesMock(job, r) {
  if (!job.s.mistakes || job.s.mistakes.kind !== 'review') return false;
  const u = new URL(r.url());
  if (u.pathname !== '/api/mistakes/submit') return false;
  r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ score: 1, total: 4, results: RESULTS }) });
  return true;
}

/** The result: through the real controls, as PR 4's quiz-result act. */
export async function mistakesAct(tab, job) {
  const act = job.s.mistakes.act;
  await tab.waitForFunction(() => document.querySelectorAll('[data-kf-mistakes="taking"] ol > li').length === 4, { timeout: 10000 });
  const pick = (qi, oi) => tab.evaluate((a, b) => document.querySelectorAll('[data-kf-mistakes] ol > li')[a].querySelectorAll('label')[b].click(), qi, oi);
  await pick(0, 0);
  await pick(1, 1);
  await pick(3, 1);
  await tab.evaluate(() => [...document.querySelectorAll('[data-kf-mistakes] button')].pop().click());
  await tab.waitForFunction(() => document.querySelector('[data-kf-mistakes="result"]'), { timeout: 10000 });
  return { act };
}

/** CHECK 36, in the page. Self-contained (passed to evaluate as source). */
export function mistakesCheck(expect) {
  const f = [];
  const m = {};
  const lineTops = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const tops = [];
    for (const x of range.getClientRects()) if (x.width > 0 && x.height > 0 && !tops.some((t) => Math.abs(t - x.top) < 4)) tops.push(x.top);
    return tops.length;
  };
  // APP TEXT in the result's cards (#364 fix). `appLines[i]` holds card i's
  // paragraphs after its question. Read against the PAGE's reading order.
  function appText(items, appLines) {
    const findings = [];
    const measured = [];
    const pageDir = expect.locale === 'ar' ? 'rtl' : 'ltr';
    const htmlDir = getComputedStyle(document.documentElement).direction;
    if (htmlDir !== pageDir) findings.push(`check 36: the page reads ${htmlDir}, want ${pageDir}`);
    // A full stop, or another mark that closes a phrase, never starts a line.
    const CLOSING = /[.:,;!?،؛؟۔]/;
    items.forEach((li, qi) => {
      const cardLang = li.getAttribute('lang');
      const cardDir = getComputedStyle(li).direction;
      for (const p of appLines[qi] || []) {
        const lang = (p.closest('[lang]') || document.documentElement).getAttribute('lang');
        const dir = getComputedStyle(p).direction;
        const name = `question ${qi + 1}'s app line (a ${cardLang} card) "${(p.textContent || '').trim().slice(0, 40)}"`;
        const rec = { q: qi + 1, card: `${cardLang}/${cardDir}`, lang, dir };
        if (lang !== expect.locale) findings.push(`check 36: ${name} has lang ${lang}, want the page's ${expect.locale}`);
        if (dir !== pageDir) findings.push(`check 36: ${name} reads ${dir}, want the page's ${pageDir}`);
        // Its characters, by line (a line = the same vertical middle).
        const lines = [];
        const tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        for (let n = tw.nextNode(); n; n = tw.nextNode()) {
          for (let i = 0; i < n.data.length; i++) {
            const ch = n.data[i];
            if (/\s/.test(ch) || (ch >= '\uDC00' && ch <= '\uDFFF')) continue;
            const r = document.createRange();
            r.setStart(n, i);
            r.setEnd(n, Math.min(n.data.length, i + (ch >= '\uD800' && ch <= '\uDBFF' ? 2 : 1)));
            const rc = [...r.getClientRects()].find((x) => x.width > 0 && x.height > 0);
            if (!rc) continue;
            const c = { ch, left: rc.left, right: rc.right, mid: (rc.top + rc.bottom) / 2 };
            const l = lines.find((x) => c.mid >= x.top && c.mid <= x.bottom);
            if (l) l.c.push(c);
            else lines.push({ top: rc.top, bottom: rc.bottom, c: [c] });
          }
        }
        lines.sort((a, b) => a.top - b.top);
        // Each line's first character in the PAGE's reading order.
        rec.starts = lines.map((l) => [...l.c].sort((a, b) => (pageDir === 'rtl' ? b.right - a.right : a.left - b.left))[0].ch);
        const bad = rec.starts.filter((s) => CLOSING.test(s));
        if (bad.length) findings.push(`check 36: a line of ${name} starts with "${bad[0]}" in the page's reading order`);
        // The first line starts at the paragraph's reading start (the page's).
        if (lines.length) {
          const box = p.getBoundingClientRect();
          const cs = getComputedStyle(p);
          const edge = pageDir === 'rtl' ? box.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth) : box.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
          const text = pageDir === 'rtl' ? Math.max(...lines[0].c.map((c) => c.right)) : Math.min(...lines[0].c.map((c) => c.left));
          rec.startOffset = Math.round(Math.abs(text - edge) * 10) / 10;
          if (rec.startOffset > 2) findings.push(`check 36: ${name} starts ${rec.startOffset} px from the page's reading start`);
        }
        // A wrong card's line quotes the right answer: in its own isolate, of
        // the card's language and direction.
        if (li.querySelector('[data-kf-choice="wrong"]')) {
          const right = li.querySelector('[data-kf-choice="right"] [data-kf-generated]');
          const want = right ? (right.textContent || '').trim() : null;
          const iso = [...p.querySelectorAll('bdi')].find((b) => (b.textContent || '').trim() === want);
          rec.isolate = iso ? `${iso.getAttribute('lang')}/${getComputedStyle(iso).direction}` : null;
          if (!want || !(p.textContent || '').includes(want)) findings.push(`check 36: ${name} does not quote the right answer`);
          else if (!iso || iso.getAttribute('lang') !== cardLang || getComputedStyle(iso).direction !== cardDir) findings.push(`check 36: in ${name} the quoted answer is ${rec.isolate ? `an isolate of ${rec.isolate}` : 'no isolate'}, want a <bdi> of ${cardLang}/${cardDir}`);
        }
        measured.push(rec);
      }
    });
    return { findings, measured };
  }
  if (expect.kind === 'home') {
    const cards = [...document.querySelectorAll('[data-kf-mistakes-card]')];
    m.cards = cards.length;
    if (expect.due >= 1 && cards.length !== 1) f.push(`check 36: ${cards.length} "Today's review" card(s) with ${expect.due} due, want 1`);
    if (expect.due < 1 && cards.length) f.push(`check 36: a "Today's review" card on a home with nothing due`);
    const twoup = [...document.querySelectorAll('[data-kf-twoup]')];
    m.twoup = twoup.length;
    if (twoup.length !== 2) f.push(`check 36: the two-up row has ${twoup.length} cards, want 2 (the streak and New subject)`);
    if (twoup.some((c) => c.matches('[data-kf-mistakes-card]') || c.querySelector('[data-kf-mistakes-card]'))) f.push('check 36: the card sits in the two-up row');
    if (!twoup.some((c) => c.tagName === 'A' && c.getAttribute('href') === expect.newSubject)) f.push('check 36: New subject is not in the two-up row');
    const pill = [...document.querySelectorAll(`a[href="${expect.newSubject}"]`)].filter((a) => !a.closest('[data-kf-twoup]'));
    m.headerPill = pill.length;
    if (pill.length < 1) f.push('check 36: no New subject pill in the subjects header');
    const c = cards[0];
    if (c && expect.due >= 1) {
      m.href = c.getAttribute('href');
      if (m.href !== expect.href) f.push(`check 36: the card links to ${m.href}, want ${expect.href}`);
      const p = c.querySelector('[data-kf-mistakes-pill]');
      const t = c.querySelector('[data-kf-mistakes-title]');
      if (!p || !t) f.push('check 36: no pill or no title row in the card');
      else {
        m.pillText = (p.textContent || '').trim();
        m.pillLines = lineTops(p);
        m.pillHeight = Math.round(p.getBoundingClientRect().height * 10) / 10;
        m.titleHeight = Math.round(t.getBoundingClientRect().height * 10) / 10;
        if (!m.pillText.includes(String(expect.due))) f.push(`check 36: the pill reads "${m.pillText}", not the count ${expect.due}`);
        if (m.pillLines !== 1) f.push(`check 36: the pill takes ${m.pillLines} lines`);
        if (Math.abs(m.pillHeight - 26) > 1) f.push(`check 36: the pill is ${m.pillHeight} px tall, want 26`);
        if (m.titleHeight > 27) f.push(`check 36: the title row is ${m.titleHeight} px tall (the title and its pill wrapped)`);
      }
      m.paragraphs = c.querySelectorAll('p').length;
      if (m.paragraphs !== 2) f.push(`check 36: the card has ${m.paragraphs} paragraphs, want 2`);
    }
  } else {
    const root = document.querySelector('[data-kf-mistakes]');
    m.state = root ? root.getAttribute('data-kf-mistakes') : null;
    const want = expect.view === 'session' ? 'taking' : expect.view;
    if (m.state !== want) f.push(`check 36: the review root reads ${JSON.stringify(m.state)}, want ${JSON.stringify(want)}`);
    if (document.querySelector('[data-kf-review]')) f.push('check 36: a data-kf-review (the rating trigger) on the review screen');
    const h1 = document.querySelector('[data-kf-mistakes] h1');
    if (!h1 || !(h1.textContent || '').trim()) f.push('check 36: no title on the review screen');
    if (expect.view === 'empty') {
      if (!document.querySelector('[data-kf-mistakes-empty]')) f.push('check 36: no empty state');
      if (!document.querySelector(`[data-kf-mistakes-empty] a[href="${expect.home}"]`)) f.push('check 36: the empty state has no link home');
    } else if (root) {
      const items = [...root.querySelectorAll('ol > li')];
      m.questions = items.length;
      m.langs = items.map((li) => `${li.getAttribute('lang')}/${li.getAttribute('dir')}`);
      if (items.length !== 4) f.push(`check 36: ${items.length} questions, want 4`);
      for (const li of items) {
        const l = li.getAttribute('lang');
        if (!['ar', 'en'].includes(l) || li.getAttribute('dir') !== (l === 'ar' ? 'rtl' : 'ltr')) f.push(`check 36: a question with lang ${l} and dir ${li.getAttribute('dir')}`);
      }
      if (items.filter((li) => li.getAttribute('lang') !== expect.locale).length !== 2) f.push(`check 36: want exactly two questions in the other language (${m.langs.join(', ')})`);
      if (!items.every((li) => li.querySelector('[data-kf-mistakes-file] [data-filename]'))) f.push('check 36: a question without its material name');
      if (expect.view === 'result') {
        const states = items.map((li) => [...li.querySelectorAll('[data-kf-choice]')].map((x) => x.getAttribute('data-kf-choice')));
        m.choices = states;
        const wantStates = [['right', 'idle', 'idle', 'idle'], ['idle', 'wrong', 'right', 'idle'], ['idle', 'idle', 'idle', 'idle'], ['idle', 'wrong', 'right', 'idle']];
        if (JSON.stringify(states) !== JSON.stringify(wantStates)) f.push(`check 36: result states ${JSON.stringify(states)}, want ${JSON.stringify(wantStates)}`);
        // Each card's paragraphs: the question, then the app's own lines. The
        // blank one has its sentence, each wrong one its "Correct answer" line.
        const appLines = items.map((li) => [...li.querySelectorAll(':scope > p')].slice(1));
        m.appLines = appLines.map((x) => x.length);
        if (JSON.stringify(m.appLines) !== JSON.stringify([0, 1, 1, 1])) f.push(`check 36: app lines per card ${JSON.stringify(m.appLines)}, want [0,1,1,1] (the blank one's sentence, each wrong one's correct answer)`);
        const app = appText(items, appLines);
        m.appText = app.measured;
        f.push(...app.findings);
        if (!root.querySelector('[data-kf-quiz-score]')) f.push('check 36: no score on the result');
        if (!root.querySelector(`a[href="${expect.home}"]`)) f.push('check 36: the result has no way home');
      } else if (root.querySelectorAll('[data-kf-choice="right"], [data-kf-choice="wrong"]').length) {
        f.push('check 36: a right or wrong mark before grading');
      }
    }
  }
  return { finding: f.length ? f.join('; ') : null, measured: m };
}

/** Check 36's forced cases, after the shot, on AFTER. Self-contained; needs window.mistakesCheck. */
export function mistakesPlant(expect) {
  const out = [];
  const run = (kind, apply, undo) => {
    apply();
    try { out.push({ kind, caught: !!window.mistakesCheck(expect).finding }); } finally { undo(); }
  };
  if (expect.kind === 'home') {
    const pill = document.querySelector('[data-kf-mistakes-pill]');
    if (expect.due >= 1 && pill) {
      const s = pill.getAttribute('style');
      run('wrap', () => { pill.style.whiteSpace = 'normal'; pill.style.width = '1px'; }, () => { if (s === null) pill.removeAttribute('style'); else pill.setAttribute('style', s); });
    }
    const first = document.querySelector('[data-kf-twoup]');
    const row = first && first.parentElement;
    if (expect.due < 1 && row) {
      const fake = first.cloneNode(true);
      fake.removeAttribute('data-kf-twoup');
      fake.setAttribute('data-kf-mistakes-card', '');
      run('planted', () => row.parentElement.insertBefore(fake, row), () => fake.remove());
    }
    if (row) {
      const third = first.cloneNode(true);
      run('third', () => row.appendChild(third), () => third.remove());
    }
  } else {
    const root = document.querySelector('[data-kf-mistakes]');
    if (root) run('reading', () => root.setAttribute('data-kf-review', 'storage'), () => root.removeAttribute('data-kf-review'));
    // The app text's cases (#364 fix), on every result: question 3 is the
    // blank one in the other language, question 4 the wrong one.
    const items = root && expect.view === 'result' ? [...root.querySelectorAll('ol > li')] : [];
    const blank = items[2] && items[2].querySelectorAll(':scope > p')[1];
    if (blank) {
      const li = items[2];
      const keep = ['lang', 'dir', 'style'].map((a) => [a, blank.getAttribute(a)]);
      const restore = () => { for (const [a, v] of keep) { if (v === null) blank.removeAttribute(a); else blank.setAttribute(a, v); } };
      // 632138b's markup: the sentence inherits its card's lang and dir.
      run('app-dir', () => { blank.removeAttribute('lang'); blank.removeAttribute('dir'); blank.setAttribute('lang', li.getAttribute('lang')); blank.setAttribute('dir', li.getAttribute('dir')); }, restore);
      const stop = document.createTextNode('. ');
      run('app-stop', () => blank.insertBefore(stop, blank.firstChild), () => stop.remove());
      run('app-align', () => { blank.style.textAlign = 'end'; }, restore);
    }
    const iso = items[3] && items[3].querySelectorAll(':scope > p')[1]?.querySelector('bdi');
    if (iso) {
      const flat = document.createTextNode(iso.textContent || '');
      run('isolate', () => iso.replaceWith(flat), () => flat.replaceWith(iso));
    }
  }
  return out;
}
