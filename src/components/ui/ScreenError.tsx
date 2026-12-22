'use client';

import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { useTranslation, resolveLocale, type Locale } from '@/lib/i18n';

/** The words of not-found.tsx's way home, which are already on the site. */
const HOME = { ar: 'العودة إلى الصفحة الرئيسية', en: 'Back to the home page' } as const;

/**
 * A SCREEN THAT CRASHED (big item 10). Without an error.tsx Next draws its own
 * bare English "Application error" on white; in the iOS app, which has no
 * address bar and no reload, that is the end of the app until it is killed.
 *
 * "Try again" is a page load, not Next's `reset()`: reset draws the same
 * failed payload again when the fault was on the server, and a refresh can be
 * answered and never drawn (src/lib/use-redraw.ts). It also fetches the new
 * scripts when the fault was an old one's, after a deploy.
 *
 * `home`: a link out, for the screens with no tab bar around them. A plain
 * <a>, so it is a page load too.
 */
export function ScreenError({ home = false }: { home?: boolean }) {
  const locale: Locale = resolveLocale(useParams<{ locale: Locale }>()?.locale);
  const t = useTranslation(locale);
  return (
    <div
      role="alert"
      data-kf-screen-error=""
      className={`flex flex-col items-center justify-center gap-5 px-6 py-16 text-center ${home ? 'min-h-screen bg-background' : 'min-h-[60vh]'}`}
    >
      <p className="max-w-sm text-base font-semibold text-foreground [text-wrap:balance]">{t.dashboard.quiz.errors.temporary}</p>
      <Button data-kf-screen-error-again="" onClick={() => window.location.reload()}>{t.dashboard.upload.camera.retry}</Button>
      {home && (
        <a href={`/${locale}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
          {HOME[locale]}
        </a>
      )}
    </div>
  );
}
