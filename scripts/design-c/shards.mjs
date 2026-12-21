/**
 * DESIGN-C IN SHARDS: the split of render.mjs's job list, and the merge.
 *
 * design-c.yml runs render.mjs on RENDER_SHARDS + 1 machines at once:
 *   - `render-<i>-of-<n>` (i = 0..n-1) renders, BEFORE then AFTER, the jobs
 *     whose index in the job names sorted by code point is i modulo n (a
 *     round-robin over that order: on the two green runs of 2026-12-20 the
 *     slowest of 8 slices took 9.3 and 10.5 minutes, the fastest 9.1 and
 *     10.3). Both sides of a job are always on one machine, in one Chrome,
 *     in today's order, so every per-job check (check 22's pixel compare
 *     included) is exactly today's;
 *   - `passes` runs the two browser passes that are not jobs (check 38's
 *     sheet opened from the page, check 39's subject delete flow) and no job.
 * Every machine builds the WHOLE screen list exactly as an unsharded run
 * does (several *Screens() calls change earlier screens' flags), and only
 * then keeps its slice of JOBS.
 *
 * Each shard writes its run-wide counters to `shards/<spec>.json`; the gate
 * (`render.mjs --merge DIR`) refuses a missing, extra, duplicated or foreign
 * shard, proves that the slices are exactly the job list (count, names, and
 * each slice the one this split assigns), adds the counters up, and then runs
 * render.mjs's run-wide tail UNCHANGED over the sums: every "check N was
 * never forced" and every "caught on X of Y" is judged once, over all screens.
 *
 * Lists inside the counters (screen names a run-wide line prints) are joined
 * in shard order, not job order: the printed order of such a line may differ
 * from an unsharded run; no rule reads it (counts and lengths only).
 *
 * Tier 0 and pure: no browser, no network. Proved by
 * scripts/design-c/shards-proof.mjs (the gate job of design-c.yml runs it).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const RENDER_SHARDS = 8;
export const STATE_VERSION = 1;

/** Every shard spec of a run, in the gate's order: the render slices, then the passes. */
export function allSpecs(n = RENDER_SHARDS) {
  return [...Array.from({ length: n }, (_, i) => `render-${i}-of-${n}`), 'passes'];
}

/** `render-<i>-of-<n>`, `passes`, or null when unset; anything else throws. */
export function parseShard(spec) {
  if (spec === undefined || spec === null || spec === '') return null;
  if (spec === 'passes') return { spec, kind: 'passes' };
  const m = /^render-(\d+)-of-(\d+)$/.exec(spec);
  if (!m) throw new Error(`KF_DESIGN_C_SHARD=${JSON.stringify(spec)}: want render-<i>-of-<n> or passes`);
  const i = Number(m[1]); const n = Number(m[2]);
  if (!(n >= 1 && i >= 0 && i < n)) throw new Error(`KF_DESIGN_C_SHARD=${spec}: i must be 0..n-1`);
  return { spec, kind: 'render', i, n };
}

/** Code-point order (not localeCompare, which depends on the machine's locale). */
const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The names a render slice owns, in JOBS order (the order given). */
export function sliceNames(names, i, n) {
  const rank = new Map([...names].sort(byCodePoint).map((x, k) => [x, k]));
  return names.filter((x) => rank.get(x) % n === i);
}

export function namesDigest(names) {
  return createHash('sha256').update(names.join('\n'), 'utf8').digest('hex');
}

/** Job names must be unique, or a split by name could part what is one job today. */
export function assertUnique(names) {
  const seen = new Set();
  const dup = names.filter((x) => (seen.has(x) ? true : (seen.add(x), false)));
  if (dup.length) throw new Error(`design-c: job names are not unique: ${[...new Set(dup)].join(', ')}`);
}

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Adds `src` into `dst` in place: numbers are summed, arrays concatenated,
 * plain objects merged key by key; any other value (a string, a boolean,
 * null) must be the same on both sides, or the merge throws: a counter this
 * rule cannot add is refused, never guessed.
 */
export function addInto(dst, src, path = 'state') {
  if (!isPlain(dst) || !isPlain(src)) throw new Error(`${path}: not an object on both sides`);
  for (const [k, v] of Object.entries(src)) {
    const p = `${path}.${k}`;
    if (!(k in dst)) { dst[k] = isPlain(v) ? addInto({}, v, p) : Array.isArray(v) ? [...v] : v; continue; }
    const d = dst[k];
    if (typeof d === 'number' && typeof v === 'number') dst[k] = d + v;
    else if (Array.isArray(d) && Array.isArray(v)) d.push(...v);
    else if (isPlain(d) && isPlain(v)) addInto(d, v, p);
    else if (d === v) continue;
    else throw new Error(`${p}: cannot add ${JSON.stringify(v)} to ${JSON.stringify(d)}`);
  }
  return dst;
}

/**
 * Reads and checks every shard's state. `names` is the full job list as the
 * gate builds it (JOBS order); `fontHashes` the gate's own. Returns the states
 * in allSpecs() order, or throws with every problem found.
 */
export function loadStates(dir, { names, fontHashes, n = RENDER_SHARDS }) {
  const problems = [];
  const want = allSpecs(n);
  const digest = namesDigest(names);
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  const extra = files.filter((f) => !want.includes(f.replace(/\.json$/, '')));
  if (extra.length) problems.push(`state files that are no shard of this split: ${extra.join(', ')}`);
  const states = [];
  const owner = new Map();
  let commits = null;
  for (const spec of want) {
    const f = join(dir, `${spec}.json`);
    if (!existsSync(f)) { problems.push(`shard ${spec}: no state (the shard failed before it finished, was cancelled, or never ran)`); continue; }
    let st;
    try { st = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { problems.push(`shard ${spec}: state does not parse (${e.message})`); continue; }
    if (st.version !== STATE_VERSION) problems.push(`shard ${spec}: state version ${st.version}, want ${STATE_VERSION}`);
    if (st.shard !== spec) problems.push(`shard ${spec}: the file says it is ${st.shard}`);
    if (st.n !== n) problems.push(`shard ${spec}: split into ${st.n}, want ${n}`);
    if (st.digest !== digest || st.total !== names.length) problems.push(`shard ${spec}: built a different job list (${st.total} jobs, ${String(st.digest).slice(0, 12)}; the gate has ${names.length}, ${digest.slice(0, 12)})`);
    if (JSON.stringify(st.fontHashes) !== JSON.stringify(fontHashes)) problems.push(`shard ${spec}: other font files (${JSON.stringify(st.fontHashes)})`);
    // Each shard checks out and builds both sides itself: they must all be the same two commits
    // (a workflow_dispatch on a moving ref such as main could otherwise give slices different BEFOREs).
    const sha = /^[0-9a-f]{40}$/;
    if (!sha.test(st.commits?.before || "") || !sha.test(st.commits?.after || "")) problems.push(`shard ${spec}: no commit recorded for BEFORE and AFTER (${JSON.stringify(st.commits)})`);
    else if (!commits) commits = st.commits;
    else if (st.commits.before !== commits.before || st.commits.after !== commits.after) problems.push(`shard ${spec}: built BEFORE ${st.commits.before.slice(0, 12)} and AFTER ${st.commits.after.slice(0, 12)}, another shard ${commits.before.slice(0, 12)} and ${commits.after.slice(0, 12)}`);
    const p = parseShard(spec);
    const expected = p.kind === 'render' ? sliceNames(names, p.i, n) : [];
    if (JSON.stringify(st.done) !== JSON.stringify(expected)) problems.push(`shard ${spec}: rendered ${st.done?.length} job(s), not its ${expected.length} (first difference near ${JSON.stringify((st.done || []).find((x, k) => x !== expected[k]) ?? expected[(st.done || []).length])})`);
    for (const x of st.done || []) { if (owner.has(x)) problems.push(`job ${x} rendered by ${owner.get(x)} and ${spec}`); else owner.set(x, spec); }
    if (p.kind === 'passes' && (!st.passes || !st.passes.sheetPortal || !st.passes.subjectDelete)) problems.push('shard passes: checks 38 and 39 did not both run');
    if (p.kind === 'render' && st.passes) problems.push(`shard ${spec}: ran the passes, which belong to the passes shard`);
    if ((st.results || []).length !== (st.done || []).length) problems.push(`shard ${spec}: ${st.results?.length} result rows for ${st.done?.length} job(s)`);
    states.push(st);
  }
  const missing = names.filter((x) => !owner.has(x));
  if (missing.length) problems.push(`${missing.length} job(s) rendered by no shard: ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? ', ...' : ''}`);
  if (problems.length) throw new Error(`design-c merge refused:\n  - ${problems.join('\n  - ')}`);
  return states;
}

/**
 * The names of the top-level counters render.mjs declares between `const
 * results = [];` and `async function shoot(`, read from its source: the gate
 * refuses to run if one is not in the merge's registry (a new counter added
 * without its merge would otherwise read zero in the gate, or worse, pass).
 */
export function declaredCounters(source) {
  const a = source.indexOf('\nconst results = [];');
  const b = source.indexOf('\nasync function shoot(');
  if (a < 0 || b < 0 || b < a) throw new Error('render.mjs: the counters block (const results = [] ... async function shoot) was not found');
  const block = source.slice(a, b);
  // One declarator per line, or a second one would hide from this reading.
  const several = [...block.matchAll(/^(?:let|const|var) [^\n;]*?=[^\n;]*,\s*[A-Za-z_$][\w$]*\s*=/gm)].map((m) => m[0]);
  if (several.length) throw new Error(`render.mjs: more than one counter declared on one line (${several.join(" | ")}): declare one per line`);
  return [...block.matchAll(/^(?:let|const|var) ([A-Za-z_$][\w$]*)\s*=/gm)].map((m) => m[1]);
}
