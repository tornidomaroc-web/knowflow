/**
 * Phase 5 (P5.3) — the single read path over `study_events`.
 *
 * The mirror of `study-events.ts`: that file is the only writer (through the
 * `record_study_event` RPC), this is the only reader.
 *
 * ============================================================================
 * THE DAY COMES FROM NODE'S TZ DATA, NOT FROM POSTGRES (G3 PR 2, 2026-12-01)
 * ============================================================================
 * Until G3 PR 2 the days were counted in Postgres (`current_streak(text)`,
 * 20260710_current_streak.sql), with the database's own tz data. Read on
 * production 2026-12-01: that data still puts Africa/Casablanca on UTC+1,
 * while Node on Vercel (tzdata 2026e) and Moroccan phones put it on UTC+0. A
 * student who studied at 23:30 in Casablanca was filed on the NEXT day, and
 * the mistakes schedule (dated in Node) disagreed with the streak by one day
 * for an hour every night, in the product's main market.
 *
 * So this file reads the student's own event instants (RLS: read-own, granted
 * to authenticated) newest first and buckets each one with
 * `src/lib/local-day.ts`, the same function the mistakes use. One source of
 * zone data, the runtime's, for every day the app counts. The `current_streak`
 * RPC is no longer called (it stays in the database, unused; no SQL change).
 *
 * The walk is the RPC's, unchanged: the newest study day must be today or
 * yesterday (the grace window: a streak never snaps at 00:01, before the
 * student could study), several events on one day are one day, a gap ends
 * the count. It reads a page at a time and stops at the first gap, so a long
 * history with a broken streak costs one small read.
 *
 * ============================================================================
 * NULL IS NOT ZERO. THIS IS THE WHOLE CONTRACT.
 * ============================================================================
 * `StudentHome`'s `streak` prop is `number | null`, and the two are different
 * claims:
 *   null → "not measured" — renders the ghost placeholder, promises nothing;
 *   0    → "measured, and you have studied on no recent day" — a real, earned zero.
 *
 * The standing rule (`docs/PROGRESS.md` §5, "Honest placeholders") is that a feature
 * that cannot measure must read as NOT MEASURED, never as a working zero. So every
 * failure here — no zone yet, a read error, an unreadable row — yields `null`. A
 * student whose streak we could not compute sees a dash, not a 0 that tells them
 * their 40-day streak is gone.
 *
 * This is the same fail-open posture as `recordStudyEvent` and the same asymmetry
 * with `enforceLimit`: a study-log failure must never be reported to the student as
 * a fact about their studying.
 */
import type { createClient } from '@/lib/supabase/server';
import { addDays, dayFormatter, dayOf } from '@/lib/local-day';

// The zone a missing or invalid name falls back to, for the streak AND the
// mistakes schedule (which imports it from here). It was also `v_tz`'s initial
// value in the now-unused current_streak() RPC.
export const DEFAULT_TIME_ZONE = 'Africa/Casablanca';

// One read of event instants, newest first. A student's busiest day is about
// 30 events (25 questions, a few uploads and quizzes), so one page covers
// at least a week of streak; the walk reads the next page only if the streak
// is still unbroken at the end of this one.
export const STREAK_PAGE = 200;
// A ceiling on pages for one home render (10,000 events). Never reached by a
// real account; if it ever were, the count so far is returned (a lower bound).
export const STREAK_MAX_PAGES = 50;

// The cookie the client writes its IANA zone name into. Read by the dashboard
// server component. Not `httpOnly` — it is written by JS and carries no secret; it
// is a display preference, and `dayFormatter` validates it before use.
export const TIME_ZONE_COOKIE = 'kf_tz';

// Same structural type as study-events.ts. Passed in rather than constructed so the
// caller's authenticated, request-scoped client is reused.
type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * The current study streak for the authenticated user, in `timeZone`.
 *
 * `timeZone` is an IANA name (`Africa/Casablanca`, `Asia/Dubai`), NEVER a numeric
 * offset — Morocco drops to UTC+0 for Ramadan, so a stored offset misfiles the month
 * students study hardest. A bogus or hostile name falls back to DEFAULT_TIME_ZONE
 * (`dayFormatter`) rather than raising at the student. The name never reaches SQL.
 *
 * Returns `null` when the streak cannot be measured — including when `timeZone` is
 * absent, which is the first-paint state before the client has written its cookie.
 */
export async function getCurrentStreak(
  supabase: ServerSupabaseClient,
  userId: string,
  timeZone: string | undefined,
  now: Date = new Date()
): Promise<number | null> {
  // No zone yet → genuinely not measured. Do NOT silently substitute the default
  // here: that would render a confident number bucketed in a zone the student may
  // not be in. The client writes the cookie and refreshes; one render later this is
  // a real number. The fallback is for an INVALID zone, which is a different
  // situation from NO zone.
  if (!timeZone) return null;

  try {
    const f = dayFormatter(timeZone, DEFAULT_TIME_ZONE);
    // "Today" in the STUDENT'S zone, by the same function as every event below.
    const today = dayOf(f, now);
    const yesterday = addDays(today, -1);
    let streak = 0;
    let prev: string | null = null;
    let before: string | null = null;

    for (let page = 0; page < STREAK_MAX_PAGES; page++) {
      // `user_id` is the prefix of study_events_user_id_occurred_at_idx and
      // `occurred_at desc` its order, so each page is an index range read.
      // RLS ("Users can read own study events") is the guarantee.
      let q = supabase
        .from('study_events')
        .select('occurred_at')
        .eq('user_id', userId)
        .order('occurred_at', { ascending: false })
        .limit(STREAK_PAGE);
      if (before !== null) q = q.lt('occurred_at', before);
      const { data, error } = await q;
      if (error) {
        console.error('study_events read failed; showing "not measured"', { timeZone, error });
        return null;
      }
      if (!Array.isArray(data)) {
        console.error('study_events read returned no list; showing "not measured"', { data });
        return null;
      }

      for (const row of data as { occurred_at: string }[]) {
        const at = new Date(row.occurred_at);
        if (Number.isNaN(at.getTime())) {
          console.error('study_events row without a readable instant; showing "not measured"', { row });
          return null;
        }
        // An instant a few ms ahead of this server's clock (the database
        // stamped it) is today, not tomorrow.
        let day = dayOf(f, at);
        if (day > today) day = today;

        if (prev === null) {
          // THE GRACE WINDOW: the newest study day must be today or yesterday.
          // Today is counted when earned; yesterday keeps the streak alive until
          // today ends. Anything older is an expired gap: 0.
          if (day !== today && day !== yesterday) return 0;
          streak = 1;
          prev = day;
        } else if (day === prev) {
          // Several events on one local day are one day.
          continue;
        } else if (day === addDays(prev, -1)) {
          streak += 1;
          prev = day;
        } else {
          // A gap. Everything older is irrelevant to the CURRENT streak.
          return streak;
        }
      }

      // A short page is the end of the history.
      if (data.length < STREAK_PAGE) return streak;
      before = (data[data.length - 1] as { occurred_at: string }).occurred_at;
    }
    return streak;
  } catch (e) {
    console.error('streak read threw; showing "not measured"', { timeZone, error: e });
    return null;
  }
}
