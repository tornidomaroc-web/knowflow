/**
 * A SIDEWAYS OR UPSIDE-DOWN PAGE IS TURNED UPRIGHT BEFORE THE MODEL SEES IT, AND
 * AN UPRIGHT ONE IS SENT EXACTLY AS BEFORE (src/lib/page-orientation.ts, used by
 * src/lib/page-photo-image.ts).
 *
 * The pages in scripts/page-orientation/ are drawn for this check (no book, no
 * exam paper, no student's page): an Arabic lesson and an English one, and six
 * pages that fool simple rules. The last four of them were turned by the first
 * version of this rule: an Arabic answer key, a page of Hebrew, a table of
 * signed numbers and columns of single letters.
 *
 * HELD:
 *   1. each lesson, stored at 0, 90, 180 and 270 degrees, plain, skewed, blurred
 *      and unevenly lit, gets the turn that makes it upright (upside down and
 *      skewed at once it may be left as it came, never turned wrongly);
 *   2. the six others, upright, are never turned (stored turned they may be left
 *      or turned either way: digits and Hebrew give no sure sign of which);
 *   3. through the real image path: the picture sent is the upright page, at the
 *      size of an upright page; EXIF and the page's own turn add up;
 *   4. an upright page's JPEG is, byte for byte, the one the path made before
 *      this check existed;
 *   5. blank, small and nearly empty pictures are left alone, and a failure of
 *      the look never costs the photo.
 * --self-test plants four broken rules that the checks must catch.
 *
 * Tier 0: no network, no model call, no credential.
 * Usage: node --experimental-strip-types scripts/verify-page-orientation.mjs [--self-test]
 */
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('@/')) return { url: pathToFileURL(resolve(ROOT, 'src', spec.slice(2) + '.ts')).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const load = (p) => import(pathToFileURL(resolve(ROOT, p)).href);
const O = await load('src/lib/page-orientation.ts');
const { fitToTier } = await load('src/lib/page-reader.ts');
// page-photo-image.ts switches off every libvips loader but JPEG and PNG buffers: read the fixtures first, as buffers.
const page = Object.fromEntries(['arabic-lesson', 'english-lesson', 'digit-table', 'answer-grid', 'answer-key', 'hebrew-page', 'signed-numbers', 'letter-columns'].map((n) => [n, readFileSync(resolve(ROOT, `scripts/page-orientation/${n}.png`))]));
const { photoForModel } = await load('src/lib/page-photo-image.ts');

let passed = 0;
const failed = [];
const check = (label, ok, detail = '') => {
  if (ok) passed += 1;
  else failed.push(label);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n        ${detail}`}`);
};

const TURNS = [0, 90, 180, 270];
const upright = (stored) => (360 - stored) % 360;
const grey = async (input) => {
  const { data, info } = await sharp(input).resize(O.ORIENTATION_SIDE, O.ORIENTATION_SIDE, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const shade = (w, h) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#777"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
// The shade is drawn from SVG, a loader the image path switches off: on for this drawing only.
const VARIANTS = {
  plain: async (b) => b,
  'skewed 4 degrees': async (b) => sharp(b).rotate(4, { background: '#ffffff' }).png().toBuffer(),
  blurred: async (b) => sharp(b).blur(1.2).jpeg({ quality: 60 }).toBuffer(),
  'unevenly lit': async (b) => sharp(b).composite([{ input: SHADE, blend: 'multiply' }]).png().toBuffer(),
};
sharp.unblock({ operation: ['VipsForeignLoadSvgBuffer'] });
const SHADE = await sharp(shade(1240, 1650)).png().toBuffer();
sharp.block({ operation: ['VipsForeignLoadSvgBuffer'] });

const cues = [];
for (const name of Object.keys(page)) {
  for (const [variant, make] of Object.entries(VARIANTS)) {
    const varied = await make(page[name]);
    for (const stored of TURNS) {
      const g = await grey(await sharp(varied).rotate(stored).png().toBuffer());
      cues.push({ name, variant, stored, c: O.orientationCues(g.data, g.w, g.h), turn: O.pageTurn(g.data, g.w, g.h) });
    }
  }
}
/** A lesson must be turned. Upside down AND skewed it may be left (the half turn is cautious on purpose), never turned wrongly. */
const mustTurn = (x) => x.name.endsWith('lesson') && !(x.stored === 180 && x.variant.startsWith('skewed'));
/** What is wrong with a rule on the drawn pages; empty when it holds. */
const problems = (rule) => cues.filter((x) => { const t = rule(x.c); if (!x.name.endsWith('lesson')) return x.stored === 0 && t !== 0; return mustTurn(x) ? t !== upright(x.stored) : t !== 0 && t !== upright(x.stored); }).map((x) => `${x.name} ${x.variant} stored ${x.stored}: ${rule(x.c)}`);

console.log('1 and 2. The turn, from the pixels');
for (const name of Object.keys(page).filter((n) => n.endsWith('lesson'))) {
  for (const stored of TURNS) {
    const bad = cues.filter((x) => x.name === name && x.stored === stored && x.turn !== upright(stored) && (mustTurn(x) || x.turn !== 0));
    check(`${name} stored at ${stored}: turned ${upright(stored)}, plain, skewed, blurred and unevenly lit${stored === 180 ? ' (skewed may be left)' : ''}`, bad.length === 0, JSON.stringify(bad));
  }
}
for (const name of Object.keys(page).filter((n) => !n.endsWith('lesson'))) {
  const bad = cues.filter((x) => x.name === name && x.stored === 0 && x.turn !== 0);
  check(`${name}: upright, it is never turned: plain, skewed, blurred or unevenly lit`, bad.length === 0, JSON.stringify(bad));
}
check('pageTurn is turnFromCues of the cues, for every one of them', cues.every((x) => x.turn === O.turnFromCues(x.c)));

console.log('3 and 4. Through the image path');
/** The path as it was before the page's own turn existed. */
const before = async (bytes) => {
  const m = await sharp(bytes).metadata();
  const q = (m.orientation ?? 1) >= 5;
  const s = fitToTier(q ? m.height : m.width, q ? m.width : m.height);
  return sharp(bytes, { limitInputPixels: 50_000_000, failOn: 'error', sequentialRead: true }).rotate().resize(s.width, s.height, { fit: 'fill' }).flatten({ background: '#ffffff' }).toColourspace('srgb').jpeg({ quality: 90 }).toBuffer();
};
/** 0 to 1: how far `a` is from `b` against how far it is from `b` upside down. 1 would be the wrong way up. */
const farOff = async (a, b) => {
  const small = async (x, turn = 0) => sharp(await sharp(x).rotate(turn).toBuffer()).resize(124, 165, { fit: 'fill' }).greyscale().raw().toBuffer();
  const [p, q, flipped] = [await small(a), await small(b), await small(b, 180)];
  const gap = (x, y) => x.reduce((s, v, i) => s + Math.abs(v - y[i]), 0);
  return gap(p, q) / gap(p, flipped);
};
for (const name of ['arabic-lesson', 'english-lesson']) {
  for (const stored of TURNS) {
    const bytes = await sharp(page[name]).rotate(stored).jpeg({ quality: 92 }).toBuffer();
    const sent = await photoForModel(bytes);
    const m = await sharp(sent.jpeg).metadata();
    const off = await farOff(sent.jpeg, page[name]);
    check(`${name} stored at ${stored}, no EXIF: sent upright, 1240 x 1650, turned ${upright(stored)}`, sent.turned === upright(stored) && sent.width === 1240 && sent.height === 1650 && m.width === 1240 && m.height === 1650 && off < 0.3, JSON.stringify({ turned: sent.turned, w: m.width, h: m.height, off }));
  }
}
for (const [orientation, exifTurn] of [[6, 90], [3, 180], [8, 270]]) {
  // A right tag: the photo is stored turned and EXIF puts it back.
  const right = await sharp(await sharp(page['arabic-lesson']).rotate(360 - exifTurn).toBuffer()).withMetadata({ orientation }).jpeg({ quality: 92 }).toBuffer();
  const a = await photoForModel(right);
  check(`EXIF ${orientation}, right: upright from EXIF alone, nothing more turned`, a.turned === 0 && a.width === 1240 && (await farOff(a.jpeg, page['arabic-lesson'])) < 0.3, JSON.stringify({ turned: a.turned, w: a.width }));
  // A wrong tag: the page is stored upright and EXIF lays it on its side (or its head).
  const wrong = await sharp(page['arabic-lesson']).withMetadata({ orientation }).jpeg({ quality: 92 }).toBuffer();
  const b = await photoForModel(wrong);
  check(`EXIF ${orientation}, wrong: the page's own lines turn it back`, b.turned === 360 - exifTurn && b.width === 1240 && b.height === 1650 && (await farOff(b.jpeg, page['arabic-lesson'])) < 0.3, JSON.stringify({ turned: b.turned, w: b.width, h: b.height }));
}
for (const name of Object.keys(page)) {
  const bytes = await sharp(page[name]).jpeg({ quality: 92 }).toBuffer();
  check(`${name}, upright: the JPEG sent is byte for byte the one sent before`, (await photoForModel(bytes)).jpeg.equals(await before(bytes)));
}
{
  const exif6 = await sharp(await sharp(page['english-lesson']).rotate(270).toBuffer()).withMetadata({ orientation: 6 }).jpeg({ quality: 92 }).toBuffer();
  check('...a phone photo with EXIF 6 as well', (await photoForModel(exif6)).jpeg.equals(await before(exif6)));
  const png = await sharp({ create: { width: 1200, height: 1500, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  check('...and a transparent PNG', (await photoForModel(png)).jpeg.equals(await before(png)));
}

console.log('5. Nothing to read, nothing turned; a failed look costs nothing');
const flat = (w, h, v) => new Uint8Array(w * h).fill(v);
check('white, black and tiny pictures stay', O.pageTurn(flat(1200, 900, 255), 1200, 900) === 0 && O.pageTurn(flat(1200, 900, 0), 1200, 900) === 0 && O.pageTurn(flat(1, 1, 0), 1, 1) === 0);
{
  const small = await sharp(page['english-lesson']).rotate(90).resize(700, 700, { fit: 'inside' }).jpeg().toBuffer();
  check(`a picture under ${O.MIN_ORIENTATION_SIDE} px is not judged: sent as it came`, (await photoForModel(small)).turned === 0);
  const src = readFileSync(resolve(ROOT, 'src/lib/page-photo-image.ts'), 'utf8');
  const fn = src.slice(src.indexOf('async function turnAfterExif'), src.indexOf('async function prepare('));
  check('the look is wrapped: any error is logged (never the page) and means "leave it"', /try \{[\s\S]*pageTurn\(data, info\.width, info\.height\)[\s\S]*\} catch \(e\) \{[\s\S]*kf-page-orientation-error[\s\S]*return 0;\s*\}/.test(fn));
  const at = Date.now();
  const g = await grey(await sharp(page['arabic-lesson']).png().toBuffer());
  O.pageTurn(g.data, g.w, g.h);
  check('the look at one page takes well under a second', Date.now() - at < 3000, `${Date.now() - at} ms`);
}
{
  const yml = readFileSync(resolve(ROOT, '.github/workflows/typecheck.yml'), 'utf8');
  check('the typecheck workflow runs this proof and its self-test', yml.includes('verify-page-orientation.mjs && node --experimental-strip-types scripts/verify-page-orientation.mjs --self-test'));
}

if (process.argv.includes('--self-test')) {
  console.log('Self-test: each broken rule must be caught');
  check('the real rule has no problem', problems(O.turnFromCues).length === 0, problems(O.turnFromCues).join('; '));
  for (const [label, rule] of [
    ['never turning', () => 0],
    ['90 and 270 swapped', (c) => { const t = O.turnFromCues(c); return t === 90 ? 270 : t === 270 ? 90 : t; }],
    ['a half turn on the edge cue alone (turns the digit table over)', (c) => (c.lineCue >= O.LEVEL_AT && c.edgeDown <= O.FLIP_EACH ? 180 : O.turnFromCues(c))],
    ['sideways on one cue alone (turns the answer sheet)', (c) => (c.lineCue <= O.SIDEWAYS_AT && Math.abs(c.edgeAcross) > 1 ? (c.edgeAcross > 0 ? 90 : 270) : O.turnFromCues(c))],
  ]) check(`self-test: ${label} is caught`, problems(rule).length > 0);
}

console.log(`\n${passed} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
