import Link from 'next/link';
import type { Metadata, ResolvingMetadata } from 'next';
import { locales, useTranslation, type Locale } from '@/lib/i18n';
import { SITE_URL } from '@/lib/site';
import { APP_STORE_CAMPAIGN_URL } from '@/lib/app-store-link';
import { sentences } from '@/lib/separator';
import { ClayArrow, ClayBrandMark } from '@/components/clay/ClayIcons';
import { HeroDemo } from '@/components/landing/HeroDemo';

/**
 * `/app`: WHERE AN AD SENDS A STUDENT WHO SHOULD GET THE iPHONE APP (2026-12-14).
 *
 * A Meta Traffic ad may not point at apps.apple.com, so it points here, and
 * this page's one job is the gold button: a plain `<a>` whose `href` is the
 * campaign link, byte for byte (`src/lib/app-store-link.ts`).
 *
 * NOTHING HERE MOVES THE VISITOR. No redirect, no refresh, no script that
 * reads the device: the page is the same static HTML for an iPhone, an
 * Android phone, a desk and Meta's crawler, prerendered like the rest of
 * `(site)`. Someone who is not on an iPhone reads the second card and goes
 * to the web sign-up; nobody meets a dead end and nobody is bounced.
 *
 * `tryknowflow.com/app` (no locale) IS THIS PAGE IN ARABIC: the middleware
 * rewrites it to `/ar/app` and answers 200 at the ad's own address
 * (`src/middleware.ts`, step 0). `/en/app` is the same page in English.
 *
 * WEB ONLY. The app never shows it: the middleware sends the app's request
 * to the dashboard, as it does for the landing and /pricing, so the web
 * sign-up link and its wording stay out of the shell (Apple 3.1.1(a)).
 *
 * A PLAIN BUTTON, NOT APPLE'S BADGE. Apple's marketing guidelines require the
 * badge to sit "in a subordinate position ... so that it isn't the dominant
 * artwork"; this button is the page's dominant element on purpose. The words
 * "App Store" stay in English, as the same guidelines require.
 *
 * The title and the line under it are the landing's own approved words
 * (`hero.title`, `howItWorks.steps[2].desc`), so this page claims nothing the
 * landing does not.
 */
const url = (locale: Locale) => (locale === 'ar' ? `${SITE_URL}/app` : `${SITE_URL}/${locale}/app`);

export async function generateMetadata(
  { params }: { params: Promise<{ locale: string }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { locale: raw } = await params;
  if (!locales.includes(raw as Locale)) return {};
  const locale = raw as Locale;
  const t = useTranslation(locale);
  const title = `${t.appPage.eyebrow} · ${t.hero.title}`;
  const description = t.hero.subtitle;
  const { openGraph, twitter } = await parent;
  return {
    title,
    description,
    alternates: {
      canonical: url(locale),
      languages: { ar: url('ar'), en: url('en'), 'x-default': url('ar') },
    },
    // A page's `openGraph` and `twitter` REPLACE the layout's, image and all
    // (measured in the build: the first draft of this page lost og:image).
    // So the layout's resolved values are kept and only what differs is set;
    // the picture stays `[locale]/opengraph-image.tsx`.
    openGraph: { ...openGraph, url: url(locale), title, description },
    twitter: { ...twitter, title, description },
    // Safari's own "Open/View" banner comes from `(site)/layout.tsx`, as on
    // every page of the site, and is declared there only
    // (scripts/verify-universal-links.mjs): it carries no campaign token.
  };
}

export default async function AppPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const t = useTranslation(locale);
  const isRtl = locale === 'ar';
  const L = t.appPage;

  return (
    <div data-kf-app-page className="py-6 [text-wrap:balance] lg:py-16" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="mx-auto flex max-w-3xl flex-col gap-[1.625rem] px-[1.125rem] md:px-6 lg:gap-12">
        <section className="flex flex-col items-start gap-4 text-start lg:items-center lg:text-center">
          <span className="kf-pill inline-flex h-[2.125rem] items-center gap-2 rounded-full px-3.5 text-[0.8125rem] font-semibold text-foreground">
            <ClayBrandMark width={18} height={18} />
            {L.eyebrow}
          </span>
          <h1 className="text-[2.375rem] font-extrabold leading-[1.2] text-foreground sm:text-5xl">
            {sentences(t.hero.title).map((s, i) => (
              <span key={i} className="block">{i > 0 ? ' ' : null}{s}</span>
            ))}
          </h1>
          <p className="text-[1.0625rem] font-medium leading-[1.6] text-muted-foreground lg:text-lg">{t.howItWorks.steps[2].desc}</p>
          <a
            data-kf-app-store
            href={APP_STORE_CAMPAIGN_URL}
            className="kf-gold mt-1 inline-flex min-h-[3.375rem] w-full items-center justify-center gap-2 rounded-full px-[1.875rem] text-base font-extrabold sm:w-auto"
          >
            {L.button}
            <ClayArrow className="rtl:-scale-x-100" />
          </a>
        </section>

        <HeroDemo
          rtl={isRtl}
          copy={{ question: t.answer.question, body: t.answer.body, files: t.answer.files, summaryReady: t.landing.kitSummary, quizReady: t.landing.kitQuiz }}
        />

        <section data-kf-app-web className="kf-card flex flex-col items-start gap-3 rounded-3xl p-5 lg:flex-row lg:items-center lg:justify-between lg:p-6">
          <div className="min-w-0">
            <h2 className="text-[1.0625rem] font-extrabold text-foreground">{L.webTitle}</h2>
            <p className="mt-1 text-sm font-medium leading-[1.55] text-muted-foreground">{L.webDesc}</p>
          </div>
          <Link
            href={`/${locale}/signup`}
            className="kf-pill inline-flex min-h-[3rem] w-full shrink-0 items-center justify-center rounded-full px-6 text-[0.9375rem] font-bold text-foreground sm:w-auto"
          >
            {L.webCta}
          </Link>
        </section>

        <p className="text-xs font-medium leading-[1.6] text-muted-foreground lg:text-center">{L.credit}</p>
      </div>
    </div>
  );
}
