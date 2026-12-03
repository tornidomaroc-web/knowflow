-- Big item 6, subject settings, PR 1 of 2: subject icons and safe subject
-- updates. No screen changes with this file; PR 2 adds the sheet that writes
-- `icon` and `name` (the icon picker and the subject rename).
--
-- 1. knowledge_bases.icon: the student's chosen icon. NULL = the default clay
--    book, which every subject has today. A CHECK holds it to the eleven keys
--    of SUBJECT_ICON_KEYS (src/lib/subject-icons.ts), in the same order;
--    scripts/verify-subject-icons.mjs holds the two lists equal.
-- 2. knowledge_bases_name_length: a name is 1 to 60 characters
--    (SUBJECT_NAME_MAX in src/lib/subject-icons.ts) and not blank. The bound is
--    on the name AS STORED: a bound on the trimmed name alone would let a
--    client store a one-letter name followed by a megabyte of spaces. The
--    creation form gets maxLength 60 (UTF-16 units, never looser than these
--    code points).
--    It is added NOT VALID and then VALIDATED only when every existing name
--    already passes. If the pre-check finds a name that breaks it, the
--    constraint stays NOT VALID: every NEW insert and every UPDATE is still
--    held to it, no existing name is rewritten or truncated by us, and the
--    migration does not abort. The VERIFY row `name_check` says which happened.
-- 3. Column grants. `authenticated` held UPDATE on the whole table, so a
--    student could rewrite their own subject's created_at, language, user_id
--    or id directly through PostgREST (study icons-study-7c7101e, finding 5).
--    UPDATE becomes (name, icon) only. SELECT, INSERT and DELETE are untouched,
--    and so are anon (no write since 20261007) and service_role (table-wide).
--    RLS is untouched: "Users can manage own KBs" still limits every verb to
--    the student's own rows. No route of ours updates this table today (no
--    .update on knowledge_bases anywhere in src/ or services/), so nothing that
--    runs loses a write.
--
-- Revoking table-wide UPDATE also revokes any column-level UPDATE (Postgres:
-- "the corresponding column privileges are automatically revoked"), so the
-- revoke + grant pair leaves exactly (name, icon), however many times it runs.
--
-- Idempotent: safe to re-run; a second run prints the same VERIFY rows.
-- Applied to production BY HAND, before the merge, with the owner's yes, after
-- the read-only PRE-CHECK below. Safe before the merge: no deployed code reads
-- or writes `icon`, and no deployed code updates the table.

begin;

alter table public.knowledge_bases
  add column if not exists icon text;

alter table public.knowledge_bases
  drop constraint if exists knowledge_bases_icon_check;

alter table public.knowledge_bases
  add constraint knowledge_bases_icon_check check (
    icon is null or icon in (
      'science', 'maths', 'physics', 'chemistry', 'languages', 'literature',
      'social', 'islamic', 'philosophy', 'economics', 'computing'
    )
  );

comment on column public.knowledge_bases.icon is
  'The student''s chosen subject icon (SUBJECT_ICON_KEYS, src/lib/subject-icons.ts); NULL = the default book.';

alter table public.knowledge_bases
  drop constraint if exists knowledge_bases_name_length;

alter table public.knowledge_bases
  add constraint knowledge_bases_name_length
  check (char_length(name) between 1 and 60 and btrim(name) <> '') not valid;

do $$
begin
  if not exists (
    select 1 from public.knowledge_bases
     where not (char_length(name) between 1 and 60 and btrim(name) <> '')
  ) then
    alter table public.knowledge_bases validate constraint knowledge_bases_name_length;
  else
    raise notice 'knowledge_bases_name_length left NOT VALID: % existing name(s) break it',
      (select count(*) from public.knowledge_bases
        where not (char_length(name) between 1 and 60 and btrim(name) <> ''));
  end if;
end $$;

revoke update on table public.knowledge_bases from authenticated;
grant update (name, icon) on table public.knowledge_bases to authenticated;

commit;

-- The PRE-CHECK below is read-only: it counts names and reads none. Run it as
-- postgres in the SQL editor on production BEFORE applying the statements above.
-- PRE-CHECK (read-only, before applying):
-- select 'names_breaking_1_60' as k, count(*)::text as v
--   from public.knowledge_bases
--  where not (char_length(name) between 1 and 60 and btrim(name) <> '')
-- union all select 'names_over_60', count(*)::text from public.knowledge_bases where char_length(name) > 60
-- union all select 'names_blank', count(*)::text from public.knowledge_bases where btrim(name) = ''
-- union all select 'icon_column', count(*)::text
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'knowledge_bases' and column_name = 'icon'
-- union all select 'update_' || r, string_agg(c.attname, ',' order by c.attnum)
--   from (values ('anon'), ('authenticated'), ('service_role')) as t(r)
--   left join pg_attribute c on c.attrelid = 'public.knowledge_bases'::regclass and c.attnum > 0
--        and not c.attisdropped and has_column_privilege(r, 'public.knowledge_bases', c.attname, 'UPDATE')
--  group by r
-- union all select 'update_table_' || r, has_table_privilege(r, 'public.knowledge_bases', 'UPDATE')::text
--   from (values ('anon'), ('authenticated'), ('service_role')) as t(r)
-- union all select 'column_acls', coalesce(string_agg(attname || '=' || attacl::text, ' ' order by attnum), '<none>')
--   from pg_attribute where attrelid = 'public.knowledge_bases'::regclass and attacl is not null;
--
-- Pre-check rows (11), as the fixture answers before this migration:
--   names_breaking_1_60      | 0
--   names_over_60            | 0
--   names_blank              | 0
--   icon_column              | 0
--   update_anon              | <null>
--   update_authenticated     | id,user_id,name,description,language,created_at
--   update_service_role      | id,user_id,name,description,language,created_at
--   update_table_anon        | false
--   update_table_authenticated | true
--   update_table_service_role  | true
--   column_acls              | <none>
-- (`update_anon` prints an empty cell in the editor.) On production the three
-- name counts are the real ones. Any count above 0 is not a reason to stop: it
-- means `name_check` will read `validated=false` after applying (see 2 above),
-- and the owner says which names to shorten. Any other line that differs (a
-- column grant already there, anon holding UPDATE, service_role without it,
-- an icon column already there) IS a reason to stop and read the grants first.

-- VERIFY (read-only; run as postgres in the SQL editor right after applying):
-- select 'column' as k, c.data_type || ' ' || c.is_nullable || ' ' || coalesce(c.column_default, 'NULL') as v
--   from information_schema.columns c
--  where c.table_schema = 'public' and c.table_name = 'knowledge_bases' and c.column_name = 'icon'
-- union all select 'icon_check', pg_get_constraintdef(oid)
--   from pg_constraint where conrelid = 'public.knowledge_bases'::regclass and conname = 'knowledge_bases_icon_check'
-- union all select 'name_check', pg_get_constraintdef(oid) || ' validated=' || convalidated::text
--   from pg_constraint where conrelid = 'public.knowledge_bases'::regclass and conname = 'knowledge_bases_name_length'
-- union all select 'checks', string_agg(conname, ', ' order by conname)
--   from pg_constraint where conrelid = 'public.knowledge_bases'::regclass and contype = 'c'
-- union all select 'fks', string_agg(conrelid::regclass::text || '.' || conname || ':' || confdeltype::text, ', ' order by conrelid::regclass::text, conname)
--   from pg_constraint where contype = 'f' and (conrelid = 'public.knowledge_bases'::regclass or confrelid = 'public.knowledge_bases'::regclass)
-- union all select 'policies', string_agg(policyname || ':' || cmd, ', ' order by policyname)
--   from pg_policies where schemaname = 'public' and tablename = 'knowledge_bases'
-- union all select 'table_' || r, coalesce(string_agg(p, ',' order by p) filter (where has_table_privilege(r, 'public.knowledge_bases', p)), '-')
--   from (values ('anon'), ('authenticated'), ('service_role')) as t(r), unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) as p
--  group by r
-- union all select 'update_cols_authenticated', string_agg(attname, ',' order by attname)
--   from pg_attribute where attrelid = 'public.knowledge_bases'::regclass and attnum > 0 and not attisdropped
--    and has_column_privilege('authenticated', 'public.knowledge_bases', attname, 'UPDATE')
-- union all select 'rows_with_icon', count(*)::text from public.knowledge_bases where icon is not null;
--
-- Expected rows (11):
--   column                    | text YES NULL
--   icon_check                | CHECK (((icon IS NULL) OR (icon = ANY (ARRAY['science'::text, 'maths'::text, 'physics'::text, 'chemistry'::text, 'languages'::text, 'literature'::text, 'social'::text, 'islamic'::text, 'philosophy'::text, 'economics'::text, 'computing'::text]))))
--   name_check                | CHECK ((((char_length(name) >= 1) AND (char_length(name) <= 60)) AND (btrim(name) <> ''::text))) validated=true
--   checks                    | knowledge_bases_icon_check, knowledge_bases_name_length
--   fks                       | chunks.chunks_kb_id_fkey:c, conversations.conversations_kb_id_fkey:c, documents.documents_kb_id_fkey:c, knowledge_bases.knowledge_bases_user_id_fkey:c
--   policies                  | Users can manage own KBs:ALL
--   table_anon                | SELECT
--   table_authenticated       | DELETE,INSERT,SELECT
--   table_service_role        | DELETE,INSERT,SELECT,UPDATE
--   update_cols_authenticated | icon,name
--   rows_with_icon            | 0
-- `name_check ... validated=false` instead is right ONLY when the pre-check
-- counted a breaking name. A second apply must print the same 11 rows.
-- (scripts/verify-subject-settings-db.mjs runs this query on the fixture and
-- asserts exactly these lines, twice.)
--
-- REVERT (only while no deployed code names `icon`; PR 2's reads do):
--   begin;
--   revoke update on table public.knowledge_bases from authenticated;
--   grant update on table public.knowledge_bases to authenticated;
--   alter table public.knowledge_bases drop constraint if exists knowledge_bases_name_length;
--   alter table public.knowledge_bases drop constraint if exists knowledge_bases_icon_check;
--   alter table public.knowledge_bases drop column if exists icon;
--   commit;
