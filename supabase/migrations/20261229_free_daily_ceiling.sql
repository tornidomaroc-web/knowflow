-- The daily ceiling on what ALL Free accounts together may spend at Anthropic
-- and Voyage AI (src/lib/free-ceiling.ts has the figures and the reasons).
--
-- Applied to production BY HAND, BEFORE the merge, with the owner's yes. Safe
-- before the merge: one new table and two new functions; no deployed code
-- reads or calls any of it. WITHOUT IT the new code refuses every Free AI call
-- (503): a ceiling that cannot be read is not a ceiling. Pro never asks it.
--
-- HOW IT HOLDS. Before a Free call, free_ai_reserve sets aside the most that
-- call can cost, under ONE transaction lock, and refuses when that would pass
-- a pool. After the call, free_ai_settle replaces the hold with the real
-- price. A request that dies in between keeps its hold for the day: the pool
-- can only be over-counted, never under-counted.
--
-- NO USER IN THE TABLE, on purpose. Nothing personal is stored, and deleting an
-- account cannot give the pool back what that account spent (ai_spend's rows go
-- with the account, so a sum over ai_spend could be emptied that way).
--
-- WHO MAY DO WHAT: no role reads or writes the table, the service role
-- included; only the two functions do. Only service_role may execute them.
-- SECURITY DEFINER because the account's age is read from auth.users, which
-- the student cannot change (the request never says how old the account is).
--
-- Idempotent: safe to run more than once.

begin;

create table if not exists public.free_ai_pool (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  young boolean not null,
  held_usd numeric(12, 6) not null,
  spent_usd numeric(12, 6),
  at timestamptz not null default clock_timestamp()
);

-- NaN is greater than every number in Postgres, so `<= 10` refuses it.
alter table public.free_ai_pool drop constraint if exists free_ai_pool_usd_check;
alter table public.free_ai_pool add constraint free_ai_pool_usd_check
  check (held_usd > 0 and held_usd <= 10 and (spent_usd is null or (spent_usd >= 0 and spent_usd <= 10)));

create index if not exists free_ai_pool_day on public.free_ai_pool (day);

alter table public.free_ai_pool enable row level security;
revoke all on table public.free_ai_pool from public, anon, authenticated, service_role;

comment on table public.free_ai_pool is
  'One row per Free AI call: what was set aside, then what it cost. No user. Written only by free_ai_reserve and free_ai_settle.';

-- Sets p_usd aside in today's pool (UTC day), or says why not.
--   p_all, p_young   the ceilings in USD: every Free account, and the accounts
--                    under p_young_days days old within it.
-- Answers {ok, id, pool, reason, spent, held}: `reason` is `full` when real
-- spend alone leaves no room, `busy` when only calls still running are in the
-- way (they give back what they do not use, in seconds). A hold older than ten
-- minutes belongs to a request that died, and counts as spent.
create or replace function public.free_ai_reserve(
  p_user uuid, p_usd numeric, p_all numeric, p_young numeric, p_young_days int)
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
  v_pool text;
  v_reason text;
  v_id uuid;
begin
  if p_user is null or p_usd is null or p_all is null or p_young is null or p_young_days is null
     or not (p_usd > 0 and p_usd <= 10) or not (p_all >= 0 and p_all < 'NaN') or not (p_young >= 0 and p_young < 'NaN') then
    raise exception 'free_ai_reserve: a bad argument' using errcode = '22023';
  end if;

  -- An account that is not there (deleted a moment ago) is treated as young.
  select u.created_at <= clock_timestamp() - make_interval(days => p_young_days)
    into v_young from auth.users u where u.id = p_user;
  v_young := not coalesce(v_young, false);

  -- Twice: first without the lock, so a full pool refuses a flood without
  -- queueing it; then under the lock, where the answer is the one that counts.
  for v_pass in 1..2 loop
    if v_pass = 2 then
      perform pg_advisory_xact_lock(hashtextextended('public.free_ai_pool', 0));
    end if;
    v_day := (clock_timestamp() at time zone 'utc')::date;

    select coalesce(sum(x.spent), 0), coalesce(sum(x.held), 0),
           coalesce(sum(x.spent) filter (where x.young), 0), coalesce(sum(x.held) filter (where x.young), 0)
      into v_spent_all, v_held_all, v_spent_young, v_held_young
      from (
        select p.young,
               case when p.spent_usd is not null then p.spent_usd
                    when p.at < clock_timestamp() - interval '10 minutes' then p.held_usd else 0 end as spent,
               case when p.spent_usd is null and p.at >= clock_timestamp() - interval '10 minutes'
                    then p.held_usd else 0 end as held
          from public.free_ai_pool p where p.day = v_day) x;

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

  insert into public.free_ai_pool (day, young, held_usd) values (v_day, v_young, p_usd) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'pool', case when v_young then 'young' else 'all' end,
    'reason', null, 'spent', v_spent_all, 'held', v_held_all + p_usd);
end;
$$;

-- Replaces one hold with the real price, once. True when it did.
create or replace function public.free_ai_settle(p_id uuid, p_usd numeric)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_id is null or p_usd is null or not (p_usd >= 0 and p_usd <= 10) then
    raise exception 'free_ai_settle: a bad argument' using errcode = '22023';
  end if;
  update public.free_ai_pool set spent_usd = p_usd where id = p_id and spent_usd is null;
  return found;
end;
$$;

revoke all on function public.free_ai_reserve(uuid, numeric, numeric, numeric, int) from public, anon, authenticated;
revoke all on function public.free_ai_settle(uuid, numeric) from public, anon, authenticated;
grant execute on function public.free_ai_reserve(uuid, numeric, numeric, numeric, int) to service_role;
grant execute on function public.free_ai_settle(uuid, numeric) to service_role;

commit;

-- The API reads the new functions at once.
notify pgrst, 'reload schema';

-- VERIFY (read-only; run after the statements above):
-- select 'table' as what, relname || ' rls=' || relrowsecurity as value from pg_class where oid = 'public.free_ai_pool'::regclass
-- union all
-- select 'grant', r || ': ' || string_agg(p || '=' || has_table_privilege(r, 'public.free_ai_pool', p)::text, ' ' order by o)
--   from (values ('anon'), ('authenticated'), ('service_role')) as rr(r),
--        (values ('SELECT', 1), ('INSERT', 2), ('UPDATE', 3), ('DELETE', 4)) as pp(p, o)
--  group by r
-- union all
-- select 'execute', f || ' ' || r || '=' || has_function_privilege(r, f, 'EXECUTE')::text
--   from (values ('anon'), ('authenticated'), ('service_role')) as rr(r),
--        (values ('public.free_ai_reserve(uuid, numeric, numeric, numeric, int)'), ('public.free_ai_settle(uuid, numeric)')) as ff(f)
-- union all
-- select 'policies', count(*)::text from pg_policies where schemaname = 'public' and tablename = 'free_ai_pool'
-- order by 1, 2;
--
-- Expected rows (11):
--   execute | public.free_ai_reserve(uuid, numeric, numeric, numeric, int) anon=false
--   execute | public.free_ai_reserve(uuid, numeric, numeric, numeric, int) authenticated=false
--   execute | public.free_ai_reserve(uuid, numeric, numeric, numeric, int) service_role=true
--   execute | public.free_ai_settle(uuid, numeric) anon=false
--   execute | public.free_ai_settle(uuid, numeric) authenticated=false
--   execute | public.free_ai_settle(uuid, numeric) service_role=true
--   grant   | anon: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | authenticated: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | service_role: SELECT=false INSERT=false UPDATE=false DELETE=false
--   policies | 0
--   table   | free_ai_pool rls=true
