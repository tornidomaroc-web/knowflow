'use client'
import React from 'react'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { DropZone } from '@/components/upload/DropZone'
import { NoMaterials } from '@/components/materials/NoMaterials'
import { SummarySection } from '@/components/summary/SummarySection'
import { QuizSection } from '@/components/quiz/QuizSection'
import { DeleteMaterialControl } from '@/components/materials/DeleteMaterialControl'
import { RenameMaterialControl } from '@/components/materials/RenameMaterialControl'
import { SubjectHeader } from '@/components/materials/SubjectHeader'
import { SubjectSettingsControl } from '@/components/materials/SubjectSettings'
import { MaterialCard } from '@/components/materials/MaterialCard'
import { PracticeEntry } from '@/components/practice/PracticeEntry'
import { SubjectSkeleton } from '@/components/skeleton/DashboardSkeletons'
import type { Document } from '@/types'
import { Locale, useTranslation, resolveLocale } from '@/lib/i18n'
import { withSupportEmail } from '@/lib/site'
import { subjectStats, emptyStats } from '@/lib/subject-stats'
import { hasNoText, pagesWithoutText } from '@/lib/material-text'
import { isPhotographed } from '@/lib/photographed'
import { offersPractice } from '@/lib/practice/plan'

interface KB {
  id: string
  name: string
  description: string
  language: string
  icon: string | null
}

export default function KBDetailPage({ params }: { params: Promise<{ id: string; locale: Locale }> }) {
  const { id, locale } = React.use(params)
  const safeLocale: Locale = resolveLocale(locale)
  const t = useTranslation(safeLocale)
  const [kb, setKb] = useState<KB | null>(null)
  const [docs, setDocs] = useState<Document[]>([])
  // Register #85 (SIGNED_IN_FEATURES.md 2.2): which materials already have a
  // quiz, in any language, for the study-kit checklist. One read of the
  // subject's quizzes by document id; RLS scopes it to the caller.
  const [quizzedIds, setQuizzedIds] = useState<Set<string>>(new Set())
  // Item 4j: this page reads its rows in the browser after it opens. Until the
  // first read settles it showed a "..." title and "no materials yet" for a
  // subject that has materials; it now keeps the loading screen
  // (loading.tsx's own SubjectSkeleton) until then. A read that fails
  // still ends the wait and shows what it shows today.
  const [loaded, setLoaded] = useState(false)
  const supabase = createClient()

  useEffect(() => {
    setLoaded(false)
    async function load() {
      const { data: kbData } = await supabase
        .from('knowledge_bases')
        .select('*')
        .eq('id', id)
        .single()
      setKb(kbData)

      const { data: docsData } = await supabase
        .from('documents')
        .select('*')
        .eq('kb_id', id)
        .order('created_at', { ascending: false })
      // `<Database>` types documents.file_type as `string | null` (the column is
      // bare `text`, no check constraint); Document narrows it to the app-enforced
      // extension union. The ingest route validates every written value against
      // ALLOWED_TYPES, whose keys are exactly that union, so this cast asserts an
      // app invariant — not a DB-guaranteed one.
      const list = (docsData || []) as Document[]
      setDocs(list)

      if (list.length) {
        const { data: quizRows } = await supabase
          .from('quizzes')
          .select('document_id')
          .in('document_id', list.map((d) => d.id))
        setQuizzedIds(new Set((quizRows ?? []).map((q) => q.document_id)))
      }
    }
    load().finally(() => setLoaded(true))
  }, [id])

  if (!loaded) return <SubjectSkeleton />

  const stats = kb
    ? subjectStats(
        docs.map((d) => ({ id: d.id, kb_id: d.kb_id, status: d.status, chunk_count: d.chunk_count, embedding_status: d.embedding_status, summary_generated_at: d.summary_generated_at, created_at: d.created_at })),
        Array.from(quizzedIds).map((document_id) => ({ document_id })),
        []
      ).get(kb.id) ?? emptyStats()
    : emptyStats()

  const sd = t.dashboard.subjectDetail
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
    <div>
      {/* Every line on the subject page is balanced (design "C", PR 2; text-wrap
          is inherited), so no card ends on a word alone: the design-c render
          asserts it. */}
      <div className="max-w-5xl space-y-6 [text-wrap:balance]">
        {kb ? (
          <SubjectHeader
            icon={
              <SubjectSettingsControl
                subjectId={kb.id}
                name={kb.name}
                icon={kb.icon}
                labels={t.dashboard.subjectSettings}
                locale={safeLocale}
                onSaved={(row) => setKb((prev) => (prev ? { ...prev, name: row.name, icon: row.icon } : prev))}
              />
            }
            name={kb.name}
            description={kb.description}
            stats={stats}
            askHref={`/${safeLocale}/dashboard/agent?kb=${kb.id}`}
            labels={{
              materials: t.dashboard.home.documents,
              summarised: t.dashboard.subjects.summarised,
              quizzed: t.dashboard.subjects.quizzed,
              stillProcessing: sd.stillProcessing,
              askAbout: sd.askAbout,
            }}
          />
        ) : (
          <header>
            <h1 className="text-2xl font-bold text-foreground md:text-3xl">...</h1>
          </header>
        )}

        {/* The practice test, once a file can give questions. */}
        {kb && offersPractice(docs, quizzedIds) && (
          <PracticeEntry href={`/${safeLocale}/dashboard/practice/${kb.id}`} labels={t.dashboard.practice} />
        )}

        <DropZone kbId={id} onSuccess={(doc) => setDocs(prev => [doc, ...prev])} />

        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase text-muted-foreground">
            {t.dashboard.kbDetail.documents}
          </h2>
          {docs.length === 0 ? (
            <NoMaterials text={t.dashboard.kbDetail.noDocuments} />
          ) : (
            <div className="space-y-3">
              {docs.map((doc) => (
                <MaterialCard
                  key={doc.id}
                  filename={doc.filename}
                  fileType={doc.file_type}
                  status={doc.status}
                  addedAt={doc.created_at}
                  locale={safeLocale}
                  hasSummary={Boolean(doc.summary_generated_at)}
                  hasQuiz={quizzedIds.has(doc.id)}
                  noText={hasNoText(doc)}
                  pagesNoText={pagesWithoutText(doc)}
                  photographed={isPhotographed(doc)}
                  anchorId={`material-${doc.id}`}
                  labels={cardLabels}
                >
                  {/* #128: a file with no text offers no summary or quiz, which
                      would only refuse it; rename and delete stay, so the
                      student can replace it. */}
                  {!hasNoText(doc) && <SummarySection doc={doc} />}
                  {!hasNoText(doc) && <QuizSection doc={doc} />}
                  {/* #47: Rename beside Delete, now as cells of the card's action
                      group (#121, defect 6); an open panel spans the row.
                      Design "C", PR 3 (the owner's review of #303): Delete first,
                      so it sits at the row's start in both languages (left in
                      English, right in Arabic), in the app and on the web. */}
                    <DeleteMaterialControl
                      documentId={doc.id}
                      labels={withSupportEmail(t.dashboard.kbDetail.deleteMaterial)}
                      onDeleted={(deletedId) => setDocs(prev => prev.filter(d => d.id !== deletedId))}
                    />
                    <RenameMaterialControl
                      documentId={doc.id}
                      filename={doc.filename}
                      labels={withSupportEmail(t.dashboard.kbDetail.renameMaterial)}
                      onRenamed={(renamedId, filename) => setDocs(prev => prev.map(d => (d.id === renamedId ? { ...d, filename } : d)))}
                      onGone={(goneId) => setDocs(prev => prev.filter(d => d.id !== goneId))}
                    />
                </MaterialCard>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
