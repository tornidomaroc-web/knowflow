import '@/components/landing2/landing2.css';
import '@/components/landing2/motion.css';
import type { CSSProperties, ReactNode } from 'react';
import type { Metadata, ResolvingMetadata } from 'next';
import Link from 'next/link';
import { locales, useTranslation, type Locale } from '@/lib/i18n';
import { APP_STORE_LANDING_URL } from '@/lib/app-store-link';
import { planFigures } from '@/lib/plans/plan-figures';
import { MAX_PAGE_PHOTOS } from '@/lib/page-reader';
import {
  ClayCamera,
  ClayCheck,
  ClayChipFile,
  ClayFeatureQuiz,
  ClayFeatureSummary,
  ClaySparkBook,
} from '@/components/clay/ClayIcons';
import { BrandIcon } from '@/components/brand/BrandIcon';
import { FileName } from '@/components/ui/FileName';
import { DEVICE_BOOT_SCRIPT } from '@/components/landing2/device';
import { DeviceMark } from '@/components/landing2/DeviceMark';
import { LandingText as T } from '@/components/landing2/LandingText';
import { QuizTry } from '@/components/landing2/QuizTry';
import { Scenes } from '@/components/landing2/Scenes';
import { StickBar } from '@/components/landing2/StickBar';
import badge from '@/components/landing2/app-store-badge.svg';
import shareCardAr from '@/components/landing2/share-card-ar.png';
import shareCardEn from '@/components/landing2/share-card-en.png';

/**
 * THE HOME PAGE, `/ar` AND `/en` (landing PR 1, 2026-12-23). One lesson, cell
 * respiration, goes through the page: photographed, summarised, asked about,
 * tested, and brought back. Then the plans, then the two doors.
 *
 * WHAT IS DRAWN IS THE FINISHED PAGE. motion.css and <Scenes/> only say how
 * three drawings and the quiz's mark arrive at it, once (landing PR B). No
 * headline, sentence, button, badge or plan moves, and with less motion asked
 * for, or no script, there is nothing to wait for.
 *
 * TWO DOORS, CHOSEN BY DEVICE. The HTML is one and static; device.ts writes
 * the device before the first paint and landing2.css shows the door. With no
 * script, or for a crawler, both doors stand.
 *
 * THE DRAWINGS ARE aria-hidden (they repeat in pictures what the words beside
 * them say), except the quiz, which is live, and the plans, which are data.
 *
 * WHAT THE PAGE CLAIMS IS READ FROM THE CODE OR HELD TO IT: the plans'
 * figures come from planFigures(), the camera's words are the app's own, and
 * scripts/verify-landing.mjs holds each number in the copy to its constant.
 *
 * WEB ONLY. The app never shows this page: the middleware sends the app's
 * request for it to the dashboard (Apple 3.1.1(a)). `hero.title` is not used
 * here: it stays the headline of /app and the site's default title.
 *
 * ITS OWN TITLE AND SHARE PICTURE (2026-12-26), set in generateMetadata below
 * and nowhere else, so every other page keeps the layout's.
 *
 * iOS 15: landing2.css uses nothing newer (no :has, no nesting, no
 * individual transform properties).
 */

/** The grey lines of a drawn page of text, as shares of its width. */
const LINES = [96, 88, 93, 70, 95, 84, 90, 58, 92, 76];
const Lines = ({ n }: { n: number }) => (
  <>{Array.from({ length: n }, (_, i) => <i key={i} style={{ width: `${LINES[i % LINES.length]}%` }} />)}</>
);

const fill = (text: string, values: Record<string, number>) =>
  text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

const SHARE_CARD = { ar: shareCardAr, en: shareCardEn };

/**
 * The tab title, the search and share title, the description (the hero's own
 * approved text) and the share picture, for this page alone.
 *
 * THE PICTURE IS A COMMITTED FILE, NOT A DRAWN ROUTE. The site's default card
 * (`[locale]/opengraph-image.tsx`) reads a font from disk and leaves Arabic
 * out; these two are finished PNGs of this page's own hero, drawn by
 * scripts/share-card/draw.mjs in a browser, which shapes Arabic. Next names
 * the file by its content, so a new picture has a new address, which is what
 * makes a share app fetch it again.
 *
 * A page's `openGraph` and `twitter` replace the layout's, so the resolved
 * ones are kept and only what differs is set (as on /app).
 */
export async function generateMetadata(
  { params }: { params: Promise<{ locale: string }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { locale: raw } = await params;
  if (!locales.includes(raw as Locale)) return {};
  const locale = raw as Locale;
  const L = useTranslation(locale).landing2;
  const title = L.meta.title;
  const description = L.hero.text;
  const card = SHARE_CARD[locale];
  const images = [{ url: card.src, width: card.width, height: card.height, alt: L.meta.imageAlt, type: 'image/png' }];
  const { openGraph, twitter } = await parent;
  return {
    title,
    description,
    openGraph: { ...openGraph, title, description, images },
    twitter: { ...twitter, title, description, images },
  };
}

export default async function LandingPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const t = useTranslation(locale);
  const L = t.landing2;
  const D = L.demo;
  const camera = t.dashboard.upload.camera;
  const signup = `/${locale}/signup`;

  // The headline stands on two lines, two words each, in both languages.
  const words = L.hero.title.split(' ');
  const headline = [words.slice(0, 2).join(' '), words.slice(2).join(' ')];

  const free = planFigures('free');
  const pro = planFigures('pro');
  const rows = [
    { key: 'subjects', label: t.dashboard.iap.rowSubjects },
    { key: 'materials', label: t.dashboard.iap.rowMaterials },
    { key: 'questions', label: t.dashboard.iap.rowQuestions },
    { key: 'uploads', label: t.dashboard.iap.rowUploads },
    { key: 'summaries', label: t.pricing.rowSummaries },
    { key: 'quizzes', label: t.pricing.rowQuizzes },
  ] as const;

  const table = [
    ['', D.respiration, D.fermentation],
    [D.oxygen, D.oxygenRespiration, D.oxygenFermentation],
    [D.glucose, D.glucoseRespiration, D.glucoseFermentation],
    [D.atp, D.atpRespiration, D.atpFermentation],
  ];

  // Apple's own badge, unaltered: its proportions, its English words (named to a screen reader the same way).
  const storeBadge = (height: number, className: string): ReactNode => (
    <a href={APP_STORE_LANDING_URL} data-l2-store="badge" className={`l2-badge ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={badge.src} width={Math.round((height * badge.width) / badge.height)} height={height} alt="Download on the App Store" lang="en" />
    </a>
  );
  // The words of a button or a quiet link are ONE child, a span: in a flex box the text and each Latin isolate
  // would be items of their own and the spaces between them would be dropped (seen in the first render).
  // Apple allows one badge in a layout, so every other way to the App Store is a plain button.
  const storeButton = (className: string): ReactNode => (
    <a href={APP_STORE_LANDING_URL} data-l2-store="button" className={`kf-gold l2-button ${className}`}><span><T text={t.appPage.button} /></span></a>
  );
  const startFree = (className = ''): ReactNode => (
    <Link href={signup} data-l2-start="" className={`kf-gold l2-button ${className}`}><span><T text={t.hero.cta1} /></span></Link>
  );

  return (
    <div data-kf-landing2 className="l2">
      <script dangerouslySetInnerHTML={{ __html: DEVICE_BOOT_SCRIPT }} />
      <DeviceMark />
      <Scenes />

      {/* 1. THE LESSON THAT ANSWERS */}
      <section className="l2-wrap l2-hero">
        <div>
          <h1 data-kf-hero-title className="l2-h1">
            {headline.map((line, i) => <span key={i} className="block">{i > 0 ? ' ' : null}{line}</span>)}
          </h1>
          <p className="l2-lead"><T text={L.hero.text} /></p>
          <div className="l2-cta" data-l2-cta="">
            <div className="l2-way l2-for-iphone">
              {storeBadge(54, '')}
              <Link href={signup} className="l2-quiet l2-only-iphone"><span><T text={L.hero.orWeb} /></span></Link>
            </div>
            <div className="l2-way l2-for-web">
              {startFree()}
              <span className="l2-note"><T text={L.hero.free} /></span>
            </div>
            <a href="#doors" className="l2-quiet l2-only-other"><span><T text={L.hero.haveIphone} /></span></a>
          </div>
        </div>
        <div className="l2-stage" aria-hidden="true">
          <div className="l2-paper l2-sheet"><b><T text={D.lesson} /></b><Lines n={10} /></div>
          <div className="kf-card l2-out l2-out-summary">
            <span className="l2-label"><ClayFeatureSummary width={30} height={30} />{D.summary}</span>
            <p><T text={D.summaryText} /></p>
          </div>
          <div className="kf-card l2-out l2-out-quiz">
            <span className="l2-label"><ClayFeatureQuiz width={30} height={30} />{D.quiz}</span>
            <p><T text={D.quizQuestion} /></p>
            <span className="l2-right"><ClayCheck width={18} height={18} />{D.quizAnswer}</span>
          </div>
          <div className="kf-ask l2-out l2-out-ask">
            <p className="l2-asked"><T text={D.question} /></p>
            <p className="l2-answered"><T text={D.answer} /></p>
            <span className="kf-ask-chip l2-chip" data-l2-chip="" data-l2-last=""><ClayChipFile width={16} height={16} /><FileName name={D.file} inline /></span>
          </div>
        </div>
      </section>

      {/* 2. PHOTOGRAPH IT. The header's "How it works" lands here. */}
      <section id="how-it-works" className="l2-wrap l2-two">
        <div className="l2-say">
          <h2 className="l2-h2"><T text={L.scan.title} /></h2>
          <p><T text={L.scan.iphone} /></p>
          <p><T text={L.scan.web} /></p>
        </div>
        <div className="kf-card l2-card" aria-hidden="true">
          <span className="l2-label l2-label-big"><ClayCamera width={40} height={40} />{camera.title}</span>
          <p className="l2-hint"><T text={fill(camera.hint, { max: MAX_PAGE_PHOTOS })} /></p>
          <div className="kf-well l2-tray">
            {[1, 2, 3].map((n) => (
              <div key={n} className="l2-paper l2-shot">{n === 1 ? <b>{D.respiration}</b> : null}<Lines n={n === 1 ? 7 : 8} /><em>{n}</em></div>
            ))}
          </div>
          <p className="l2-count">{fill(camera.count, { n: 3, max: MAX_PAGE_PHOTOS })}</p>
          <span className="kf-gold l2-button l2-wide" data-l2-last="">{camera.read}</span>
        </div>
      </section>

      {/* 3. THE SUMMARY */}
      <section className="l2-wrap l2-two l2-flip">
        <div className="l2-say">
          <h2 className="l2-h2"><T text={L.summary.title} /></h2>
          <p><T text={L.summary.text} /></p>
        </div>
        <div className="l2-pile" aria-hidden="true">
          <span className="l2-paper l2-leaf l2-leaf-1"><Lines n={9} /></span>
          <span className="l2-paper l2-leaf l2-leaf-2"><Lines n={9} /></span>
          <div className="kf-card l2-table">
            <span className="l2-label l2-label-big"><ClayFeatureSummary width={36} height={36} /><span><T text={D.lesson} /></span></span>
            {table.map((row, i) => (
              <div key={i} className={i === 0 ? 'l2-tr l2-th' : 'l2-tr'} {...(i === table.length - 1 ? { 'data-l2-last': '' } : null)}>
                {row.map((cell, j) => <span key={j}>{cell}</span>)}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. ASK IT, on the dark band */}
      <section className="l2-band">
        <div className="l2-wrap l2-two">
          <div className="l2-say">
            <h2 className="l2-h2"><T text={L.ask.title} /></h2>
            <p><T text={L.ask.text} /></p>
            <p><T text={L.ask.voice} /></p>
          </div>
          <div className="kf-ask l2-chat" aria-hidden="true">
            <p className="kf-gold l2-bubble"><T text={D.askQuestion} /></p>
            <p className="kf-ask-bubble l2-reply"><T text={D.askAnswer} />{'\u00A0'}<bdi dir="ltr" className="l2-mark">[1]</bdi></p>
            <span className="kf-ask-chip l2-chip" data-l2-chip="" data-l2-last=""><bdi dir="ltr" className="l2-mark">1</bdi><FileName name={D.file} inline /></span>
          </div>
        </div>
      </section>

      {/* 5. ONE QUESTION TO ANSWER, HERE */}
      <section className="l2-wrap l2-two l2-flip">
        <div className="l2-say">
          <h2 className="l2-h2"><T text={L.quiz.title} /></h2>
          <p><T text={L.quiz.text} /></p>
        </div>
        <QuizTry
          question={<T text={L.quiz.question} />}
          options={L.quiz.options.map((o, i) => <T key={i} text={o} />)}
          correct={1}
          idle={<T text={L.quiz.idle} />}
          right={<T text={L.quiz.right} />}
          wrong={<T text={L.quiz.wrong} />}
        />
      </section>

      {/* 6. WHAT YOU MISS COMES BACK: the review's own intervals */}
      <section className="l2-wrap l2-back">
        <h2 className="l2-h2"><T text={L.mistakes.title} /></h2>
        <p className="l2-sub"><T text={L.mistakes.text} /></p>
        <ol className="l2-track" data-l2-last="">
          {L.mistakes.days.map((d) => <li key={d}><span className="l2-stop" aria-hidden="true" />{d}</li>)}
        </ol>
      </section>

      {/* 7. THE PLANS, IN PROPORTION: a bar is as long as its figure */}
      <section className="l2-wrap l2-plans">
        <h2 className="l2-h2"><T text={L.plans.title} /></h2>
        <div className="kf-card l2-card l2-chart">
          <div className="l2-heads">
            <p className="l2-head l2-head-free"><b>{t.pricing.free.name}</b><span><bdi dir="ltr">{t.pricing.free.price}</bdi></span></p>
            <p className="l2-head kf-gold"><b>{t.pricing.pro.name}</b><span><bdi dir="ltr" className="l2-price">{t.pricing.pro.price}</bdi> {t.pricing.pro.period}</span></p>
          </div>
          {rows.map(({ key, label }) => (
            <div key={key} className="l2-row" data-l2-plan={key}>
              <p>{label}</p>
              <div>
                <div className="l2-bar" data-l2-bar="free" style={{ '--share': free[key] / pro[key] } as CSSProperties}>
                  <span className="l2-fill" /><span className="sr-only">{t.pricing.free.name}</span><b>{free[key]}</b>
                </div>
                <div className="l2-bar" data-l2-bar="pro" style={{ '--share': 1 } as CSSProperties}>
                  <span className="l2-fill" /><span className="sr-only">{t.pricing.pro.name}</span><b>{pro[key]}</b>
                </div>
              </div>
            </div>
          ))}
          <div data-l2-last="">
            <p className="l2-same"><T text={L.plans.note} /></p>
            <Link href={`/${locale}/pricing`} className="l2-quiet"><span><T text={L.plans.link} /></span></Link>
          </div>
        </div>
      </section>

      {/* 8. THE TWO DOORS */}
      <section id="doors" className="l2-wrap l2-doors">
        <h2 className="l2-h2"><T text={L.doors.title} /></h2>
        <div className="l2-pair">
          <div className="kf-card l2-card l2-door" data-l2-door="iphone">
            <BrandIcon size={60} radius={16} />
            <div><h3 className="l2-h3"><T text={L.doors.iphoneTitle} /></h3><p><T text={L.doors.iphoneText} /></p></div>
            {storeButton('l2-wide l2-store-plain')}
            {storeBadge(50, 'l2-only-other')}
          </div>
          <div className="kf-card l2-card l2-door" data-l2-door="web">
            <ClaySparkBook width={60} height={60} />
            <div><h3 className="l2-h3"><T text={L.doors.webTitle} /></h3><p><T text={L.doors.webText} /></p></div>
            {startFree('l2-wide')}
          </div>
        </div>
        <p className="l2-credit"><T text={L.credit} /></p>
      </section>

      <StickBar>
        {storeButton('l2-wide l2-only-iphone')}
        {startFree('l2-wide l2-not-iphone')}
      </StickBar>
    </div>
  );
}
