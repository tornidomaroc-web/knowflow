-- Commercial gap, step 3: the AI permission sheet's events.
--
-- WHY. 45 accounts since 2026-12-14 made a subject and never gave the AI
-- permission, and nothing on record says whether they saw the sheet
-- (src/components/ai-consent/AiConsentProvider.tsx) and declined, or never
-- reached an AI action: only "I agree" leaves a trace (user_metadata.ai_consent).
-- This table holds one row per step a signed-in student takes at the sheet:
-- shown (and what opened it), agreed, not now (button or Escape), superseded,
-- save failed (and why), and a press of the drop zone's file tile while the
-- account has no permission.
--
-- WHAT A ROW HOLDS (src/lib/consent-events.ts is the same lists, and
-- scripts/verify-consent-events.mjs holds the two together):
--   user_id   the account, from the session cookie on the server, never from
--             the request body;
--   event     one of six names;
--   source    what opened the sheet (or which way the file was to come), one
--             of seven names;
--   detail    null or a short CODE from a closed list (`first`, `escape`,
--             `no_session`, `http_500`, `sheet-camera`, ...). Never free text:
--             no file name, no question, no error message, no address.
-- No email, no name, no content of a material or a question.
--
-- WHO MAY DO WHAT:
--   anon           nothing.
--   authenticated  nothing: no grant and no policy, so no student reads or
--                  writes a row, their own included (RLS is on with no policy).
--   service_role   SELECT and INSERT: the one route, POST /api/consent/event,
--                  which counts the account's rows of the last 24 hours (past
--                  100 it writes nothing) and inserts one. No UPDATE, no DELETE:
--                  a row is never changed; deleting the account removes its
--                  rows through the foreign key's ON DELETE CASCADE.
--
-- Idempotent: safe to run more than once. Run on production BEFORE the merge.
-- While the table is missing the route's insert fails, is logged once per
-- request (`kf-consent-event-lost`) and changes nothing for the student: the
-- sheet does not wait for it and does not read its answer.

create table if not exists public.ai_consent_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event text not null,
  source text not null,
  detail text,
  created_at timestamptz not null default now()
);

alter table public.ai_consent_events drop constraint if exists ai_consent_events_event_check;
alter table public.ai_consent_events add constraint ai_consent_events_event_check
  check (event in (
    'sheet_shown', 'agreed', 'not_now', 'superseded', 'save_failed', 'file_tile_pressed'
  ));

alter table public.ai_consent_events drop constraint if exists ai_consent_events_source_check;
alter table public.ai_consent_events add constraint ai_consent_events_source_check
  check (source in (
    'upload', 'camera', 'sample', 'ask', 'summary', 'quiz', 'settings'
  ));

-- A code, not text: lower-case letters, digits, '_' and '-', at most 24.
-- The route accepts only each event's own codes (src/lib/consent-events.ts).
alter table public.ai_consent_events drop constraint if exists ai_consent_events_detail_code;
alter table public.ai_consent_events add constraint ai_consent_events_detail_code
  check (detail is null or detail ~ '^[a-z0-9_-]{1,24}$');

-- The route's count of one account's last 24 hours, and the funnel by day.
create index if not exists ai_consent_events_user_created on public.ai_consent_events (user_id, created_at desc);
create index if not exists ai_consent_events_created on public.ai_consent_events (created_at);

alter table public.ai_consent_events enable row level security;
-- No policy, on purpose: with RLS on and none, authenticated and anon see and
-- write nothing even if a grant were ever added by mistake.

-- Supabase's default privileges grant every new table to anon, authenticated
-- and service_role; take them all back, then give exactly the above.
revoke all on table public.ai_consent_events from public, anon, authenticated, service_role;
grant select, insert on table public.ai_consent_events to service_role;

-- VERIFY (read-only; run after the statements above):
-- select 'table' as what, relname || ' rls=' || relrowsecurity as value from pg_class where oid = 'public.ai_consent_events'::regclass
-- union all
-- select 'grant', r || ': ' || string_agg(p || '=' || has_table_privilege(r, 'public.ai_consent_events', p)::text, ' ' order by o)
--   from (values ('anon'), ('authenticated'), ('service_role')) as rr(r),
--        (values ('SELECT', 1), ('INSERT', 2), ('UPDATE', 3), ('DELETE', 4)) as pp(p, o)
--  group by r
-- union all
-- select 'policies', count(*)::text from pg_policies where schemaname = 'public' and tablename = 'ai_consent_events'
-- union all
-- select 'constraint', conname from pg_constraint where conrelid = 'public.ai_consent_events'::regclass and contype in ('c', 'f', 'p')
-- union all
-- select 'index', indexname from pg_indexes where schemaname = 'public' and tablename = 'ai_consent_events'
-- union all
-- select 'rows', count(*)::text from public.ai_consent_events
-- order by 1, 2;
--
-- Expected rows (14):
--   constraint | ai_consent_events_detail_code
--   constraint | ai_consent_events_event_check
--   constraint | ai_consent_events_pkey
--   constraint | ai_consent_events_source_check
--   constraint | ai_consent_events_user_id_fkey
--   grant      | anon: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant      | authenticated: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant      | service_role: SELECT=true INSERT=true UPDATE=false DELETE=false
--   index      | ai_consent_events_created
--   index      | ai_consent_events_pkey
--   index      | ai_consent_events_user_created
--   policies   | 0
--   rows       | 0
--   table      | ai_consent_events rls=true
--
-- ROLLBACK (the rows are measurements, nothing reads them back into the app;
-- with the table gone the route's insert fails and is logged, nothing else):
-- drop table if exists public.ai_consent_events;
