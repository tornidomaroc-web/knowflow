import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SubjectHeader } from '@/components/materials/SubjectHeader'
import { SubjectSettingsControl, type SubjectSettingsDemo } from '@/components/materials/SubjectSettings'
import { subjectIconKey } from '@/lib/subject-icons'
import { MaterialCard } from '@/components/materials/MaterialCard'
import { DropZone } from '@/components/upload/DropZone'
import { PracticeEntry } from '@/components/practice/PracticeEntry'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { PlatformProvider } from '@/components/platform/PlatformProvider'
import { iapAllowed, resolvePlatform } from '@/lib/platform'
import { PreviewIap } from '@/components/iap/PreviewIap'
import { currentShellVersion } from '@/lib/platform-server'
import { Locale, locales, useTranslation } from '@/lib/i18n'
import { emptyStats } from '@/lib/subject-stats'
import { withSupportEmail } from '@/lib/site'
import { PreviewRenameFields } from './PreviewRenameFields'
import { PreviewStudyKit } from './PreviewStudyKit'
import { hasNoText } from '@/lib/material-text'
import { isPhotographed } from '@/lib/photographed'
import { pagesMarkdown } from '@/lib/page-reader'
import { NoMaterials } from '@/components/materials/NoMaterials'

/**
 * DESIGN PREVIEW for the subject page (register #85, SIGNED_IN_FEATURES.md
 * 2.2): the header, the drop zone (idle, #113) and three material cards with
 * their study-kit checklists, in the real chrome, with literal data. Two
 * cards also carry the real summary, quiz and delete controls (#123, batch 2;
 * `PreviewStudyKit`): none of them fetches on open, and a click reaches its
 * route with no session, which answers 401 before reading anything. 404 on
 * production through the VERCEL_ENV gate.
 */
export const metadata: Metadata = {
  title: 'Subject: design preview',
  robots: { index: false, follow: false },
}

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

export default async function SubjectPreview({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ practice?: string; platform?: string; view?: string; icon?: string; sheet?: string }>
}) {
  if (process.env.VERCEL_ENV === 'production') notFound()
  const { locale } = await params
  if (!locales.includes(locale as Locale)) notFound()
  const safeLocale = locale as Locale
  const t = useTranslation(safeLocale)
  const ar = safeLocale === 'ar'
  const sd = t.dashboard.subjectDetail
  // `?platform=native` renders the app's structure (the upload button, no top bar).
  // Step Redesign-3: `?view=empty` a subject with no files (the drawn empty
  // state); `?view=quizempty` the first card's quiz panel on its drawn "no
  // quiz from this file" state. Activation fix 1: `?view=new` the page a
  // just-created subject opens on, a short name, no description, no file.
  // Subject settings PR 2: `?icon=<key>` the subject with a chosen icon (any
  // other value is the book, as in the app); `?sheet=<state>` the settings
  // sheet open at once in that state (SubjectSettingsDemo), never writing.
  const { practice, platform: rawPlatform, view, icon: rawIcon, sheet: rawSheet } = await searchParams
  const icon = subjectIconKey(rawIcon)
  // Listed here, not imported: a constant from a client module is a client
  // reference on the server, not the array.
  // Item 6b PR 2: 'delete', 'deleting' and 'deleteFailed' open the confirm view.
  const SHEETS: readonly SubjectSettingsDemo[] = ['open', 'selected', 'empty', 'saving', 'failed', 'delete', 'deleting', 'deleteFailed']
  const sheet = SHEETS.find((s) => s === rawSheet)
  const fresh = view === 'new'
  const noFiles = view === 'empty' || fresh
  // The sample file (audit cause 9): `?view=sample` the subject /api/sample
  // creates, holding the one ready file about the cell.
  const sample = view === 'sample'
  // `?view=scanned` a subject holding a material read from photos beside a file
  // the student uploaded: the card's line (src/lib/photographed.ts) on the first alone.
  const scanned = view === 'scanned'
  const home = t.dashboard.home
  const subjectName = sample ? home.sampleSubjectName : fresh ? (ar ? 'الأحياء' : 'Biology') : ar ? 'مبادئ الاقتصاد الجزئي' : 'Microeconomics'
  const platform = resolvePlatform(rawPlatform)
  // The camera screen: the shell's version from the request's own user agent
  // (KnowFlowApp/2 offers the camera), as the dashboard layout reads it.
  const shell = platform === 'native' ? await currentShellVersion() : 0

  const materials: { id: string; filename: string; type: string; status: string; added: string; summary: boolean; quiz: boolean; chunk_count?: number; embedding_status?: string; markdown_content?: string }[] = [
    { id: 'd1', filename: ar ? 'مبادئ-الاقتصاد-الجزئي.md' : 'Microeconomics-Principles.pdf', type: ar ? 'md' : 'pdf', status: 'ready', added: '2026-09-23T21:30:00Z', summary: true, quiz: true },
    // #128: a scanned PDF the service read and found no text in, beside a
    // normal file, as the ingestion service writes it.
    { id: 'd8', filename: ar ? 'صور السبورة.pdf' : 'Whiteboard-photos.pdf', type: 'pdf', status: 'ready', added: '2026-09-26T09:00:00Z', summary: false, quiz: false, chunk_count: 0, embedding_status: 'ready' },
    { id: 'd2', filename: ar ? 'تمارين محلولة - الفصل 3.pdf' : 'Solved-Exercises-Ch3.pdf', type: 'pdf', status: 'ready', added: '2026-09-22T18:00:00Z', summary: true, quiz: false },
    { id: 'd3', filename: ar ? 'شرائح المحاضرة 4.pptx' : 'Lecture-4-slides.pptx', type: 'pptx', status: 'processing', added: '2026-09-25T08:10:00Z', summary: false, quiz: false },
    // #123: a ready material with no summary yet, and a failed one, so the
    // study kit's summaryTodo and the statusError chip can be looked at.
    { id: 'd4', filename: ar ? 'ملاحظات المحاضرة 5.docx' : 'Lecture-5-notes.docx', type: 'docx', status: 'ready', added: '2026-09-24T10:00:00Z', summary: false, quiz: true },
    { id: 'd5', filename: ar ? 'جدول الطلب.xlsx' : 'Demand-table.xlsx', type: 'xlsx', status: 'error', added: '2026-09-24T09:00:00Z', summary: false, quiz: false },
    // #124: a name long enough to truncate at 375px, so the ellipsis side and
    // the extension can be looked at; and a mixed Arabic/Latin name.
    { id: 'd6', filename: ar ? 'ملاحظات المحاضرة الخامسة عن مرونة الطلب الدخلية والتقاطعية وأثرها على السوق - النسخة النهائية 12.pdf' : 'Lecture 5 notes on income and cross elasticity of demand in markets - final version 12.pdf', type: 'pdf', status: 'ready', added: '2026-09-25T12:00:00Z', summary: true, quiz: true },
    { id: 'd7', filename: ar ? 'ملخص Chapter 3 (1).pdf' : 'Summary الفصل 3 (1).pdf', type: 'pdf', status: 'ready', added: '2026-09-25T13:00:00Z', summary: false, quiz: false },
  ]
  const shown = sample
    ? [{ id: 'sample', filename: `${home.sampleFileName}.pdf`, type: 'pdf', status: 'ready', added: '2026-11-12T09:00:00Z', summary: false, quiz: false, chunk_count: ar ? 3 : 1, embedding_status: 'ready' }]
    : scanned
    ? [
        { ...materials[0], id: 'scan', filename: `${t.dashboard.upload.camera.defaultName} 2026-12-28.md`, type: 'md', added: '2026-12-28T09:00:00Z', summary: false, quiz: false, markdown_content: pagesMarkdown([{ n: 1, text: 'E = mc²' }], safeLocale) },
        materials[4],
      ]
    : materials
  const stats = noFiles ? emptyStats() : sample ? { ...emptyStats(), materials: 1, ready: 1 } : scanned ? { ...emptyStats(), materials: 2, ready: 2, quizzed: 1 } : { ...emptyStats(), materials: 8, ready: 5, processing: 1, failed: 1, summarised: 3, quizzed: 3 }
  const renameLabels = t.dashboard.kbDetail.renameMaterial
  const deleteLabels = withSupportEmail(t.dashboard.kbDetail.deleteMaterial)
  // #123 batch 2: a summary already generated and cut short, so the partial
  // notice shows without a click.
  const partialSummary = ar
    ? 'يعرّف الملف الطلب والعرض، ثم يشرح مرونة الطلب وكيف تُقاس.'
    : 'The file defines demand and supply, then explains elasticity of demand and how it is measured.'
  const cardLabels = {
    statusReady: sd.statusReady,
    statusProcessing: sd.statusProcessing,
    statusError: sd.statusError,
    statusNoText: sd.statusNoText,
    noTextLine: sd.noTextLine,
    someNoTextLine: sd.someNoTextLine,
    noTextFix: sd.noTextFix,
    photographedLine: sd.photographedLine,
    checklist: sd.checklist,
    summaryDone: sd.summaryDone,
    summaryTodo: sd.summaryTodo,
    quizDone: sd.quizDone,
    quizTodo: sd.quizTodo,
    added: sd.added,
    fileTypes: sd.fileTypes,
  }

  return (
    <div className="min-h-screen">
      <div className={rawPlatform ? 'hidden' : 'flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 text-xs'}>
        <span className="font-semibold text-foreground">subject · preview</span>
        <span className="text-faint">{safeLocale}</span>
      </div>
      <PlatformProvider platform={platform} shell={shell}>
      {/* In-app Pro (#338): at shell 2 the refusals' "See Pro" button, as the dashboard draws it. */}
      <PreviewIap on={iapAllowed(shell)} locale={safeLocale} offerLabel={t.dashboard.iap.offerButton}>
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
        <div className="mx-auto max-w-4xl space-y-6 [text-wrap:balance]">
          <SubjectHeader
            icon={
              <SubjectSettingsControl
                subjectId="00000000-0000-0000-0000-000000000000"
                name={subjectName}
                icon={icon}
                labels={t.dashboard.subjectSettings}
                locale={safeLocale}
                demo={sheet}
              />
            }
            name={subjectName}
            description={fresh || sample ? null : ar ? 'الفصل الأول، د. العلوي' : 'Semester 1, Dr. Alaoui'}
            stats={stats}
            askHref="#"
            labels={{
              materials: t.dashboard.home.documents,
              summarised: t.dashboard.subjects.summarised,
              quizzed: t.dashboard.subjects.quizzed,
              stillProcessing: sd.stillProcessing,
              askAbout: sd.askAbout,
            }}
          />
          {/* Only when asked for (design-c's own screens of it): on the real page it pushes every card below it down. */}
          {practice === 'entry' && <PracticeEntry href={`/${safeLocale}/preview/practice`} labels={t.dashboard.practice} />}
          <DropZone kbId="00000000-0000-0000-0000-000000000000" />
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase text-muted-foreground">{t.dashboard.kbDetail.documents}</h2>
            {noFiles ? <NoMaterials text={t.dashboard.kbDetail.noDocuments} /> : (
            <div className="space-y-3">
              {shown.map((m) => (
                <MaterialCard
                  key={m.id}
                  filename={m.filename}
                  fileType={m.type}
                  status={m.status}
                  addedAt={m.added}
                  locale={safeLocale}
                  hasSummary={m.summary}
                  hasQuiz={m.quiz}
                  noText={hasNoText(m)}
                  photographed={isPhotographed({ file_type: m.type, markdown_content: m.markdown_content })}
                  labels={cardLabels}
                >
                  {/* #124: the rename panel in its editing state under the
                      chapter-number card and the long card, as a click would
                      open it, so the field and its extension badge can be
                      looked at without a session. */}
                  {m.id === 'd2' || m.id === 'd6' ? <PreviewRenameFields filename={m.filename} labels={renameLabels} /> : null}
                  {/* #123 batch 2: the study kit as the subject page renders it,
                      idle on the no-summary card, and with a partial summary. */}
                  {m.id === 'd4' ? <PreviewStudyKit docId={m.id} summary={null} partial={false} deleteLabels={deleteLabels} rename={{ filename: m.filename, labels: withSupportEmail(renameLabels) }} /> : null}
                  {m.id === 'd1' ? <PreviewStudyKit docId={m.id} summary={partialSummary} partial quizEmpty={view === 'quizempty'} deleteLabels={deleteLabels} /> : null}
                  {m.id === 'd8' ? <PreviewStudyKit docId={m.id} summary={null} partial={false} noText deleteLabels={deleteLabels} /> : null}
                  {m.id === 'sample' || m.id === 'scan' ? <PreviewStudyKit docId={m.id} summary={null} partial={false} deleteLabels={deleteLabels} rename={{ filename: m.filename, labels: withSupportEmail(renameLabels) }} /> : null}
                </MaterialCard>
              ))}
            </div>
            )}
          </section>
        </div>
      </DashboardShell>
      </PreviewIap>
      </PlatformProvider>
    </div>
  )
}
