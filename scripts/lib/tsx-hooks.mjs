/**
 * Module hooks that let a proof script import the app's REAL .ts and .tsx
 * files under plain `node`, with no bundler and no app running.
 *
 * - `@/…` and relative specifiers resolve to `src/**.ts`, `.tsx`, or a folder's
 *   `index.ts`, exactly as the newer proofs do inline.
 * - `.tsx` is transpiled on load with the project's own `typescript` package
 *   (`jsx: react-jsx`), which is the one dependency `--experimental-strip-types`
 *   lacks: it strips types but does not understand JSX.
 * - `next/link` is a plain `<a>`; `next/navigation` gives `usePathname` a
 *   fixed path; `next/headers` loads and throws when called. A proof that needs another stub passes it in `stubs`.
 *
 * Usage:
 *   import { installTsxHooks } from './lib/tsx-hooks.mjs';
 *   installTsxHooks(ROOT, { '@/lib/supabase/client': `export function createClient(){…}` });
 */
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const inline = (src) => 'data:text/javascript,' + encodeURIComponent(src);

const NEXT_LINK = `
import { createElement } from 'react';
export default function Link({ href, children, ...rest }) {
  const { prefetch, replace, scroll, shallow, locale, ...attrs } = rest;
  return createElement('a', { href: typeof href === 'string' ? href : String(href), ...attrs }, children);
}`;
const NEXT_NAVIGATION = `
export function usePathname() { return globalThis.__tsxHooksPathname ?? '/'; }
export function useRouter() { return { push() {}, replace() {}, refresh() {} }; }
export function useParams() { return globalThis.__tsxHooksParams ?? {}; }
export function notFound() { throw new Error('notFound'); }
export function redirect() { throw new Error('redirect'); }`;

// The plan's figures sit beside the server's reads (src/lib/rate-limit.ts): loading them needs no request, asking one would be a mistake.
const NEXT_HEADERS = `
export function cookies() { throw new Error('next/headers: no request in a proof'); }
export function headers() { throw new Error('next/headers: no request in a proof'); }`;

export function installTsxHooks(ROOT, stubs = {}) {
  const require = createRequire(pathToFileURL(resolvePath(ROOT, 'package.json')).href);
  const ts = require('typescript');
  const withTs = (base) => {
    if (/\.[a-z]+$/i.test(base)) return base;
    for (const ext of ['.ts', '.tsx']) if (existsSync(base + ext)) return base + ext;
    // A folder module may be index.ts or index.tsx (the illustrations are the latter).
    for (const idx of ['index.ts', 'index.tsx']) if (existsSync(resolvePath(base, idx))) return resolvePath(base, idx);
    return resolvePath(base, 'index.ts');
  };
  const all = { 'next/link': NEXT_LINK, 'next/navigation': NEXT_NAVIGATION, 'next/headers': NEXT_HEADERS, ...stubs };

  registerHooks({
    resolve(spec, ctx, next) {
      if (spec in all) return { url: inline(all[spec]), shortCircuit: true };
      if (spec.startsWith('@/')) {
        return { url: pathToFileURL(withTs(resolvePath(ROOT, 'src', spec.slice(2)))).href, shortCircuit: true };
      }
      if (spec.startsWith('.') && ctx.parentURL && ctx.parentURL.startsWith('file:') && !ctx.parentURL.includes('/node_modules/')) {
        return { url: pathToFileURL(withTs(resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec))).href, shortCircuit: true };
      }
      // A stub is a data: URL, which has no directory to resolve 'react' from;
      // resolve its bare imports as if it lived at the project root.
      if (ctx.parentURL && ctx.parentURL.startsWith('data:')) {
        return next(spec, { ...ctx, parentURL: pathToFileURL(resolvePath(ROOT, 'package.json')).href });
      }
      return next(spec, ctx);
    },
    load(url, ctx, next) {
      // A static image import (`import icon from '…/x.png'`, which Next turns
      // into { src, width, height }): the same shape, with the file's own path
      // as `src` and its PNG header's size, so a page that shows an image
      // renders here as it does in the build.
      if (url.startsWith('file:') && url.endsWith('.png')) {
        const b = readFileSync(fileURLToPath(url));
        const src = '/_next/static/media/' + fileURLToPath(url).split(/[\\/]/).pop();
        const value = { src, width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
        return { format: 'module', source: `export default ${JSON.stringify(value)};`, shortCircuit: true };
      }
      // An SVG import is the same shape in Next, sized from the file's own root.
      if (url.startsWith('file:') && url.endsWith('.svg')) {
        const root = readFileSync(fileURLToPath(url), 'utf8').match(/<svg[^>]*>/)[0];
        const size = (k) => Number(root.match(new RegExp(` ${k}="([\\d.]+)`))?.[1]);
        const value = { src: '/_next/static/media/' + fileURLToPath(url).split(/[\\/]/).pop(), width: size('width'), height: size('height') };
        return { format: 'module', source: `export default ${JSON.stringify(value)};`, shortCircuit: true };
      }
      // A stylesheet a page imports for itself: nothing to run.
      if (url.startsWith('file:') && url.endsWith('.css')) return { format: 'module', source: 'export default {};', shortCircuit: true };
      if (url.startsWith('file:') && url.endsWith('.tsx')) {
        const source = readFileSync(fileURLToPath(url), 'utf8');
        const { outputText } = ts.transpileModule(source, {
          fileName: fileURLToPath(url),
          compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
        });
        return { format: 'module', source: outputText, shortCircuit: true };
      }
      return next(url, ctx);
    },
  });
}
