// The lookbehind-free forms give the same output, byte for byte, as the
// lookbehind forms they replaced (iOS 15.0 to 16.3 cannot parse a lookbehind;
// see scripts/verify-no-lookbehind.mjs, the gate on the built chunks).
//
// Compares, on fixed cases plus generated ones (a seeded generator, so a run
// is repeatable): keepMarkersWithBefore and leadingMarkers and sentences
// (src/lib/separator.ts) and summaryLead (src/lib/ask-suggestions.ts) against
// the reference. The reference is the code as it stood on main at 96ad532,
// copied below with its lookbehinds (Node has them); `--ref-dir DIR` imports
// DIR/separator.ts and DIR/ask-suggestions.ts instead (main's own files).
//
//   node --experimental-strip-types scripts/verify-no-lookbehind-equal.mjs [--n 20000] [--ref-dir DIR]
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const N = Number(opt('--n', '20000'));
const refDir = opt('--ref-dir', null);
const imp = (p) => import(pathToFileURL(resolve(ROOT, p)).href);

const sep = await imp('src/lib/separator.ts');
const ask = await imp('src/lib/ask-suggestions.ts');

// main at 96ad532, verbatim but for \u escapes in place of the Arabic and CJK stops.
const inlineRef = (() => {
  const MARKER = /\[[0-9\u0660-\u0669]+\]/.source;
  const PUNCT = /[.,;:!?\u060C\u061B\u061F]/.source;
  const SPACE_BEFORE = new RegExp(`[ \\t]+(?=${MARKER})`, 'g');
  const TOUCHING = new RegExp(`(?<=[^\\s\\u2060])(?=${MARKER})`, 'g');
  const PUNCT_AFTER = new RegExp(`(?<=${MARKER})(?=${PUNCT})`, 'g');
  const LEADING = new RegExp(`^[ \\t]*((?:${MARKER})+${PUNCT}*)`);
  return {
    sentences: (s) => s.split(/(?<=[.\u061F?!])\s+/).filter(Boolean),
    keepMarkersWithBefore: (s) =>
      s.replace(SPACE_BEFORE, '\u00A0').replace(TOUCHING, '\u2060').replace(PUNCT_AFTER, '\u2060'),
    leadingMarkers(s) {
      const m = LEADING.exec(s);
      return m ? { markers: m[1], rest: s.slice(m[0].length) } : null;
    },
    summaryLead(summary, max = 70) {
      if (!summary) return null;
      const first = summary.replace(/\s+/g, ' ').trim().split(/(?<=[.!?\u061F\u3002])\s/)[0] ?? '';
      const cut = (first.length > max ? first.slice(0, max).replace(/\s+\S*$/, '') + '\u2026' : first)
        .replace(/[.!?\u061F]+$/, '');
      return cut.length >= 8 ? cut : null;
    },
  };
})();

let ref = inlineRef;
let refName = 'inline copy of main 96ad532';
if (refDir) {
  const s = await import(pathToFileURL(resolve(refDir, 'separator.ts')).href);
  const a = await import(pathToFileURL(resolve(refDir, 'ask-suggestions.ts')).href);
  ref = { sentences: s.sentences, keepMarkersWithBefore: s.keepMarkersWithBefore, leadingMarkers: s.leadingMarkers, summaryLead: a.summaryLead };
  refName = `files in ${refDir}`;
}

// mulberry32: a fixed seed, so every run generates the same strings.
let seed = 0x4b46_0371;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (a) => a[Math.floor(rnd() * a.length)];
const cp = (lo, hi) => String.fromCharCode(lo + Math.floor(rnd() * (hi - lo + 1)));
const arabicWord = () => Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => cp(0x0627, 0x064a)).join('');
const latinWord = () => Array.from({ length: 1 + Math.floor(rnd() * 8) }, () => cp(0x61, 0x7a)).join('');
const digits = () => Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => (rnd() < 0.7 ? cp(0x30, 0x39) : cp(0x0660, 0x0669))).join('');
const STOPS = ['.', ',', ';', ':', '!', '?', '\u060C', '\u061B', '\u061F', '\u3002', '\u2026'];
const SPACES = [' ', ' ', ' ', '  ', '\t', '\n', '\u00A0', '\u2060', ' \t', '\r\n', '\u3000'];
const ODD = ['[', ']', '[]', '[x]', '[[', '(', ')', '[1', '1]', '\u2060[', 'ATP', '4-3', '\uD83D\uDE00'];
const token = () => {
  const r = rnd();
  if (r < 0.30) return arabicWord();
  if (r < 0.48) return latinWord();
  if (r < 0.66) return `[${digits()}]`;
  if (r < 0.80) return pick(STOPS);
  if (r < 0.95) return pick(SPACES);
  return pick(ODD);
};
const gen = () => Array.from({ length: Math.floor(rnd() * 40) }, token).join('');

const FIXED = [
  '', ' ', '[1]', '[1].', ' [1]', 'a [1]', 'a[1]', 'a [1][2], b', 'a\n[1]', 'a\t[1].', 'a\u2060[1]',
  '[1] first', '[ATP] and [x]', 'see the notes[3]', 'a [1]. b [2]? c', 'x [1][2][3]; y', '[[1]]', 'a[1[2]].',
  'First sentence here. Second one.', 'x'.repeat(200), 'One. Two! Three? Four\u061F Five\u3002 Six',
  'No stop at all', 'Ends with a stop.', 'a.b c. d', 'a.  b', 'a.\n\nb', '. lead', 'Mr. Smith went.',
];

const show = (v) => JSON.stringify(v);
let compared = 0;
const failures = [];
const same = (name, input, got, want) => {
  compared++;
  if (show(got) !== show(want) && failures.length < 10) failures.push(`${name}(${show(input)}): got ${show(got)}, want ${show(want)}`);
};
const checkOne = (s) => {
  same('keepMarkersWithBefore', s, sep.keepMarkersWithBefore(s), ref.keepMarkersWithBefore(s));
  same('leadingMarkers', s, sep.leadingMarkers(s), ref.leadingMarkers(s));
  same('sentences', s, sep.sentences(s), ref.sentences(s));
  same('summaryLead', s, ask.summaryLead(s), ref.summaryLead(s));
  same('summaryLead(max 20)', s, ask.summaryLead(s, 20), ref.summaryLead(s, 20));
};

for (const s of FIXED) checkOne(s);
let withMarker = 0;
for (let i = 0; i < N; i++) {
  const s = gen();
  if (/\[[0-9\u0660-\u0669]+\]/.test(s)) withMarker++;
  checkOne(s);
}
same('summaryLead(null)', null, ask.summaryLead(null), ref.summaryLead(null));

console.log(`reference: ${refName}`);
console.log(`cases: ${FIXED.length} fixed + ${N} generated (${withMarker} holding a marker), ${compared} comparisons`);
if (failures.length) {
  for (const f of failures) console.log(`FAIL ${f}`);
  process.exit(1);
}
console.log('ok   keepMarkersWithBefore, leadingMarkers, sentences and summaryLead equal the reference byte for byte');
