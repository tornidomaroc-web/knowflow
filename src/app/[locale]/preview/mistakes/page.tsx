import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
// `useTranslation` is a plain dictionary lookup, not a React hook (register #25
// tracks the rename); named for what it is here, so an async server page can
// call it without tripping react-hooks/rules-of-hooks.
import { Locale, locales, useTranslation as dictionaryFor } from '@/lib/i18n'
import { resolvePlatform } from '@/lib/platform'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { PlatformProvider } from '@/components/platform/PlatformProvider'
import { MistakesSession } from '@/components/mistakes/MistakesSession'
import { MISTAKES_FIXTURE } from './fixture'

/**
 * DESIGN PREVIEW for today's review of past mistakes (G3 PR 2), the screen the
 * home's "Today's review" card opens. The real component in the real chrome,
 * with literal questions (./fixture.ts) and NO Supabase client: nothing here can
 * read or write a student's data. design-c renders it, and answers the grading
 * route in the browser (scripts/design-c/mistakes.mjs) for the result view.
 *
 * `?view=empty`: no question due, the empty state. Otherwise three questions,
 * two in the page's language and one in the other.
 *
 * Gated off production exactly like /preview/student-home.
 */
export const metadata: Metadata = {
  title: "Today's review: design preview",
  robots: { index: false, follow: false },
}

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

export default async function MistakesPreview({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ view?: string; platform?: string }>
}) {
  if (process.env.VERCEL_ENV === 'production') notFound()

  const { locale } = await params
  if (!locales.includes(locale as Locale)) notFound()
  const safeLocale = locale as Locale
  const t = dictionaryFor(safeLocale)
  const { view, platform: rawPlatform } = await searchParams
  const platform = resolvePlatform(rawPlatform)
  const items = view === 'empty' ? [] : MISTAKES_FIXTURE[safeLocale].map((x) => ({ ...x, options: [...x.options] }))

  return (
    <PlatformProvider platform={platform}>
      <DashboardShell
        platform={platform}
        activeNav="dashboard"
        locale={safeLocale}
        email="student@example.com"
        isPro={false}
        labels={{
          dashboard: t.dashboard.nav.dashboard,
          knowledge: t.dashboard.nav.knowledge,
          agent: t.dashboard.nav.agent,
          settings: t.dashboard.nav.settings,
          appearance: t.nav.appearance,
          themeDark: t.nav.themeDark,
          themeLight: t.nav.themeLight,
          signOut: t.dashboard.nav.signOut,
        }}
      >
        <MistakesSession items={items} locale={safeLocale} homeHref={`/${safeLocale}/dashboard`} />
      </DashboardShell>
    </PlatformProvider>
  )
}
