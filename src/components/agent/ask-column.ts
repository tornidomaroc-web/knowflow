/**
 * THE ASK SCREEN'S HEIGHT, IN ONE PLACE (big item 10, Ask follow-up 2).
 *
 * The Ask screen is the one dashboard screen with a definite height: the page
 * is exactly one viewport tall and only the conversation scrolls inside it
 * (dashboard/agent/page.tsx says why). That height is the viewport less what
 * DashboardShell's <main> pads around it, so it must change whenever the
 * padding does. It used to be written out five times (the page, three design
 * previews, the loading skeleton); the previews and the skeleton are what
 * design-c proves, so a copy that drifted made the proof read a screen that
 * production no longer drew.
 *
 * THE SUBTRACTION. Below md, <main> is `pb-[calc(6.5rem+env(safe-area-inset-bottom))]`,
 * and its top is `pt-[calc(0.5rem+env(safe-area-inset-top))]` inside the app
 * (no top bar) or `pt-[calc(4.5rem+env(safe-area-inset-top))]` on the web (its
 * 3.5rem top bar plus a breath). Subtracting exactly those makes the document
 * exactly 100dvh tall. From md up `md:p-8` wins outright, so 4rem.
 *
 * iOS 15.0 TO 15.3 (the app's deployment target is 15.0) do not parse `dvh`:
 * the declaration is dropped and the column would grow with the conversation,
 * so the whole page scrolled. globals.css gives those versions the same sum
 * on `100vh` under `@supports not (height: 1dvh)`, keyed on `data-kf-ask-col`.
 *
 * Tailwind reads class names from the source text, so these strings stay
 * literal here (src/components is in tailwind.config.ts `content`).
 */
export const ASK_COLUMN_CLASS = {
  native: 'flex flex-col h-[calc(100dvh-0.5rem-6.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] md:h-[calc(100dvh-4rem)]',
  web: 'flex flex-col h-[calc(100dvh-4.5rem-6.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] md:h-[calc(100dvh-4rem)]',
} as const;
