/**
 * The files a practice test can be made from, read on the server with the
 * student's own client (RLS). Reads ids and counts, never a question or an
 * answer key. A failed read throws: the dashboard's error screen says so,
 * instead of a list that looks empty.
 */
import type { createClient } from '@/lib/supabase/server';
import { hasNoText } from '@/lib/material-text';
import { isThin, quizOf, type PracticeFile } from '@/lib/practice/plan';

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** null: no such subject for this student. */
export async function readPracticeFiles(supabase: ServerSupabaseClient, subjectId: string, lang: string): Promise<PracticeFile[] | null> {
  const [subject, documents] = await Promise.all([
    supabase.from('knowledge_bases').select('id').eq('id', subjectId).maybeSingle(),
    supabase
      .from('documents')
      .select('id, filename, status, chunk_count, embedding_status')
      .eq('kb_id', subjectId)
      .eq('status', 'ready')
      .order('created_at', { ascending: false }),
  ]);
  if (subject.error || documents.error) throw new Error('practice: the subject could not be read');
  if (!subject.data) return null;
  const docs = documents.data ?? [];
  if (docs.length === 0) return [];

  // A file of two pieces or more is far over the floor, so only the short
  // ones have their text read: a subject's whole text can be megabytes.
  const short = docs.filter((d) => !hasNoText(d) && (d.chunk_count ?? 0) < 2).map((d) => d.id);
  const [quizzes, texts] = await Promise.all([
    supabase.from('quizzes').select('document_id, lang, quiz_items(id)').in('document_id', docs.map((d) => d.id)),
    short.length ? supabase.from('documents').select('id, markdown_content').in('id', short) : { data: [], error: null },
  ]);
  if (quizzes.error || texts.error) throw new Error('practice: the files could not be read');
  const thin = new Set((texts.data ?? []).filter((d) => isThin(d.markdown_content)).map((d) => d.id));

  return docs.map((d) => {
    const saved = quizOf(quizzes.data ?? [], d.id, lang)?.quiz_items.length ?? 0;
    return { id: d.id, filename: d.filename, saved, thin: saved === 0 && (hasNoText(d) || thin.has(d.id)) };
  });
}
