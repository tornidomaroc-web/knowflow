/**
 * The proof of design-c's split and merge (scripts/design-c/shards.mjs).
 * Tier 0: no browser, no network, no app. The gate job of design-c.yml runs
 * it before it merges anything; it must pass there, and every planted state
 * below must be refused.
 *
 *   1. The split: every name in exactly one render slice; the slices are as
 *      even as a round-robin can be; the split depends on the names only
 *      (not on their order); the passes shard renders no job.
 *   2. The merge rules: numbers add up, arrays join, objects merge key by
 *      key; a string, boolean or null that differs is refused.
 *   3. The gate refuses: a missing shard, an extra state file, a shard that
 *      built another job list, a slice not the one assigned, a job rendered
 *      twice, a passes shard without checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73 (or with a pass
 *      it does not know, or whose failures it left out of its count), a
 *      render shard that ran them, other font files, a missing result row.
 *   4. render.mjs: its counter registry is every counter it declares
 *      (declaredCounters), so no counter is left out of the merge; and every
 *      browser pass it runs is in PASS_NAMES, runs only where RUN_PASSES
 *      allows, is stored in the passes shard's state, is read back by the
 *      gate, and has its failures counted once.
 *
 * Usage: node scripts/design-c/shards-proof.mjs
 */
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RENDER_SHARDS, STATE_VERSION, PASS_NAMES, allSpecs, parseShard, sliceNames, namesDigest, assertUnique, addInto, loadStates, declaredCounters } from './shards.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let passed = 0; const failures = [];
const check = (ok, msg) => { if (ok) { passed++; console.log(`  OK    ${msg}`); } else { failures.push(msg); console.log(`  FAIL  ${msg}`); } };
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };

console.log('1. The split');
{
  const names = Array.from({ length: 1634 }, (_, k) => `${['ar', 'en'][k % 2]}-${['light', 'dark', 'default'][k % 3]}-screen-${String(k).padStart(4, '0')}`);
  const slices = Array.from({ length: RENDER_SHARDS }, (_, i) => sliceNames(names, i, RENDER_SHARDS));
  const all = slices.flat();
  check(all.length === names.length && new Set(all).size === names.length && names.every((x) => all.includes(x)), `${names.length} names: each in exactly one of ${RENDER_SHARDS} slices`);
  const sizes = slices.map((s) => s.length);
  check(Math.max(...sizes) - Math.min(...sizes) <= 1, `the slices differ by at most one job (${sizes.join(', ')})`);
  const shuffled = [...names].reverse();
  check(slices.every((s, i) => JSON.stringify([...s].sort()) === JSON.stringify([...sliceNames(shuffled, i, RENDER_SHARDS)].sort())), 'the split depends on the names only, not on their order');
  check(slices.every((s) => s.every((x, k) => k === 0 || names.indexOf(s[k - 1]) < names.indexOf(x))), 'each slice keeps the job list order');
  check(JSON.stringify(allSpecs()) === JSON.stringify([...Array.from({ length: RENDER_SHARDS }, (_, i) => `render-${i}-of-${RENDER_SHARDS}`), 'passes']), `the specs: ${allSpecs().join(', ')}`);
  check(parseShard('passes').kind === 'passes' && parseShard('render-3-of-8').i === 3 && parseShard('') === null, 'parseShard reads render-<i>-of-<n> and passes');
  check(throws(() => parseShard('3/8'), /want render-/) && throws(() => parseShard('render-8-of-8'), /0\.\.n-1/), 'parseShard refuses anything else');
  check(throws(() => assertUnique(['a', 'b', 'a']), /not unique: a/), 'duplicate job names are refused');
}

console.log('\n2. The merge rules');
{
  const d = addInto({ a: 1, o: { ran: 1, caught: 1 }, l: ['x'], s: 'same' }, { a: 2, o: { ran: 3, caught: 2, after: { w: 1 } }, l: ['y'], s: 'same', n: 5 });
  check(d.a === 3 && d.o.ran === 4 && d.o.caught === 3 && d.o.after.w === 1 && d.l.join() === 'x,y' && d.n === 5, 'numbers add, objects merge, arrays join, new keys are taken');
  check(throws(() => addInto({ s: 'a' }, { s: 'b' }), /cannot add/) && throws(() => addInto({ b: true }, { b: false }), /cannot add/) && throws(() => addInto({ n: 1 }, { n: 'x' }), /cannot add/), 'a differing string, boolean or type is refused');
}

console.log('\n3. The gate refuses every bad set of states');
{
  const names = Array.from({ length: 40 }, (_, k) => `job-${k}`);
  const fontHashes = { 'rubik-400.woff2': 'abc' };
  // A pass's result as its *Run() returns it: { failures, rows, forced }.
  const R = (failures) => ({ failures, rows: [], forced: {} });
  const good = () => allSpecs().map((spec) => {
    const p = parseShard(spec);
    const done = p.kind === 'render' ? sliceNames(names, p.i, p.n) : [];
    return { version: STATE_VERSION, shard: spec, n: RENDER_SHARDS, total: names.length, digest: namesDigest(names), fontHashes, commits: { before: "a".repeat(40), after: "b".repeat(40) }, done, scalars: { failures: 0 }, counters: {}, fontSets: ['x'], results: done.map((name) => ({ name })), passes: p.kind === 'passes' ? { sheetPortal: R(0), subjectDelete: R(0), consentScrim: R(0), authInset: R(0), cameraFirst: R(0), landingTwo: R(0), accountPage: R(0), proMoments: R(0) } : null };
  });
  const write = (states, extra = []) => {
    const dir = mkdtempSync(join(tmpdir(), 'kf-shards-'));
    for (const st of states) writeFileSync(join(dir, `${st.shard}.json`), JSON.stringify(st));
    for (const [f, body] of extra) writeFileSync(join(dir, f), body);
    return dir;
  };
  const refuse = (label, states, re, extra) => {
    let msg = '';
    try { loadStates(write(states, extra), { names, fontHashes }); } catch (e) { msg = e.message; }
    check(re.test(msg), `refused: ${label}${msg ? '' : ' (it was ACCEPTED)'}`);
  };
  let ok = null;
  try { ok = loadStates(write(good()), { names, fontHashes }); } catch (e) { console.log(e.message); }
  check(ok && ok.length === RENDER_SHARDS + 1, 'a complete, consistent set of states is accepted');
  refuse('a missing shard (failed, cancelled or never ran)', good().filter((s) => s.shard !== 'render-5-of-8'), /render-5-of-8: no state/);
  refuse('a missing passes shard', good().filter((s) => s.shard !== 'passes'), /passes: no state/);
  refuse('an extra state file', good(), /no shard of this split: render-8-of-9\.json/, [['render-8-of-9.json', '{}']]);
  refuse('a state that does not parse', good().filter((s) => s.shard !== 'render-1-of-8'), /render-1-of-8: state does not parse/, [['render-1-of-8.json', '{']]);
  refuse('a shard that built another job list', good().map((s) => (s.shard === 'render-2-of-8' ? { ...s, digest: namesDigest([...names, 'extra']), total: 41 } : s)), /render-2-of-8: built a different job list/);
  refuse('a slice that is not the one assigned (a job left out)', good().map((s) => (s.shard === 'render-0-of-8' ? { ...s, done: s.done.slice(1), results: s.results.slice(1) } : s)), /render-0-of-8: rendered 4 job\(s\), not its 5[\s\S]*rendered by no shard: job-0/);
  refuse('a job rendered twice', good().map((s) => (s.shard === 'render-1-of-8' ? { ...s, done: [...s.done, 'job-0'], results: [...s.results, { name: 'job-0' }] } : s)), /job job-0 rendered by render-0-of-8 and render-1-of-8/);
  refuse('a passes shard without check 38', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { sheetPortal: null, subjectDelete: R(0), consentScrim: R(0), authInset: R(0), cameraFirst: R(0), landingTwo: R(0), accountPage: R(0), proMoments: R(0) } } : s)), /checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73 did not all run \(no result for sheetPortal\)/);
  refuse('a passes shard without check 48 (a state written before check 48 was wired)', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { sheetPortal: R(0), subjectDelete: R(0), authInset: R(0), cameraFirst: R(0), landingTwo: R(0), accountPage: R(0), proMoments: R(0) } } : s)), /checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73 did not all run \(no result for consentScrim\)/);
  refuse('a passes shard without check 52 (a state written before check 52 was wired)', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { sheetPortal: R(0), subjectDelete: R(0), consentScrim: R(0), cameraFirst: R(0), landingTwo: R(0), accountPage: R(0), proMoments: R(0) } } : s)), /checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73 did not all run \(no result for authInset\)/);
  refuse('a passes shard without check 53 (a state written before check 53 was wired)', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { sheetPortal: R(0), subjectDelete: R(0), consentScrim: R(0), authInset: R(0), landingTwo: R(0), accountPage: R(0), proMoments: R(0) } } : s)), /checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73 did not all run \(no result for cameraFirst\)/);
  refuse('a passes shard without checks 54 to 69 (a state written before the home page was wired)', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { sheetPortal: R(0), subjectDelete: R(0), consentScrim: R(0), authInset: R(0), cameraFirst: R(0), accountPage: R(0), proMoments: R(0) } } : s)), /checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73 did not all run \(no result for landingTwo\)/);
  refuse('a passes shard without checks 62 and 63 (a state written before the account page was wired)', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { sheetPortal: R(0), subjectDelete: R(0), consentScrim: R(0), authInset: R(0), cameraFirst: R(0), landingTwo: R(0), proMoments: R(0) } } : s)), /checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73 did not all run \(no result for accountPage\)/);
  refuse('a passes shard without checks 70 to 73 (a state written before the moments were wired)', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { sheetPortal: R(0), subjectDelete: R(0), consentScrim: R(0), authInset: R(0), cameraFirst: R(0), landingTwo: R(0), accountPage: R(0) } } : s)), /checks 38, 39, 48, 52, 53, 54 to 69, 62, 63 and 70 to 73 did not all run \(no result for proMoments\)/);
  refuse('a passes shard whose check 48 is not a result', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { ...s.passes, consentScrim: true } } : s)), /no result for consentScrim/);
  refuse('a passes shard with a pass this split does not know', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { ...s.passes, other: R(0) } } : s)), /passes this split does not know \(other\)/);
  refuse('a passes shard that left check 48\'s failures out of its count', good().map((s) => (s.shard === 'passes' ? { ...s, scalars: { failures: 1 }, passes: { ...s.passes, consentScrim: R(2) } } : s)), /count of 1 failure\(s\) leaves out the passes' 2/);
  refuse('a passes shard whose check 48 result has no forced cases (the gate\'s tail would crash on it)', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { ...s.passes, consentScrim: { failures: 0, rows: [] } } } : s)), /no forced cases or rows in the result of consentScrim/);
  refuse('a passes shard whose check 48 result has no rows', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { ...s.passes, consentScrim: { failures: 0, forced: {} } } } : s)), /no forced cases or rows in the result of consentScrim/);
  refuse('a passes shard whose check 48 recorded no failure count', good().map((s) => (s.shard === 'passes' ? { ...s, passes: { ...s.passes, consentScrim: { rows: [], forced: {} } } } : s)), /a pass recorded no failure count/);
  {
    let msg = '';
    try { loadStates(write(good().map((s) => (s.shard === 'passes' ? { ...s, scalars: { failures: 2 }, passes: { ...s.passes, consentScrim: R(2) } } : s))), { names, fontHashes }); } catch (e) { msg = e.message; }
    check(!msg, `accepted: a passes shard whose count holds check 48's failures (the gate then fails on them)${msg ? ` (REFUSED: ${msg})` : ''}`);
  }
  refuse('a render shard that ran the passes', good().map((s) => (s.shard === 'render-3-of-8' ? { ...s, passes: { sheetPortal: {}, subjectDelete: {} } } : s)), /render-3-of-8: ran the passes/);
  refuse('other font files', good().map((s) => (s.shard === 'render-4-of-8' ? { ...s, fontHashes: { 'rubik-400.woff2': 'zzz' } } : s)), /render-4-of-8: other font files/);
  refuse('a missing result row', good().map((s) => (s.shard === 'render-6-of-8' ? { ...s, results: s.results.slice(1) } : s)), /render-6-of-8: 4 result rows for 5 job\(s\)/);
  refuse('a shard that built another BEFORE (a moving ref resolved twice)', good().map((s) => (s.shard === 'render-2-of-8' ? { ...s, commits: { before: "c".repeat(40), after: "b".repeat(40) } } : s)), /render-2-of-8: built BEFORE cccccccccccc/);
  refuse('a shard with no commits recorded', good().map((s) => (s.shard === 'passes' ? { ...s, commits: { before: null, after: null } } : s)), /passes: no commit recorded/);
  refuse('a split into another count', good().map((s) => (s.shard === 'render-7-of-8' ? { ...s, n: 9 } : s)), /render-7-of-8: split into 9/);
}

console.log('\n4. render.mjs: the counter registry is every counter it declares');
{
  const src = readFileSync(resolve(here, 'render.mjs'), 'utf8').replace(/\r\n/g, '\n');
  const declared = declaredCounters(src);
  const reg = /const COUNTER_NAMES = \[([^\]]*)\]/.exec(src);
  const registered = reg ? [...reg[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
  check(declared.length >= 30, `render.mjs declares ${declared.length} counters before shoot()`);
  check(JSON.stringify([...declared].sort()) === JSON.stringify([...registered].sort()), 'COUNTER_NAMES is exactly the declared counters');
  const state = /counters: \{ ([^}]*) \},\n\s*fontSets/.exec(src);
  const merge = /const counters = \{ ([^}]*) \};/.exec(src);
  const scalarsDump = /scalars: \{ ([^}]*) \}/.exec(src);
  const objs = (m) => (m ? m[1].split(',').map((x) => x.trim()).filter(Boolean).sort() : []);
  check(state && merge && JSON.stringify(objs(state)) === JSON.stringify(objs(merge)), 'the shard writes the same counter objects the gate adds up');
  const scalars = objs(scalarsDump);
  const added = [...src.matchAll(/(\w+) \+= st\.scalars\.(\w+);/g)].map((m) => (m[1] === m[2] ? m[1] : `${m[1]}!=${m[2]}`)).sort();
  check(scalars.length && JSON.stringify(scalars) === JSON.stringify(added), `every scalar the shard writes is added by the gate (${scalars.join(', ')})`);
  const covered = new Set([...objs(state), ...scalars, 'results', 'fontSets']);
  const left = registered.filter((x) => !covered.has(x));
  const askc = objs(state).includes('askcMain');
  check(!left.length && askc, `every registered counter, and check 45's askcMain, travels from the shard to the gate${left.length ? ` (left out: ${left.join(', ')})` : ''}`);
  // The passes (shards.mjs PASS_NAMES): each one gated, stored, read back and counted the same way.
  const gated = [...src.matchAll(/^const (\w+) = MERGE_DIR \? MERGED_PASSES\.(\w+) : RUN_PASSES && \(!ONLY \|\| ONLY\.test\('[\w-]+'\)\)\n\s+\? await (\w+)Run\(\{ browser,/gm)];
  // Every *Run identifier outside the import lines is one call of one pass: no second call in another spelling.
  const runs = src.split('\n').filter((l) => !/^import /.test(l)).flatMap((l) => [...l.matchAll(/\b([A-Za-z_$][\w$]*)Run\b/g)].map((m) => m[1]));
  check(gated.length === PASS_NAMES.length && gated.every((m) => m[1] === m[2] && m[3] === m[1]) && JSON.stringify(gated.map((m) => m[1])) === JSON.stringify(PASS_NAMES), `every browser pass is gated by RUN_PASSES and read back from MERGED_PASSES in the gate: ${gated.map((m) => m[1]).join(', ') || '(none found)'}`);
  check(JSON.stringify(runs) === JSON.stringify(PASS_NAMES), `render.mjs names no other *Run outside its imports, and calls each pass once: ${runs.join(', ')}`);
  // Every write to MERGED_PASSES, wherever it sits on its line: only the declaration and the read-back are allowed.
  const writes = [...src.matchAll(/MERGED_PASSES(?:\s*=(?!=)[^;\n]*|\s*(?:\?\.|\.)\s*[\w$]+(?:\s*\.\s*[\w$]+)*\s*(?:=(?!=)|\+=|-=)[^;\n]*|\s*\[[^;\n]*)|(?:Object\.assign|delete)\s*\(?\s*MERGED_PASSES[^;\n]*/g)].map((m) => m[0].trim());
  const readBack = (src.match(/\n {4}if \(st\.passes\) MERGED_PASSES = st\.passes;\n/g) || []).length;
  const otherWrites = writes.filter((x) => x !== 'MERGED_PASSES = st.passes' && x !== 'MERGED_PASSES = null');
  check(readBack === 1 && !otherWrites.length && /\nlet MERGED_PASSES = null;\n/.test(src), `the gate takes the passes shard's results whole (if (st.passes) MERGED_PASSES = st.passes;), and nothing else writes them${otherWrites.length ? ` (also: ${otherWrites.join(' | ')})` : ''}`);
  const stored = /passes: SHARD\.kind === 'passes' \? \{ ([^}]*) \} : null/.exec(src);
  check(stored && JSON.stringify(objs(stored)) === JSON.stringify([...PASS_NAMES].sort()), `the passes shard stores every pass in its state (${stored ? stored[1] : 'not found'})`);
  const counted = PASS_NAMES.filter((k) => src.includes(`\nif (${k} && !MERGE_DIR) failures += ${k}.failures;\n`) && (src.match(new RegExp(`failures\\s*\\+=[^;\\n]*\\b${k}\\b`, 'g')) || []).length === 1 && !new RegExp(`failures\\s*=[^=;\\n]*\\b${k}\\b`).test(src));
  check(counted.length === PASS_NAMES.length, `each pass's failures are added once, where it ran, never again in the gate, in no other spelling (${counted.join(', ')})`);
  // Order: each pass runs and is stored before a shard writes its state and exits; each is judged after, in the run-wide tail.
  const exitAt = src.indexOf('\nif (SHARD) {\n  mkdirSync(join(out, \'shards\')');
  const judges = PASS_NAMES.map((k) => {
    const m = new RegExp(`\\nfor \\(const k of (\\w+)_KINDS\\) \\{\\n  const c = ${k} \\? ${k}\\.forced\\[k\\] : null;\\n  if \\(!c \\|\\| !c\\.ran\\) never\\([^\\n]*\\n  else if \\(c\\.caught !== c\\.ran\\) never\\(`).exec(src);
    return { k, runAt: src.indexOf(`\nconst ${k} = MERGE_DIR`), judgeAt: m ? m.index : -1 };
  });
  check(exitAt > 0 && judges.every((j) => j.runAt > 0 && j.runAt < exitAt), `each pass runs before a shard writes its state and exits (${judges.map((j) => `${j.k} ${j.runAt < exitAt ? 'before' : 'AFTER'}`).join(', ')})`);
  check(judges.every((j) => j.judgeAt > exitAt), `the run-wide tail judges every pass's forced cases, never forced and blind both failing the run (${judges.map((j) => `${j.k} ${j.judgeAt > exitAt ? 'judged' : 'NOT JUDGED'}`).join(', ')})`);
  check(/\nconst RUN_PASSES = !MERGE_DIR && \(!SHARD \|\| SHARD\.kind === 'passes'\);\n/.test(src), 'RUN_PASSES is false on a render shard and in the gate');
  check(throws(() => declaredCounters('no block here'), /counters block/), 'declaredCounters refuses a render.mjs without the counters block');
  check(throws(() => declaredCounters('x\nconst results = [];\nlet a = 0, b = 0;\nasync function shoot('), /more than one counter declared on one line/) && JSON.stringify(declaredCounters('x\nconst results = [];\nconst o = { ran: 0, caught: 0 };\nasync function shoot(')) === JSON.stringify(['results', 'o']), 'two counters on one line are refused; an object of counts is one counter');
}

console.log('\n5. design-c.yml: its matrix is this split, and the gate keeps the check name');
{
  const yml = readFileSync(resolve(here, '../../.github/workflows/design-c.yml'), 'utf8').replace(/\r\n/g, '\n');
  const m = /^\s+spec: \[([^\]]*)\]$/m.exec(yml);
  const specs = m ? m[1].split(',').map((x) => x.trim()) : [];
  check(JSON.stringify(specs) === JSON.stringify(allSpecs()), `the matrix is ${specs.join(', ') || '(none found)'}: the specs of this split`);
  check(/\n  gate:\n\s+#[^\n]*\n\s+name: Before and after, same fonts, audited \(no secrets\)\n\s+needs: shard\n/.test(yml), 'the gate job has the check name design-c always had, and needs every shard');
  check(/\n    if: \$\{\{ !cancelled\(\) \}\}\n    runs-on/.test(yml) && /SHARDS: \$\{\{ needs\.shard\.result \}\}/.test(yml), 'the gate runs when a shard failed or was cancelled, and fails unless the shards succeeded');
  check(/fail-fast: false/.test(yml) && /KF_DESIGN_C_SHARD: \$\{\{ matrix\.spec \}\}/.test(yml) && /--merge "\$RUNNER_TEMP\/design-c\/shards"/.test(yml), 'every shard runs to its end, each renders its own spec, and the gate merges the shards');
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { for (const f of failures) console.log(`  ! ${f}`); process.exit(1); }
