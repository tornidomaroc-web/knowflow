import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';
import { platformFromHeaders } from '@/lib/platform';
import {
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  defaultLocale,
  locales,
  type Locale,
} from '@/lib/i18n';

/**
 * WHERE A VISIT WITHOUT A LOCALE GOES (register #83 (a) and (c)).
 *
 * 1. The cookie the student's last visit wrote, because a language they chose
 *    outranks one the browser guesses.
 * 2. `Accept-Language`, first tag, for a first visit.
 * 3. `defaultLocale`, which is Arabic and is read from `@/lib/i18n` rather than
 *    restated here: this file and that one said different things for a year.
 */
function getLocale(request: NextRequest): Locale {
  const remembered = request.cookies.get(LOCALE_COOKIE)?.value;
  if (locales.includes(remembered as Locale)) return remembered as Locale;
  const acceptLang = request.headers.get('accept-language') ?? '';
  const preferred = acceptLang.split(',')[0].trim().substring(0, 2).toLowerCase();
  return locales.includes(preferred as Locale) ? (preferred as Locale) : defaultLocale;
}

/**
 * WHETHER THIS REQUEST IS A PAGE THE STUDENT OPENED (register #136).
 *
 * Only a GET that loads a document may write `kf-locale`. Everything else that
 * reaches a locale path is the browser or the router acting on its own:
 *
 * - Next's router. Every `<Link>` in the viewport is prefetched, so an Arabic
 *   page holding a link to `/en` answered that prefetch with `kf-locale=en`
 *   (measured on production, 2026-09-29). Client navigations are not a reliable
 *   signal either way: a static page's payload is prerendered, the router keeps
 *   it for five minutes (`X-Nextjs-Stale-Time: 300`) and a click inside that
 *   window sends no request at all. That is why every link that crosses
 *   languages is a plain `<a>` (a document load) and not a `<Link>`.
 *   THE ROUTER'S OWN HEADERS ARE INVISIBLE HERE. Next's middleware adapter
 *   deletes `RSC`, `Next-Router-Prefetch`, `Next-Router-State-Tree` and
 *   `Next-Router-Segment-Prefetch` (its `FLIGHT_HEADERS`) and the `_rsc` query
 *   before this file runs (`next/dist/server/web/adapter.js`). The first #136
 *   guard tested them and was dead on production. What survives is what the
 *   BROWSER sets: the router's `fetch` goes out as `Sec-Fetch-Dest: empty` with
 *   no `text/html` in its `Accept`; a page load is `Sec-Fetch-Dest: document` with an `Accept`
 *   that names `text/html`. A page cannot forge `Sec-Fetch-*`. Browsers older
 *   than the header (Safari before 16.4) are judged by `Accept` alone.
 * - `Sec-Purpose` / `Purpose` / `X-Purpose` / `X-Moz`: the browser's own
 *   prefetch, prerender and link-preview requests, which are documents too.
 * - Anything but GET: a server action posts to the page it is on and chooses
 *   nothing.
 */
function isPageLoad(request: NextRequest): boolean {
  if (request.method !== 'GET') return false;
  const h = request.headers;
  const dest = h.get('sec-fetch-dest');
  const isDocument = dest ? dest === 'document' : /\btext\/html\b/i.test(h.get('accept') ?? '');
  if (!isDocument) return false;
  const purpose = ['sec-purpose', 'purpose', 'x-purpose', 'x-moz'].map((n) => h.get(n) ?? '').join(' ');
  return !/prefetch|prerender|preview/i.test(purpose);
}

/**
 * The prerendered pages that have an app twin under `/<locale>/native/`.
 * Exactly the files in `src/app/[locale]/native/`; `verify-platform-gate.mjs`
 * holds the two lists equal.
 */
const NATIVE_TWINS = new Set(['/login', '/signup', '/about', '/contact', '/privacy', '/terms', '/refund']);

/** The locale a path carries, or null. */
function pathLocale(pathname: string): Locale | null {
  return locales.find((l) => pathname.startsWith(`/${l}/`) || pathname === `/${l}`) ?? null;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const locale = pathLocale(pathname);

  // 0. `/app`, THE ONE ADDRESS WITHOUT A LOCALE THAT IS A PAGE (2026-12-14).
  //    A Meta ad points at tryknowflow.com/app and its reviewer and crawler
  //    (facebookexternalhit) must be answered 200 at that address, with no
  //    hop: so it is REWRITTEN to the Arabic page (the campaign is Arabic;
  //    /en/app is the English one), never redirected by language. Nothing
  //    else runs for it: no session read (the page is public and static, and
  //    an ad's traffic should not wait on the auth server) and no language
  //    cookie (opening an ad is not choosing a language).
  //    The app's own shell is sent to the dashboard, as for the landing and
  //    /pricing below: the page invites to the App Store and to the web
  //    sign-up, and neither belongs inside the app (Apple 3.1.1(a)).
  if (pathname === '/app') {
    const url = request.nextUrl.clone();
    if (platformFromHeaders((name) => request.headers.get(name)) === 'native') {
      url.pathname = `/${getLocale(request)}/dashboard`;
      url.search = '';
      return NextResponse.redirect(url, 307);
    }
    url.pathname = '/ar/app';
    return NextResponse.rewrite(url);
  }

  // 1. i18n redirect first if no locale
  if (!locale) {
    const target = getLocale(request);
    const url = request.nextUrl.clone();
    url.pathname = pathname === '/' ? `/${target}` : `/${target}${pathname}`;
    // The app opens on `/`, and rule 2 sends its `/<locale>` to the dashboard:
    // one hop to the same place instead of two (one run less per launch).
    if (pathname === '/' && platformFromHeaders((name) => request.headers.get(name)) === 'native') {
      url.pathname = `/${target}/dashboard`;
      url.search = '';
    }
    return NextResponse.redirect(url, 307);
  }

  // 2. WHICH SHELL ASKED (src/lib/platform.ts; docs/store/STORE_PATH.md step a).
  //    The app is a native shell over this site and marks every request with
  //    `KnowFlowApp/<n>` in its user agent. Three things follow, and each only
  //    TAKES something away, so a forged marker in a browser costs that
  //    browser the same and grants nothing:
  //    - the marketing root, /pricing and /app, calls to action toward a
  //      purchase outside in-app purchase (Apple 3.1.1(a)) or toward the App
  //      Store the student is already in, are sent to the dashboard,
  //      which `updateSession` bounces to /login without a session;
  //    - the prerendered pages a signed-out student meets (login, signup, the
  //      legal and marketing pages) are REWRITTEN to their `/native/` twin, a
  //      second prerendered copy without the Pricing link and the Google
  //      button. The URL stays; the response is cached at the twin's own
  //      path, so the web's cached pages are never touched and neither
  //      variant can be served to the other shell. Next forwards the RSC
  //      headers upstream on a rewrite, so the router's own fetches land on
  //      the twin too;
  //    - a direct visit to a `/native/` path without the marker gets the 404
  //      page (the twin is not a second public URL); with the marker it is
  //      served as it is.
  //    The signed-in pages read the marker themselves (`currentPlatform()`):
  //    they are rendered per request already, so nothing is cached there.
  const native = platformFromHeaders((name) => request.headers.get(name)) === 'native';
  const rest = pathname.slice(`/${locale}`.length).replace(/\/$/, '');
  if (native && (rest === '' || rest === '/pricing' || rest === '/app')) {
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/dashboard`;
    url.search = '';
    return NextResponse.redirect(url, 307);
  }
  let rewriteTo: string | null = null;
  if (native && NATIVE_TWINS.has(rest)) rewriteTo = `/${locale}/native${rest}`;
  if (!native && (rest === '/native' || rest.startsWith('/native/'))) rewriteTo = `/${locale}/native-is-not-a-page${rest}`;

  // 3. Supabase session update. A signed-out request for the dashboard goes to
  //    login, in the app and on the web alike (login first; the app's
  //    sign-up-first rule of activation fix 3 and its kf-seen mark are gone).
  let response = await updateSession(request);
  if (rewriteTo && !response.headers.has('location')) {
    const url = request.nextUrl.clone();
    url.pathname = rewriteTo;
    const rewritten = NextResponse.rewrite(url, { request: { headers: request.headers } });
    for (const c of response.cookies.getAll()) rewritten.cookies.set(c);
    response = rewritten;
  }

  // 4. Remember the language of the page being opened. Every page carries its
  //    locale in the path, so the switcher needs no client code and no route of
  //    its own: following its link is the choice, and this line is the memory.
  //    Written only when it changes, so an ordinary page view sets no cookie,
  //    and only on a page load, so a prefetch never chooses for the student.
  if (isPageLoad(request) && request.cookies.get(LOCALE_COOKIE)?.value !== locale) {
    response.cookies.set(LOCALE_COOKIE, locale, {
      path: '/',
      maxAge: LOCALE_COOKIE_MAX_AGE,
      sameSite: 'lax',
    });
  }
  return response;
}

/**
 * `icon` AND `apple-icon` ARE IN THIS LIST BECAUSE WITHOUT THEM THE FAVICON IS A
 * 404, AND THE BUILD CANNOT TELL YOU THAT.
 *
 * Next serves the generated metadata images at the ROOT — `/icon` and
 * `/apple-icon` — and emits `<link rel="icon" href="/icon?…">` into every page.
 * Neither path contains a dot, so the `.*\..*` escape hatch below does not catch
 * them, and the i18n redirect above rewrote them to `/en/icon` and
 * `/en/apple-icon`, which do not exist. Measured on the PR preview: `/icon`
 * returned a 307 to `/en/icon` and then a 404, while `/en/opengraph-image`
 * returned a real 1200x630 PNG — because that one already carried a locale
 * prefix. The build output was clean and every meta tag was correct; the icons
 * still did not load. This is the one defect in the change that only a deployed
 * request could find.
 *
 * They belong in exactly this group: `favicon.ico`, `robots.txt` and
 * `sitemap.xml` are already here, and these are the same thing — root-level
 * metadata files that are not localised and must never be redirected.
 *
 * KNOWN AND ACCEPTED, since the next reader will spot it: these are prefix
 * alternatives, so a future `/icons/…` route would also skip the middleware.
 * Every other entry in this list has the same looseness (`api` already excludes
 * `/apifoo`), and tightening one while leaving the rest would be misleading.
 *
 * THE DASHBOARD HAS ITS OWN TWO ENTRIES: A PREFETCH FROM INSIDE IT DOES NOT RUN
 * THIS FILE (Vercel CPU, 2027-01-02). Every tab and subject row on the screen is
 * prefetched, about half of all requests, and each ran the middleware with its
 * call to the auth server to hand out a loading skeleton. Such an answer holds
 * no page, no layout and no student's data (a route without a `loading.tsx`
 * sends the route's name only), and the tap that follows is a request of its
 * own that runs all of this.
 * - The prefetch must come from a dashboard page (`next-url`). From outside, the
 *   dashboard's LAYOUT is rendered, and a session refreshed there cannot be
 *   saved (src/lib/supabase/server.ts), so that prefetch still comes here first.
 * - The two entries exclude each other, so no request can match both. If either
 *   header is missing or unreadable, the middleware runs, as it always did.
 * - Only the matcher can tell: Next removes the router's headers before the code
 *   above runs (see `isPageLoad`).
 * Each entry stays on one line. Held by scripts/verify-prefetch-cost.mjs.
 */
export const config = {
  matcher: [
    '/',
    '/((?!api|_next/static|_next/image|favicon.ico|icon|apple-icon|robots.txt|sitemap.xml|(?:ar|en)/dashboard(?:/|$)|.*\\..*).*)',
    { source: '/((?:ar|en)/dashboard(?:/[^.]*)?)', missing: [{ type: 'header', key: 'next-router-prefetch' }] },
    { source: '/((?:ar|en)/dashboard(?:/[^.]*)?)', has: [{ type: 'header', key: 'next-router-prefetch' }], missing: [{ type: 'header', key: 'next-url', value: '/(?:ar|en)/dashboard(?:/.*)?' }] },
  ],
};
