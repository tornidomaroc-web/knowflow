/**
 * G3 PR 2, TODAY'S REVIEW OF PAST MISTAKES, in design-c.
 *
 * WHAT IS DRAWN, ar and en, light and dark (none held to main: main has no
 * card and no review screen; every screen that existed stays held, check 22):
 *   - the home with mistakes due (preview/student-home `?due=`): 3 due in the
 *     app at 390, on the web at 360 (Android) and at 1280; and a 3-digit
 *     count, 111 (the Arabic "many" form, the widest pill), at 360;
 *   - the review screen (preview/mistakes) at 390 (app), 360 (web), 1280:
 *     the questions (two in the page's language, one in the other), the
 *     result (the grading route answered in the page: question 1 right on
 *     option 0, question 2 wrong on 1 with 2 right, question 3 left blank),
 *     and the empty state (`?view=empty`).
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
 *   review: the root's state (taking, result, empty); three questions, each
 *   with lang and the matching dir, one of them in the other language; in the
 *   result the choice states of PR 4's quiz result (right, wrong, the blank
 *   one's sentence); the empty state with its link home; no data-kf-review.
 * mistakesPlant() then forces, on every AFTER render where it applies (each
 * undone before the next): the pill made to wrap ("wrap", due homes), a card
 * planted on a home with nothing due ("planted", 0-due homes), a third card
 * added to the two-up row ("third", every home), and a rating reading on the
 * review root ("reading", every review screen). Check 36 must flag every one,
 * on every render it ran on, or the run fails.
 */
import { A360 } from './android360.mjs';

export const MISTAKES_KINDS = ['wrap', 'planted', 'third', 'reading'];

// The preview fixture's ids (src/app/[locale]/preview/mistakes/fixture.ts).
const IDS = ['7d3f0c1a-2b4e-4c6d-8e9f-0a1b2c3d4e51', '7d3f0c1a-2b4e-4c6d-8e9f-0a1b2c3d4e52', '7d3f0c1a-2b4e-4c6d-8e9f-0a1b2c3d4e53'];
const RESULTS = [
  { item_id: IDS[0], selected_index: 0, is_correct: true, correct_index: 0 },
  { item_id: IDS[1], selected_index: 1, is_correct: false, correct_index: 2 },
  { item_id: IDS[2], selected_index: null, is_correct: false },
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
  r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ score: 1, total: 3, results: RESULTS }) });
  return true;
}

/** The result: through the real controls, as PR 4's quiz-result act. */
export async function mistakesAct(tab, job) {
  const act = job.s.mistakes.act;
  await tab.waitForFunction(() => document.querySelectorAll('[data-kf-mistakes="taking"] ol > li').length === 3, { timeout: 10000 });
  const pick = (qi, oi) => tab.evaluate((a, b) => document.querySelectorAll('[data-kf-mistakes] ol > li')[a].querySelectorAll('label')[b].click(), qi, oi);
  await pick(0, 0);
  await pick(1, 1);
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
      if (items.length !== 3) f.push(`check 36: ${items.length} questions, want 3`);
      for (const li of items) {
        const l = li.getAttribute('lang');
        if (!['ar', 'en'].includes(l) || li.getAttribute('dir') !== (l === 'ar' ? 'rtl' : 'ltr')) f.push(`check 36: a question with lang ${l} and dir ${li.getAttribute('dir')}`);
      }
      if (items.filter((li) => li.getAttribute('lang') !== expect.locale).length !== 1) f.push(`check 36: want exactly one question in the other language (${m.langs.join(', ')})`);
      if (!items.every((li) => li.querySelector('[data-kf-mistakes-file] [data-filename]'))) f.push('check 36: a question without its material name');
      if (expect.view === 'result') {
        const states = items.map((li) => [...li.querySelectorAll('[data-kf-choice]')].map((x) => x.getAttribute('data-kf-choice')));
        m.choices = states;
        const wantStates = [['right', 'idle', 'idle', 'idle'], ['idle', 'wrong', 'right', 'idle'], ['idle', 'idle', 'idle', 'idle']];
        if (JSON.stringify(states) !== JSON.stringify(wantStates)) f.push(`check 36: result states ${JSON.stringify(states)}, want ${JSON.stringify(wantStates)}`);
        if (!items[2] || items[2].querySelectorAll(':scope > p').length < 2) f.push('check 36: the blank question lost its sentence');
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
  }
  return out;
}
