// No regex lookbehind in any client chunk (iOS 15.0 to 16.3).
//
// The app supports iOS 15.0 (IPHONEOS_DEPLOYMENT_TARGET), and WebKit before
// iOS 16.4 has no regex lookbehind: `(?<=` and `(?<!` are a SyntaxError there.
// Next compiles a lookbehind literal into a `RegExp("...")` call at the same
// spot, so the chunk still parses and the throw comes when that line runs: a
// module-level one at load (the whole route shows "Application error"), one in
// a function when it is called. separator.ts:44-45 did exactly that on signup
// and Ask from #310 (2026-11-07) to the fix that added this gate.
//
// Run after `next build`. Reads every file under .next/static/chunks, fails on
// any `(?<=` or `(?<!` (also spelled with \x3c or \u003c for the `<`), and
// names the routes that load the chunk (app-build-manifest.json and
// build-manifest.json). Server code is never scanned: it runs on Node.
//
//   node scripts/verify-no-lookbehind.mjs [--dir .next] [--json out.json]
import { readdirSync, readFileSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const dir = opt('--dir', '.next');
const jsonOut = opt('--json', null);
const chunks = join(dir, 'static', 'chunks');

if (!existsSync(chunks)) {
  console.error(`FAIL ${chunks} does not exist: run next build first`);
  process.exit(1);
}

const files = [];
(function walk(d) {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(m?js)$/.test(name)) files.push(p);
  }
})(chunks);
if (files.length === 0) {
  console.error(`FAIL no .js file under ${chunks}`);
  process.exit(1);
}

const routesOf = new Map();
for (const m of ['app-build-manifest.json', 'build-manifest.json']) {
  const p = join(dir, m);
  if (!existsSync(p)) continue;
  const pages = JSON.parse(readFileSync(p, 'utf8')).pages ?? {};
  for (const [route, list] of Object.entries(pages)) {
    for (const f of list) {
      const key = f.replace(/\\/g, '/');
      if (!routesOf.has(key)) routesOf.set(key, []);
      routesOf.get(key).push(route);
    }
  }
}

const PATTERN = /\(\?(?:<|\\x3c|\\u003c|\\u003C)[=!]/g;
const hits = [];
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(PATTERN)) {
    const rel = relative(dir, f).split(sep).join('/');
    hits.push({
      file: rel,
      offset: m.index,
      context: text.slice(Math.max(0, m.index - 60), m.index + 60),
      routes: routesOf.get(rel) ?? [],
    });
  }
}

console.log(`scanned ${files.length} files under ${chunks}`);
for (const h of hits) {
  console.log(`FAIL ${h.file} @${h.offset}: ${JSON.stringify(h.context)}`);
  console.log(`     routes: ${h.routes.length ? h.routes.join(', ') : '(none in the manifests)'}`);
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ scanned: files.length, hits }, null, 2));
if (hits.length) {
  console.log(`FAIL ${hits.length} regex lookbehind(s) in client chunks: iOS 15.0 to 16.3 throws a SyntaxError on each`);
  process.exit(1);
}
console.log('ok   no regex lookbehind in any client chunk');
