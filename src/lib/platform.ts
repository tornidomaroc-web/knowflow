/**
 * WHICH SHELL IS ASKING, AND WHAT MAY BE SHOWN TO IT (Apple 3.1.1(a) and 4.8;
 * `docs/store/STORE_PATH.md` step a; PIVOT_PLAN.md §8).
 *
 * Apple's rule, verbatim in §8: outside the US storefront an app "may not
 * include buttons, external links, or other calls to action that direct
 * customers to purchasing mechanisms other than in-app purchase". Morocco and
 * the Gulf are not the US storefront. So inside the app there is no Upgrade
 * button, no link to /pricing, and no "Pro has higher limits" sentence in a
 * refusal. The Google sign-in button is hidden there too, because Google
 * refuses OAuth inside an embedded web view and native sign-in is a later
 * step. The web keeps all of them.
 *
 * ONE MARKER, READ AT REQUEST TIME. The app is a native shell that loads
 * tryknowflow.com, so the server serves both shells from one build and can
 * only tell them apart per request. The shell appends `KnowFlowApp/<n>` to
 * its web view's user agent (Capacitor `appendUserAgent`, step b), and every
 * request the web view makes, document loads and fetches alike, carries it.
 * `x-kf-platform: native` is honoured as well, for a client that sets it.
 *
 * THE MARKER ONLY REMOVES. Anyone can forge a user agent or a header, so the
 * native answer must grant nothing: no entitlement, no limit, no auth, no
 * different data. It is consumed by exactly two predicates below and by the
 * middleware's redirect of the marketing root and /pricing to the dashboard,
 * and every consumer HIDES something the web would show. A forged marker in
 * a normal browser hides that browser's own upgrade links and Google button
 * and nothing else. `scripts/verify-platform-gate.mjs` holds this: for every
 * gated surface, what the native variant renders is a subset of the web
 * variant.
 *
 * FAIL TOWARD THE WEB. An absent or unknown marker is `'web'`, which shows the
 * links: the web app is the product today, and a bug that hid Upgrade from
 * every web student would cost revenue silently, while the app sets its
 * marker explicitly and the gate script checks the reading.
 *
 * CACHING. A page whose output depends on the marker must never be cached
 * under a key both shells share. Two cases, two mechanisms:
 *
 * - THE SIGNED-IN PAGES are rendered per request already (they read the
 *   session cookie), so they read the marker themselves through
 *   `currentPlatform()` (`src/lib/platform-server.ts`) and nothing is cached.
 * - THE PRERENDERED PAGES a signed-out student meets (login, signup, the
 *   legal and marketing pages) stay prerendered and on the CDN for the web,
 *   untouched. Each has a TWIN under `src/app/[locale]/native/`, a second
 *   prerendered copy of the same page under a layout that hides the Pricing
 *   link and hands `'native'` to the Google button; the middleware rewrites
 *   an app request to the twin, so the two variants live at two paths and
 *   two cache keys, and the browser URL stays the same. No page there reads
 *   the request, which `scripts/verify-platform-gate.mjs` enforces, and the
 *   CDN is never asked to vary on a header, which Vercel would not honour.
 *
 * The proof is on production, not in a unit test: `STORE_PATH.md` and Section
 * 7 record the headers read for both variants and a web request made right
 * after an app request.
 */
export type Platform = 'web' | 'native';

/** The request header a client may set. */
export const PLATFORM_HEADER = 'x-kf-platform';

/**
 * The token the shell appends to its user agent, followed by a version:
 * `KnowFlowApp/1`. Step b sets `appendUserAgent: 'KnowFlowApp/1'` in the
 * Capacitor config and nothing else on the server has to change.
 */
export const NATIVE_USER_AGENT_TOKEN = 'KnowFlowApp';
const NATIVE_USER_AGENT = /\bKnowFlowApp\/\d/;

export function resolvePlatform(value: unknown): Platform {
  return value === 'native' ? 'native' : 'web';
}

/**
 * The one reading. `get` is `Headers.get` or anything shaped like it, so the
 * middleware, a route handler, a server component (through `headers()`) and
 * a proof script all read the same way.
 */
export function platformFromHeaders(get: (name: string) => string | null | undefined): Platform {
  if (get(PLATFORM_HEADER) === 'native') return 'native';
  if (NATIVE_USER_AGENT.test(get('user-agent') ?? '')) return 'native';
  return 'web';
}

export function platformFromRequest(request: { headers?: { get(name: string): string | null } }): Platform {
  // Defensive on purpose: a real Request always has headers, but the route
  // proofs (`scripts/verify-*.mjs`) drive the real handlers with a literal
  // `{ json() }` and must keep working; a request with no headers is simply
  // the web.
  const headers = request?.headers;
  if (!headers || typeof headers.get !== 'function') return 'web';
  return platformFromHeaders((name) => headers.get(name));
}

/**
 * Whether a purchase link or an upgrade sentence may be shown. Every gated
 * surface asks this and nothing else reads the platform for it. The argument
 * is required: there is no build-time default any more, so a caller cannot
 * pick up a stale answer by omission.
 */
export function purchaseLinksAllowed(platform: Platform): boolean {
  return platform === 'web';
}

/**
 * THE SHELL'S VERSION, `<n>` in `KnowFlowApp/<n>`: 0 on the web (no marker),
 * and 1 for a client that only sets `x-kf-platform: native` (it names no
 * version, so it gets what the first shell got).
 *
 * The version exists for ONE reason so far: the camera. Build 8 (1.0, the
 * shell on the App Store, `KnowFlowApp/1`) carries no
 * `NSCameraUsageDescription`, and iOS ends an app that opens the camera
 * without one. A page served to that shell must therefore never offer the
 * camera; only a shell that declares the text (`KnowFlowApp/2` onward,
 * ios/App/App/Info.plist) may. The web keeps the file tile alone.
 *
 * THIS ONE READING ADDS A CONTROL, where the others remove one (the header
 * comment above). What it adds is a tile that photographs pages and calls
 * POST /api/page-read, a route every signed-in session may already call with
 * the same checks; a forged `KnowFlowApp/2` in a browser gains a button and
 * nothing the server would not give it anyway. No entitlement, limit or data
 * depends on it. `scripts/verify-camera-screen.mjs` holds the readings.
 */
const NATIVE_SHELL_VERSION = /\bKnowFlowApp\/(\d{1,4})(?!\d)/;

export function shellVersionFromHeaders(get: (name: string) => string | null | undefined): number {
  const m = NATIVE_SHELL_VERSION.exec(get('user-agent') ?? '');
  if (m) return Number(m[1]);
  return get(PLATFORM_HEADER) === 'native' ? 1 : 0;
}

/** The first shell that declares the camera's permission text. */
export const CAMERA_SHELL_VERSION = 2;

/** Whether the camera tile may be offered: the app, from shell 2 on. Never the web. */
export function cameraAllowed(shellVersion: number): boolean {
  return Number.isInteger(shellVersion) && shellVersion >= CAMERA_SHELL_VERSION;
}

/**
 * CAMERA FIRST ON THE EMPTY HOME: the iOS app only, from the camera's shell on
 * (src/components/dashboard/ScanFirst.tsx). The Android shell sends
 * `KnowFlowApp/2` too and keeps the home it has, so the user agent is asked
 * for both. An iPad may call itself a Macintosh; it is not Android, and the
 * marker already says it is the app. Like the camera tile it adds a button and
 * grants nothing: the route behind it makes the same checks for everyone.
 */
export function cameraFirstFromHeaders(get: (name: string) => string | null | undefined): boolean {
  return cameraAllowed(shellVersionFromHeaders(get)) && !/\bAndroid\b/i.test(get('user-agent') ?? '');
}

/**
 * THE FIRST SHELL THAT MAY SELL PRO (iOS 1.1, item 4d, app half). Build 9 is
 * the 1.1 submission and carries the camera AND the in-app purchase, so the
 * gate is the camera's: `KnowFlowApp/2`. Build 8 (`KnowFlowApp/1`, 1.0 on the
 * App Store) has no StoreKit code and must never be shown a paywall, and the
 * web never is (it sells through Paddle on /pricing).
 *
 * LIKE THE CAMERA, THIS ADDS A CONTROL, AND THE SHELL VERSION IS NOT ENOUGH ON
 * ITS OWN. The Android shell sends `KnowFlowApp/2` too, and Google Play's
 * billing rules forbid offering Apple's purchase there (there is none to
 * offer). So every purchase control also hides itself unless the native
 * `KnowFlowStore` plugin answers in this web view (`src/lib/iap/bridge.ts`),
 * and that plugin exists only in the iOS shell. A forged `KnowFlowApp/2` in a
 * browser therefore gains nothing: no plugin, no button, and the server grants
 * Pro only to a signed Apple transaction (`/api/apple/iap/verify`).
 */
export const IAP_SHELL_VERSION = 2;

/** Whether this shell may be offered Pro through the App Store: shell 2 on. Never the web. */
export function iapAllowed(shellVersion: number): boolean {
  return Number.isInteger(shellVersion) && shellVersion >= IAP_SHELL_VERSION;
}

/**
 * Whether the Google sign-in button may be shown. Hidden in the app until
 * native sign-in ships (STORE_PATH.md S1): Google refuses OAuth inside an
 * embedded web view, so the button would only fail there.
 */
export function googleSignInAllowed(platform: Platform): boolean {
  return platform === 'web';
}
