-- Commercial gap, step 2: the paywall's events inside the iOS app.
--
-- WHY. 170 accounts since 2026-12-14, 0 purchases, and nothing on record says
-- where the way to Pro stops: only a COMPLETED purchase writes a row
-- (public.apple_subscriptions). This table holds one row per step a signed-in
-- student takes on the paywall: opened (and from which screen), price loaded
-- or not, Subscribe pressed, purchase succeeded / cancelled / failed / waiting
-- / paid but not verified, Restore pressed and its result.
--
-- WHAT A ROW HOLDS (src/lib/iap/events.ts is the same lists, and
-- scripts/verify-pro-entry.mjs holds the two together):
--   user_id   the account, from the session cookie on the server, never from
--             the request body;
--   event     one of eleven names;
--   source    the screen the paywall was opened from, one of ten names;
--   detail    null, a short code, or StoreKit's failure message after the
--             server removed addresses, emails, identifiers and any long run of letters
--             and digits (a token, a receipt, a signed transaction), cut to
--             120 characters.
-- No email, no name, no token, no receipt, no price, no transaction id.
--
-- WHO MAY DO WHAT:
--   anon           nothing.
--   authenticated  nothing: no grant and no policy, so no student reads or
--                  writes a row, their own included (RLS is on with no policy).
--   service_role   SELECT and INSERT: the one route, POST /api/iap/event,
--                  which counts the account's rows of the last 24 hours (past
--                  200 it writes nothing) and inserts one. No UPDATE, no DELETE:
--                  a row is never changed; deleting the account removes its
--                  rows through the foreign key's ON DELETE CASCADE.
--
-- Idempotent: safe to run more than once. Run on production BEFORE the merge.
-- While the table is missing the route's insert fails, is logged once per
-- request and changes nothing for the student: the paywall, the purchase and
-- the restore do not wait for it and do not read its answer.

create table if not exists public.iap_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event text not null,
  source text not null default 'direct',
  detail text,
  created_at timestamptz not null default now()
);

alter table public.iap_events drop constraint if exists iap_events_event_check;
alter table public.iap_events add constraint iap_events_event_check
  check (event in (
    'paywall_opened', 'products_loaded', 'products_unavailable', 'subscribe_pressed',
    'purchase_succeeded', 'purchase_cancelled', 'purchase_failed', 'purchase_pending',
    'purchase_unverified', 'restore_pressed', 'restore_result'
  ));

alter table public.iap_events drop constraint if exists iap_events_source_check;
alter table public.iap_events add constraint iap_events_source_check
  check (source in (
    'home', 'settings', 'limit-subjects', 'limit-files', 'refusal-ask', 'refusal-upload',
    'refusal-camera', 'refusal-summary', 'refusal-quiz', 'direct'
  ));

alter table public.iap_events drop constraint if exists iap_events_detail_length;
alter table public.iap_events add constraint iap_events_detail_length
  check (detail is null or char_length(detail) between 1 and 120);

-- The route's count of one account's last 24 hours, and the funnel by day.
create index if not exists iap_events_user_created on public.iap_events (user_id, created_at desc);
create index if not exists iap_events_created on public.iap_events (created_at);

alter table public.iap_events enable row level security;
-- No policy, on purpose: with RLS on and none, authenticated and anon see and
-- write nothing even if a grant were ever added by mistake.

-- Supabase's default privileges grant every new table to anon, authenticated
-- and service_role; take them all back, then give exactly the above.
revoke all on table public.iap_events from public, anon, authenticated, service_role;
grant select, insert on table public.iap_events to service_role;

-- VERIFY (read-only; run after the statements above):
-- select 'table' as what, relname || ' rls=' || relrowsecurity as value from pg_class where oid = 'public.iap_events'::regclass
-- union all
-- select 'grant', r || ': ' || string_agg(p || '=' || has_table_privilege(r, 'public.iap_events', p)::text, ' ' order by o)
--   from (values ('anon'), ('authenticated'), ('service_role')) as rr(r),
--        (values ('SELECT', 1), ('INSERT', 2), ('UPDATE', 3), ('DELETE', 4)) as pp(p, o)
--  group by r
-- union all
-- select 'policies', count(*)::text from pg_policies where schemaname = 'public' and tablename = 'iap_events'
-- union all
-- select 'constraint', conname from pg_constraint where conrelid = 'public.iap_events'::regclass and contype in ('c', 'f', 'p')
-- union all
-- select 'rows', count(*)::text from public.iap_events
-- order by 1, 2;
--
-- Expected rows (11):
--   constraint | iap_events_detail_length
--   constraint | iap_events_event_check
--   constraint | iap_events_pkey
--   constraint | iap_events_source_check
--   constraint | iap_events_user_id_fkey
--   grant      | anon: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant      | authenticated: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant      | service_role: SELECT=true INSERT=true UPDATE=false DELETE=false
--   policies   | 0
--   rows       | 0
--   table      | iap_events rls=true
--
-- ROLLBACK (the rows are measurements, nothing reads them back into the app;
-- with the table gone the route's insert fails and is logged, nothing else):
-- drop table if exists public.iap_events;
