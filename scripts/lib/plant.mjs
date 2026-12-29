/**
 * PLANTED FAULTS for a proof script. Each plant changes one line of the app's
 * own source AS IT IS LOADED (nothing on disk moves), and names the finding
 * the proof must then report. `runPlants` runs the script once per plant and
 * fails unless every run ends red, reaches its summary, and names its finding:
 * a crash, or a failure for another reason, does not count as caught.
 *
 * A plant whose `from` is not in the file throws: a plant that no longer
 * applies would prove nothing.
 */
import { registerHooks, createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve as resolvePath } from 'node:path';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

/** Call AFTER installTsxHooks (the last hook registered runs first). Returns `read(path)`, which sees the plant too. */
export function installPlant(ROOT, plants, name) {
  const plant = name ? plants[name] : null;
  if (name && !plant) throw new Error(`no such plant: ${name}`);
  const raw = (p) => readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
  const change = (src) => {
    if (src.split(plant.from).length !== 2) throw new Error(`plant ${name}: its line is not in ${plant.file} exactly once`);
    return src.replace(plant.from, () => plant.to);
  };
  if (!plant) return raw;
  const target = pathToFileURL(resolvePath(ROOT, plant.file)).href;
  const ts = createRequire(pathToFileURL(resolvePath(ROOT, 'package.json')).href)('typescript');
  change(raw(plant.file));
  registerHooks({
    load(url, ctx, next) {
      if (url !== target) return next(url, ctx);
      const { outputText } = ts.transpileModule(change(raw(plant.file)), {
        fileName: fileURLToPath(url),
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      });
      return { format: 'module', source: outputText, shortCircuit: true };
    },
  });
  return (p) => (p === plant.file ? change(raw(p)) : raw(p));
}

/**
 * Runs `script` once per plant (`env` names the variable) and exits 0 only when each one is caught by its own finding.
 * `control`, for plants that share a database or a server: the variables for one more run, after the last plant and with
 * none, which must pass. If it does not, something a run left behind changes the next one's answers.
 */
export function runPlants(script, env, plants, summary, { control = null } = {}) {
  let blind = 0;
  for (const [name, { want }] of Object.entries(plants)) {
    const r = spawnSync(process.execPath, ['--experimental-strip-types', script], { env: { ...process.env, [env]: name }, encoding: 'utf8' });
    const out = `${r.stdout}\n${r.stderr}`;
    const said = out.split('\n').filter((l) => /^\s*(FAIL|!)/.test(l));
    const why = r.status === 0 ? 'the run PASSED' : !summary.test(out) ? 'the run did not reach its summary' : !said.some((l) => l.includes(want)) ? `the run failed for another reason, not "${want}"` : null;
    if (why) { blind += 1; console.log(`BLIND  ${name}: ${why}\n${out.split('\n').slice(-12).join('\n')}`); } else console.log(`caught ${name}: ${said.find((l) => l.includes(want)).trim().slice(0, 200)}`);
  }
  if (control) {
    const r = spawnSync(process.execPath, ['--experimental-strip-types', script], { env: { ...process.env, ...control, [env]: '' }, encoding: 'utf8' });
    if (r.status !== 0) {
      console.log(`FAIL: after the plants, a run with no plant does not pass: what an earlier run left behind changes the answers\n${`${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /^\s*(FAIL|!)|Error/.test(l)).slice(0, 12).join('\n')}`);
      process.exit(1);
    }
    console.log('ok     after the plants, a run with no plant passes on the same stack');
  }
  console.log(blind ? `FAIL: ${blind} planted fault(s) not caught` : `PASS: ${Object.keys(plants).length} planted fault(s), each caught by its own finding`);
  process.exit(blind ? 1 : 0);
}
