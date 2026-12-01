-- G3, PR 1 of 2 (server half): spaced review of quiz mistakes.
--
-- One row per quiz item a student ATTEMPTED and got WRONG and has not yet
-- answered right four times in review. Written by /api/quiz/submit
-- (src/lib/mistakes/record.ts: stage 0, due the student's local day + 1); the
-- review screen and its submit (PR 2) advance the stage on the schedule
-- 1/3/7/14 days (src/lib/mistakes/schedule.ts) and delete the row after the
-- fourth right answer. No backfill exists: nothing recorded per-question
-- answers before this table.
--
-- Named "mistakes", never "review": src/lib/review/* is the App Store rating.
--
-- OWNERSHIP. `user_id` is a column (not only the quiz_items -> quizzes ->
-- documents -> knowledge_bases chain) so the home count is one indexed range
-- read. The insert and update policies still prove, through that chain, that
-- the quiz item belongs to the same student: no row can point at another
-- student's question.
--
-- CASCADE. From the quiz item (material, subject or quiz deleted) and from the
-- user (account deleted). Right here, unlike study_events: a mistake whose
-- question no longer exists means nothing.
--
-- POSTURE (accepted, g3-study-e126261 §4c). `authenticated` may write its own
-- rows directly through PostgREST, so a student can move their own due dates or
-- delete their own mistakes. That harms only themselves; the same posture as
-- the quiz_attempts header and record_study_event. No read across accounts, no
-- row against another student's item, and `anon` holds nothing.
--
-- Idempotent: safe to re-run; a second run prints the same VERIFY rows.
-- Applied to production BY HAND, before the merge, with the owner's yes. Safe
-- before the merge: no deployed code reads or writes the table until then.
--
-- Change from the study's SQL (g3-study-e126261 §4c): in both policies'
-- EXISTS, `quiz_item_id` is qualified as `quiz_mistakes.quiz_item_id`.
-- Unqualified, it binds to the outer row only because none of the four joined
-- tables has a column of that name today; a later column `quiz_item_id` on any
-- of them would silently re-bind it and turn the check into a self-comparison.
-- And in the VERIFY query, `confdeltype::text`: without the cast Postgres 17
-- (Supabase's image) refuses `conname || ':' || confdeltype` with "operator is
-- not unique: text || "char"", so the study's query printed no row at all.

begin;

create table if not exists public.quiz_mistakes (
  user_id       uuid        not null references auth.users(id)       on delete cascade,
  quiz_item_id  uuid        not null references public.quiz_items(id) on delete cascade,
  stage         smallint    not null default 0,
  due_on        date        not null,
  last_wrong_at timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  constraint quiz_mistakes_pkey primary key (user_id, quiz_item_id)
);

alter table public.quiz_mistakes drop constraint if exists quiz_mistakes_stage_valid;
alter table public.quiz_mistakes add  constraint quiz_mistakes_stage_valid check (stage between 0 and 3);

comment on table public.quiz_mistakes is
  'G3: one row per quiz item a student answered wrong and has not yet answered right 4 times in review. Cascades from the quiz item (material deleted) and from the user (account deleted).';

alter table public.quiz_mistakes enable row level security;

drop policy if exists "Users can read own quiz_mistakes"   on public.quiz_mistakes;
drop policy if exists "Users can insert own quiz_mistakes" on public.quiz_mistakes;
drop policy if exists "Users can update own quiz_mistakes" on public.quiz_mistakes;
drop policy if exists "Users can delete own quiz_mistakes" on public.quiz_mistakes;

create policy "Users can read own quiz_mistakes" on public.quiz_mistakes
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own quiz_mistakes" on public.quiz_mistakes
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
        from public.quiz_items qi
        join public.quizzes q          on q.id  = qi.quiz_id
        join public.documents d        on d.id  = q.document_id
        join public.knowledge_bases kb on kb.id = d.kb_id
       where qi.id = quiz_mistakes.quiz_item_id
         and kb.user_id = (select auth.uid())
    )
  );

create policy "Users can update own quiz_mistakes" on public.quiz_mistakes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
        from public.quiz_items qi
        join public.quizzes q          on q.id  = qi.quiz_id
        join public.documents d        on d.id  = q.document_id
        join public.knowledge_bases kb on kb.id = d.kb_id
       where qi.id = quiz_mistakes.quiz_item_id
         and kb.user_id = (select auth.uid())
    )
  );

create policy "Users can delete own quiz_mistakes" on public.quiz_mistakes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.quiz_mistakes from anon, authenticated;
grant select, insert, update, delete on table public.quiz_mistakes to authenticated;

create index if not exists quiz_mistakes_user_id_due_on_idx on public.quiz_mistakes (user_id, due_on);
create index if not exists quiz_mistakes_quiz_item_id_idx   on public.quiz_mistakes (quiz_item_id);

commit;

-- VERIFY (read-only; run as postgres in the SQL editor right after applying):
-- select 'table' as k, count(*)::text as v
--   from information_schema.tables where table_schema='public' and table_name='quiz_mistakes'
-- union all select 'rls', relrowsecurity::text from pg_class where oid = 'public.quiz_mistakes'::regclass
-- union all select 'policies', string_agg(policyname || ':' || cmd || ':' || array_to_string(roles, '+'), ' | ' order by policyname)
--   from pg_policies where schemaname='public' and tablename='quiz_mistakes'
-- union all select 'grants_' || grantee, string_agg(privilege_type, ',' order by privilege_type)
--   from information_schema.role_table_grants
--  where table_schema='public' and table_name='quiz_mistakes' and grantee in ('anon','authenticated')
--  group by grantee
-- union all select 'fks', string_agg(conname || ':' || confdeltype::text, ', ' order by conname)
--   from pg_constraint where conrelid='public.quiz_mistakes'::regclass and contype='f'
-- union all select 'checks', string_agg(conname, ', ' order by conname)
--   from pg_constraint where conrelid='public.quiz_mistakes'::regclass and contype='c'
-- union all select 'indexes', string_agg(indexname, ', ' order by indexname)
--   from pg_indexes where schemaname='public' and tablename='quiz_mistakes'
-- union all select 'rows', count(*)::text from public.quiz_mistakes;
--
-- Expected rows (8):
--   table                | 1
--   rls                  | true
--   policies             | Users can delete own quiz_mistakes:DELETE:authenticated | Users can insert own quiz_mistakes:INSERT:authenticated | Users can read own quiz_mistakes:SELECT:authenticated | Users can update own quiz_mistakes:UPDATE:authenticated
--   grants_authenticated | DELETE,INSERT,SELECT,UPDATE
--   fks                  | quiz_mistakes_quiz_item_id_fkey:c, quiz_mistakes_user_id_fkey:c
--   checks               | quiz_mistakes_stage_valid
--   indexes              | quiz_mistakes_pkey, quiz_mistakes_quiz_item_id_idx, quiz_mistakes_user_id_due_on_idx
--   rows                 | 0
-- A `grants_anon` row (9 rows in all) is a failure. A second apply must print
-- the same 8 rows. (scripts/verify-mistakes-db.mjs runs this query on the
-- fixture and asserts exactly these eight lines, twice.)
--
-- ROLLBACK (loses every recorded mistake; nothing else depends on the table):
--   drop table if exists public.quiz_mistakes;
