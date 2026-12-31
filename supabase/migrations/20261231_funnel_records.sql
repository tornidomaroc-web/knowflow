-- The steps before a purchase that nothing recorded: where an account was made,
-- which Pro offers a student was really shown, and how often /pricing is read.
--
-- WHY. In 30 days 45 students opened the paywall and 2 pressed Subscribe, and
-- three things could not be said: how many were ever SHOWN an offer (only a
-- press left a row), how many people read the web's /pricing at all, and where
-- 150 of 701 accounts were made (an email account names no platform).
--
-- WHAT IS KEPT (src/lib/funnel.ts holds the same lists, and
-- scripts/verify-funnel-records-db.mjs holds the two together):
--   signup_platforms  one row per account: app (iPhone, iPad), web or android.
--                     Written once by the server. The primary key refuses a
--                     second row and no role may UPDATE, so it never changes.
--                     An account with no row is UNKNOWN: every account made
--                     before this, and nothing here guesses them.
--   offer_views       one row per account, place and UTC day: that offer's
--                     button was on the screen. The primary key makes the
--                     second sight of the day no row at all, so an account can
--                     add ten rows a day at most. A table of its own, NOT
--                     public.iap_events, whose 200 rows a day the purchase
--                     events need.
--   pricing_views     one row per UTC day: a number. No account, no address,
--                     no identifier. It stops at 20,000 a day, so neither the
--                     table nor the number grows without bound: a day that
--                     reads 20,000 means "20,000 or more, and probably a flood".
--
-- NO COLUMN MORE THAN /privacy NAMES. No table keeps a time of day: the text
-- says "the day", so the day is all there is. Each column and its clause:
-- docs/copy-drafts/funnel_records.md.
--
-- WHO MAY DO WHAT:
--   anon, authenticated  nothing: no grant and no policy, their own rows included.
--   service_role         SELECT and INSERT on the first two. No UPDATE, no
--                        DELETE: deleting the account removes its rows (ON
--                        DELETE CASCADE). Nothing on pricing_views, only its
--                        one function, kf_pricing_view().
--
-- Applied to production BY HAND, BEFORE the merge, with the owner's yes. Safe
-- with the code before it live: three new tables and one new function, nothing
-- existing is altered. The other way round is safe too: while they are missing
-- the new code logs `kf-funnel-lost` and changes nothing for the student.
--
-- Idempotent: safe to run more than once. One transaction: all of it or none.

begin;

-- The two links lock auth.users for a moment. Rather fail than make sign-ins wait.
set local lock_timeout = '5s';

create table if not exists public.signup_platforms (
  user_id uuid primary key references auth.users (id) on delete cascade,
  platform text not null
);
alter table public.signup_platforms drop constraint if exists signup_platforms_platform_check;
alter table public.signup_platforms add constraint signup_platforms_platform_check
  check (platform in ('app', 'web', 'android'));

create table if not exists public.offer_views (
  user_id uuid not null references auth.users (id) on delete cascade,
  place text not null,
  day date not null default (now() at time zone 'utc')::date,
  platform text not null,
  primary key (user_id, place, day)
);
alter table public.offer_views drop constraint if exists offer_views_place_check;
alter table public.offer_views add constraint offer_views_place_check
  check (place in (
    'home', 'settings', 'limit-subjects', 'limit-files', 'refusal-ask', 'refusal-upload',
    'refusal-camera', 'refusal-summary', 'refusal-quiz', 'pricing'
  ));
alter table public.offer_views drop constraint if exists offer_views_platform_check;
alter table public.offer_views add constraint offer_views_platform_check
  check (platform in ('app', 'web', 'android'));

create table if not exists public.pricing_views (
  day date primary key,
  views integer not null,
  constraint pricing_views_views_check check (views between 1 and 20000)
);

comment on table public.signup_platforms is 'Where an account was made, written once by the server. No row: unknown.';
comment on table public.offer_views is 'One row per account, place and UTC day a Pro offer was on the screen.';
comment on table public.pricing_views is 'Views of the web''s /pricing per UTC day, a count alone, at most 20,000. Written only by kf_pricing_view().';

-- RLS on and NO policy, on purpose: a student sees nothing even if a grant were ever added by mistake.
alter table public.signup_platforms enable row level security;
alter table public.offer_views enable row level security;
alter table public.pricing_views enable row level security;

-- Supabase's default privileges grant every new table to all three API roles.
revoke all on table public.signup_platforms, public.offer_views, public.pricing_views from public, anon, authenticated, service_role;
grant select, insert on table public.signup_platforms, public.offer_views to service_role;

-- One view of /pricing, today. False when the day is full. A view that would
-- wait more than half a second for its turn is dropped with an error: a count
-- is not worth a queue of connections.
create or replace function public.kf_pricing_view()
returns boolean
language plpgsql
security definer
set search_path = ''
set lock_timeout = '500ms'
as $$
declare
  v_day date := (clock_timestamp() at time zone 'utc')::date;
begin
  -- Without the row's lock, so a flood past the last view waits for nothing.
  if exists (select 1 from public.pricing_views p where p.day = v_day and p.views >= 20000) then
    return false;
  end if;
  insert into public.pricing_views as p (day, views) values (v_day, 1)
    on conflict (day) do update set views = p.views + 1 where p.views < 20000;
  return found;
end;
$$;

revoke all on function public.kf_pricing_view() from public, anon, authenticated;
grant execute on function public.kf_pricing_view() to service_role;

commit;

-- The API reads the new tables and the function at once.
notify pgrst, 'reload schema';

-- VERIFY (read-only; run after the statements above):
-- with t(name) as (values ('signup_platforms'), ('offer_views'), ('pricing_views'))
-- select 'table' as what, c.relname || ' rls=' || c.relrowsecurity || ' policies=' || (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as value
--   from pg_class c join t on c.oid = ('public.' || t.name)::regclass
-- union all
-- select 'grant', t.name || ' ' || r || ': ' || string_agg(p || '=' || has_table_privilege(r, 'public.' || t.name, p)::text, ' ' order by o)
--   from t, (values ('anon'), ('authenticated'), ('service_role')) as rr(r),
--        (values ('SELECT', 1), ('INSERT', 2), ('UPDATE', 3), ('DELETE', 4)) as pp(p, o)
--  group by t.name, r
-- union all
-- select 'key', t.name || ' ' || pg_get_constraintdef(k.oid) from pg_constraint k join t on k.conrelid = ('public.' || t.name)::regclass where k.contype in ('p', 'f')
-- union all
-- select 'check', k.conname from pg_constraint k join t on k.conrelid = ('public.' || t.name)::regclass where k.contype = 'c'
-- union all
-- select 'columns', t.name || ' ' || (select string_agg(a.attname, ', ' order by a.attnum) from pg_attribute a where a.attrelid = ('public.' || t.name)::regclass and a.attnum > 0 and not a.attisdropped) from t
-- union all
-- select 'execute', f.proname || ' ' || string_agg(r || '=' || has_function_privilege(r, f.oid, 'EXECUTE')::text, ' ' order by o)
--   from pg_proc f, (values ('anon', 1), ('authenticated', 2), ('service_role', 3)) as rr(r, o)
--  where f.pronamespace = 'public'::regnamespace and f.proname = 'kf_pricing_view'
--  group by f.oid, f.proname
-- order by 1, 2;
--
-- Expected rows (25):
--   check   | offer_views_place_check
--   check   | offer_views_platform_check
--   check   | pricing_views_views_check
--   check   | signup_platforms_platform_check
--   columns | offer_views user_id, place, day, platform
--   columns | pricing_views day, views
--   columns | signup_platforms user_id, platform
--   execute | kf_pricing_view anon=false authenticated=false service_role=true
--   grant   | offer_views anon: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | offer_views authenticated: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | offer_views service_role: SELECT=true INSERT=true UPDATE=false DELETE=false
--   grant   | pricing_views anon: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | pricing_views authenticated: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | pricing_views service_role: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | signup_platforms anon: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | signup_platforms authenticated: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | signup_platforms service_role: SELECT=true INSERT=true UPDATE=false DELETE=false
--   key     | offer_views FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
--   key     | offer_views PRIMARY KEY (user_id, place, day)
--   key     | pricing_views PRIMARY KEY (day)
--   key     | signup_platforms FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
--   key     | signup_platforms PRIMARY KEY (user_id)
--   table   | offer_views rls=true policies=0
--   table   | pricing_views rls=true policies=0
--   table   | signup_platforms rls=true policies=0
--
-- ROLLBACK (measurements only: nothing reads them back into the app):
-- begin;
-- set local lock_timeout = '5s';
-- drop function if exists public.kf_pricing_view();
-- drop table if exists public.signup_platforms, public.offer_views, public.pricing_views;
-- commit;
