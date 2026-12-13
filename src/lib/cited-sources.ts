/**
 * Big item 10, Ask follow-up 4 (the owner's approval, 2026-12-13 17:56): under
 * an answer, ONE source pill per file, carrying only the markers the answer
 * cites ("[1] [3] [5] Book 3"); a file the answer never cites shows no pill.
 *
 * The route sends every retrieved passage in X-Citations (MATCH_COUNT 8) before
 * the answer streams, numbered [1] to [n] as the model saw them. Nothing on the
 * server changes: the markers are read here, in the browser, from the answer's
 * own text once it is complete, so a pill's numbers are always the numbers the
 * student reads in the answer (never renumbered).
 *
 * What counts as a marker: "[1]", a list "[1, 3]" or "[1\u060c3]", and a range
 * "[2-4]" or "[2–4]" (each number in it), in Western, Arabic-Indic or Eastern
 * Arabic-Indic digits. A number with no source of that index ("[9]" with eight
 * sources, "[0]", a year in brackets) is ignored, never a pill. A list or a
 * range is a marker only when EVERY number in it names a source: "[0, 1]" or
 * "[1-2000]" is an interval, not a citation, and none of its numbers count.
 * An interval of in-range numbers ("[2, 5]" in a maths answer) cannot be told
 * from a citation and is read as one: at worst a pill main drew anyway.
 *
 * No lookbehind anywhere: WebKit before iOS 16.4 (the app supports 15.0)
 * throws on `(?<=` when the module loads (src/lib/separator.ts, #372).
 */
import { knownPages, type ChunkPages, type KnownPages } from '@/lib/citation-pages';

/** The fields of a source this module reads (MessageBubble's Citation has them all). */
export interface SourceLike extends ChunkPages {
  index: number;
  document_id: string;
  chunk_id: string;
  filename: string;
  similarity: number;
}

/** One pill: one file, the markers the answer gives it, its known pages merged. */
export interface CitedFile<C extends SourceLike = SourceLike> {
  /** The source of the file the answer cites first: its document, name and link. */
  first: C;
  /** The numbers the answer cites for this file, ascending, each once. */
  markers: number[];
  /** The known pages of the cited sources, merged (overlapping and touching ranges joined), in order. */
  pages: KnownPages[];
  /** The best match among the cited sources (the pill's title). */
  similarity: number;
}

const DIGIT = '0-9\u0660-\u0669\u06f0-\u06f9';
const NUM = `[${DIGIT}]+`;
// A list's separator: a comma or a semicolon (Latin or Arabic) with any spaces; a range's: a hyphen or an en dash.
const BRACKET = new RegExp(`\\[\\s*(${NUM}(?:\\s*(?:[,;\\u060c\\u061b]|[-\\u2013])\\s*${NUM})*)\\s*\\]`, 'g');
const PART = new RegExp(`(${NUM})(?:\\s*[-\\u2013]\\s*(${NUM}))?`, 'g');

/** "12" in Western, Arabic-Indic (U+0661 U+0662) or Eastern Arabic-Indic (U+06F1 U+06F2) digits -> 12. */
function toNumber(s: string): number {
  let n = 0;
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    const d = c >= 0x30 && c <= 0x39 ? c - 0x30 : c >= 0x660 && c <= 0x669 ? c - 0x660 : c - 0x6f0;
    n = n * 10 + d;
  }
  return n;
}

/**
 * The numbers the text cites, each once, in the order they first appear.
 * `max` bounds a list or range (the number of sources): a bracket naming more
 * numbers than that is not a citation and is skipped whole.
 */
export function citedNumbers(text: string, max: number): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const m of text.matchAll(BRACKET)) {
    const nums: number[] = [];
    let ok = true;
    for (const p of m[1].matchAll(PART)) {
      const a = toNumber(p[1]);
      if (p[2] === undefined) { nums.push(a); continue; }
      const b = toNumber(p[2]);
      if (b < a || b - a + 1 > max) { ok = false; break; }
      for (let k = a; k <= b; k++) nums.push(k);
    }
    // One number is a marker even out of range (dropped later); a list or range only when every number is 1..max.
    if (!ok || nums.length > max || (nums.length > 1 && nums.some((n) => n < 1 || n > max))) continue;
    for (const n of nums) if (!seen.has(n)) { seen.add(n); out.push(n); }
  }
  return out;
}

/** Known pages merged: one list per kind (in the order the kinds first appear), sorted, overlapping or touching ranges joined. */
export function mergePages(sources: ChunkPages[]): KnownPages[] {
  const kinds: KnownPages['kind'][] = [];
  const byKind = new Map<KnownPages['kind'], KnownPages[]>();
  for (const s of sources) {
    const p = knownPages(s);
    if (!p) continue;
    if (!byKind.has(p.kind)) { byKind.set(p.kind, []); kinds.push(p.kind); }
    byKind.get(p.kind)!.push(p);
  }
  const out: KnownPages[] = [];
  for (const kind of kinds) {
    const list = byKind.get(kind)!.slice().sort((x, y) => x.start - y.start || x.end - y.end);
    let cur: KnownPages | null = null;
    for (const p of list) {
      if (cur && p.start <= cur.end + 1) cur.end = Math.max(cur.end, p.end);
      else { cur = { ...p }; out.push(cur); }
    }
  }
  return out;
}

/**
 * The pills under an answer: one per file the answer cites, in the order the
 * answer first cites each file. A file is its document (two files that share
 * a name are two pills). An answer that cites nothing has no pill.
 */
export function citedFiles<C extends SourceLike>(text: string, sources: C[] | null | undefined): CitedFile<C>[] {
  if (!sources || !sources.length) return [];
  const byIndex = new Map<number, C>();
  for (const s of sources) if (!byIndex.has(s.index)) byIndex.set(s.index, s);
  const files = new Map<string, { first: C; cited: C[]; markers: number[] }>();
  for (const n of citedNumbers(text, sources.length)) {
    const s = byIndex.get(n);
    if (!s) continue;
    const key = s.document_id || s.filename;
    const f = files.get(key);
    if (f) { f.cited.push(s); f.markers.push(n); }
    else files.set(key, { first: s, cited: [s], markers: [n] });
  }
  return [...files.values()].map((f) => ({
    first: f.first,
    markers: f.markers.slice().sort((a, b) => a - b),
    pages: mergePages(f.cited),
    similarity: Math.max(...f.cited.map((c) => c.similarity)),
  }));
}

/**
 * The route's refusal: when the model declines, the stream ends with the
 * approved line (dashboard.agent.refused, src/app/api/agent/route.ts), after
 * whatever text came first. Such an answer shows no pill.
 */
export function endsWithRefusal(text: string, line: string | null | undefined): boolean {
  const l = (line || '').trim();
  return !!l && text.trimEnd().endsWith(l);
}
