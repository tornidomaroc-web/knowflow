/**
 * BIG ITEM 10, FIRST FOLLOW-UP (the owner's iPhone, 2026-12-09): in Ask only
 * about eight lines of an answer showed, with a wide empty margin beside the
 * answer card. On a phone (below md) the answer card now takes the
 * conversation's full width, the conversation keeps an 8 px side inset, the
 * subject line inside the card folds away once there is an answer (the gold
 * subject chip above still names it), and the composer's bottom padding is
 * 12 px, not 24. From md up nothing changes.
 *
 * Screens (ar and en, light and dark; render.mjs makes the four jobs), the
 * long conversation (`?open=c2`, ./long.json) at the reading position (the
 * long answer's first line at the top of the conversation) and the empty
 * Ask:
 *   askw-long-360   the web at 360 x 800 (Android Chrome)
 *   askw-long-390   shell 2 at 390 x 844
 *   askw-long-393   shell 1 (build 8) at 393 x 852, the owner's iPhone size
 *   askw-long-430   shell 2 at 430 x 932
 *   askw-long-1280  the web at 1280 x 800 (must not change)
 *   askw-empty-360  the web at 360 x 800, the empty conversation
 * Every one is new (same: false); BEFORE is main's picture of the same page.
 *
 * CHECK 41 (askWidthMeasure, both sides, at the screen's own size, before the
 * shot): every element above and below the conversation with its px, the
 * conversation's height, the answer and question cards' widths and side
 * gaps, and the answer lines that show without scrolling. On AFTER, below
 * 768 px, the answer card is at least SHARE of the conversation's width.
 * askWidthPlant() forces the card back to 85% (main's phone rule) after the
 * shot; the check must flag it, or the run fails.
 */
export const SHARE = 0.9;

export function askWidthScreens(add, { APP, SAFARI, DESK, DESKTOP, PHONE, ANDROID, A360 }) {
  const APP2 = APP.replace(/KnowFlowApp\/1$/, 'KnowFlowApp/2');
  const long = { view: 'app', open: 'c2' };
  const o = (mode, more) => ({ askw: mode, pr4: 'ask', same: false, ...more });
  add('askw-long-360', 'preview/ask', { platform: 'web', ...long }, ANDROID, o('long', { view: A360 }));
  add('askw-long-390', 'preview/ask', { platform: 'native', ...long }, APP2, o('long', { native: true }));
  add('askw-long-393', 'preview/ask', { platform: 'native', ...long }, APP, o('long', { view: { ...PHONE, width: 393, height: 852 } }));
  add('askw-long-430', 'preview/ask', { platform: 'native', ...long }, APP2, o('long', { native: true, view: { ...PHONE, width: 430, height: 932 } }));
  add('askw-long-1280', 'preview/ask', { platform: 'web', ...long }, DESK, o('long', { view: DESKTOP, targets: false }));
  add('askw-empty-360', 'preview/ask', { platform: 'web', view: 'app' }, ANDROID, o('empty', { view: A360 }));
}

/**
 * CHECK 41. Self-contained: serialised into the page. `mode` 'long' first
 * scrolls the conversation to the reading position (the longest answer's
 * first line at the top of the conversation) and leaves it there for the
 * shot; 'empty' measures the chrome only; 'share' measures without scrolling
 * (the forced case).
 */
export function askWidthMeasure(mode, share) {
  const W = window.innerWidth, H = window.innerHeight;
  const R = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const thread = document.querySelector('[data-kf-thread]');
  if (!thread) return { mode, measured: { viewport: `${W} x ${H}` }, finding: 'check 41: no conversation ([data-kf-thread]) on the page' };
  const text = (el) => (el.innerText || el.textContent || '').length;
  const answers = [...thread.querySelectorAll('[data-kf-bubble="answer"]')];
  const questions = [...thread.querySelectorAll('[data-kf-bubble="question"]')];
  const answer = answers.sort((a, b) => text(b) - text(a))[0] || null;
  if (mode === 'long' && answer) {
    const pt = parseFloat(getComputedStyle(thread).paddingTop) || 0;
    thread.scrollTop += answer.getBoundingClientRect().top - (thread.getBoundingClientRect().top + pt);
  }
  const card = document.querySelector('[data-kf-ask-card]');
  const topbar = document.querySelector('.kf-topbar');
  const title = document.querySelector('main h1');
  const chips = document.querySelector('[data-kf-chips]');
  const bar = chips ? chips.parentElement : null;
  const subject = thread.previousElementSibling;
  const composer = document.querySelector('[data-kf-composer]');
  const field = composer ? composer.querySelector('.kf-composer') : null;
  const textarea = composer ? composer.querySelector('textarea') : null;
  const send = field ? field.querySelector(":scope > button:last-of-type") : null;
  const tab = document.querySelector('nav.kf-tabbar');
  const tabSeen = tab && getComputedStyle(tab).display !== 'none' ? tab : null;
  const cs = getComputedStyle(thread);
  const tr = thread.getBoundingClientRect();
  const visTop = Math.max(tr.top, topbar && getComputedStyle(topbar).display !== 'none' ? topbar.getBoundingClientRect().bottom : 0, 0);
  const visBottom = Math.min(tr.bottom, tabSeen ? tabSeen.getBoundingClientRect().top : H, H);
  // The answer's line boxes: every word's rect, grouped by its middle.
  const lines = [];
  if (answer) {
    const tw = document.createTreeWalker(answer, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const re = /\S+/g;
      for (let m = re.exec(n.data); m; m = re.exec(n.data)) {
        const r = document.createRange();
        r.setStart(n, m.index);
        r.setEnd(n, m.index + m[0].length);
        for (const rc of r.getClientRects()) {
          if (!(rc.width > 0)) continue;
          const mid = (rc.top + rc.bottom) / 2;
          const l = lines.find((x) => mid >= x.top && mid <= x.bottom);
          if (l) { l.top = Math.min(l.top, rc.top); l.bottom = Math.max(l.bottom, rc.bottom); } else lines.push({ top: rc.top, bottom: rc.bottom });
        }
      }
    }
  }
  const visible = lines.filter((l) => l.top >= visTop - 0.5 && l.bottom <= visBottom + 0.5).length;
  const gaps = (el) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { w: Math.round(b.width), left: Math.round(b.left - tr.left), right: Math.round(tr.right - b.right), share: Math.round((b.width / tr.width) * 1000) / 1000 };
  };
  const a = gaps(answer);
  const measured = {
    viewport: `${W} x ${H}`,
    above: {
      topbar: topbar && getComputedStyle(topbar).display !== 'none' ? R(topbar) : null,
      title: R(title),
      card: R(card),
      subjectBar: R(bar),
      subjectLine: subject && getComputedStyle(subject).display !== 'none' ? R(subject) : { h: 0, hidden: true },
      total: Math.round(tr.top),
    },
    thread: { ...R(thread), clientHeight: thread.clientHeight, padding: `${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`, visible: Math.round(visBottom - visTop) },
    below: {
      composer: R(composer),
      voiceRow: composer && composer.firstElementChild ? R(composer.firstElementChild) : null,
      field: R(field),
      textarea: textarea ? { ...R(textarea), fontSize: getComputedStyle(textarea).fontSize } : null,
      send: R(send),
      cardBottom: card ? Math.round(card.getBoundingClientRect().bottom) : null,
      tabBar: R(tabSeen),
      total: Math.round(H - tr.bottom),
    },
    answer: a,
    question: gaps(questions[0] || null),
    answerLines: { total: lines.length, visible, lineHeight: answer ? getComputedStyle(answer).lineHeight : null },
  };
  const phone = W < 768;
  const bad = [];
  if (mode !== 'empty' && phone && share && (!a || a.share < share)) bad.push(`the answer card is ${a ? `${a.w} px, ${(a.share * 100).toFixed(1)}%` : 'missing'} of the ${Math.round(tr.width)} px conversation at ${W} px, want at least ${share * 100}%`);
  return { mode, measured, finding: bad.length ? `check 41: ${bad.join('; ')}` : null };
}

/** Check 41's forced case, after the shot: the answer card back to 85% (main's phone rule). */
export function askWidthPlant(share) {
  const tag = document.createElement('style');
  tag.textContent = '[data-kf-bubble-row="answer"], [data-kf-bubble="answer"] { width: auto !important; max-width: 85% !important; }';
  document.head.appendChild(tag);
  let forced;
  try { forced = window.askWidthMeasure('share', share); } finally { tag.remove(); }
  return { caught: !!forced.finding, share: forced.measured.answer ? forced.measured.answer.share : null, finding: forced.finding ? null : `check 41 is blind: the answer card forced back to 85% was not flagged (${JSON.stringify(forced.measured.answer)})` };
}

/** One line per side for the log. */
export function askWidthLine(m) {
  const x = m.measured;
  const ab = x.above, be = x.below;
  return [
    `viewport ${x.viewport}; above ${ab.total} px (${ab.topbar ? `top bar ${ab.topbar.h}, ` : ''}${ab.title ? `title ${ab.title.h} at ${ab.title.top}, ` : ''}card top ${ab.card?.top}, subject bar ${ab.subjectBar?.h}, subject line ${ab.subjectLine?.h})`,
    `conversation ${x.thread.h} px tall, ${x.thread.w} px wide, padding ${x.thread.padding}, ${x.thread.visible} px visible`,
    `below ${be.total} px (composer ${be.composer?.h}, voice row ${be.voiceRow?.h}, field ${be.field?.h}, text ${be.textarea?.fontSize}, send ${be.send?.w} x ${be.send?.h}, card bottom ${be.cardBottom}${be.tabBar ? `, tab bar ${be.tabBar.h} at ${be.tabBar.top}` : ''})`,
    x.answer ? `answer ${x.answer.w} px (${(x.answer.share * 100).toFixed(1)}%), gaps ${x.answer.left} | ${x.answer.right}` : 'no answer',
    x.question ? `question ${x.question.w} px (${(x.question.share * 100).toFixed(1)}%), gaps ${x.question.left} | ${x.question.right}` : 'no question',
    `answer lines visible ${x.answerLines.visible} of ${x.answerLines.total} (line ${x.answerLines.lineHeight})`,
  ].join('; ');
}
