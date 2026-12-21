/**
 * D3 ITEMS 1 AND 2 (the way to Pro) in design-c: CHECKS 49 AND 50.
 *
 * CHECK 49, THE HOME'S PRO ROW MOVES NOTHING (D3 item 1). Before this change
 * HomeProOffer (src/components/iap/ProOffer.tsx) was drawn after mount, once
 * `useStore()` had found the KnowFlowStore plugin, so on the iOS app (shell 2,
 * the plugin answering) the free student's home drew its cards, then the row
 * arrived inside the allowance card and pushed every card under it down by
 * the row's own height. Now the row is in the server markup and globals.css
 * shows it only under html[data-kf-store], which the head's boot script sets
 * before first paint exactly when `storeBridge()` will answer
 * (src/lib/iap/bridge.ts, STORE_BOOT_SCRIPT).
 *
 * Its screens (iap.mjs, keys `home-entry-live-*`, released from check 22 by
 * PRO_ENTRY_KEYS): preview/student-home with `?iap=live`, which mounts the
 * in-app Pro context as the dashboard layout does (NOT as if the plugin
 * answered), at shell 2:
 *   - with the KnowFlowStore stub (`store: { stub: true }`, terms.mjs's
 *     termsStubSrc, injected before the page loads): the full home at 390 and
 *     360 and the first-day home at 390; the row must be there, drawn, from
 *     the first frame;
 *   - without it (the Android shell, or iOS without the plugin): the row must
 *     never be drawn, in any frame.
 * Main ignores `?iap=live` and draws the preview row in its server markup, so
 * BEFORE is recorded and reported, never judged.
 *
 * THE RECORDER (shiftRecorderSrc, before the page loads): from the first
 * animation frame in which the document is parsed and [data-kf-home] exists,
 * every frame until it is stopped, the offsetTop of each direct child of
 * [data-kf-home] (offsetTop, not getBoundingClientRect: the cards' `.rise`
 * entrance is a transform, which moves nothing in the layout), the
 * allowance card's offsetHeight and the row's offsetHeight. A frame-to-frame
 * change over 0.5 px is a move. A pair of frames across which a web font
 * finished loading (document.fonts) is not judged, and counted: a font swap
 * reflows text, it is not the row. A PerformanceObserver sums the page's
 * layout-shift entries as corroboration (recorded, not required). It is
 * stopped right after the load settles (networkidle0), before design-c pins
 * its static fonts, which reflow every card.
 *
 * Judged on AFTER (shiftJudge): at least two frames; no move; with the plugin
 * the row drawn (offsetHeight > 0) in every frame from the first and
 * html[data-kf-store] set; without it the row 0 px tall in every frame and no
 * html[data-kf-store]. The row's height (and its top margin) is reported on
 * both sides: what the old code pushed the cards by.
 *
 * Forced (shiftPlant, AFTER, after the shot): the recorder restarted on the
 * settled page; two frames later a block 103 px tall is appended to the end
 * of the allowance card (the push the old code made); it must be flagged as
 * a move on every AFTER render (render.mjs, shiftForced).
 *
 * CHECK 50, THE SAMPLE FILE'S SUBJECT REFUSAL SHOWS THE PRO OFFER (D3 item 2).
 * When adding the sample file is refused at the subject limit,
 * SampleFileButton draws the refusal (data-kf-sample-notice="limit") and, as
 * its next sibling, the same <ProLimitOffer kind="subjects"> the new-subject
 * form shows under the same limit (#395): at shell 2, free, with the plugin
 * (in a preview, as if it answered); nowhere else. Its screens (iap.mjs, keys
 * `home-entry-sample-limit-*`, `?sample=limit`): shell 2 free at 390 and 360
 * (the offer), shell 1, the web and a Pro account at shell 2 (no offer).
 * Check 24's limit branch (iap.mjs) judges the offer itself (one of that
 * kind and none other, Pro's 50, one link to the paywall, 44 pt). Check 50
 * (offerCheck, AFTER: main has no such state) adds: exactly one limit notice,
 * inside [data-kf-sample]; where the offer is due, it is the notice's next
 * element sibling, inside [data-kf-sample], drawn, under the notice;
 * elsewhere no [data-kf-limit-offer] on the page.
 * Forced (offerPlant, AFTER, after the shot): the offer taken out where it is
 * due ('removed'); an offer node planted after the notice where none may be
 * ('planted'). Each must be flagged on every AFTER render it ran on.
 */

/** The forced push: about the row's own height at 390 (the old code pushed the cards by that; check 49 reports the real figure). */
export const PLANT_PX = 103;
/** Check 50's forced kinds. */
export const OFFER50_KINDS = ['removed', 'planted'];

/**
 * The recorder, as page source for evaluateOnNewDocument. window.__kfShift49:
 * start() (resets, then samples every frame), stop(), summary() (JSON).
 */
export function shiftRecorderSrc() {
  return `(function(){
var STEP = 0.5;
var R = window.__kfShift49 = { on: false };
var cls = 0, clsN = 0, clsError = null;
try {
  new PerformanceObserver(function (list) {
    list.getEntries().forEach(function (e) { if (!e.hadRecentInput) { cls += e.value; clsN++; } });
  }).observe({ type: 'layout-shift', buffered: true });
} catch (e) { clsError = String(e); }
var fontSig = function () {
  try { var n = 0; document.fonts.forEach(function (f) { if (f.status === 'loaded') n++; }); return document.fonts.status + ':' + n; } catch (e) { return 'unknown'; }
};
var read = function () {
  var home = document.querySelector('[data-kf-home]');
  if (!home) return null;
  var meter = document.querySelector('[data-kf-meter]');
  var card = meter ? meter.closest('section') : null;
  // Frames painted while the document is still being parsed ARE judged (React can
  // hydrate before DOMContentLoaded with a streamed page, so the old row could
  // arrive in them), from the first frame in which the allowance card is wholly
  // parsed: the parser has moved past it (it has a next sibling) or is done.
  if (document.readyState === 'loading' && !(card && card.nextElementSibling)) return null;
  var kids = [];
  for (var i = 0; i < home.children.length; i++) kids.push([home.children[i], home.children[i].offsetTop]);
  var row = document.querySelector('[data-kf-home-pro]');
  return { kids: kids, card: card ? card.offsetHeight : null, row: row ? row.offsetHeight : 0, store: document.documentElement.hasAttribute('data-kf-store'), font: fontSig() };
};
var s;
var reset = function () {
  s = { samples: 0, judged: 0, fontSkipped: 0, maxStep: 0, moves: [], first: null, rowMin: null, rowMax: 0, last: null, cls0: cls };
};
var tick = function () {
  if (!R.on) return;
  var now = read();
  if (now) {
    s.samples++;
    if (!s.first) s.first = { kids: now.kids.length, card: now.card, row: now.row, store: now.store, font: now.font, at: Math.round(performance.now()) };
    s.rowMin = s.rowMin === null ? now.row : Math.min(s.rowMin, now.row);
    s.rowMax = Math.max(s.rowMax, now.row);
    var prev = s.last;
    if (prev) {
      if (prev.font !== now.font) s.fontSkipped++;
      else {
        s.judged++;
        var was = new Map(prev.kids);
        var note = function (what, d) {
          if (Math.abs(d) > s.maxStep) s.maxStep = Math.abs(d);
          if (Math.abs(d) > STEP && s.moves.length < 6) s.moves.push({ what: what, by: Math.round(d * 10) / 10, frame: s.samples, at: Math.round(performance.now()), parsing: document.readyState === 'loading' });
        };
        var tag = function (el) {
          var a = [].slice.call(el.attributes).map(function (x) { return x.name; }).filter(function (n) { return n.indexOf('data-kf') === 0; });
          return '<' + el.tagName.toLowerCase() + (a.length ? ' ' + a.join(' ') : el.className ? ' .' + String(el.className).split(' ').slice(0, 3).join('.') : '') + '>';
        };
        now.kids.forEach(function (k, i) { if (was.has(k[0])) note('child ' + (i + 1) + ' ' + tag(k[0]), k[1] - was.get(k[0])); });
        if (prev.card !== null && now.card !== null) note('the allowance card height', now.card - prev.card);
        note('the way to Pro height', now.row - prev.row);
      }
    }
    s.last = now;
  }
  requestAnimationFrame(tick);
};
R.start = function () { reset(); R.on = true; requestAnimationFrame(tick); };
R.stop = function () { R.on = false; };
R.summary = function () {
  return { samples: s.samples, judged: s.judged, fontSkipped: s.fontSkipped, maxStep: Math.round(s.maxStep * 10) / 10, moves: s.moves, first: s.first,
    rowMin: s.rowMin, rowMax: s.rowMax, cls: Math.round((cls - s.cls0) * 10000) / 10000, clsEntries: clsN, clsError: clsError };
};
R.start();
})();`;
}

/** Stops the recorder after two more frames and returns its summary. Self-contained. */
export async function shiftStop() {
  const R = window.__kfShift49;
  if (!R) return null;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  R.stop();
  return R.summary();
}

/** The row as drawn now, at the screen's own size with the static fonts. Self-contained. */
export function shiftRowRead() {
  const row = document.querySelector('[data-kf-home-pro]');
  if (!row) return { present: false, height: 0 };
  const cs = getComputedStyle(row);
  return { present: true, display: cs.display, height: row.offsetHeight, marginTop: parseFloat(cs.marginTop) || 0, push: row.offsetHeight + (parseFloat(cs.marginTop) || 0), store: document.documentElement.hasAttribute('data-kf-store') };
}

/**
 * CHECK 49's verdict over a recorder summary. `want.home` is 1 (the plugin
 * answers: the row drawn from the first frame) or 0 (never drawn).
 * `moved` alone is what the forced case must trip.
 */
export function shiftJudge(rec, want) {
  const f = [];
  if (!rec) return { finding: 'check 49: no recorder on the page', moved: false };
  if (rec.samples < 2) f.push(`check 49: the recorder took ${rec.samples} frame(s) of the home, want at least 2`);
  if (!rec.judged) f.push(`check 49: no pair of frames judged (${rec.fontSkipped} skipped across a font load)`);
  const moved = rec.maxStep > 0.5;
  // The forced push is caught only when a move about its own size was seen (not any noise).
  const pushed = (rec.moves || []).some((m) => Math.abs(m.by) >= PLANT_PX - 1);
  if (moved) f.push(`check 49: the home moved after its first frame, up to ${rec.maxStep} px in one frame: ${rec.moves.map((m) => `${m.what} by ${m.by} px at frame ${m.frame}`).join('; ')}`);
  if (want.home === 1) {
    if (!rec.first || !(rec.first.row > 0)) f.push(`check 49: the way to Pro was not drawn in the home's first frame (${rec.first ? rec.first.row : 'no frame'} px)`);
    if (!(rec.rowMin > 0)) f.push(`check 49: the way to Pro was 0 px tall in some frame (min ${rec.rowMin})`);
    if (rec.first && !rec.first.store) f.push('check 49: html[data-kf-store] was not set in the first frame where the store plugin answers');
  } else {
    if (rec.rowMax > 0) f.push(`check 49: the way to Pro was drawn (${rec.rowMax} px) in a frame where no store plugin answers`);
    if (rec.first && rec.first.store) f.push('check 49: html[data-kf-store] set where no store plugin answers');
  }
  return { finding: f.length ? f.join(' | ') : null, moved, pushed };
}

/** Check 49's forced case, after the shot (AFTER). Self-contained; needs the recorder. */
export async function shiftPlant(px) {
  const R = window.__kfShift49;
  const meter = document.querySelector('[data-kf-meter]');
  const card = meter && meter.closest('section');
  if (!R || !card) return null;
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  R.start();
  await frame(); await frame(); await frame();
  const block = document.createElement('div');
  block.setAttribute('data-kf-plant49', '');
  block.style.height = `${px}px`;
  card.appendChild(block);
  await frame(); await frame(); await frame();
  R.stop();
  const rec = R.summary();
  block.remove();
  return rec;
}

/**
 * Check 49's second forced case, THE OLD TIMING (AFTER, one reload of the
 * live home with the plugin): injected before the page loads, a style hides
 * the row at document start and is taken away only once React has hydrated
 * the home (its node carries a __reactFiber$ key), one task later, as a
 * passive effect runs: exactly how the row arrived before this change
 * (useStore's effect, after mount). The recorder must flag it.
 */
export function shiftLateSrc() {
  return `(function(){
// An adopted sheet, not a <style> element: at document start there may be no
// documentElement to append to (the first CI run's element never applied), and
// React never reconciles document.adoptedStyleSheets.
var sh = new CSSStyleSheet();
sh.replaceSync('[data-kf-home-pro]{display:none!important}');
document.adoptedStyleSheets = document.adoptedStyleSheets.concat([sh]);
window.__kfLate49 = { hidden: true, shownAt: null };
var wait = function () {
  var home = document.querySelector('[data-kf-home]');
  var hydrated = home && Object.keys(home).some(function (k) { return k.indexOf('__reactFiber$') === 0; });
  if (hydrated) {
    setTimeout(function () {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(function (x) { return x !== sh; });
      window.__kfLate49 = { hidden: false, shownAt: Math.round(performance.now()) };
    }, 0);
    return;
  }
  requestAnimationFrame(wait);
};
requestAnimationFrame(wait);
})();`;
}

/** CHECK 50, in the page. Self-contained. */
export function offerCheck(want) {
  const f = [];
  const notices = [...document.querySelectorAll('[data-kf-sample-notice="limit"]')];
  const offers = [...document.querySelectorAll('[data-kf-limit-offer]')];
  const m = { notices: notices.length, offers: offers.length };
  if (notices.length !== 1) f.push(`check 50: ${notices.length} subject-limit refusal(s) on the sample card, want 1`);
  const n = notices[0];
  if (n) {
    m.notice = (n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim();
    if (!n.closest('[data-kf-sample]')) f.push('check 50: the refusal is not inside [data-kf-sample]');
    const next = n.nextElementSibling;
    m.next = next ? `${next.tagName.toLowerCase()}${next.getAttribute('data-kf-limit-offer') ? `[data-kf-limit-offer="${next.getAttribute('data-kf-limit-offer')}"]` : ''}` : null;
    if (want.limitOn) {
      if (!next || next.getAttribute('data-kf-limit-offer') !== 'subjects') f.push(`check 50: the refusal's next element is ${m.next || 'nothing'}, want the subjects offer`);
      else {
        const nr = n.getBoundingClientRect();
        const or = next.getBoundingClientRect();
        m.noticeBottom = Math.round(nr.bottom);
        m.offerTop = Math.round(or.top);
        m.offerHeight = Math.round(or.height);
        if (!next.closest('[data-kf-sample]')) f.push('check 50: the offer is not inside [data-kf-sample]');
        if (!(or.height > 0 && or.width > 0)) f.push('check 50: the offer is not drawn');
        if (or.top < nr.bottom - 0.5) f.push(`check 50: the offer (top ${or.top.toFixed(1)}) is not under the refusal (bottom ${nr.bottom.toFixed(1)})`);
        if (n.contains(next)) f.push('check 50: the offer is inside the refusal');
      }
      if (offers.length !== 1) f.push(`check 50: ${offers.length} limit offer(s) on the page, want 1`);
    } else if (offers.length) f.push(`check 50: ${offers.length} limit offer(s) where none may be`);
  }
  return { finding: f.length ? f.join(' | ') : null, measured: m };
}

/** Check 50's forced cases, after the shot (AFTER). Self-contained; needs window.offerCheck. */
export function offerPlant(want) {
  const rows = [];
  const flagged = () => !!window.offerCheck(want).finding;
  const n = document.querySelector('[data-kf-sample-notice="limit"]');
  if (!n) return rows;
  if (want.limitOn) {
    const o = n.nextElementSibling && n.nextElementSibling.matches('[data-kf-limit-offer]') ? n.nextElementSibling : null;
    if (o) {
      const parent = o.parentNode;
      const after = o.nextSibling;
      o.remove();
      try { rows.push({ kind: 'removed', caught: flagged() }); } finally { parent.insertBefore(o, after); }
    }
  } else {
    const p = document.createElement('div');
    p.setAttribute('data-kf-limit-offer', 'subjects');
    p.textContent = 'Pro';
    n.after(p);
    try { rows.push({ kind: 'planted', caught: flagged() }); } finally { p.remove(); }
  }
  return rows;
}
