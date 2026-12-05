-- Big item 6b, subject delete, PR 1 of 2, migration PART A (additive).
-- Applied to production BY HAND, BEFORE the merge, with the owner's yes, after
-- the read-only PRE-CHECK below. Safe before the merge: it adds two columns
-- with a default and two functions nobody can call but the service role; no
-- deployed code reads or writes any of it. PART B
-- (20261205_subject_delete_revokes.sql) is applied AFTER the merge.
--
-- 1. usage_counters.removed_uploads / removed_conversations: the ALLOWANCE
--    LEDGER of deletions. Two counts read rows that a delete removes:
--      - the day's kept uploads (src/lib/ingest-material.ts todaysKeptUploads:
--        today's documents, UTC day, not status 'error', not the sample);
--      - the month's conversations (src/lib/limits-server.ts
--        checkConversationLimit: conversations created since the month start).
--    Deleting a subject (or a material) would lower those counts and give
--    used allowance back. The delete records what it removes here, on the
--    student's row for today (UTC), and both readers add it back. Only the
--    two functions below write these columns: `authenticated` keeps SELECT
--    on usage_counters and nothing else (20261007).
-- 2. delete_subject(p_user, p_kb) and delete_document(p_user, p_doc): ONE
--    transaction each. Lock the row (FOR UPDATE: a concurrent documents or
--    conversations insert takes FOR KEY SHARE on the parent and waits, then
--    fails its foreign key, so the count below is exact), count by the
--    readers' own rules, add the counts to today's ledger row, delete the row
--    filtered on its id AND the owner, and raise unless exactly one row went.
--    A raise rolls the ledger back with it: never a refund, never a double
--    count on retry. delete_subject also takes the ids of the tree beneath the
--    subject before the delete and counts them again after it, in the same
--    transaction: a row left behind raises and undoes everything, and the two
--    counts are returned for the route's log line. The cascade removes everything beneath the row (chunks,
--    quizzes, quiz_items, quiz_mistakes; for a subject also documents,
--    conversations, messages).
--    SECURITY DEFINER with search_path pinned to '' (every name below is
--    schema-qualified; pg_catalog is always searched first). EXECUTE is
--    revoked from PUBLIC, anon and authenticated and granted to service_role
--    only: the caller is a server route that has already checked ownership
--    under the student's own session. The user id is an argument, so a
--    student able to call this could delete another student's subject; that
--    is why no student role may.
--
-- UTC: the day is (now() at time zone 'utc')::date and the month starts at
-- date_trunc('month', now() at time zone 'utc'). The readers count the day in
-- UTC (utcDayStart) and the month in the server's local time, which is UTC on
-- Vercel (conversationMonthWindow's own note).
--
-- Idempotent: safe to re-run; a second run prints the same VERIFY rows.

begin;

alter table public.usage_counters
  add column if not exists removed_uploads int not null default 0;

alter table public.usage_counters
  add column if not exists removed_conversations int not null default 0;

alter table public.usage_counters
  drop constraint if exists usage_counters_removed_non_negative;

alter table public.usage_counters
  add constraint usage_counters_removed_non_negative
  check (removed_uploads >= 0 and removed_conversations >= 0);

comment on column public.usage_counters.removed_uploads is
  'Today''s kept uploads (UTC day, not error, not the sample) removed by a subject or material delete; todaysKeptUploads adds it back. Written only by delete_subject / delete_document.';
comment on column public.usage_counters.removed_conversations is
  'This month''s conversations removed by a subject delete; checkConversationLimit adds the month''s sum back. Written only by delete_subject.';

create or replace function public.delete_subject(p_user uuid, p_kb uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_day_start timestamptz := (now() at time zone 'utc')::date::timestamp at time zone 'utc';
  v_month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  v_uploads int;
  v_conversations int;
  v_deleted int;
  v_docs uuid[];
  v_quizzes uuid[];
  v_items uuid[];
  v_convs uuid[];
  v_before jsonb;
  v_after jsonb;
begin
  if p_user is null or p_kb is null then
    raise exception 'delete_subject: a null argument' using errcode = '22004';
  end if;

  perform 1 from public.knowledge_bases k
   where k.id = p_kb and k.user_id = p_user
   for update;
  if not found then
    raise exception 'delete_subject: no such subject for this user' using errcode = 'P0002';
  end if;

  select count(*) into v_uploads
    from public.documents d
   where d.kb_id = p_kb
     and d.status is distinct from 'error'
     and d.is_sample is not true
     and d.created_at >= v_day_start;

  select count(*) into v_conversations
    from public.conversations c
   where c.kb_id = p_kb
     and c.user_id = p_user
     and c.created_at >= v_month_start;

  if v_uploads > 0 or v_conversations > 0 then
    insert into public.usage_counters as u (user_id, day, removed_uploads, removed_conversations)
    values (p_user, v_day, v_uploads, v_conversations)
    on conflict (user_id, day) do update
      set removed_uploads = u.removed_uploads + excluded.removed_uploads,
          removed_conversations = u.removed_conversations + excluded.removed_conversations;
  end if;

  -- The tree beneath the subject, by id, taken before the delete: once the
  -- parents are gone nothing else links a quiz item or a message to it, so
  -- these ids are the only way to look for an orphan afterwards.
  v_docs := array(select d.id from public.documents d where d.kb_id = p_kb);
  v_quizzes := array(select q.id from public.quizzes q where q.document_id = any(v_docs));
  v_items := array(select i.id from public.quiz_items i where i.quiz_id = any(v_quizzes));
  v_convs := array(select c.id from public.conversations c where c.kb_id = p_kb);
  v_before := jsonb_build_object(
    'documents', cardinality(v_docs),
    'chunks', (select count(*) from public.chunks ch where ch.kb_id = p_kb or ch.document_id = any(v_docs)),
    'quizzes', cardinality(v_quizzes),
    'quiz_items', cardinality(v_items),
    'quiz_mistakes', (select count(*) from public.quiz_mistakes m where m.quiz_item_id = any(v_items)),
    'conversations', cardinality(v_convs),
    'messages', (select count(*) from public.messages ms where ms.conversation_id = any(v_convs)));

  delete from public.knowledge_bases k where k.id = p_kb and k.user_id = p_user;
  get diagnostics v_deleted = row_count;
  if v_deleted <> 1 then
    raise exception 'delete_subject: expected to delete 1 row, deleted %', v_deleted;
  end if;

  -- The cascade ran inside the statement above; anything left is an orphan,
  -- and the whole delete (and the ledger) is rolled back rather than kept.
  v_after := jsonb_build_object(
    'documents', (select count(*) from public.documents d where d.id = any(v_docs) or d.kb_id = p_kb),
    'chunks', (select count(*) from public.chunks ch where ch.kb_id = p_kb or ch.document_id = any(v_docs)),
    'quizzes', (select count(*) from public.quizzes q where q.id = any(v_quizzes)),
    'quiz_items', (select count(*) from public.quiz_items i where i.id = any(v_items)),
    'quiz_mistakes', (select count(*) from public.quiz_mistakes m where m.quiz_item_id = any(v_items)),
    'conversations', (select count(*) from public.conversations c where c.id = any(v_convs) or c.kb_id = p_kb),
    'messages', (select count(*) from public.messages ms where ms.conversation_id = any(v_convs)));
  if exists (select 1 from jsonb_each_text(v_after) e where e.value <> '0') then
    raise exception 'delete_subject: rows remain beneath the subject after the delete: %', v_after;
  end if;

  return jsonb_build_object(
    'deleted', v_deleted,
    'removed_uploads', v_uploads,
    'removed_conversations', v_conversations,
    'before', v_before,
    'after', v_after);
end;
$$;

create or replace function public.delete_document(p_user uuid, p_doc uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_day_start timestamptz := (now() at time zone 'utc')::date::timestamp at time zone 'utc';
  v_status text;
  v_sample boolean;
  v_created timestamptz;
  v_uploads int;
  v_deleted int;
begin
  if p_user is null or p_doc is null then
    raise exception 'delete_document: a null argument' using errcode = '22004';
  end if;

  select d.status, d.is_sample, d.created_at into v_status, v_sample, v_created
    from public.documents d
    join public.knowledge_bases k on k.id = d.kb_id
   where d.id = p_doc and k.user_id = p_user
   for update of d;
  if not found then
    raise exception 'delete_document: no such material for this user' using errcode = 'P0002';
  end if;

  v_uploads := case
    when v_status is distinct from 'error' and v_sample is not true and v_created >= v_day_start then 1
    else 0
  end;

  if v_uploads > 0 then
    insert into public.usage_counters as u (user_id, day, removed_uploads)
    values (p_user, v_day, v_uploads)
    on conflict (user_id, day) do update
      set removed_uploads = u.removed_uploads + excluded.removed_uploads;
  end if;

  delete from public.documents d
   using public.knowledge_bases k
   where d.id = p_doc and k.id = d.kb_id and k.user_id = p_user;
  get diagnostics v_deleted = row_count;
  if v_deleted <> 1 then
    raise exception 'delete_document: expected to delete 1 row, deleted %', v_deleted;
  end if;

  return jsonb_build_object('deleted', v_deleted, 'removed_uploads', v_uploads);
end;
$$;

comment on function public.delete_subject(uuid, uuid) is
  'Big item 6b: delete one subject of p_user, recording today''s kept uploads and this month''s conversations it removes in usage_counters, in one transaction. service_role only; the route checks ownership under the student session first.';
comment on function public.delete_document(uuid, uuid) is
  'Register #47 + 6b: delete one material of p_user, recording it in usage_counters.removed_uploads when it is one of today''s kept uploads, in one transaction. service_role only.';

revoke all on function public.delete_subject(uuid, uuid) from public, anon, authenticated;
revoke all on function public.delete_document(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_subject(uuid, uuid) to service_role;
grant execute on function public.delete_document(uuid, uuid) to service_role;

commit;

-- The PRE-CHECK below is read-only. Run it as postgres in the SQL editor on
-- production BEFORE applying the statements above.
-- PRE-CHECK (read-only, before applying):
-- select 'usage_counters_columns' as k, string_agg(column_name, ',' order by ordinal_position) as v
--   from information_schema.columns where table_schema = 'public' and table_name = 'usage_counters'
-- union all select 'usage_counters_pkey', pg_get_constraintdef(oid)
--   from pg_constraint where conrelid = 'public.usage_counters'::regclass and contype = 'p'
-- union all select 'documents_is_sample', data_type || ' ' || is_nullable || ' ' || coalesce(column_default, 'NULL')
--   from information_schema.columns where table_schema = 'public' and table_name = 'documents' and column_name = 'is_sample'
-- union all select 'functions_present', coalesce(string_agg(p.proname, ',' order by p.proname), '-')
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname in ('delete_subject', 'delete_document')
-- union all select 'usage_counters_' || r, coalesce(string_agg(p, ',' order by p) filter (where has_table_privilege(r, 'public.usage_counters', p)), '-')
--   from (values ('anon'), ('authenticated'), ('service_role')) as t(r), unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) as p
--  group by r;
--
-- Pre-check rows (7), as the fixture answers before this migration:
--   usage_counters_columns | user_id,day,query_count,upload_count,summary_count,quiz_count
--   usage_counters_pkey | PRIMARY KEY (user_id, day)
--   documents_is_sample | boolean NO false
--   functions_present | -
--   usage_counters_anon | SELECT
--   usage_counters_authenticated | SELECT
--   usage_counters_service_role | DELETE,INSERT,SELECT,UPDATE
-- A different column list, a different primary key, a missing is_sample, a
-- function of either name already there, or a student holding a write on
-- usage_counters IS a reason to stop and read the table first.

-- VERIFY (read-only; run as postgres in the SQL editor right after applying):
-- select 'removed_uploads' as k, data_type || ' ' || is_nullable || ' ' || coalesce(column_default, 'NULL') as v
--   from information_schema.columns where table_schema = 'public' and table_name = 'usage_counters' and column_name = 'removed_uploads'
-- union all select 'removed_conversations', data_type || ' ' || is_nullable || ' ' || coalesce(column_default, 'NULL')
--   from information_schema.columns where table_schema = 'public' and table_name = 'usage_counters' and column_name = 'removed_conversations'
-- union all select 'removed_check', pg_get_constraintdef(oid)
--   from pg_constraint where conrelid = 'public.usage_counters'::regclass and conname = 'usage_counters_removed_non_negative'
-- union all select 'fn_delete_document', coalesce(string_agg('definer=' || p.prosecdef::text || ' config=' || array_to_string(p.proconfig, ',') || ' returns=' || p.prorettype::regtype::text || ' args=' || pg_get_function_identity_arguments(p.oid), ' ; '), '-')
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname = 'delete_document'
-- union all select 'fn_delete_subject', coalesce(string_agg('definer=' || p.prosecdef::text || ' config=' || array_to_string(p.proconfig, ',') || ' returns=' || p.prorettype::regtype::text || ' args=' || pg_get_function_identity_arguments(p.oid), ' ; '), '-')
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname = 'delete_subject'
-- union all select 'exec_delete_document', string_agg(r || '=' || has_function_privilege(r, 'public.delete_document(uuid, uuid)', 'EXECUTE')::text, ' ' order by r)
--   from (values ('public'), ('anon'), ('authenticated'), ('service_role')) as b(r)
-- union all select 'exec_delete_subject', string_agg(r || '=' || has_function_privilege(r, 'public.delete_subject(uuid, uuid)', 'EXECUTE')::text, ' ' order by r)
--   from (values ('public'), ('anon'), ('authenticated'), ('service_role')) as b(r)
-- union all select 'usage_counters_authenticated', coalesce(string_agg(p, ',' order by p) filter (where has_table_privilege('authenticated', 'public.usage_counters', p)), '-')
--   from unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) as p
-- union all select 'rows_with_removed', count(*)::text from public.usage_counters where removed_uploads > 0 or removed_conversations > 0;
--
-- Expected rows (9):
--   removed_uploads | integer NO 0
--   removed_conversations | integer NO 0
--   removed_check | CHECK (((removed_uploads >= 0) AND (removed_conversations >= 0)))
--   fn_delete_document | definer=true config=search_path="" returns=jsonb args=p_user uuid, p_doc uuid
--   fn_delete_subject | definer=true config=search_path="" returns=jsonb args=p_user uuid, p_kb uuid
--   exec_delete_document | anon=false authenticated=false public=false service_role=true
--   exec_delete_subject | anon=false authenticated=false public=false service_role=true
--   usage_counters_authenticated | SELECT
--   rows_with_removed | 0
-- A second apply must print the same 9 rows.
-- (scripts/verify-subject-delete-db.mjs runs both queries on the fixture and
-- asserts exactly these lines, the VERIFY twice.)
--
-- REVERT (only while no deployed code calls the functions or reads the columns):
--   begin;
--   drop function if exists public.delete_document(uuid, uuid);
--   drop function if exists public.delete_subject(uuid, uuid);
--   alter table public.usage_counters drop constraint if exists usage_counters_removed_non_negative;
--   alter table public.usage_counters drop column if exists removed_conversations;
--   alter table public.usage_counters drop column if exists removed_uploads;
--   commit;
