-- The subject limit, held by the database (HANDOFF_059 D3, item 3).
--
-- WHY. A Free account may hold 5 subjects and a Pro account 50
-- (src/lib/limits.ts, FREE_LIMITS / PRO_LIMITS .knowledge_bases). Until now
-- only the app counted: the new-subject form asks GET /api/check-limit and
-- then inserts from the BROWSER with the student's own session
-- (src/app/[locale]/dashboard/knowledge/new/page.tsx), and the only policy on
-- the table is "Users can manage own KBs" FOR ALL USING (auth.uid() = user_id)
-- (001_initial_schema.sql). So a student's own token (with the public anon
-- key; anon itself holds no INSERT since 20261007) could insert a 6th, a 60th
-- or a 6,000th subject straight through PostgREST,
-- and two presses at the same instant could both pass the count.
--
-- WHAT THIS ADDS. One BEFORE INSERT FOR EACH ROW trigger on
-- public.knowledge_bases. For the row's account it takes a per-account lock
-- for the rest of the transaction, decides the tier EXACTLY as
-- src/lib/entitlement.ts does, counts the account's subjects and refuses the
-- insert when the count has reached the tier's limit:
--   Pro  iff ANY public.subscriptions row has status in
--        ('pro','active','trialing','past_due') AND current_period_end > now()
--        (src/lib/entitlement-core.ts, ENTITLED_STATUSES and computeTier: a
--        NULL end is free, an end that has passed is free),
--   OR   ANY public.apple_subscriptions row has status in
--        ('active','grace_period') AND expires_at > now()
--        (src/lib/apple-iap/rules.ts, APPLE_ENTITLED_STATUSES, read by
--        appleRowsAsEntitlementRows: billing_retry, expired, revoked and
--        refunded do not grant).
--   limit = 50 for Pro, 5 otherwise.
-- scripts/verify-subject-limit.mjs holds these lists and numbers to the
-- TypeScript, byte for byte, so the two can never drift silently.
--
-- THE REFUSAL. SQLSTATE KF001, message 'subject_limit', detail = the limit
-- as text. Not 23514 (the form maps that code to the NAME sentence) and not
-- 42501 (a permission refusal): a code of its own, which both insert paths
-- map to the existing approved limit sentence (dashboard.newKb.errorLimit*),
-- never to a raw database message: the form (KF001 -> the sentence, and the
-- Pro offer under it where #395 shows it) and POST /api/sample (KF001 -> 403
-- subject_limit with the limit and tier, as its own check already answers).
--
-- WHAT IT DOES NOT TOUCH.
--   * Rows that exist. Only an INSERT fires it: an account already above its
--     limit keeps every subject, renames them, changes their icons and
--     deletes them as before; only a NEW subject is refused, until the count
--     is below the limit again. That is what checkKBLimit already answers
--     (limits-server.ts: allowed iff count < limit). No CHECK, no VALIDATE,
--     nothing is scanned at apply time.
--   * Expiry needs no job. The tier is read at the instant of each insert:
--     a Paddle row past its current_period_end, an Apple row past expires_at
--     or in billing_retry is free at that instant in the app and here alike.
--     A lapsed Pro account at 30 subjects keeps all 30 and is refused the
--     31st, as the app refuses it today.
--   * Another account. A BEFORE ROW trigger runs before RLS's check, so an
--     insert naming someone else's user_id is passed through UNCOUNTED and
--     RLS refuses it (42501): the trigger never answers "limit reached"
--     about an account that is not the caller's (no cross-account oracle).
--     With no JWT subject (service_role, the SQL editor) the rule holds for
--     the row's own user_id.
--   * Account deletion: the FK cascade deletes; nothing inserts.
--   * Seeds and backfills are held too: service_role and the SQL editor have
--     no JWT subject, so the rule counts the row's own user_id. A tool that
--     must give a Free account more than 5 subjects gives it a live Pro row
--     first (or disables this trigger for its transaction, by hand).
--
-- RACES. pg_advisory_xact_lock on the account, BEFORE the count: a second
-- insert for the same account waits until the first transaction ends, and
-- its count (a new statement in a VOLATILE function, so a new snapshot under
-- READ COMMITTED, PostgREST's level) then sees the committed row. A
-- transaction-level lock, never a session lock (PostgREST pools
-- connections). Keep the function VOLATILE: a STABLE one would count with
-- the trigger statement's old snapshot and the race would return. Within one
-- multi-row INSERT, each row's trigger sees the rows inserted before it.
--
-- SECURITY. SECURITY DEFINER with an empty search_path and every name
-- qualified, owned by the migration role, which bypasses RLS on the three
-- tables it reads (none uses FORCE RLS), the same as delete_subject. A
-- function returning `trigger` cannot be called through /rpc, and EXECUTE is
-- revoked from public, anon and authenticated all the same (a trigger
-- function needs no EXECUTE grant to fire). No callable "is this account
-- Pro" helper is created on purpose: one would be a tier oracle on /rpc.
--
-- Idempotent: `create or replace` and `drop trigger if exists` first. Apply
-- on production BEFORE the merge, after the PRE-CHECK below. While it is
-- missing the app behaves exactly as today (its own count still refuses).

begin;

create or replace function public.enforce_subject_limit()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_pro boolean;
  v_limit integer;
  v_count integer;
begin
  -- No owner: the NOT NULL constraint refuses the row after this trigger.
  if new.user_id is null then
    return new;
  end if;

  -- Someone else's account: say nothing about it, RLS refuses the row.
  if v_caller is not null and new.user_id is distinct from v_caller then
    return new;
  end if;

  -- One insert at a time per account, until this transaction ends.
  perform pg_advisory_xact_lock(hashtextextended('kf:subject-limit:' || new.user_id::text, 0));

  -- The tier, as src/lib/entitlement.ts derives it.
  v_pro := exists (
             select 1 from public.subscriptions s
              where s.user_id = new.user_id
                and s.status in ('pro', 'active', 'trialing', 'past_due')
                and s.current_period_end > now()
           )
        or exists (
             select 1 from public.apple_subscriptions a
              where a.user_id = new.user_id
                and a.status in ('active', 'grace_period')
                and a.expires_at > now()
           );
  v_limit := case when v_pro then 50 else 5 end;

  select count(*) into v_count from public.knowledge_bases k where k.user_id = new.user_id;

  if v_count >= v_limit then
    raise exception using
      errcode = 'KF001',
      message = 'subject_limit',
      detail = v_limit::text;
  end if;

  return new;
end;
$$;

comment on function public.enforce_subject_limit() is
  'D3 item 3: refuses a new subject (KF001 subject_limit, detail = limit) once the account holds 5 (Free) or 50 (Pro, as src/lib/entitlement.ts derives it). INSERT only; existing rows untouched. Trigger function, not callable.';

revoke all on function public.enforce_subject_limit() from public, anon, authenticated;

drop trigger if exists knowledge_bases_subject_limit on public.knowledge_bases;
create trigger knowledge_bases_subject_limit
  before insert on public.knowledge_bases
  for each row execute function public.enforce_subject_limit();

commit;

-- PRE-CHECK (read-only; run as postgres in the SQL editor BEFORE applying).
-- How many accounts are ALREADY above the limit their tier gives them today
-- (they keep every subject; only their next insert is refused), the largest
-- such count, and that neither name exists yet:
-- with tier as (
--   select k.user_id, count(*) as n,
--          (exists (select 1 from public.subscriptions s where s.user_id = k.user_id
--                     and s.status in ('pro', 'active', 'trialing', 'past_due') and s.current_period_end > now())
--           or exists (select 1 from public.apple_subscriptions a where a.user_id = k.user_id
--                     and a.status in ('active', 'grace_period') and a.expires_at > now())) as pro
--     from public.knowledge_bases k group by k.user_id
-- )
-- select 'free_over_5' as k, count(*)::text || ' max=' || coalesce(max(n), 0)::text as v from tier where not pro and n > 5
-- union all select 'free_at_5', count(*)::text from tier where not pro and n = 5
-- union all select 'pro_over_50', count(*)::text || ' max=' || coalesce(max(n), 0)::text from tier where pro and n > 50
-- union all select 'fn_present', coalesce(string_agg(p.proname, ','), '-')
--   from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
--  where ns.nspname = 'public' and p.proname = 'enforce_subject_limit'
-- union all select 'triggers_on_knowledge_bases', coalesce(string_agg(tgname, ',' order by tgname), '-')
--   from pg_trigger where tgrelid = 'public.knowledge_bases'::regclass and not tgisinternal;
--
-- Pre-check rows (5), as the fixture answers before this migration:
--   free_over_5 | 0 max=0
--   free_at_5 | 0
--   pro_over_50 | 0 max=0
--   fn_present | -
--   triggers_on_knowledge_bases | -
-- On production the first three are the
-- numbers to RECORD, not to match: any value is safe to apply over (no
-- existing row is touched); free_over_5 > 0 names accounts whose next "new
-- subject" will now be refused with the limit sentence, as the form's own
-- check already refuses it. A function of that name or ANY trigger already
-- on knowledge_bases IS a reason to stop and read it first.

-- VERIFY (read-only; run as postgres in the SQL editor right after applying):
-- select 'fn' as k, 'definer=' || p.prosecdef::text || ' volatile=' || p.provolatile::text
--          || ' config=' || array_to_string(p.proconfig, ',') || ' returns=' || p.prorettype::regtype::text as v
--   from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
--  where ns.nspname = 'public' and p.proname = 'enforce_subject_limit'
-- union all select 'exec', string_agg(r || '=' || has_function_privilege(r, 'public.enforce_subject_limit()', 'EXECUTE')::text, ' ' order by r)
--   from (values ('anon'), ('authenticated'), ('public')) as b(r)
-- union all select 'trigger', tgname || ' enabled=' || tgenabled::text || ' ' || pg_get_triggerdef(oid)
--   from pg_trigger where tgrelid = 'public.knowledge_bases'::regclass and not tgisinternal
-- union all select 'kb_authenticated', coalesce(string_agg(p, ',' order by p) filter (where has_table_privilege('authenticated', 'public.knowledge_bases', p)), '-')
--   from unnest(array['SELECT', 'INSERT', 'DELETE']) as p
-- union all select 'kb_policies', string_agg(policyname || ':' || cmd, ',' order by policyname)
--   from pg_policies where schemaname = 'public' and tablename = 'knowledge_bases';
--
-- Expected rows (5):
--   fn | definer=true volatile=v config=search_path="" returns=trigger
--   exec | anon=false authenticated=false public=false
--   trigger | knowledge_bases_subject_limit enabled=O CREATE TRIGGER knowledge_bases_subject_limit BEFORE INSERT ON public.knowledge_bases FOR EACH ROW EXECUTE FUNCTION enforce_subject_limit()
--   kb_authenticated | INSERT,SELECT
--   kb_policies | Users can manage own KBs:ALL
-- A second apply must print the same 5 rows. (scripts/verify-subject-limit-db.mjs
-- runs the PRE-CHECK and the VERIFY on the fixture and asserts these lines.)
--
-- THE PLANTED TEST is in CI, never on production: scripts/verify-subject-limit-db.mjs
-- applies every migration to the pinned Supabase Postgres + PostgREST and,
-- as a student over HTTP, proves the 6th Free subject is refused with
-- KF001, each entitling Paddle and Apple state allows it, each lapsed state
-- refuses it, a cross-account insert gets 42501 (not KF001), 10 parallel
-- inserts from 0 leave exactly 5, and an account already above 5 keeps its
-- rows. Its plants (KF_SUBJECT_LIMIT_PLANT=skip: this file left out;
-- =no-lock: the lock removed and a pause added after the count) must FAIL.
--
-- ROLLBACK (the app keeps its own count; nothing reads the trigger):
-- drop trigger if exists knowledge_bases_subject_limit on public.knowledge_bases; drop function if exists public.enforce_subject_limit();
