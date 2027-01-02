import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { StudentHome } from '@/components/dashboard/StudentHome'
import { TimeZoneSync } from '@/components/dashboard/TimeZoneSync'
import type { ActivityItem } from '@/components/dashboard/RecentActivity'
import { getCurrentStreak, TIME_ZONE_COOKIE } from '@/lib/streak'
import { countDueMistakes } from '@/lib/mistakes/due'
import { Locale, useTranslation, resolveLocale } from '@/lib/i18n'
import { pluralize } from '@/lib/i18n/plural'
import { getRequestEntitlement, getRequestUser } from '@/lib/supabase/request-user'
import { FREE_LIMITS, PRO_LIMITS } from '@/lib/limits'
import { DAILY_CAPS } from '@/lib/rate-limit'
import { keptUploadsToday } from '@/lib/upload-allowance'
import { formatDate, formatDayDate } from '@/lib/format-date'
import { accountInitial, buildHomeLabels, buildHomeProgress, buildHrefs, buildMistakesCard, buildOnboarding, buildQuotas } from '@/lib/home-props'
import { currentCameraFirst, currentPlatform, currentShellVersion } from '@/lib/platform-server'
import { iapAllowed } from '@/lib/platform'
import { sampleDocuments } from '@/lib/sample-file-server'
import { markSampleRows } from '@/lib/sample-file'
import { logPageTiming, startPageTiming } from '@/lib/server-timing'
import { HomeProOffer } from '@/components/iap/ProOffer'
import { ScanFirst } from '@/components/dashboard/ScanFirst'

// Thin server wrapper: auth + data only. Presentation lives in <StudentHome/>
// (dumb, prop-driven) so it can be reused/storybooked in Phase 8.
//
// EVERY QUERY BELOW IS A READ. Nothing on this page writes, and nothing may:
// local dev points at the PRODUCTION database, so a write here would fire against
// live data the moment anyone opened the screen.
export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: Locale }>
}) {
  const timing = startPageTiming()
  const { locale } = await params
  const safeLocale: Locale = resolveLocale(locale)
  const t = useTranslation(safeLocale)

  // The auth check, shared with the layout's for this render (request-user.ts):
  // one call to the auth server, not two. Still before every read below.
  const user = await getRequestUser()
  if (!user) redirect(`/${safeLocale}/login`)
  const supabase = await createClient()
  // Which shell asked: inside the app the home carries no Upgrade link
  // (Apple 3.1.1(a); src/lib/platform.ts).
  const platform = await currentPlatform()

  // P5.3: the student's IANA zone, written by <TimeZoneSync/> below. Read with the
  // same `next/headers` machinery `createClient()` already uses, which is what lets
  // this page stay a SERVER component — no client rewrite, no /api/streak route.
  //
  // Absent on the very first render (the cookie does not exist yet). That is not an
  // error: `getCurrentStreak` returns null, the placeholder renders its honest
  // ghost, and TimeZoneSync refreshes once the zone is known.
  const cookieStore = await cookies()
  const timeZone = cookieStore.get(TIME_ZONE_COOKIE)?.value

  // Streak joins the existing parallel fetch rather than adding a round trip.
  //
  // THE FOUR ADDED READS RIDE IN THE SAME Promise.all, so the screen gained data
  // without gaining a waterfall. Each is scoped by RLS to the caller.
  //
  // THE THREE TOTALS COME WITH THE LISTS (`count: 'exact'` counts every row of the
  // same filter, whatever the limit), not from three requests of their own.
  const [
    streak,
    entitlement,
    usageRow,
    subjectRows,
    materialRows,
    sampleDocs,
    { data: recentActivity, count: convosCount },
    dueMistakes,
  ] = await Promise.all([
    getCurrentStreak(supabase, user.id, timeZone),
    // Fail SOFT, and free is the safe direction to fail in: a Pro user briefly
    // shown free ceilings is a cosmetic wrong number, whereas a free user shown
    // Pro ceilings would be a promise the product does not keep.
    // The layout's read for this render, not a second one (request-user.ts).
    getRequestEntitlement(user.id).catch(() => ({ tier: 'free' as const })),
    // usage_counters is read-own (no insert/update policy); `maybeSingle` because
    // a student who has done nothing TODAY has no row at all, which is a zero and
    // not an error.
    supabase
      .from('usage_counters')
      .select('query_count')
      .eq('user_id', user.id)
      .eq('day', new Date().toISOString().slice(0, 10))
      .maybeSingle(),
    // Subject settings PR 2: the chosen icon rides in the same read.
    supabase.from('knowledge_bases').select('id, name, icon', { count: 'exact' }).order('created_at', { ascending: false }).limit(6),
    // Per-subject progress = materials that HAVE a summary. `summary_generated_at`
    // is written in the same update as `summary` (api/summarize/route.ts:200-205),
    // so its presence is the cheap test; selecting `summary` itself would drag the
    // whole summary text of every document across the wire for a null check.
    // #129: every row, with what `hasNoText` reads, so one pass gives the
    // "files" stat (answerable files) and the progress base (failed and
    // no-text files left out). `buildHomeProgress` in home-props does both.
    supabase.from('documents').select('id, kb_id, status, chunk_count, embedding_status, summary_generated_at, created_at', { count: 'exact' }),
    // The sample file (audit cause 9), a separate tolerant read (sample-file-server.ts).
    sampleDocuments(supabase),
    // Perf: the recent conversations need nothing from the reads above, so
    // they ride in the same Promise.all instead of a round trip of their own.
    supabase
      .from('conversations')
      .select('id, created_at, platform, knowledge_bases(name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(20),
    // G3 PR 2: how many past mistakes are due today, in the same zone and by the
    // same day function as the streak (src/lib/local-day.ts). Null (no zone yet,
    // or a failed read) and 0 both draw today's home exactly: no card.
    countDueMistakes(supabase, user.id, timeZone),
  ])
  logPageTiming('home', timing)
  const kbCount = subjectRows.count
  const docsCount = materialRows.count

  const isPro = entitlement.tier === 'pro'
  const structural = isPro ? PRO_LIMITS : FREE_LIMITS
  const caps = DAILY_CAPS[isPro ? 'pro' : 'free']

  const used = {
    query: usageRow?.data?.query_count ?? 0,
    // Activation 5 (cause #10): the uploads the gate counts, today's files that
    // did not fail (`keptUploadsToday`, the same rule /api/ingest applies), not
    // the attempt counter, which now also holds failed attempts.
    // The sample file is not one of the day's uploads (upload-allowance.ts).
    upload: keptUploadsToday(markSampleRows(materialRows.data ?? [], new Set(sampleDocs.map((d) => d.id)))),
  }

  // Aggregated in JS rather than in SQL: the alternative is a view or an RPC, and
  // neither is worth a migration for a list capped at six rows.
  const { answerable, subjects } = buildHomeProgress(materialRows.data ?? [], subjectRows.data ?? [])

  const stats = [
    { label: t.dashboard.home.knowledgeBases, value: kbCount ?? 0, desc: t.dashboard.home.knowledgeBasesDesc },
    // #129 (a): the files Ask can answer from, which is what the label says.
    { label: t.dashboard.home.documents, value: answerable, desc: t.dashboard.home.documentsDesc },
    { label: t.dashboard.home.conversations, value: convosCount ?? 0, desc: t.dashboard.home.conversationsDesc },
  ]

  return (
    <>
      {/* Writes the IANA zone cookie, then refreshes once. Renders nothing. */}
      <TimeZoneSync />
      <StudentHome
        stats={stats}
        streak={streak} // P5.3: real number, or null while the zone is unknown (honest ghost).
        // G3 PR 2: the "Today's review" card, only with at least one mistake due.
        mistakes={buildMistakesCard(t.dashboard.mistakes, safeLocale, dueMistakes)}
        // Commercial gap, step 2: the way to Pro under the allowance rings. The
        // component shows itself only to a free student in the iOS app whose
        // store plugin answers; the three strings are the Settings card's.
        // Shell 2: a Pro student's plan pill is marked, as Settings marks the plan's status.
        iapMarked={iapAllowed(await currentShellVersion())}
        proOffer={<HomeProOffer title={t.dashboard.iap.title} body={t.dashboard.iap.offerBody} button={t.dashboard.iap.offerButton} />}
        // Camera first: the iOS app, and a subject count that was read and is 0
        // (a failed read is null, and then the home is the one it was).
        scanFirst={(await currentCameraFirst()) ? <ScanFirst locale={safeLocale} show={kbCount === 0} /> : null}
        // Step Redesign-2: the weekday from the real date in the student's zone.
        dateLine={formatDayDate(new Date(), safeLocale, timeZone)}
        {...buildHrefs(safeLocale, platform)}
        // The avatar (design "C"): the letter Settings shows for this account.
        initial={accountInitial(user.email)}
        // Register #85 (2.4): the most recent conversation, from the read the
        // home already makes. Null for an account that has not asked yet.
        continueCard={
          recentActivity?.[0]
            ? {
                subject: recentActivity[0].knowledge_bases?.name ?? t.dashboard.home.unknownKb,
                date: formatDate(recentActivity[0].created_at, safeLocale),
                href: `/${safeLocale}/dashboard/agent`,
              }
            : null
        }
        locale={safeLocale}
        isPro={isPro}
        quotas={buildQuotas(t.dashboard.home, used, caps)}
        subjects={subjects}
        subjectsUsed={kbCount ?? 0}
        subjectsLimit={structural.knowledge_bases}
        onboarding={buildOnboarding(t.dashboard.home, safeLocale, {
          subjects: kbCount ?? 0,
          // Every file, on purpose (#129): this step says a file was uploaded,
          // which is true of a failed or no-text one too.
          materials: docsCount ?? 0,
          conversations: convosCount ?? 0,
          // Activation fix 1: the newest subject, from the rows loaded above
          // (ordered newest first); no extra query.
          newestSubjectId: subjectRows.data?.[0]?.id ?? null,
        })}
        labels={buildHomeLabels({
          home: t.dashboard.home,
          subjectsNavLabel: t.dashboard.nav.knowledge,
          settingsLabel: t.dashboard.nav.settings,
          cont: t.dashboard.continueCard,
          isPro,
          // Form selection happens HERE, not in StudentHome. The component stays dumb
          // and prop-driven (it must remain storybookable in Phase 8), so it receives
          // a resolved string and never learns what a plural category is.
          //
          // `''` when the streak is null: the unit is not rendered beside the ghost,
          // so there is no form to choose. Passing the `other` form instead would be
          // a string that exists only to be discarded.
          streakUnit:
            streak === null ? '' : pluralize(safeLocale, streak, t.dashboard.home.streakUnit),
        })}
        recentActivity={(recentActivity ?? []) as never[] as ActivityItem[]}
      />
    </>
  )
}
