import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Locale, locales, useTranslation as dictionaryFor } from '@/lib/i18n'
import { resolvePlatform } from '@/lib/platform'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { PlatformProvider } from '@/components/platform/PlatformProvider'
import { AiConsentProvider } from '@/components/ai-consent/AiConsentProvider'
import { consentSignIn } from '@/lib/consent-events'
import { PracticeTest } from '@/components/practice/PracticeTest'
import type { PracticeFile } from '@/lib/practice/plan'

/**
 * DESIGN PREVIEW for the practice test: the real screen in the real chrome with
 * literal files and no Supabase client, so nothing here can read or write a
 * student's data. design-c renders it and answers its three routes in the
 * browser (scripts/design-c/practice.mjs); without that, a press reaches a
 * route with no session, which answers 401.
 *
 * `?view=one`: a subject with one file and no quiz yet. Otherwise four files:
 * two with questions, one with none, one with too little text.
 *
 * Gated off production exactly like /preview/mistakes.
 */
export const metadata: Metadata = {
  title: 'Practice test: design preview',
  robots: { index: false, follow: false },
}

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

const ID = (n: number) => `7d3f0c1a-2b4e-4c6d-8e9f-00000000000${n}`

export default async function PracticePreview({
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
  const ar = safeLocale === 'ar'
  const { view, platform: rawPlatform } = await searchParams
  const platform = resolvePlatform(rawPlatform)
  // The names of preview/subject and preview/mistakes.
  const fresh: PracticeFile = { id: ID(3), filename: ar ? 'تمارين محلولة - الفصل 3.pdf' : 'Solved-Exercises-Ch3.pdf', saved: 0, thin: false }
  const files: PracticeFile[] =
    view === 'one'
      ? [fresh]
      : [
          { id: ID(1), filename: ar ? 'ملاحظات المحاضرة 5.docx' : 'Lecture-5-notes.docx', saved: 5, thin: false },
          { id: ID(2), filename: 'Organic chemistry, unit 3.pdf', saved: 5, thin: false },
          fresh,
          { id: ID(4), filename: ar ? 'صور السبورة.pdf' : 'Whiteboard-photos.pdf', saved: 0, thin: true },
        ]

  return (
    <PlatformProvider platform={platform}>
      <AiConsentProvider initialConsented preview labels={t.dashboard.aiConsent} privacyHref={`/${safeLocale}/privacy`} signIn={consentSignIn(safeLocale, t.nav.signIn)}>
        <DashboardShell
          platform={platform}
          activeNav="knowledge"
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
          <PracticeTest files={files} subjectId={ID(0)} userId={ID(9)} locale={safeLocale} />
        </DashboardShell>
      </AiConsentProvider>
    </PlatformProvider>
  )
}
