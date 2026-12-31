-- READ ONLY. The way to Pro, step by step, with the records of
-- supabase/migrations/20261231_funnel_records.sql beside the paywall's own
-- events. One SELECT, counts only: no address, no name, no id.
--
-- BEFORE RUNNING, on the marked lines: the first day to read, and the addresses
-- to leave out (the owner's own and App Review's). They are not in this file
-- because the repository is public. The row "left out by address" must then say
-- as many accounts as addresses were filled in; 0 means they were not.
--
-- HOW TO READ IT
--   * "unknown" is an answer, not a gap to fill: an account made before the
--     records began, or by email on a page loaded before them, has no platform.
--   * Sign-ups count every account, also one whose confirmation mail was never
--     opened: its platform is then the word its sign-up page left with it.
--   * In every row a student counts once. One who uses the app and the web is in
--     both rows, so do not add rows up: "anywhere" is the total.
--   * "opened the paywall from" is the app alone; on the web the same step is
--     the place "pricing" (signed in and not Pro).
--   * "/pricing opened" counts VIEWS by anyone, signed in or not, not people. A
--     day at 20000 is a flood, not readers.
with cfg as (
  select date '2027-01-01' as first_day,                                          -- <<< the first FULL UTC day after the deploy, or later
         array['OWNER-ADDRESS-HERE', 'APP-REVIEW-ADDRESS-HERE']::text[] as skip   -- <<< fill in
), acc as (
  select a.id, (a.created_at at time zone 'utc')::date as made,
         coalesce(s.platform, (select f from unnest(array['app', 'web', 'android']) f where f = a.raw_user_meta_data ->> 'signup_platform'), 'unknown') as platform,
         lower(coalesce(a.email, '')) in (select lower(btrim(e)) from cfg, unnest(cfg.skip) e) as named,
         exists (select 1 from public.apple_subscriptions p where p.user_id = a.id and p.environment = 'Sandbox') as sandbox
    from auth.users a left join public.signup_platforms s on s.user_id = a.id
), student as (
  select id, made, platform from acc where not named and not sandbox
), seen as (
  select v.user_id, v.place, v.platform from public.offer_views v join student s on s.id = v.user_id, cfg where v.day >= cfg.first_day
), ev as (
  select e.user_id, e.event, coalesce(e.source, 'direct') as source
    from public.iap_events e join student s on s.id = e.user_id, cfg
   where (e.created_at at time zone 'utc')::date >= cfg.first_day
), out(ord, step, detail, students) as (
  select 0, 'left out', 'by address', count(*) from acc where named
  union all select 0, 'left out', 'an Apple test purchase', count(*) from acc where sandbox and not named
  union all select 1, 'signed up on', platform, count(*) from student, cfg where made >= first_day group by platform
  union all select 2, 'was shown an offer', platform, count(distinct user_id) from seen group by platform
  union all select 2, 'was shown an offer', 'anywhere', count(distinct user_id) from seen
  union all select 3, 'was shown an offer at', platform || ' ' || place, count(distinct user_id) from seen group by platform, place
  union all select 4, 'opened the paywall from', source, count(distinct user_id) from ev where event = 'paywall_opened' group by source
  union all select 5, 'on the paywall', event, count(distinct user_id) from ev where event <> 'paywall_opened' group by event
  union all select 6, '/pricing opened (views, not students)', p.day::text, p.views from public.pricing_views p, cfg where p.day >= first_day
)
select ord, step, detail, students from out order by ord, students desc, detail;
