/**
 * The files that would deploy the web app to Cloud Run, read as text:
 *   - the deploy starts by hand, on main, by the owner, and by nothing else;
 *   - every environment name the app reads is carried there. A name added to
 *     src/ and forgotten here would be missing on Cloud Run alone, silently.
 *
 *   node scripts/cloud-run/verify-deploy-files.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8').replaceAll('\r\n', '\n');
const failures = [];
const check = (name, ok, seen = '') => { console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${ok ? '' : ` ${seen}`}`); if (!ok) failures.push(name); };

const flow = read('.github/workflows/cloud-run-deploy.yml');
const setup = read('scripts/cloud-run/setup.sh');
const docker = read('Dockerfile');

const triggers = (text) => [.../^on:\n((?: .*\n|\n)+)/m.exec(text)[1].matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]).join();
check('the deploy has one trigger, workflow_dispatch', triggers(flow) === 'workflow_dispatch', triggers(flow));
check('  (a push added to it would be seen)', triggers(flow.replace('\non:\n', '\non:\n  push:\n')) === 'push,workflow_dispatch');
check('it runs on main, for the owner', flow.includes("if: ${{ github.ref == 'refs/heads/main' && github.actor_id == github.repository_owner_id }}"));
check('Google holds the same rule', ['assertion.repository_id==', 'assertion.actor_id==', "assertion.event_name=='workflow_dispatch'", '$REPO/$WORKFLOW@refs/heads/main'].every((s) => setup.includes(s)) && setup.includes('WORKFLOW=.github/workflows/cloud-run-deploy.yml'));
check('a deploy that returns sign-in to the temporary address is refused once the domain is here', /if \[ "\$STAGE" = temporary \]; then\n\s+if curl [^\n]+x-kf-build[^\n]+; then[\s\S]{0,200}exit 1/.test(flow));
check('no key is kept in GitHub', !/secrets\.|credentials_json/.test(flow));
check('every action is pinned to a commit', [...flow.matchAll(/uses: (\S+)/g)].every(([, u]) => /@[0-9a-f]{40}$/.test(u)));
check('the processor stays on after an answer', flow.includes('--no-cpu-throttling') && flow.includes('--min=1'));

const names = new Set();
for (const f of readdirSync(join(ROOT, 'src'), { recursive: true })) {
  if (!/\.(ts|tsx)$/.test(f)) continue;
  for (const [, n] of read(join('src', f)).matchAll(/\benv\??\.([A-Z][A-Z0-9_]{3,})/g)) names.add(n);
}
// Set by the image or the deploy itself, or read only for a log line.
const OWN = new Set(['NODE_ENV', 'VERCEL_ENV', 'VERCEL_URL', 'VERCEL_BRANCH_URL', 'VERCEL_REGION', 'SITE_ORIGIN', 'NEXT_PUBLIC_SITE_URL']);
const list = (name) => new RegExp(`^${name}=\\(\\n([\\s\\S]*?)\\n\\)`, 'm').exec(setup)[1].split(/\s+/).filter(Boolean).map((n) => n.replace('?', ''));
const secrets = list('SECRETS');
const plain = list('PUBLIC_VALUES');
const missing = [...names].filter((n) => !OWN.has(n) && !secrets.includes(n) && !plain.includes(n));
check(`the ${names.size} names the app reads are all carried`, names.size > 20 && missing.length === 0, missing.join());
check('and none is asked for that it does not read', [...secrets, ...plain].every((n) => names.has(n)), [...secrets, ...plain].filter((n) => !names.has(n)).join());
check('the deploy hands over the same secrets', /for n in ([A-Z_ ]+); do secrets/.exec(flow)[1] === secrets.join(' '));
check('the image takes every public value', plain.filter((n) => n.startsWith('NEXT_PUBLIC_')).every((n) => docker.includes(`ARG ${n}\n`)));

console.log(failures.length ? `\nFAIL: ${failures.length}` : '\nPASS');
process.exit(failures.length ? 1 : 0);
