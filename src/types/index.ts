export interface Profile {
  id: string;
  full_name: string | null;
  email: string;
  plan: 'free' | 'pro';
  created_at: string;
}

/**
 * Single source of truth for a knowledge base's content language. BOTH the
 * `KnowledgeBase.language` domain and the KB-create form's `<select>` (its
 * rendered options AND its onChange narrowing) derive from this ONE array, so
 * the type and the sole write path cannot drift apart: adding a language is one
 * array member here + one i18n label, and the option list, the state type, and
 * the interface all update together. `as const` freezes the members so
 * `KbLanguage` is the exact union, not `string`.
 *
 * APP-ENFORCED ONLY: `knowledge_bases.language` is bare `text` with NO CHECK
 * constraint (`001_initial_schema.sql`), so this makes the app's own
 * declarations agree with each other — it does NOT make the database enforce the
 * domain. A row written outside the web app can still violate it.
 */
export const KB_LANGUAGES = ['ar', 'en', 'both'] as const;
export type KbLanguage = (typeof KB_LANGUAGES)[number];

export interface KnowledgeBase {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  language: KbLanguage;
  /** A key of SUBJECT_ICON_KEYS, or null for the book (20261203_subject_settings.sql). */
  icon: string | null;
  created_at: string;
}

/**
 * Single source of truth for the file extensions KnowFlow ingests. BOTH the
 * `Document.file_type` domain and the ingest route's upload validator derive
 * from this ONE array, so the type and the write-path allowlist cannot drift
 * apart — that drift is exactly what let `mp3` sit in the type while pptx/txt/md
 * were writable-but-unlisted (register #3). The ingest route types its MIME map
 * as `Record<FileType, string[]>`, so adding or dropping a key there without
 * editing this array is now a compile error, and vice versa. `as const` freezes
 * the members so `FileType` is the exact union, not `string`.
 */
export const ALLOWED_FILE_TYPES = ['pdf', 'docx', 'pptx', 'xlsx', 'txt', 'md'] as const;
export type FileType = (typeof ALLOWED_FILE_TYPES)[number];

/** A filename's extension, lowercased, without the dot; '' when it has none. */
export function fileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot < 0 ? '' : filename.slice(dot + 1).toLowerCase();
}

// Type guard against the SoT array, so the runtime membership test and the
// compile-time FileType domain are literally the same list. Used by the ingest
// route AND by the drop zone (#111), so a dropped file of the wrong type is
// refused before anything is sent, by the same rule the route applies.
export function isAllowedFileType(ext: string): ext is FileType {
  return ALLOWED_FILE_TYPES.some((t) => t === ext);
}

export interface Document {
  id: string;
  kb_id: string;
  filename: string;
  // The DB column is bare `text` (no check constraint), so the generated type is
  // `string | null`. This union is the APP-enforced domain, narrowed to
  // `FileType` — the shared `ALLOWED_FILE_TYPES` source of truth that the ingest
  // route validates every written value against. Type and validator are now the
  // same declaration and cannot disagree.
  file_type: FileType | null;
  status: 'pending' | 'processing' | 'ready' | 'error';
  markdown_content: string | null;
  chunk_count: number;
  // #128: set to 'ready' by the ingestion service in the same update that
  // writes the real chunk count; older rows may hold 'pending' or 'error'.
  embedding_status?: string | null;
  created_at: string;
  // Phase 3 (per-document summaries) — generated on demand from markdown_content
  // and stored (generate-once). `summary` null = not generated yet.
  // `summary_is_partial` is true only when the source exceeded the model input cap
  // and the summary honestly covers just the first part (never a silent truncation).
  summary: string | null;
  summary_generated_at: string | null;
  summary_model: string | null;
  summary_is_partial: boolean;
  // Option C (no-text pages): a PDF's page count and how many pages have no
  // text, from the ingestion service. Optional: null for any file that is not a
  // PDF and for files stored before the count, and absent until the columns
  // are added to `documents` (the subject page reads `select('*')`).
  pages_total?: number | null;
  pages_no_text?: number | null;
  // Set by the camera screen on the material it has just made, which carries no
  // text yet; never a column (src/lib/photographed.ts).
  photographed?: boolean;
}

/**
 * Phase 4 (P4.0) — document-scoped, server-graded multiple-choice quizzes.
 * One quiz is generated once per document (generate-once, read-many, like the
 * Phase 3 summary). `generated_at`/`model` are null until a generation run
 * (P4.1) fills them.
 */
export interface Quiz {
  id: string;
  document_id: string;
  generated_at: string | null;
  model: string | null;
  created_at: string;
  // Phase 4 (P4.1 follow-up) — true when the quiz was generated from only the
  // first INPUT_CHAR_CAP chars of a long document (never a silent truncation).
  // Persisted so a cached read reports it truthfully. Column added by
  // 20260708_quizzes_is_partial.sql.
  is_partial: boolean;
  // Phase 4 / register #31 — the language this quiz's questions are written in.
  // Unlike the other columns here, this union IS database-enforced: the
  // `quizzes_lang_valid` check (`lang in ('ar','en')`) and `not null default 'ar'`
  // from 20260711_quizzes_lang.sql guarantee it. Generate-once is per (document,
  // lang), so one document can hold an 'ar' quiz and an 'en' quiz independently.
  lang: 'ar' | 'en';
}

/**
 * A quiz question as stored on the SERVER. `correct_index` is the 0-based index
 * into `options` of the correct choice.
 *
 * SECURITY: `correct_index` is server-only. It must NEVER be sent to the client
 * — grading happens server-side (P4.2). Use `ClientQuizItem` for anything that
 * crosses the wire; it structurally omits `correct_index` so a leak is a type
 * error, not just a convention.
 */
export interface QuizItem {
  id: string;
  quiz_id: string;
  question: string;
  options: string[];
  correct_index: number;
  position: number;
}

/**
 * The ONLY quiz-item shape allowed in a client payload: everything except the
 * answer. Deriving it with `Omit` keeps it locked to `QuizItem` — adding a field
 * to the server type without deciding its client exposure fails loudly here.
 */
export type ClientQuizItem = Omit<QuizItem, 'correct_index'>;

/**
 * Phase 5 (P5.1) — the four study actions that count toward a streak. Decided
 * 2026-07-09 and mirrored by the `study_event_kind_valid` CHECK and by
 * `record_study_event`'s fail-closed guard, both in `20260709_study_events.sql`.
 *
 * `'summary_read'` is deliberately NOT a member: passively viewing stored text is
 * not studying, and admitting it would make the streak farmable by opening a page.
 * An empty quiz submission (zero in-range answers) emits NO event at all.
 */
export type StudyEventKind =
  | 'quiz_submitted'
  | 'summary_generated'
  | 'question_asked'
  | 'material_uploaded';

/**
 * Phase 5 (P5.1) — one recorded study action. The streak substrate.
 *
 * `occurred_at` is the INSTANT, never a server-bucketed day: the streak groups
 * events into days in the STUDENT'S timezone at read time. A `day date` column
 * computed with `current_date` (server UTC) would record a UTC+1 student's 00:30
 * session on the previous day, and destroying the instant makes that permanent.
 *
 * There is deliberately NO `document_id`/`quiz_id`/`kb_id` here. A streak is an
 * immutable claim about what the student did; deleting a subject must never
 * rewrite it. The only FK is to the user (register #33, register #34).
 *
 * Written only via the `record_study_event` RPC — `study_events` has a read-own
 * RLS policy and no insert/update/delete policy, so it is append-only from
 * outside and cannot be backdated.
 */
export interface StudyEvent {
  id: string;
  user_id: string;
  kind: StudyEventKind;
  occurred_at: string;
}

export interface Conversation {
  id: string;
  kb_id: string;
  user_id: string;
  platform: 'web' | 'telegram' | 'slack';
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

/**
 * Billing tier derived from the `subscriptions` table — the single source of
 * truth for entitlement (see docs/PIVOT_PLAN.md §3). Distinct from
 * `Profile.plan`, which is being retired as an entitlement signal (B2).
 */
export type Tier = 'free' | 'pro';

/**
 * The entitlement contract read by both the web app and the mobile app
 * (via GET /api/entitlement). Mobile keys ad display off `adsEnabled`; it never
 * computes entitlement locally.
 */
export interface Entitlement {
  tier: Tier;
  adsEnabled: boolean;
  /** ISO timestamp the current Pro period ends, or null when free. */
  expiresAt: string | null;
}
