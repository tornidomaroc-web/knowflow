import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { StudentHome, type SubjectProgress } from '@/components/dashboard/StudentHome'
import type { ActivityItem } from '@/components/dashboard/RecentActivity'
import { Locale, locales, useTranslation } from '@/lib/i18n'
import { pluralize } from '@/lib/i18n/plural'
import { FREE_LIMITS, PRO_LIMITS } from '@/lib/limits'
import { DAILY_CAPS } from '@/lib/rate-limit'
import { accountInitial, buildHomeLabels, buildHomeProgress, buildHrefs, buildMistakesCard, buildOnboarding, buildQuotas } from '@/lib/home-props'
import { iapAllowed, resolvePlatform } from '@/lib/platform'
import { currentCameraFirst, currentShellVersion } from '@/lib/platform-server'
import { PreviewIap } from '@/components/iap/PreviewIap'
import { HomeProOffer } from '@/components/iap/ProOffer'
import { ScanFirst } from '@/components/dashboard/ScanFirst'
import { formatDayDate } from '@/lib/format-date'
import { PasswordReplacedNotice } from '@/components/dashboard/PasswordReplacedNotice'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { PlatformProvider } from '@/components/platform/PlatformProvider'
import { formatDate } from '@/lib/format-date'

/**
 * DESIGN PREVIEW for the student home (#85) — the surface Abo Jad judges on.
 *
 * WHY A ROUTE AND NOT A SCREENSHOT. He has to see the real component, in the real
 * type, at real breakpoints, in both scripts, with RTL mirroring actually applied.
 * A picture proves none of that, and a local dev server is forbidden here because
 * local dev writes to the PRODUCTION database.
 *
 * WHAT MAKES IT SAFE. There is NO auth check and NO Supabase client on this route,
 * and that is not an oversight — it is the point. Every value below is a literal
 * written in this file. The route cannot read a student's data because it never
 * opens a connection, and it cannot write because it has nothing to write with.
 * It renders exactly the component the dashboard renders, differing only in where
 * the numbers came from.
 *
 * ZERO IS THE DEFAULT STATE, DELIBERATELY. Register #91 records the embedding key
 * last used 2026-08-10 and every conversation on the live account is months old,
 * so an empty account is what the next student actually sees. `?state=full` shows
 * the populated version; the bare URL shows the one that matters.
 *
 * NOT FOR PRODUCTION AS-IS. `noindex` keeps it out of search, but merging this PR
 * publishes the path. Either gate or delete it at merge — the register records
 * that as an open decision rather than leaving it to be discovered.
 */
export const metadata: Metadata = {
  title: 'Student home: design preview',
  robots: { index: false, follow: false },
}

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

type State = 'zero' | 'one' | 'full'

export default async function StudentHomePreview({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ state?: string; theme?: string; platform?: string; streak?: string; sample?: string; due?: string; icons?: string; plan?: string; iap?: string; notice?: string }>
}) {
  // ── THE GATE. A `noindex` tag is not access control: it asks crawlers not to
  //    list the path, and does nothing about anyone who has the URL. This route
  //    carries no user data and opens no Supabase client, so the risk is low -
  //    but "low" is not "nothing", and a half-finished design with fabricated
  //    student names should not be a public page on tryknowflow.com.
  //
  //    VERCEL_ENV is a SYSTEM variable Vercel sets itself ('production' on the
  //    production deployment, 'preview' on a PR deployment). Nothing had to be
  //    added to the project settings and no deploy configuration is touched.
  //
  //    FAIL-OPEN BY CHOICE, and the direction is deliberate: if VERCEL_ENV is
  //    ever absent the route stays reachable, which is exactly today's behaviour
  //    and no worse. A fail-closed guard would 404 the preview too, taking away
  //    the only surface on which this product's screens can be looked at without
  //    pointing a dev server at the production database.
  if (process.env.VERCEL_ENV === 'production') notFound()

  const { locale } = await params
  if (!locales.includes(locale as Locale)) notFound()
  const safeLocale = locale as Locale
  const t = useTranslation(safeLocale)
  const home = t.dashboard.home

  const { state: rawState, theme: rawTheme, platform: rawPlatform, streak: rawStreak, sample: rawSample, due: rawDue, icons: rawIcons, plan: rawPlan, iap: rawIap, notice: rawNotice } = await searchParams
  // Subject settings PR 2: `?icons=1` gives three of the four full-home
  // subjects a chosen icon (the first keeps the book, on its position's tint).
  // s2..s4 carry the same icons as preview/subjects, so one subject draws one
  // picture on both screens.
  const ICONS: Record<string, string | null> = rawIcons === '1' ? { s1: null, s2: 'chemistry', s3: 'maths', s4: 'philosophy' } : {}
  // G3 PR 2: `?due=N`, N mistakes due today, draws the "Today's review" card
  // through buildMistakesCard, the function the real home calls. Absent or 0:
  // no card, the home exactly as before.
  const due = rawDue && /^\d{1,4}$/.test(rawDue) ? Number(rawDue) : null
  // The sample file (audit cause 9): `?sample=declined|failed|adding` freezes
  // the button under the three steps in that state; no request is made.
  // D3 item 2: `?sample=limit` is the refusal at the subject limit (5 of 5),
  // with the Pro offer under it where #395 shows it under the same limit.
  // With `?plan=pro` it is Pro's limit (50 of 50).
  const samplePreview = rawSample === 'declined' || rawSample === 'failed' || rawSample === 'adding' ? rawSample
    : rawSample === 'limit' ? (rawPlan === 'pro' ? 'limit-pro' : 'limit') : undefined
  // D3 item 1 (design-c check 49): `?iap=live` mounts the in-app Pro context
  // as the dashboard layout does, NOT as if the store plugin answered, so the
  // home's Pro row follows the real plugin and the boot attribute.
  const iapLive = rawIap === 'live'
  // `?platform=native` shows the home as the app renders it (no Upgrade link),
  // the same switch the settings preview has; the store screenshots use it.
  const platform = resolvePlatform(rawPlatform)
  // Commercial gap, step 2: the way to Pro under the allowance rings. As on
  // the real home it is drawn by the shell the REQUEST names (shell 2 on, the
  // provider as if the store plugin answered), so the shell-1 and web
  // previews are the tree they were. `?plan=pro` is a Pro account: Pro's
  // ceilings, the plan pill, and no entry.
  const iap = platform === 'native' && iapAllowed(await currentShellVersion())
  const isPro = rawPlan === 'pro'
  // Activation fix 1: `?state=one` is the account both real students reached,
  // one subject and no file, so step 2 leads into that subject.
  const state: State = rawState === 'full' ? 'full' : rawState === 'one' ? 'one' : 'zero'
  const full = state === 'full'
  const one = state === 'one'
  const ONE_ID = '3f2b8c1e-9a4d-4e6b-8c7a-1d2e3f4a5b6c'
  // `?theme=` is now honoured by the boot script on <html> (`src/lib/theme.ts`),
  // which also writes the cookie, so this page no longer sets the attribute
  // itself; it only keeps the value in its own links.
  const theme: 'dark' | 'light' = rawTheme === 'light' ? 'light' : 'dark'

  const caps = isPro ? DAILY_CAPS.pro : DAILY_CAPS.free
  // #129: the "files" stat and the subject rings come from DOCUMENT ROWS
  // through `buildHomeProgress`, the function the real home calls, with a
  // mix of states: ready with text (R), ready with no text (N), processing
  // (P) and failed (F), summarised or not.
  const R = (kb: string, summarised: boolean) => ({ id: '', kb_id: kb, status: 'ready', chunk_count: 12, embedding_status: 'ready', summary_generated_at: summarised ? '2026-09-20' : null })
  const N = (kb: string) => ({ id: '', kb_id: kb, status: 'ready', chunk_count: 0, embedding_status: 'ready', summary_generated_at: null })
  const P = (kb: string) => ({ id: '', kb_id: kb, status: 'processing', chunk_count: 0, embedding_status: 'pending', summary_generated_at: null })
  const F = (kb: string) => ({ id: '', kb_id: kb, status: 'error', chunk_count: 0, embedding_status: 'error', summary_generated_at: null })
  const rows = full
    ? [
        // s1: 3 of 4 usable summarised, plus a no-text file and a failed one -> 75%, not 3/6.
        R('s1', true), R('s1', true), R('s1', true), R('s1', false), N('s1'), F('s1'),
        // s2: every usable file summarised, plus a no-text file -> 100%.
        R('s2', true), R('s2', true), N('s2'),
        // s3: one summarised, one still processing -> 50%.
        R('s3', true), P('s3'),
        // s4: only a no-text file and a failed one -> nothing to measure, a dash.
        N('s4'), F('s4'),
      ].map((r, i) => ({ ...r, id: `d${i}` }))
    : []
  const progress = buildHomeProgress(rows, full
    ? [
        { id: 's1', name: safeLocale === 'ar' ? 'الأحياء' : 'Cell Biology' },
        { id: 's2', name: safeLocale === 'ar' ? 'الكيمياء العضوية' : 'Organic Chemistry' },
        { id: 's3', name: safeLocale === 'ar' ? 'الإحصاء' : 'Statistics' },
        { id: 's4', name: safeLocale === 'ar' ? 'تاريخ الفلسفة' : 'History of Philosophy' },
      ]
    : one
      ? [{ id: ONE_ID, name: safeLocale === 'ar' ? 'الأحياء' : 'Biology' }]
      : [])
  const subjects: SubjectProgress[] = progress.subjects.map((s) => (s.id in ICONS ? { ...s, icon: ICONS[s.id] } : s))
  const counts = full
    ? { subjects: 4, materials: rows.length, conversations: 61 }
    : one
      ? { subjects: 1, materials: 0, conversations: 0, newestSubjectId: ONE_ID }
      : { subjects: samplePreview === 'limit' ? 5 : samplePreview === 'limit-pro' ? 50 : 0, materials: 0, conversations: 0 }

  const recentActivity: ActivityItem[] = full
    ? [
        { id: 'c1', created_at: '2026-09-11T18:20:00Z', platform: 'web', knowledge_bases: { name: subjects[0].name } },
        { id: 'c2', created_at: '2026-09-11T09:05:00Z', platform: 'web', knowledge_bases: { name: subjects[1].name } },
        { id: 'c3', created_at: '2026-09-10T21:40:00Z', platform: 'web', knowledge_bases: { name: subjects[0].name } },
        { id: 'c4', created_at: '2026-09-09T16:12:00Z', platform: 'web', knowledge_bases: { name: subjects[2].name } },
        { id: 'c5', created_at: '2026-09-08T11:02:00Z', platform: 'web', knowledge_bases: { name: subjects[1].name } },
      ]
    : []

  // A brand-new account has its full allowance and a null streak (no timezone
  // cookie has been written yet), which is exactly what the ghost is for.
  const used = full ? { query: 3, upload: 1 } : { query: 0, upload: 0 }
  // Step Redesign-3: `?streak=0`, a known streak of zero days (the gold ring, as for null).
  const streak = rawStreak === '0' ? 0 : full ? 5 : null

  const stats = [
    { label: home.knowledgeBases, value: counts.subjects, desc: home.knowledgeBasesDesc },
    // #129 (a): answerable files (7 of the 13 rows above), not every file.
    { label: home.documents, value: progress.answerable, desc: home.documentsDesc },
    { label: home.conversations, value: counts.conversations, desc: home.conversationsDesc },
  ]

  const other: State = full ? 'zero' : 'full'
  const otherLocale: Locale = safeLocale === 'ar' ? 'en' : 'ar'
  const otherTheme = theme === 'dark' ? 'light' : 'dark'
  const qs = (o: Record<string, string>) =>
    new URLSearchParams({ state, theme, ...o }).toString()

  return (
    <div className="min-h-screen">
      {/* Preview chrome. Deliberately plain and clearly not part of the product,
          so it cannot be mistaken for a design decision. */}
      <div className={rawPlatform ? 'hidden' : 'flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 text-xs'}>
        <span className="font-semibold text-foreground">student home · preview</span>
        <span className="text-faint">
          {state} · {safeLocale} · {theme}
        </span>
        <Link
          href={`/${safeLocale}/preview/student-home?${qs({ state: other })}`}
          className="rounded-full border border-accent px-3 py-1 font-semibold text-accent"
        >
          {other} data
        </Link>
        <Link
          href={`/${otherLocale}/preview/student-home?${qs({})}`}
          className="rounded-full border border-border px-3 py-1 font-semibold text-muted-foreground"
        >
          {otherLocale}
        </Link>
        <Link
          href={`/${safeLocale}/preview/student-home?${qs({ theme: otherTheme })}`}
          className="rounded-full border border-border px-3 py-1 font-semibold text-muted-foreground"
        >
          {otherTheme}
        </Link>
      </div>

      {/* The real chrome (register #83 (b)): the sidebar and mobile nav carry
          the language switch, and this is the one place it can be seen without
          a session. The email is a literal. */}
      <PlatformProvider platform={platform}>
      <DashboardShell
        platform={platform}
        activeNav="dashboard"
        locale={safeLocale}
        email="student@example.com"
        isPro={isPro}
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
        {/* `?notice=claimed`: the notice the dashboard layout draws above the page once the first password was turned off. */}
        {rawNotice === 'claimed' && <PasswordReplacedNotice show locale={safeLocale} labels={t.dashboard.passwordReplaced} />}
        <PreviewIap on={iap} offer={!isPro} live={iapLive} locale={safeLocale} offerLabel={t.dashboard.iap.offerButton}>
        <StudentHome
          iapMarked={iap}
          // Camera first, by the real home's own rule: the iOS app's request, no subject.
          scanFirst={platform === 'native' && (await currentCameraFirst()) ? <ScanFirst locale={safeLocale} show={counts.subjects === 0} /> : null}
          proOffer={<HomeProOffer title={t.dashboard.iap.title} body={t.dashboard.iap.offerBody} button={t.dashboard.iap.offerButton} />}
          stats={stats}
          streak={streak}
          {...buildHrefs(safeLocale, platform)}
          // The avatar: the literal email the shell above shows, through the Settings rule.
          initial={accountInitial('student@example.com')}
          dateLine={formatDayDate(new Date('2026-10-12T12:00:00Z'), safeLocale, 'Africa/Casablanca')}
          continueCard={
            full
              ? { subject: subjects[0].name, date: formatDate(recentActivity[0].created_at, safeLocale), href: `/${safeLocale}/dashboard/agent` }
              : null
          }
          locale={safeLocale}
          isPro={isPro}
          quotas={buildQuotas(home, used, caps)}
          subjects={subjects}
          subjectsUsed={counts.subjects}
          subjectsLimit={(isPro ? PRO_LIMITS : FREE_LIMITS).knowledge_bases}
          onboarding={buildOnboarding(home, safeLocale, counts)}
          labels={buildHomeLabels({
            home,
            subjectsNavLabel: t.dashboard.nav.knowledge,
            settingsLabel: t.dashboard.nav.settings,
            cont: t.dashboard.continueCard,
            isPro,
            streakUnit: streak === null ? '' : pluralize(safeLocale, streak, home.streakUnit),
          })}
          recentActivity={recentActivity}
          samplePreview={samplePreview}
          mistakes={buildMistakesCard(t.dashboard.mistakes, safeLocale, due)}
        />
        </PreviewIap>
      </DashboardShell>
      </PlatformProvider>
    </div>
  )
}
