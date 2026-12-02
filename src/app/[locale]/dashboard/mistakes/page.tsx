import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/request-user'
import { TIME_ZONE_COOKIE } from '@/lib/streak'
import { readDueMistakes } from '@/lib/mistakes/due'
import { MistakesSession } from '@/components/mistakes/MistakesSession'
import { Locale, resolveLocale } from '@/lib/i18n'
import { logPageTiming, startPageTiming } from '@/lib/server-timing'

// G3 PR 2: today's review of past quiz mistakes. A server component: one RLS
// read of the student's due rows (src/lib/mistakes/due.ts), which never selects
// correct_index (register #29); the answers are graded by /api/mistakes/submit.
//
// EVERY QUERY HERE IS A READ: local dev points at the production database.
// No AI, no allowance, no limit, no consent: nothing leaves the server.
export default async function MistakesPage({
  params,
}: {
  params: Promise<{ locale: Locale }>
}) {
  const timing = startPageTiming()
  const { locale } = await params
  const safeLocale: Locale = resolveLocale(locale)

  const user = await getRequestUser()
  if (!user) redirect(`/${safeLocale}/login`)
  const supabase = await createClient()

  // The day comes from the student's zone (the cookie the home and the streak
  // read). Without it, the default zone: at worst a day off.
  const timeZone = (await cookies()).get(TIME_ZONE_COOKIE)?.value
  const items = await readDueMistakes(supabase, user.id, timeZone)
  logPageTiming('mistakes', timing)

  return <MistakesSession items={items} locale={safeLocale} homeHref={`/${safeLocale}/dashboard`} />
}
