import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/request-user'
import { readPracticeFiles } from '@/lib/practice/files'
import { PracticeTest } from '@/components/practice/PracticeTest'
import { Locale, resolveLocale } from '@/lib/i18n'
import { logPageTiming, startPageTiming } from '@/lib/server-timing'

// The practice test of one subject, from saved questions. A server component
// that reads the subject's files and how many questions each has
// (src/lib/practice/files.ts), never a question and never an answer key.
//
// It stands beside `knowledge/`, not inside `knowledge/[id]/`: that segment's
// loading screen is the subject page's own shape and would be drawn here too.
//
// EVERY QUERY HERE IS A READ: local dev points at the production database.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function PracticePage({ params }: { params: Promise<{ id: string; locale: Locale }> }) {
  const timing = startPageTiming()
  const { id, locale } = await params
  const safeLocale: Locale = resolveLocale(locale)

  const user = await getRequestUser()
  if (!user) redirect(`/${safeLocale}/login`)
  const files = UUID_RE.test(id) ? await readPracticeFiles(await createClient(), id, safeLocale) : null
  // Not this student's subject, or no longer there: the list of subjects. No file: the subject, which says so.
  if (!files) redirect(`/${safeLocale}/dashboard/knowledge`)
  if (files.length === 0) redirect(`/${safeLocale}/dashboard/knowledge/${id}`)
  logPageTiming('practice', timing)

  return <PracticeTest key={id} files={files} subjectId={id} userId={user.id} locale={safeLocale} />
}
