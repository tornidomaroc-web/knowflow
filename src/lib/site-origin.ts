import { SITE_URL } from '@/lib/site';

/**
 * The address this deployment answers at, for a redirect a server writes in
 * full. From configuration, never from `request.url`: outside Vercel, Next
 * fills that with the address the server listens on (`http://0.0.0.0:3000`),
 * so a sign-in or a mail link ended on the student's own machine.
 *
 * 1. `SITE_ORIGIN`, read when the request comes: a container proven on a
 *    temporary address before tryknowflow.com points at it. The canonical
 *    links and the sitemap keep SITE_URL, which is fixed when the app is built.
 * 2. A Vercel preview has two addresses, the deployment's and the branch's, and
 *    a session belongs to one of them. `asked` chooses between the two Vercel
 *    names; it can name no third.
 * 3. SITE_URL.
 *
 * A malformed SITE_ORIGIN throws: the callback asks for this before it spends
 * the link's token.
 */
export function siteOrigin(asked?: string, env: Record<string, string | undefined> = process.env): string {
  if (env.SITE_ORIGIN) return new URL(env.SITE_ORIGIN).origin;
  if (env.VERCEL_ENV === 'preview' && env.VERCEL_URL) {
    const branch = env.VERCEL_BRANCH_URL;
    return `https://${branch && asked && new URL(asked).host === branch ? branch : env.VERCEL_URL}`;
  }
  return new URL(SITE_URL).origin;
}
