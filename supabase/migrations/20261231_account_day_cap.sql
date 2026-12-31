-- PR 4b, two things.
--   A. What ONE Free account may spend on AI in one UTC day (the figure is in
--      src/lib/free-ceiling.ts), inside the lock that already guards the pool.
--   B. Sign-up passes are deleted on a schedule, and with the account.
--
-- Applied to production BY HAND, BEFORE the merge, with the owner's yes, after
-- cron-check.sql answered. Safe before the merge: the functions the live code
-- calls, free_ai_reserve (five arguments) and free_ai_settle, are NOT touched,
-- and the new ones have names of their own, so PostgREST has nothing to choose
-- between. WITHOUT IT the new code refuses every Free AI call (503).
--
-- A. HOW THE CAP COUNTS, for one account and one day:
--   spent    what its finished calls are known to have cost. At the cap: `full`.
--   running  what its calls still running may cost, uploads left out. Spent and
--            running together at the cap: `busy`, over in seconds.
--   uploads  one at a time (`busy`). A PDF is held at 0.755 USD, more than the
--            cap, because its size says nothing about its text.
--   The call that asks is not counted, so a PDF passes at 0.49. The most an
--   account can spend in a day is therefore the cap, plus one call, plus one upload.
--   NOT counted against the account, only against the pool: a call that died
--   (never settled), and the part of a call whose cost is unknown because the
--   connection broke (known_usd leaves it out). Our fault does not close a
--   student's day.
--
-- THE TABLE NOW NAMES THE ACCOUNT, which 20261229_free_daily_ceiling.sql did not.
-- ON DELETE SET NULL: deleting the account erases the link and keeps the
-- amount, so it still gives nothing back to the pool.
--
-- B. A pass lives 10 minutes (kf_signup_pass_give). The job runs every 2, so a
-- pass is gone 12 minutes after it was made, and four runs in a row can be
-- missed before 20. pg_cron can stop without an error (a project paused and
-- resumed, github.com/orgs/supabase/discussions/55017): the last query
-- below proves it runs, and is to be run again after any pause or Postgres upgrade.
--
-- WHO MAY DO WHAT: as before, no API role reads or writes either table. Only
-- service_role runs the three functions the server calls; nobody but the owner
-- (and so the job) runs the sweep.
--
-- Idempotent: safe to run more than once. One transaction: all of it or none.

begin;

-- The new link locks auth.users for a moment. Rather fail than make sign-ins wait.
set local lock_timeout = '5s';

create extension if not exists pg_cron with schema pg_catalog;

-- A. ---------------------------------------------------------------------------

alter table public.free_ai_pool add column if not exists user_id uuid references auth.users (id) on delete set null;
alter table public.free_ai_pool add column if not exists kind text;
alter table public.free_ai_pool add column if not exists known_usd numeric(12, 6);

alter table public.free_ai_pool drop constraint if exists free_ai_pool_kind_check;
alter table public.free_ai_pool add constraint free_ai_pool_kind_check
  check (kind is null or kind in ('question', 'summary', 'quiz', 'upload', 'pages'));
alter table public.free_ai_pool drop constraint if exists free_ai_pool_known_check;
alter table public.free_ai_pool add constraint free_ai_pool_known_check
  check (known_usd is null or (spent_usd is not null and known_usd >= 0 and known_usd <= spent_usd));

-- For ON DELETE SET NULL: without it a deletion reads the whole table.
create index if not exists free_ai_pool_user on public.free_ai_pool (user_id) where user_id is not null;

comment on table public.free_ai_pool is
  'One row per Free AI call: what was set aside, then what it cost, and whose it was until that account is deleted. Written only by the free_ai_ functions.';

-- free_ai_reserve with the account's own cap, p_account, checked first and under
-- the same lock. Answers the same object; `pool` is `account` when it is the
-- account that is full or busy.
create or replace function public.free_ai_reserve_for_account(
  p_user uuid, p_usd numeric, p_all numeric, p_young numeric, p_young_days int, p_account numeric, p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_young boolean;
  v_day date;
  v_spent_all numeric;
  v_held_all numeric;
  v_spent_young numeric;
  v_held_young numeric;
  v_spent_mine numeric;
  v_held_mine numeric;
  v_uploads int;
  v_pool text;
  v_reason text;
  v_id uuid;
begin
  if p_user is null or p_usd is null or p_all is null or p_young is null or p_young_days is null or p_account is null or p_kind is null
     or not (p_usd > 0 and p_usd <= 10) or not (p_all >= 0 and p_all < 'NaN') or not (p_young >= 0 and p_young < 'NaN')
     or not (p_account > 0 and p_account < 'NaN') or p_kind not in ('question', 'summary', 'quiz', 'upload', 'pages') then
    raise exception 'free_ai_reserve_for_account: a bad argument' using errcode = '22023';
  end if;

  select u.created_at > clock_timestamp() - make_interval(days => p_young_days)
    into v_young from auth.users u where u.id = p_user;
  -- Deleted a moment ago: a call nobody could be charged for. `busy` is a 503.
  if not found then
    return jsonb_build_object('ok', false, 'id', null, 'pool', 'account', 'reason', 'busy', 'spent', 0, 'held', 0);
  end if;
  v_young := coalesce(v_young, true);

  -- Twice, as free_ai_reserve: without the lock, then under it. The same lock,
  -- so the two functions cannot pass each other while both are in use.
  for v_pass in 1..2 loop
    if v_pass = 2 then
      perform pg_advisory_xact_lock(hashtextextended('public.free_ai_pool', 0));
    end if;
    v_day := (clock_timestamp() at time zone 'utc')::date;

    select coalesce(sum(x.spent), 0), coalesce(sum(x.held), 0),
           coalesce(sum(x.spent) filter (where x.young), 0), coalesce(sum(x.held) filter (where x.young), 0),
           coalesce(sum(x.known) filter (where x.mine), 0),
           coalesce(sum(x.held) filter (where x.mine and x.kind <> 'upload'), 0),
           count(*) filter (where x.mine and x.kind = 'upload' and x.held > 0)
      into v_spent_all, v_held_all, v_spent_young, v_held_young, v_spent_mine, v_held_mine, v_uploads
      from (
        select p.young, p.kind, p.known_usd as known, p.user_id is not distinct from p_user as mine,
               case when p.spent_usd is not null then p.spent_usd
                    when p.at < clock_timestamp() - interval '10 minutes' then p.held_usd else 0 end as spent,
               case when p.spent_usd is null and p.at >= clock_timestamp() - interval '10 minutes'
                    then p.held_usd else 0 end as held
          from public.free_ai_pool p where p.day = v_day) x;

    v_reason := case
      when v_spent_mine >= p_account then 'full'
      when p_kind = 'upload' and v_uploads > 0 then 'busy'
      when v_spent_mine + v_held_mine >= p_account then 'busy' end;
    if v_reason is not null then
      return jsonb_build_object('ok', false, 'id', null, 'pool', 'account', 'reason', v_reason, 'spent', v_spent_mine, 'held', v_held_mine);
    end if;

    v_pool := case
      when v_spent_all + v_held_all + p_usd > p_all then 'all'
      when v_young and v_spent_young + v_held_young + p_usd > p_young then 'young' end;
    if v_pool is not null then
      -- Full beats busy, whichever pool it is: only one of them is over in a moment.
      if v_spent_all + p_usd > p_all then v_pool := 'all'; v_reason := 'full';
      elsif v_young and v_spent_young + p_usd > p_young then v_pool := 'young'; v_reason := 'full';
      else v_reason := 'busy'; end if;
      return jsonb_build_object('ok', false, 'id', null, 'pool', v_pool, 'reason', v_reason,
        'spent', case v_pool when 'all' then v_spent_all else v_spent_young end,
        'held', case v_pool when 'all' then v_held_all else v_held_young end);
    end if;
  end loop;

  -- The row points at the account, so this waits while that account is being
  -- deleted, with everybody's lock in hand: one second at most, then an error
  -- (503) for that account alone.
  perform set_config('lock_timeout', '1000', true);
  insert into public.free_ai_pool (day, young, held_usd, user_id, kind)
    values (v_day, v_young, p_usd, p_user, p_kind) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'pool', case when v_young then 'young' else 'all' end,
    'reason', null, 'spent', v_spent_all, 'held', v_held_all + p_usd);
end;
$$;

-- Replaces one hold, once: p_usd for the pool, p_known of it for the account.
create or replace function public.free_ai_settle_for_account(p_id uuid, p_usd numeric, p_known numeric)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_id is null or p_usd is null or p_known is null or not (p_usd >= 0 and p_usd <= 10) or not (p_known >= 0 and p_known <= p_usd) then
    raise exception 'free_ai_settle_for_account: a bad argument' using errcode = '22023';
  end if;
  update public.free_ai_pool set spent_usd = p_usd, known_usd = p_known where id = p_id and spent_usd is null;
  return found;
end;
$$;

revoke all on function public.free_ai_reserve_for_account(uuid, numeric, numeric, numeric, int, numeric, text) from public, anon, authenticated;
revoke all on function public.free_ai_settle_for_account(uuid, numeric, numeric) from public, anon, authenticated;
grant execute on function public.free_ai_reserve_for_account(uuid, numeric, numeric, numeric, int, numeric, text) to service_role;
grant execute on function public.free_ai_settle_for_account(uuid, numeric, numeric) to service_role;

-- B. ---------------------------------------------------------------------------

-- Every pass past its ten minutes, used or not. The job runs it.
create or replace function public.kf_signup_pass_sweep()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gone integer;
begin
  delete from public.signup_passes where expires_at <= clock_timestamp();
  get diagnostics v_gone = row_count;
  return v_gone;
end;
$$;

-- The passes of one address: account deletion calls it (src/lib/account-deletion/orchestrate.ts).
create or replace function public.kf_signup_pass_forget(p_email text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gone integer;
begin
  if p_email is null or position('@' in p_email) < 2 then
    raise exception 'kf_signup_pass_forget: a bad argument' using errcode = '22023';
  end if;
  delete from public.signup_passes where email_hash = encode(sha256(convert_to(lower(p_email), 'UTF8')), 'hex');
  get diagnostics v_gone = row_count;
  return v_gone;
end;
$$;

revoke all on function public.kf_signup_pass_sweep() from public, anon, authenticated, service_role, supabase_auth_admin;
revoke all on function public.kf_signup_pass_forget(text) from public, anon, authenticated, supabase_auth_admin;
grant execute on function public.kf_signup_pass_forget(text) to service_role;

-- A name that exists is overwritten, so a second run leaves one job of each.
select cron.schedule('kf-signup-pass-sweep', '*/2 * * * *', 'select public.kf_signup_pass_sweep()');
-- pg_cron never clears its own history. Only the rows of these two jobs.
select cron.schedule('kf-cron-history', '17 3 * * *',
  $job$delete from cron.job_run_details where jobid in (select jobid from cron.job where jobname in ('kf-signup-pass-sweep', 'kf-cron-history')) and coalesce(end_time, start_time) < now() - interval '7 days'$job$);

commit;

-- The API reads the new functions at once.
notify pgrst, 'reload schema';

-- VERIFY (read-only; run after the statements above):
-- select 'column' as what, attname || ' ' || format_type(atttypid, atttypmod) as value from pg_attribute
--  where attrelid = 'public.free_ai_pool'::regclass and attname in ('user_id', 'kind', 'known_usd')
-- union all
-- select 'link', pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.free_ai_pool'::regclass and contype = 'f'
-- union all
-- select 'grant', r || ': ' || string_agg(p || '=' || has_table_privilege(r, 'public.free_ai_pool', p)::text, ' ' order by o)
--   from (values ('anon'), ('authenticated'), ('service_role')) as rr(r),
--        (values ('SELECT', 1), ('INSERT', 2), ('UPDATE', 3), ('DELETE', 4)) as pp(p, o)
--  group by r
-- union all
-- select 'execute', p.proname || '/' || p.pronargs || ' ' || string_agg(r || '=' || has_function_privilege(r, p.oid, 'EXECUTE')::text, ' ' order by o)
--   from pg_proc p, (values ('anon', 1), ('authenticated', 2), ('service_role', 3), ('supabase_auth_admin', 4)) as rr(r, o)
--  where p.pronamespace = 'public'::regnamespace and (p.proname like 'free\_ai\_%' or p.proname in ('kf_signup_pass_sweep', 'kf_signup_pass_forget'))
--  group by p.oid, p.proname, p.pronargs
-- union all
-- select 'job', jobname || ' | ' || schedule || ' | ' || username || ' | active=' || active from cron.job where jobname in ('kf-signup-pass-sweep', 'kf-cron-history')
-- order by 1, 2;
--
-- Expected rows (15):
--   column  | kind text
--   column  | known_usd numeric(12,6)
--   column  | user_id uuid
--   execute | free_ai_reserve/5 anon=false authenticated=false service_role=true supabase_auth_admin=false
--   execute | free_ai_reserve_for_account/7 anon=false authenticated=false service_role=true supabase_auth_admin=false
--   execute | free_ai_settle/2 anon=false authenticated=false service_role=true supabase_auth_admin=false
--   execute | free_ai_settle_for_account/3 anon=false authenticated=false service_role=true supabase_auth_admin=false
--   execute | kf_signup_pass_forget/1 anon=false authenticated=false service_role=true supabase_auth_admin=false
--   execute | kf_signup_pass_sweep/0 anon=false authenticated=false service_role=false supabase_auth_admin=false
--   grant   | anon: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | authenticated: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | service_role: SELECT=false INSERT=false UPDATE=false DELETE=false
--   job     | kf-cron-history | 17 3 * * * | postgres | active=true
--   job     | kf-signup-pass-sweep | */2 * * * * | postgres | active=true
--   link    | FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL
--
-- THE JOB REALLY RUNS (read-only; five minutes after applying, and again after
-- any pause, restore or Postgres upgrade): the newest rows say succeeded, `ago`
-- under 2 minutes 30 for the first, and passes_left_too_long 0. No row at all
-- means the scheduler is not running:
-- select (select count(*) from public.signup_passes where expires_at < now() - interval '5 minutes') as passes_left_too_long,
--        d.status, d.start_time, now() - d.start_time as ago
--   from cron.job j join cron.job_run_details d using (jobid)
--  where j.jobname = 'kf-signup-pass-sweep' order by d.start_time desc limit 5;
