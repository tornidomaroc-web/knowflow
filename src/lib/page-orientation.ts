/**
 * WHICH WAY UP IS A PAGE? A sideways or upside-down picture of a page, told
 * from its pixels, on this server, for nothing.
 *
 * WHY. EXIF turns a phone photo upright (src/lib/page-photo-image.ts), but it
 * is not always there or right: a page photographed flat on a desk can carry
 * the wrong tag, and a screenshot or a scanned page has none. The 40-page
 * reading test (2026-12-27) had two sideways pages: the model read 54% of
 * their lines and INVENTED sentences on one of them, which a student cannot
 * see. Measured on 692 public school pages and exam papers (30 of them stored
 * sideways by their ministry) and on 180 pages of 90 public books the rule had
 * never seen: no upright page was turned.
 *
 * WHY NOT ASK THE MODEL. A second read of a turned page doubles its price, over
 * the 0.0025 USD a photo reserves; a small extra call per page costs money on
 * every upright page. This costs 0 USD and tens of milliseconds.
 *
 * HOW, on a grey copy of the page at most ORIENTATION_SIDE px:
 *   1. Ink is what is darker than its own neighbourhood (a shadow is not ink).
 *      Connected ink that is not letter-sized (rules, frames, pictures) goes.
 *   2. SIDEWAYS: letters stand closer to the next letter of their line than to
 *      the next line. `lineCue` is the log of how many letters have their
 *      nearest neighbour beside them against above or below them: about +2 on
 *      an upright page, about -1.4 on a sideways one. `spacing` keeps out
 *      tables and columns of single characters, whose nearest neighbour is far
 *      off and may well be in the next row.
 *   3. WHICH WAY: two cues that a half turn reverses. `edgeCue`: down a line
 *      the ink grows slowly (ascenders, dots) and stops sharply (the base
 *      line), in Arabic and in Latin letters. `dotCue`: more dots sit above
 *      their letter than below it, in both scripts.
 *
 * WHEN UNSURE, THE PAGE STAYS AS IT CAME, which is what happened to every page
 * before this file existed. The bounds are uneven on purpose: turning a good
 * page is new harm, leaving a turned one is the old state. So a half turn
 * needs both cues to agree and to be strong. Measured on those 872 pages, each
 * turned to all four sides: 0 upright pages turned; about 88% of the pages on
 * their side and 61% of the upside-down ones turned right, 4 of 3,488 turned
 * the wrong way, the rest left as they came.
 *
 * ARABIC AND LATIN LETTERS ONLY. Upright pages of pointed Hebrew, Bengali and
 * vertical Japanese can be turned wrongly: their dots and lines sit elsewhere.
 * Plain Hebrew is held upright. The app's languages are Arabic and English.
 * A table of digits alone, stored sideways, may be turned the wrong of the two
 * ways (digits have no base line to tell by): unreadable before, and after.
 *
 * Pure: no I/O and no image library, so scripts/verify-page-orientation.mjs
 * checks it on drawn pages.
 */

/** Clockwise degrees that make the page upright. */
export type PageTurn = 0 | 90 | 180 | 270;

/** The grey copy's long side. */
export const ORIENTATION_SIDE = 1200;

export interface OrientationCues {
  /** Letters large enough to have a neighbour. */
  letters: number;
  lineCue: number;
  /** Median gap from a letter to its nearest neighbour, in letter sizes: small in text, near 1 or more in a table of single characters. */
  spacing: number;
  /** Edge and dot cues down the picture, and along it from left to right. */
  edgeDown: number;
  dotDown: number;
  edgeAcross: number;
  dotAcross: number;
}

/** A picture smaller than this on its long side is not judged: its letters are too small (at 700 px, 2 upright pages of 412 were turned). */
export const MIN_ORIENTATION_SIDE = 1000;

/** Fewer letters than this is a cover, a drawing or an empty page: left as it came. */
export const MIN_LETTERS = 50;
/** `lineCue` at or under this is a sideways page. Lowest seen on an upright page of a book or exam: -0.44; highest on a sideways page of text: -0.64. */
export const SIDEWAYS_AT = -0.6;
/** Letters further apart than this (in letter sizes) are a table or a column of single characters, whose rows say nothing about lines: left as it came. */
export const TEXT_SPACING = 0.5;
/**
 * A sideways page is turned when both cues say the same way, each at least a
 * little (SIDEWAYS_EACH) and together clearly (SIDEWAYS_SURE), or when the edge
 * cue alone is strong (EDGE_ALONE) and the dots do not contradict it.
 */
export const SIDEWAYS_EACH = 0.5;
export const SIDEWAYS_SURE = 1.5;
export const EDGE_ALONE = 2.5;
/** A half turn: the lines are clearly level (`lineCue` over this; an answer key of numbers and letters is near 0.5), both cues under FLIP_EACH and their sum under FLIP_SUM. */
export const LEVEL_AT = 1.3;
export const FLIP_EACH = -2;
export const FLIP_SUM = -5;

/** The turn the cues ask for. */
export function turnFromCues(c: OrientationCues): PageTurn {
  if (c.letters < MIN_LETTERS || c.spacing > TEXT_SPACING) return 0;
  if (c.lineCue <= SIDEWAYS_AT) {
    const agree = (edge: number, dot: number) =>
      (Math.min(edge, dot) >= SIDEWAYS_EACH && edge + dot >= SIDEWAYS_SURE) || (edge >= EDGE_ALONE && dot > -SIDEWAYS_EACH);
    if (agree(c.edgeAcross, c.dotAcross)) return 90;
    if (agree(-c.edgeAcross, -c.dotAcross)) return 270;
    return 0;
  }
  if (c.lineCue >= LEVEL_AT && c.edgeDown <= FLIP_EACH && c.dotDown <= FLIP_EACH && c.edgeDown + c.dotDown <= FLIP_SUM) return 180;
  return 0;
}

export function pageTurn(grey: Uint8Array, width: number, height: number): PageTurn {
  if (Math.max(width, height) < MIN_ORIENTATION_SIDE) return 0;
  return turnFromCues(orientationCues(grey, width, height));
}

const INK_RADIUS = 12;
const INK_DARKER = 0.86;
const MIN_INK = 6;
const MAX_LETTER = 90;
const MIN_LETTER = 8;
const CELL = 64;
const TILE = 96;
/** More marks than this is a texture, not a page of text: not searched, so that no picture can hold the function up. */
const MAX_MARKS = 15000;
const DOT_REACH = 14;
const DOT_STROKE = 1.5;
const inMiddle = (v: number, a: number, b: number) => Math.abs(v - (a + b) / 2) <= (b - a + 1) * 0.35;

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Mean over its standard error: how surely a set of signed readings leans one way. */
function lean(v: readonly number[]): number {
  const n = v.length;
  if (n < 3) return 0;
  const mean = v.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
  return mean / (sd / Math.sqrt(n) + 1e-9);
}

/** `grey`: one byte a pixel, row by row, 0 black. */
export function orientationCues(grey: Uint8Array, width: number, height: number): OrientationCues {
  const w = width;
  const h = height;

  // 1. Ink: darker than the mean of the square around it (a summed-area table).
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += grey[y * w + x];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const top = Math.max(0, y - INK_RADIUS) * (w + 1);
    const bottom = Math.min(h, y + INK_RADIUS + 1) * (w + 1);
    for (let x = 0; x < w; x++) {
      const left = Math.max(0, x - INK_RADIUS);
      const right = Math.min(w, x + INK_RADIUS + 1);
      const mean = (sum[bottom + right] - sum[top + right] - sum[bottom + left] + sum[top + left]) / (((bottom - top) / (w + 1)) * (right - left));
      if (grey[y * w + x] < mean * INK_DARKER) ink[y * w + x] = 1;
    }
  }

  // Connected ink, letter-sized or smaller, kept in `glyph`; rules, frames and pictures dropped.
  const seen = new Uint8Array(w * h);
  const glyph = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const letters: Box[] = [];
  const dots: Box[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!ink[i] || seen[i]) continue;
    let read = 0;
    let end = 0;
    stack[end++] = i;
    seen[i] = 1;
    const b: Box = { x0: w, y0: h, x1: 0, y1: 0 };
    while (read < end) {
      const p = stack[read++];
      const x = p % w;
      const y = (p - x) / w;
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
          const q = ny * w + nx;
          if (ink[q] && !seen[q]) {
            seen[q] = 1;
            stack[end++] = q;
          }
        }
      }
    }
    const long = Math.max(b.x1 - b.x0, b.y1 - b.y0) + 1;
    const short = Math.min(b.x1 - b.x0, b.y1 - b.y0) + 1;
    if (end < MIN_INK || long > MAX_LETTER || (long > 24 && short <= 3)) continue;
    for (let k = 0; k < end; k++) glyph[stack[k]] = 1;
    (long >= MIN_LETTER ? letters : dots).push(b);
  }

  if (letters.length + dots.length > MAX_MARKS) return { letters: 0, lineCue: 0, spacing: 0, edgeDown: 0, dotDown: 0, edgeAcross: 0, dotAcross: 0 };

  // 2 and 3b. Each letter's and each dot's nearest letter, looked up by cell.
  const cells = new Map<number, number[]>();
  const cellKey = (cx: number, cy: number) => (cy + 1) * 4096 + cx + 1;
  const around = (b: Box, reach: number, visit: (index: number) => void) => {
    for (let cy = Math.floor(b.y0 / CELL) - reach; cy <= Math.floor(b.y1 / CELL) + reach; cy++) {
      for (let cx = Math.floor(b.x0 / CELL) - reach; cx <= Math.floor(b.x1 / CELL) + reach; cx++) {
        for (const j of cells.get(cellKey(cx, cy)) ?? []) visit(j);
      }
    }
  };
  letters.forEach((b, i) => {
    for (let cy = Math.floor(b.y0 / CELL); cy <= Math.floor(b.y1 / CELL); cy++) {
      for (let cx = Math.floor(b.x0 / CELL); cx <= Math.floor(b.x1 / CELL); cx++) {
        const k = cellKey(cx, cy);
        const list = cells.get(k);
        if (list) list.push(i);
        else cells.set(k, [i]);
      }
    }
  });
  const gapX = (a: Box, b: Box) => Math.max(0, b.x0 - a.x1, a.x0 - b.x1);
  const gapY = (a: Box, b: Box) => Math.max(0, b.y0 - a.y1, a.y0 - b.y1);

  let beside = 0;
  let stacked = 0;
  const gaps: number[] = [];
  letters.forEach((a, i) => {
    let best = Infinity;
    let along = 0;
    around(a, 1, (j) => {
      if (j === i) return;
      const dx = gapX(a, letters[j]);
      const dy = gapY(a, letters[j]);
      if (dx > 0 === dy > 0) return; // touching boxes, or a diagonal neighbour: says nothing
      if (dx + dy < best) {
        best = dx + dy;
        along = dx > 0 ? 1 : -1;
      }
    });
    if (along > 0) beside += 1;
    else if (along < 0) stacked += 1;
    if (along) gaps.push(best / (Math.max(a.x1 - a.x0, a.y1 - a.y0) + 1));
  });

  let above = 0;
  let below = 0;
  let before = 0;
  let after = 0;
  for (const d of dots) {
    let best = Infinity;
    let owner: Box | null = null;
    around(d, 1, (j) => {
      const gap = gapX(d, letters[j]) + gapY(d, letters[j]);
      if (gap < best) {
        best = gap;
        owner = letters[j];
      }
    });
    if (!owner || best > DOT_REACH) continue;
    const o: Box = owner;
    const x = (d.x0 + d.x1) / 2;
    const y = (d.y0 + d.y1) / 2;
    // A dot of a letter sits over or under the middle of it, and is not a stroke
    // that points at it: the leg of a Hebrew he, a minus sign and a full stop are not dots.
    const wide = d.x1 - d.x0 + 1;
    const tall = d.y1 - d.y0 + 1;
    if (tall <= wide * DOT_STROKE && inMiddle(x, o.x0, o.x1)) {
      if (y < (o.y0 + o.y1) / 2) above += 1;
      else below += 1;
    }
    if (wide <= tall * DOT_STROKE && inMiddle(y, o.y0, o.y1)) {
      if (x < (o.x0 + o.x1) / 2) before += 1;
      else after += 1;
    }
  }

  // 3a. The edge cue, tile by tile so that a skewed page still has level lines
  // inside a tile: the cubed steps of the ink profile, negative at a sharp stop.
  const down: number[] = [];
  const across: number[] = [];
  const rows = new Float64Array(TILE);
  const cols = new Float64Array(TILE);
  const cubed = (profile: Float64Array): number => {
    let signed = 0;
    let size = 0;
    for (let k = 1; k < TILE; k++) {
      const step = profile[k] - profile[k - 1];
      signed += step * step * step;
      size += Math.abs(step * step * step);
    }
    return size ? -signed / size : 0;
  };
  for (let y0 = 0; y0 + TILE <= h; y0 += TILE) {
    for (let x0 = 0; x0 + TILE <= w; x0 += TILE) {
      rows.fill(0);
      cols.fill(0);
      let total = 0;
      for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
          if (glyph[(y0 + y) * w + x0 + x]) {
            rows[y] += 1;
            cols[x] += 1;
            total += 1;
          }
        }
      }
      if (total < TILE * TILE * 0.02) continue;
      down.push(cubed(rows));
      across.push(cubed(cols));
    }
  }

  return {
    letters: letters.length,
    lineCue: Math.log((beside + 1) / (stacked + 1)),
    spacing: gaps.length ? gaps.sort((a, b) => a - b)[gaps.length >> 1] : 0,
    edgeDown: lean(down),
    dotDown: (above - below) / Math.sqrt(above + below + 1),
    edgeAcross: lean(across),
    dotAcross: (before - after) / Math.sqrt(before + after + 1),
  };
}
