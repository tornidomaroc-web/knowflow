-- The human check on sign-up: a new EMAIL account is created only for an
-- address that has just passed Cloudflare's check (src/app/api/signup-check).
--
-- Applied to production BY HAND, BEFORE the merge, with the owner's yes. Safe
-- before the merge and after it: nothing here runs by itself. The rule starts
-- only when the owner switches on Supabase's "Before User Created" hook
-- (Authentication > Hooks) with public.kf_signup_pass_hook, and ends the
-- moment it is switched off, with no deploy.
--
-- HOW IT HOLDS. Our server asks Cloudflare, then writes a pass: one address,
-- ten minutes, one use. The auth server runs the hook before it creates any
-- account; the hook takes the pass away (the hash of the address is erased from its row)
-- and lets the account be created, or answers 403. A script that calls Supabase
-- directly meets the same hook. The address itself is never kept, only its SHA-256.
--
-- WHAT THE HOOK LETS THROUGH, on purpose:
--   - every account that is not an email account (Apple, Google), FIRST, before
--     anything that could fail. Phone and anonymous sign-ups are in this group:
--     they stay closed by their own switches, which are OFF;
--   - everything, when the hook itself hits an error: a fault of ours must not
--     stop sign-ups. It leaves a warning in the Postgres log.
-- It is never asked about an account that exists: sign-in, reset, refresh and a
-- new password do not meet it.
--
-- WHO MAY DO WHAT: no API role reads or writes the table, the service role
-- included. Only service_role may give a pass; only supabase_auth_admin (the
-- auth server) may run the hook. Both are SECURITY DEFINER for that reason.
--
-- Idempotent: safe to run more than once.

begin;

create table if not exists public.signup_passes (
  token_hash text primary key,
  email_hash text,
  expires_at timestamptz not null
);

create index if not exists signup_passes_email_hash on public.signup_passes (email_hash);

alter table public.signup_passes enable row level security;
revoke all on table public.signup_passes from public, anon, authenticated, service_role, supabase_auth_admin;

comment on table public.signup_passes is
  'Addresses that passed the check on sign-up: ten minutes, one use. Written by kf_signup_pass_give, taken by kf_signup_pass_hook. A row with no email_hash is a used one.';

-- Gives this address one pass for ten minutes, once per Cloudflare token.
-- False when that token has already given one: Cloudflare itself may say yes
-- twice to calls that come close together, so one solved check could otherwise
-- open many accounts. A token lives five minutes, its row ten. Old rows go here
-- too, up to 100 at a time, so a pass nobody used is not kept for long.
create or replace function public.kf_signup_pass_give(p_email text, p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_email is null or length(p_email) > 255 or position('@' in p_email) < 2
     or p_token is null or length(p_token) not between 1 and 2048 then
    raise exception 'kf_signup_pass_give: a bad argument' using errcode = '22023';
  end if;
  delete from public.signup_passes where token_hash in (
    select p.token_hash from public.signup_passes p
     where p.expires_at <= clock_timestamp() limit 100 for update skip locked);
  insert into public.signup_passes (token_hash, email_hash, expires_at)
    values (encode(sha256(convert_to(p_token, 'UTF8')), 'hex'), encode(sha256(convert_to(lower(p_email), 'UTF8')), 'hex'), clock_timestamp() + interval '10 minutes')
    on conflict (token_hash) do nothing;
  return found;
end;
$$;

-- Supabase's "Before User Created" hook. {} lets the account be created. The
-- provider is set by the auth server, not by the caller.
create or replace function public.kf_signup_pass_hook(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if event->'user'->'app_metadata'->>'provider' is distinct from 'email' then
    return '{}'::jsonb;
  end if;
  update public.signup_passes set email_hash = null
    where email_hash = encode(sha256(convert_to(lower(event->'user'->>'email'), 'UTF8')), 'hex') and expires_at > clock_timestamp();
  if found then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'signup_check_required'));
exception when others then
  raise warning 'kf_signup_pass_hook let a sign-up through on an error: %', sqlstate;
  return '{}'::jsonb;
end;
$$;

revoke all on function public.kf_signup_pass_give(text, text) from public, anon, authenticated, supabase_auth_admin;
revoke all on function public.kf_signup_pass_hook(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.kf_signup_pass_give(text, text) to service_role;
grant execute on function public.kf_signup_pass_hook(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;

commit;

-- The API reads the new function at once.
notify pgrst, 'reload schema';

-- VERIFY (read-only; run after the statements above):
-- select 'table' as what, relname || ' rls=' || relrowsecurity as value from pg_class where oid = 'public.signup_passes'::regclass
-- union all
-- select 'grant', r || ': ' || string_agg(p || '=' || has_table_privilege(r, 'public.signup_passes', p)::text, ' ' order by o)
--   from (values ('anon'), ('authenticated'), ('service_role'), ('supabase_auth_admin')) as rr(r),
--        (values ('SELECT', 1), ('INSERT', 2), ('UPDATE', 3), ('DELETE', 4)) as pp(p, o)
--  group by r
-- union all
-- select 'execute', p.proname || ' ' || r || '=' || has_function_privilege(r, p.oid, 'EXECUTE')::text
--   from pg_proc p, (values ('anon'), ('authenticated'), ('service_role'), ('supabase_auth_admin')) as rr(r)
--  where p.oid in ('public.kf_signup_pass_give(text, text)'::regprocedure, 'public.kf_signup_pass_hook(jsonb)'::regprocedure)
-- union all
-- select 'definer', proname || ' ' || prosecdef || ' ' || array_to_string(proconfig, ',') from pg_proc
--  where oid in ('public.kf_signup_pass_give(text, text)'::regprocedure, 'public.kf_signup_pass_hook(jsonb)'::regprocedure)
-- union all
-- select 'schema', 'supabase_auth_admin usage=' || has_schema_privilege('supabase_auth_admin', 'public', 'USAGE')::text
-- union all
-- select 'policies', count(*)::text from pg_policies where schemaname = 'public' and tablename = 'signup_passes'
-- order by 1, 2;
--
-- Expected rows (17):
--   definer | kf_signup_pass_give true search_path=""
--   definer | kf_signup_pass_hook true search_path=""
--   execute | kf_signup_pass_give anon=false
--   execute | kf_signup_pass_give authenticated=false
--   execute | kf_signup_pass_give service_role=true
--   execute | kf_signup_pass_give supabase_auth_admin=false
--   execute | kf_signup_pass_hook anon=false
--   execute | kf_signup_pass_hook authenticated=false
--   execute | kf_signup_pass_hook service_role=false
--   execute | kf_signup_pass_hook supabase_auth_admin=true
--   grant   | anon: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | authenticated: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | service_role: SELECT=false INSERT=false UPDATE=false DELETE=false
--   grant   | supabase_auth_admin: SELECT=false INSERT=false UPDATE=false DELETE=false
--   policies | 0
--   schema  | supabase_auth_admin usage=true
--   table   | signup_passes rls=true
