'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PASSWORD_REPLACED_COOKIE } from '@/lib/auth/password-replaced';
import type { Locale } from '@/lib/i18n';

type Labels = { title: string; body: string; action: string; dismiss: string };

/**
 * Shown once, on the first dashboard render after Google or Apple sign-in took
 * over a password account whose address was never confirmed: with confirm-email
 * ON the auth server drops the password, with it OFF `claim-account.ts` does.
 * See `src/lib/auth/password-replaced.ts` for the GoTrue mechanism and for why the callback can tell this user apart from a
 * first-time Google signup.
 *
 * WHY IT READS AS AN OUTCOME AND NOT AN ERROR. Nothing went wrong and nothing
 * was lost: the account, its id and every row under it survived, and GoTrue
 * discarded an unproven password on purpose. The person on the other side does
 * not need an apology or a warning triangle. They need to know why the password
 * they remember has stopped working, before they try it and conclude they are
 * the one who got it wrong.
 *
 * WHY THE COOKIE IS CLEARED HERE. The layout renders this from a cookie the
 * callback set, and a Server Component cannot clear one. Doing it on mount is
 * what makes the notice one-shot: the next full page load finds no cookie.
 *
 * WHY THE LAYOUT ALWAYS MOUNTS IT. The home refreshes itself about a second
 * after a first visit on a device (TimeZoneSync), and by then the server says
 * `show: false`. Drawn only while the server says so, the notice would vanish
 * unread. Mounted always, it opens once and stays until it is dismissed. The 10-minute `maxAge` on the cookie is the backstop
 * for someone who never reaches the dashboard at all.
 *
 * The link goes to /reset-password rather than /forgot-password on purpose.
 * That page gates on a live session, and this user has one from the Google sign
 * in they just completed, so they can set a password immediately. Sending them
 * through the mail round trip would be asking them to prove an address in order
 * to fix a problem caused by not having proved it.
 */
export function PasswordReplacedNotice({
  show,
  locale,
  labels,
}: {
  show: boolean;
  locale: Locale;
  labels: Labels;
}) {
  const [state, setState] = useState<'idle' | 'open' | 'dismissed'>(show ? 'open' : 'idle');
  if (show && state === 'idle') setState('open');

  useEffect(() => {
    if (!show) return;
    document.cookie = `${PASSWORD_REPLACED_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
  }, [show]);

  if (state !== 'open') return null;

  return (
    <div className="mb-6 rounded-xl border border-primary-border bg-primary-subtle px-4 py-4 text-sm text-foreground">
      <p className="font-semibold">{labels.title}</p>
      <p className="mt-1 text-muted-foreground [text-wrap:balance]">{labels.body}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Link
          href={`/${locale}/reset-password`}
          className="inline-flex min-h-[2.75rem] items-center rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
        >
          {labels.action}
        </Link>
        <button
          type="button"
          onClick={() => setState('dismissed')}
          className="min-h-[2.75rem] min-w-[2.75rem] px-2 text-xs text-muted-foreground underline"
        >
          {labels.dismiss}
        </button>
      </div>
    </div>
  );
}
