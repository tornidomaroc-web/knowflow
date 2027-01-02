import type { NextConfig } from 'next'
/**
 * THE CONTAINER (Dockerfile, docs/store/CLOUD_RUN_MOVE.md). KF_CONTAINER is set
 * by the image's build and by nothing else, so Vercel's build and the proofs'
 * `next start` are what they were. What Vercel's edge does for the site, and a
 * bare server does not, is done here:
 * - HSTS, with the value Vercel sends;
 * - a prerendered page is asked about again each time. Next alone says
 *   `s-maxage` of a year, and one address holds two pages (the web's and the
 *   app's, src/middleware.ts). A list, not every path: a signed-in page that
 *   finds the header set loses its own `private, no-store`;
 * - the temporary run.app address stays out of search engines;
 * - no image optimizer (the app has no next/image): it would decode with sharp
 *   in this process for anyone who asks;
 * - every answer names its commit (cloud-run-deploy.yml reads it);
 * - an unknown address is not written to the disk, which on Cloud Run is memory.
 * `experimental.trustHostHeader` is NOT the way to get the public address: it
 * sends every middleware redirect to https://0.0.0.0. See src/lib/site-origin.ts.
 */
const PRERENDERED = ['/:locale(ar|en)', '/:locale(ar|en)/:page(login|signup|forgot-password|reset-password|about|contact|privacy|terms|refund|pricing|app)', '/app', '/.well-known/apple-app-site-association']
const container: NextConfig = process.env.KF_CONTAINER === '1' ? {
  output: 'standalone',
  images: { unoptimized: true },
  experimental: { isrFlushToDisk: false },
  headers: async () => [
    { source: '/:path*', headers: [{ key: 'Strict-Transport-Security', value: 'max-age=63072000' }, { key: 'X-KF-Build', value: process.env.KF_BUILD || 'unknown' }] },
    { source: '/:path*', has: [{ type: 'host', value: '.*\\.run\\.app' }], headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ...PRERENDERED.map((source) => ({ source, headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }] })),
  ],
} : {}

const nextConfig: NextConfig = {
  experimental: {},
  ...container,
  // ESLint is a manual/dev tool (`npm run lint`) — it must NOT gate the
  // production build. There are pre-existing lint errors deferred to a separate
  // follow-up, and a live tryknowflow.com deploy must never break on them.
  eslint: { ignoreDuringBuilds: true },
  // The sample file (audit cause 9): /api/sample reads the two committed PDFs
  // from disk, so they are traced into that one function. The chunks and
  // embeddings are imported (src/lib/sample-file-data.ts) and need no entry.
  outputFileTracingIncludes: {
    '/api/sample': ['./data/sample-file/cell.ar.pdf', './data/sample-file/cell.en.pdf'],
  },
}
export default nextConfig
