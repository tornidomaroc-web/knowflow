/**
 * Executable proof of design-c CHECK 22's rule (scripts/design-c/camera.mjs,
 * comparePixels), the one the workflow's page runs on every before/after
 * pair.
 *
 * WHY. Check 22 failed design-c twice on a commit whose second attempt
 * passed (49442104972: en-light-ask-latin-desk, 1 pixel at 4/255;
 * 49681171120: ar-light-ask-sample-desk, 2 pixels at 4/255), a 90-minute
 * rerun each time. The pictures of both attempts say why: one screen has two
 * raster states (Chrome draws an antialiased round corner a few levels off
 * after a later paint of its box), and one side had landed in the second.
 * The rule now allows at most STRAY.max pixels over 3/255, none over
 * STRAY.worst. This proof holds BOTH halves:
 *
 *  (a) the measured flake passes: the two states as measured on the run's own
 *      pictures (3,652 pixels at 1/255, 3 at 2, 2 at 4; and 2 at 1, 1 at 4);
 *  (b) the bound is exact: 4 pixels at 6/255 pass; a 5th pixel fails; one
 *      pixel at 7/255 fails;
 *  (c) a real change still fails: a 1 px line (5 px long, and 100 px long)
 *      moved by one row, a colour moved by 4/255 on a 10 x 10 box, a 3 x 3
 *      dot gone, a picture of another size is not this function's to judge
 *      (sameCheck refuses it before the pixels are read);
 *  (d) the old tolerance is unchanged: every pixel 3/255 apart is the same
 *      picture with no stray counted; the strict call (tolerance 0, NO_STRAY)
 *      fails on one pixel at 1/255;
 *  (e) the constants are the ones stated (3; 4 and 6), and no call in
 *      render.mjs passes a wider bound: a sameCheck call has either no fourth
 *      argument (the default rule) or `0, NO_STRAY`.
 *
 * Tier 0: no network, no credential, no browser, no app.
 *
 * Usage: node scripts/verify-check22-bound.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comparePixels, SAME_TOLERANCE, STRAY, NO_STRAY } from './design-c/camera.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fails = [];
const need = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails.push(msg); };

const W = 200, H = 100;
const GROUND = [255, 252, 246];
const blank = () => { const d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < d.length; i += 4) { d[i] = GROUND[0]; d[i + 1] = GROUND[1]; d[i + 2] = GROUND[2]; d[i + 3] = 255; } return d; };
const set = (d, x, y, rgb) => { const i = (y * W + x) * 4; d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; };
// The n-th pixel in reading order, one channel lowered by `by`.
const nudge = (d, n, by) => { d[n * 4 + 2] -= by; };
const rule = (a, b) => comparePixels(a, b, W, SAME_TOLERANCE, STRAY.max, STRAY.worst);
const strict = (a, b) => comparePixels(a, b, W, 0, NO_STRAY.max, NO_STRAY.worst);

// (e) the constants.
need(SAME_TOLERANCE === 3 && STRAY.max === 4 && STRAY.worst === 6 && NO_STRAY.max === 0 && NO_STRAY.worst === 0,
  `the rule is 3/255, at most 4 stray pixels, none over 6/255 (is ${SAME_TOLERANCE}; ${STRAY.max}; ${STRAY.worst})`);

// (a) the measured flake.
{
  const a = blank(), b = blank();
  let n = 0;
  for (let k = 0; k < 3652; k++) nudge(b, n++, 1);
  for (let k = 0; k < 3; k++) nudge(b, n++, 2);
  for (let k = 0; k < 2; k++) nudge(b, n++, 4);
  const r = rule(a, b);
  need(r.same && r.off === 2 && r.worst === 4 && r.stray === 2, `ask-sample-desk's two raster states (3,652 px at 1/255, 3 at 2, 2 at 4) are one picture, 2 stray named (same ${r.same}, off ${r.off}, worst ${r.worst}, stray ${r.stray})`);
  const s = strict(a, b);
  need(!s.same && s.off === 3657, `the strict call still sees all 3,657 of them (off ${s.off})`);
}
{
  const a = blank(), b = blank();
  nudge(b, 10, 1); nudge(b, 11, 1); nudge(b, 500, 4);
  const r = rule(a, b);
  need(r.same && r.off === 1 && r.stray === 1, `ask-latin-desk's flake (2 px at 1/255, 1 at 4) is one picture (same ${r.same}, off ${r.off})`);
}

// (b) the bound, exactly.
{
  const a = blank(), b = blank();
  for (let k = 0; k < 4; k++) nudge(b, 1000 + k * 37, 6);
  need(rule(a, b).same, '4 pixels at 6/255: the same picture (the bound itself)');
  nudge(b, 5000, 4);
  const r = rule(a, b);
  need(!r.same && r.off === 5 && /at most 4 may, none by more than 6\/255/.test(r.why), `a 5th pixel over 3/255 fails, and the line says the bound (${r.why})`);
}
{
  const a = blank(), b = blank();
  nudge(b, 4242, 7);
  const r = rule(a, b);
  need(!r.same && r.off === 1 && r.worst === 7, `ONE pixel at 7/255 fails (${r.why})`);
}

// (c) real changes.
const line = (d, x0, len, y, rgb) => { for (let x = x0; x < x0 + len; x++) set(d, x, y, rgb); };
for (const len of [5, 100]) {
  const a = blank(), b = blank();
  line(a, 20, len, 40, [60, 50, 40]);
  line(b, 20, len, 41, [60, 50, 40]);
  const r = rule(a, b);
  need(!r.same && r.off === len * 2, `a 1 px line, ${len} px long, moved by one row fails (${r.off} px, worst ${r.worst})`);
}
{
  const a = blank(), b = blank();
  for (let y = 10; y < 20; y++) for (let x = 10; x < 20; x++) set(b, x, y, [GROUND[0] - 4, GROUND[1] - 4, GROUND[2] - 4]);
  const r = rule(a, b);
  need(!r.same && r.off === 100 && r.worst === 4, `a colour moved by 4/255 on a 10 x 10 box fails (${r.off} px, worst ${r.worst})`);
}
{
  const a = blank(), b = blank();
  for (let y = 50; y < 53; y++) for (let x = 50; x < 53; x++) set(a, x, y, [20, 20, 20]);
  const r = rule(a, b);
  need(!r.same && r.off === 9, `a 3 x 3 dot gone fails (${r.off} px, worst ${r.worst})`);
}

// (d) the old tolerance.
{
  const a = blank(), b = blank();
  for (let n = 0; n < W * H; n++) nudge(b, n, 3);
  const r = rule(a, b);
  need(r.same && r.off === 0 && r.stray === 0 && r.worst === 3, `every pixel 3/255 apart: the same picture, no stray counted (as before; off ${r.off}, stray ${r.stray})`);
  const one = blank(); nudge(one, 77, 1);
  const s = strict(a, one);
  need(!s.same && s.off === 1 && !/at most/.test(s.why), `tolerance 0 with NO_STRAY fails on one pixel at 1/255, and its line names no bound (${s.why})`);
  need(rule(a, blank()).same && rule(a, blank()).why === null, 'two identical pictures: the same, no reason given');
}

// (e) no call passes a wider bound, and the page runs this very function.
{
  const render = readFileSync(resolve(ROOT, 'scripts/design-c/render.mjs'), 'utf8');
  const calls = [...render.matchAll(/sameCheck\(browser, ([^;]*)\);/g)].map((m) => m[1]);
  // Top-level argument count: the file expressions hold commas inside join(...) and template literals.
  const args = (s) => { let depth = 0, n = 1, tpl = false; for (const c of s) { if (c === '`') tpl = !tpl; if (tpl) continue; if (c === '(') depth++; else if (c === ')') depth--; else if (c === ',' && depth === 0) n++; } return n; };
  const wide = calls.filter((c) => args(c) !== 2 && !/, 0, NO_STRAY$/.test(c));
  need(calls.length >= 7, `render.mjs calls sameCheck ${calls.length} time(s) (want at least 7)`);
  need(wide.length === 0, `every sameCheck call uses the default rule or \`0, NO_STRAY\` (${wide.length} other: ${wide.join(' | ') || 'none'})`);
  const camera = readFileSync(resolve(ROOT, 'scripts/design-c/camera.mjs'), 'utf8');
  need(/window\.kfComparePixels = \$\{comparePixels\.toString\(\)\}/.test(camera) && /window\.kfComparePixels\(da, db, A\.width, tol, strayMax, strayWorst\)/.test(camera) && /\}, a, b, tolerance, stray\.max, stray\.worst\);/.test(camera),
    'sameCheck runs comparePixels itself in the page, with the tolerance and the stray bound it was given');
  need(/export async function sameCheck\(browser, fileA, fileB, tolerance = SAME_TOLERANCE, stray = STRAY\)/.test(camera), 'sameCheck defaults to SAME_TOLERANCE and STRAY');
}

if (fails.length) { console.error(`\n${fails.length} FAILED:\n- ${fails.join('\n- ')}`); process.exit(1); }
console.log('\nPASS: check 22 holds one screen\'s two raster states to be one picture (at most 4 pixels over 3/255, none over 6/255) and still fails a 1 px line, a colour moved by 4/255 and a pixel at 7/255.');
