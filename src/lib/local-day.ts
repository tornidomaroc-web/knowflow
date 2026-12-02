/**
 * THE ONE PLACE A STUDENT'S CALENDAR DAY IS COMPUTED: an instant, an IANA zone
 * name, and Node's own time-zone data (ICU) in, a 'YYYY-MM-DD' out.
 *
 * Both day-based features read it, so they cannot disagree about which day an
 * instant belongs to:
 *   - the streak (`src/lib/streak.ts`) buckets each study event with it;
 *   - the mistakes schedule (`src/lib/mistakes/schedule.ts`) dates "today" and
 *     every due date with it.
 *
 * WHY NODE AND NOT POSTGRES (G3 PR 2, read on production 2026-12-01). The
 * database's tz data still has Africa/Casablanca on UTC+1, while Node on Vercel
 * (tzdata 2026e) and Moroccan phones say UTC+0. When the streak was bucketed in
 * Postgres (`current_streak`, 20260710), a study at 23:30 in Casablanca was
 * filed on the NEXT day, while the mistakes, dated here, said the same day. One
 * source of zone data, the runtime's, ends that: the phone that writes `kf_tz`
 * and the server that reads it agree.
 *
 * Pure: no I/O and no clock of its own; the caller passes the instant.
 */

// An IANA name ("Africa/Casablanca", "UTC", "Etc/GMT-4"), never a bare offset.
// Intl also accepts "+05:00"; a fixed offset is wrong for Morocco's Ramadan,
// and a name is what TimeZoneSync writes.
const IANA_NAME = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/;

function formatterFor(timeZone: string): Intl.DateTimeFormat | null {
  if (!IANA_NAME.test(timeZone)) return null;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return null; // RangeError: not an IANA zone this runtime knows
  }
}

/**
 * A day formatter for `timeZone`; an absent, empty or invalid zone uses
 * `fallback` (each caller passes the streak's DEFAULT_TIME_ZONE). Build it once
 * and pass it to `dayOf` when many instants share one zone (the streak).
 */
export function dayFormatter(timeZone: string | undefined | null, fallback: string): Intl.DateTimeFormat {
  return (timeZone && formatterFor(timeZone)) || formatterFor(fallback)!;
}

/** The calendar date of `at` under formatter `f`, as 'YYYY-MM-DD'. */
export function dayOf(f: Intl.DateTimeFormat, at: Date): string {
  // en-CA formats as YYYY-MM-DD; read the parts so no locale detail can leak in.
  const parts = f.formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The calendar date of `now` in `timeZone` (or `fallback`), as 'YYYY-MM-DD'. */
export function localDayIn(now: Date, timeZone: string | undefined | null, fallback: string): string {
  return dayOf(dayFormatter(timeZone, fallback), now);
}

/** 'YYYY-MM-DD' + n calendar days (UTC arithmetic on a date carries no zone). */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
