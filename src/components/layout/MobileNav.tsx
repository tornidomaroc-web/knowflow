'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui';
import { ENDONYM, otherLocale, switchLocaleHref, type Locale } from '@/lib/i18n';
import type { Platform } from '@/lib/platform';
import { getNavItems, isNavActive, type NavLabels } from './nav-items';
import { SignOutButton } from './SignOutButton';
import { ThemeToggle } from './ThemeToggle';
import { TAB_ICONS } from './tab-icons';
import { usePendingNav } from './use-pending-nav';

/**
 * Mobile navigation (below md). The bottom tab bar floats above the home
 * indicator as a clay pill bar (design "C", 2026-11-03): filled clay glyphs
 * (tab-icons.tsx), the active tab a gold clay pill with ink text; labels
 * under every glyph. Inside the app there is NO top bar: a
 * web pattern (account, language and theme buttons on every screen) that
 * read as a website in a shell (App Review 4.2); those three live in Settings.
 * The web keeps its slim top bar, which is its own navigation.
 *
 * Both bars pad by their safe-area inset, which is non-zero only because the
 * viewport is `viewport-fit=cover` (register #96). Row order and edges mirror
 * automatically under dir="rtl".
 */
export function MobileNav({
  isPro,
  locale,
  labels,
  platform = 'web',
  activeNav,
}: {
  userEmail: string;
  isPro?: boolean;
  locale: Locale;
  labels: NavLabels & { signOut: string };
  platform?: Platform;
  /** The design previews name the active tab (their paths are not under /dashboard). */
  activeNav?: string;
}) {
  // Item 4j: `current` is the tapped tab's href from the tap until the screen
  // commits, then the pathname (use-pending-nav.ts).
  const { pathname, current, start } = usePendingNav();
  const items = getNavItems(locale, labels);
  const native = platform === 'native';

  return (
    <>
      {!native && (
        /* The top bar runs under the notch: `viewport-fit=cover` (src/lib/viewport.ts)
           makes the inset real, and the bar grows by it so its content stays
           below the sensors. Register #96, corrected. */
        <header
          className="kf-topbar fixed inset-x-0 top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between border-b border-border bg-surface px-4 pt-[env(safe-area-inset-top)] md:hidden"
        >
          {/* Step Redesign-3: 44 pt tall, as every control (the render audit found 28).
              dir="ltr": as a flex box its two halves are flex items, and the
              Arabic page's row direction read them as "FlowKnow" (the first
              render of this change). The wordmark is Latin in both languages. */}
          <Link href={`/${locale}/dashboard`} dir="ltr" className="inline-flex min-h-[2.75rem] items-center text-lg font-bold tracking-tight text-foreground">
            Know<span className="text-primary">Flow</span>
          </Link>
          <div className="flex items-center gap-2">
            {/* Register #83 (b): the language switch, in the top bar so it is
                reachable from every screen without opening a menu. 44px tall.
                A plain `<a>`, so the switch is a page load the middleware
                remembers (register #136). */}
            <a
              href={switchLocaleHref(locale, pathname)}
              lang={otherLocale(locale)}
              className="inline-flex min-h-[2.75rem] items-center rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {ENDONYM[otherLocale(locale)]}
            </a>
            <ThemeToggle
              variant="icon"
              labels={{ appearance: labels.appearance, dark: labels.themeDark, light: labels.themeLight }}
            />
            {isPro && <Badge>PRO</Badge>}
            <SignOutButton locale={locale} label={labels.signOut} iconOnly />
          </div>
        </header>
      )}
      {/* Step Redesign-3: the app has no top bar, so the page scrolled under the
          status bar and its text ran into the clock (ios-signed-in run
          38397283151, ar-settings-bottom). A scrim the height of the top inset,
          the ground fading out below it, as iOS does under a large title.
          Paint only; zero tall where there is no inset (the web, a desktop).
          Big item 10, Ask follow-up 2: the fade is 0.5rem, the breath main now
          leaves under the inset, so it ends where a screen's first line starts. */}
      {native && <div aria-hidden="true" className="kf-topfade pointer-events-none fixed inset-x-0 top-0 z-30 h-[calc(env(safe-area-inset-top)+0.5rem)] md:hidden" />}
      {/* The ground fades in under the floating bar, so rows do not show
          through around it. Paint only, under the bar's layer. */}
      <div aria-hidden="true" className="kf-tabfade pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[calc(7rem+env(safe-area-inset-bottom))] md:hidden" />
      {/* Design "C" (2026-11-03): a clay pill bar of four equal cells, filled
          clay glyphs, the active tab a gold clay pill with ink text. */}
      <nav
        aria-label={labels.dashboard}
        className="kf-tabbar fixed inset-x-3.5 z-30 grid h-[4.25rem] grid-cols-4 gap-1 rounded-[1.75rem] p-[7px] md:hidden"
        style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
      >
        {items.map((item) => {
          const active = activeNav ? item.key === activeNav : isNavActive(current, item);
          const Icon = TAB_ICONS[item.key as keyof typeof TAB_ICONS];
          return (
            <Link
              key={item.key}
              href={item.href}
              onNavigate={() => start(item.href)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-[3.375rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] px-1 text-xs transition-colors',
                active ? 'kf-tab-active font-bold' : 'font-medium text-muted-foreground',
              )}
            >
              <Icon active={active} width={26} height={26} />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
