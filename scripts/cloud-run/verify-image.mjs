/**
 * Executable proof that the web app's IMAGE (Dockerfile) does on a plain server
 * what Vercel does for the site today.
 *
 * REAL HERE: the image, built from this checkout, run as Cloud Run runs it, and
 * its own code: the sign-in callback, Ask, the page-view count, the body limit.
 * STUBBED by one container beside it: Supabase, the AI, the ingestion service.
 * NO AI CALL, NO DATABASE: the two share a Docker network with no way out.
 * NOT REACHED: Google Cloud Run, its load balancer, a phone.
 *
 * PLANT (--plant): the fix for the sign-in address is taken out of the source,
 * inside the image's build, and the proof must fail.
 *
 *   node scripts/cloud-run/verify-image.mjs [--plant]
 */
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const PLANT = process.argv.includes('--plant');
const ID = `kf-image-${process.pid}`;
const IMAGE = `${ID}:proof`;
const BASE = /^FROM (\S+) AS build/m.exec(readFileSync(resolve(ROOT, 'Dockerfile'), 'utf8'))[1];
const SITE = 'https://site.test';

let pass = 0;
const failures = [];
function check(name, ok, seen = '') {
  if (ok) pass += 1; else failures.push(name);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${ok ? '' : `\n        ${String(seen).slice(0, 900)}`}`);
}
const docker = (args, opts = {}) => spawnSync('docker', args, { encoding: 'utf8', cwd: ROOT, maxBuffer: 64e6, ...opts });
function must(args, opts) {
  const r = docker(args, opts);
  if (r.status !== 0) throw new Error(`docker ${args[0]} failed\n${(r.stdout + r.stderr).slice(-3000)}`);
  return r.stdout.trim();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ended = false;
function end() {
  if (ended) return;
  ended = true;
  docker(['rm', '-f', `${ID}-web`, `${ID}-stub`]);
  docker(['network', 'rm', ID]);
  docker(['image', 'rm', '-f', IMAGE]);
}
process.on('exit', end);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));

// The plant is a line of the build, so no file here is touched.
const recipe = readFileSync(resolve(ROOT, 'Dockerfile'), 'utf8').replaceAll('\r\n', '\n');
const planted = recipe.replace('\nCOPY . .\n', () => `\nCOPY . .\nRUN f=src/app/api/auth/callback/route.ts && grep -qF 'const origin = siteOrigin(request.url);' $f && sed -i 's/const origin = siteOrigin(request.url);/const { origin } = new URL(request.url);/' $f\n`);
if (planted === recipe) throw new Error('the plant does not fit the Dockerfile');
const t0 = Date.now();
must(['build', '-t', IMAGE, '-f', '-',
  '--build-arg', 'NEXT_PUBLIC_SUPABASE_URL=http://stub:54321', '--build-arg', 'NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder-not-a-key',
  '--build-arg', 'NEXT_PUBLIC_TURNSTILE_SITE_KEY=placeholder', '--build-arg', 'NEXT_PUBLIC_PADDLE_CLIENT_TOKEN=live_placeholder', '.'], { input: PLANT ? planted : recipe });
console.log(`built in ${Math.round((Date.now() - t0) / 1000)} s`);

const noArgs = docker(['build', '-q', '--target', 'build', '.']);
check('an image without its public values is not built', noArgs.status !== 0 && /NEXT_PUBLIC_SUPABASE_URL/.test(noArgs.stderr), noArgs.stderr);

must(['network', 'create', '--internal', ID]);
must(['run', '-d', '--name', `${ID}-stub`, '--network', ID, '--network-alias', 'stub', BASE, 'sleep', '600']);
for (const f of ['smoke.mjs', 'image-probe.mjs']) must(['cp', resolve(HERE, f), `${ID}-stub:/${f}`]);
const probe = spawn('docker', ['exec', `${ID}-stub`, 'node', '/image-probe.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] });
let said = '';
probe.stdout.on('data', (d) => { said += d; });
const line = async (word, ms = 90_000) => {
  for (const until = Date.now() + ms; Date.now() < until; await sleep(50)) if (said.includes(word)) return true;
  throw new Error(`the probe never said ${word}\n${said}\n${docker(['logs', `${ID}-web`]).stderr.slice(-2000)}`);
};
await line('STUB UP');

// As the deploy workflow sets it: a port Google chooses, and the run-time names.
const env = {
  PORT: '8080', SITE_ORIGIN: SITE, SUPABASE_SERVICE_ROLE_KEY: 'stub-service', ANTHROPIC_API_KEY: 'stub', ANTHROPIC_BASE_URL: 'http://stub:54321/ai',
  INGESTION_SERVICE_URL: 'http://stub:54321/ingestion', INGESTION_TOKEN: 'stub', PADDLE_WEBHOOK_SECRET: 'whsec_stub',
};
must(['run', '-d', '--name', `${ID}-web`, '--network', ID, '--network-alias', 'web', '--memory', '2g', '--cpus', '1',
  ...Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]), IMAGE]);

const inside = (...cmd) => docker(['exec', `${ID}-web`, ...cmd]).stdout.trim();
check('the server runs as an ordinary user that cannot change its own files', inside('id', '-un') === 'node' && inside('sh', '-c', 'test -w /app/server.js || echo no') === 'no');
check('node is the process Google tells to stop', inside('readlink', '/proc/1/exe').endsWith('/node'));
check('no .env file is in the image', docker(['run', '--rm', '--entrypoint', 'sh', IMAGE, '-c', 'find / -name ".env*" -not -path "/proc/*" -not -path "/sys/*" 2>/dev/null']).stdout.trim() === '');
check('sharp makes a JPEG with the library in the image', Number(inside('node', '-e', "require('sharp')({create:{width:9,height:9,channels:3,background:'red'}}).jpeg().toBuffer().then(b=>console.log(b.length))")) > 100);
check('the two sample files are in the image', inside('sh', '-c', 'ls data/sample-file/*.pdf | wc -l') === '2');

await line('PROBED', 120_000);
// An answer is half written, and a page view is being stored (the stub holds
// it 3 s), when Google says stop.
const t1 = Date.now();
must(['stop', '-t', '10', `${ID}-web`]);
const took = Date.now() - t1;
const code = must(['inspect', '-f', '{{.State.ExitCode}}', `${ID}-web`]);
check('told to stop, it finishes the work begun after an answer, then leaves by itself', code === '0' && took > 1500 && took < 9500, `exit ${code} after ${took} ms`);
await line('ENDED', 15_000);
console.log(said.split('\n').filter((l) => /^ {2}(OK|FAIL)|^ {8}/.test(l)).join('\n'));
pass += (said.match(/^ {2}OK /gm) ?? []).length;
for (const [, name] of said.matchAll(/^ {2}FAIL {2}(.+)$/gm)) failures.push(name);

end();
console.log(failures.length ? `\nFAIL: ${failures.length} of ${pass + failures.length}\n  ${failures.join('\n  ')}` : `\nPASS: ${pass} checks on the image (${Math.round((Date.now() - t0) / 1000)} s)`);
if (PLANT) {
  const caught = failures.some((f) => f.startsWith("sign-in's callback returns to")) && failures.some((f) => f.startsWith('a confirmation link'));
  console.log(caught ? 'plant caught: with request.url back, the proof fails' : 'THE PLANT WAS NOT CAUGHT');
  process.exit(caught ? 0 : 1);
}
process.exit(failures.length ? 1 : 0);
