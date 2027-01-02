import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { Ring } from '@/components/ui/Ring';
import { OfferLink } from '@/components/iap/OfferLink';
import { UntilPaid } from '@/components/iap/WebOffer';
import {
  ClayArrow,
  ClayAnswer,
  ClayAskArt,
  ClayBooksGlyph,
  ClayChat,
  ClayCheck,
  ClayChevron,
  ClayClock,
  ClayEmptyShelf,
  ClayFile,
  ClayFlame,
  ClayNewSubject,
  ClayQuiz,
  ClaySparkBook,
  ClayPlus,
  ClayQuestionGlyph,
  ClayUploadGlyph,
} from '@/components/clay/ClayIcons';
import { SubjectGlyph, subjectTint } from '@/components/clay/SubjectGlyph';
import { subjectIconKey } from '@/lib/subject-icons';
import { RecentActivity, type ActivityItem, type RecentActivityLabels } from './RecentActivity';
import { UserName } from '@/components/ui/UserName';
import { homeStepsFirst } from '@/lib/home-order';
import { SampleFileButton, type SamplePreviewState } from './SampleFileButton';
import type { MistakesCard } from '@/lib/home-props';

interface StudentHomeStat {
  label: string;
  value: number;
  desc: string;
}

/**
 * A quota rendered as a RING beside its number, never as a sentence
 * (docs/design/VISUAL_LANGUAGE.md, rule 2). The caption agrees with nothing,
 * so no Arabic plural category is involved and no day word appears:
 * `usage_counters.day` is server UTC, and "used today" would be false for a
 * student at 00:30 in Morocco (register #85).
 */
export interface QuotaMeter {
  /** Stable key for React; never rendered. */
  key: string;
  /** Caption under the figure. Already localised by the caller. */
  label: string;
  remaining: number;
  total: number;
}

/** Per-subject progress = materials that HAVE a summary. Quiz mastery is ruled
 *  out (it needs a migration; `quiz_attempts` was dropped). */
export interface SubjectProgress {
  id: string;
  name: string;
  /** The chosen icon key, or null/absent for the book (subject settings PR 2). */
  icon?: string | null;
  materials: number;
  summarised: number;
}

export interface OnboardingStep {
  key: string;
  title: string;
  desc: string;
  done: boolean;
  href: string;
}

/** The most recent conversation, for the Continue card (register #85, 2.4). */
export interface ContinueCard {
  subject: string;
  date: string;
  href: string;
}

interface StudentHomeLabels {
  continueTitle: string;
  continueBody: string;
  continueCta: string;
  welcome: string;
  /** The friendly line beside the date (VISUAL_LANGUAGE.md rule 3). */
  welcomeLine: string;
  askTitle: string;
  askDesc: string;
  newSubject: string;
  newSubjectDesc: string;
  subjects: string;
  /** The avatar button's name (the Settings tab's label). */
  settings?: string;
  streakLabel: string;
  streakUnit: string;
  /** Kept in the labels; no longer drawn on the home's streak card (owner, 2026-11-04). */
  streakZoneHint: string;
  /** One line under the flame: lit ("Keep it going.") or unlit ("Start one today."). */
  streakLit: string;
  streakUnlit: string;
  recentActivity: string;
  planTitle: string;
  planName: string;
  ofWord: string;
  subjectsUsed: string;
  allSubjects: string;
  materialsWord: string;
  noSubjects: string;
  noSubjectsDesc: string;
  startTitle: string;
  whatTitle: string;
  whatLines: string[];
  upgradeCta: string;
  activity: RecentActivityLabels;
}

export interface StudentHomeProps {
  stats: StudentHomeStat[];
  /** Streak in days; null while unknown (no timezone yet). */
  streak: number | null;
  /** Step Redesign-2: the weekday and the day, from the real date (formatDayDate). */
  dateLine?: string;
  askHref: string;
  newSubjectHref: string;
  subjectsHref: string;
  /** The greeting's avatar button (design "C"); Settings, in both shells. */
  settingsHref?: string;
  /** The student's initial on that avatar: the rule Settings uses (`accountInitial`, home-props). */
  initial?: string;
  /** Null when no purchase link may be shown (Apple 3.1.1(a); src/lib/platform.ts). */
  upgradeHref: string | null;
  /** The most recent conversation, or null for an account that has not asked yet. */
  continueCard?: ContinueCard | null;
  /** For the one date format (#121), the question mark in the pictures and the count's word order. */
  locale: Locale;
  isPro: boolean;
  quotas: QuotaMeter[];
  subjects: SubjectProgress[];
  subjectsUsed: number;
  subjectsLimit: number;
  onboarding: OnboardingStep[];
  labels: StudentHomeLabels;
  recentActivity: ActivityItem[];
  /** PREVIEW ONLY: the sample-file button frozen in one of its states (SampleFileButton). */
  samplePreview?: SamplePreviewState;
  /** G3 PR 2: the "Today's review" card; null or absent draws the home exactly as before. */
  mistakes?: MistakesCard | null;
  /**
   * Commercial gap, step 2: the way to Pro, the last row of the allowance
   * card (`HomeProOffer`, src/components/iap/ProOffer.tsx). It draws itself
   * only for a free student in the iOS app with the store plugin; absent, or
   * anywhere else, the card is exactly the card it was.
   */
  proOffer?: React.ReactNode;
  /**
   * Camera first (`ScanFirst`): the first card under the greeting, only in the
   * iOS app and only with no subject yet; it decides itself. Null or absent
   * draws the home exactly as before.
   */
  scanFirst?: React.ReactNode;
  /**
   * Shell 2 (the app from build 9): the plan pill of a Pro student is a
   * purchase word, so there it is marked as Settings marks the plan's status
   * (`data-kf-iap="status"`, SettingsPanel `iapMarked`). The picture is the
   * same; on the web and in build 8 the attribute is absent, as before.
   */
  iapMarked?: boolean;
}

/**
 * One meter of the allowance card, one of three equal columns: the ring with
 * its picture, the number with "of N", the caption, each centred. The caption
 * is ONE line at 390 pt in both languages (the owner's review, 2026-11-04: at
 * 13 px beside the ring it broke over two or three); `nowrap` holds it and the
 * design-c render asserts it fits its column.
 */
function Meter({ value, glyph, tone, remaining, total, label, ofWord }: { value: number; glyph: React.ReactNode; tone: 'accent' | 'green' | 'sky'; remaining: number; total: number; label: string; ofWord: string }) {
  return (
    <div data-kf-meter className="flex min-w-0 flex-col items-center text-center">
      <Ring value={value} size={58} stroke={8} tone={tone} track="var(--ring-track)" label={`${remaining} ${ofWord} ${total} ${label}`}>
        {glyph}
      </Ring>
      <p className="mt-2 whitespace-nowrap text-[1.1875rem] font-extrabold leading-6 text-foreground">
        {remaining} <span className="text-xs font-medium text-muted-foreground">{ofWord} {total}</span>
      </p>
      <p data-kf-caption className="mt-0.5 whitespace-nowrap text-xs font-medium leading-4 text-muted-foreground">{label}</p>
    </div>
  );
}

/**
 * THE STUDENT HOME, DESIGN "C" (the clay mix, owner-approved 2026-11-03).
 *
 * In the mockup's order: the greeting (the date line, the welcome, a clay
 * menu button to Settings); the dark ask card; a two-up row (the streak, and
 * a new subject); the allowance as rings; the subjects. The sections the
 * mockup does not show (the plan pill, Continue, the three-step path, the
 * stats, what KnowFlow does, recent activity) are kept with their logic and
 * made clay cards. The data and the rules did not change: the plan pill and
 * the upgrade link appear only where they did (3.1.1(a), 3.1.3(f)), every
 * subject name goes through UserName, every number is a ring or a bar.
 */
export function StudentHome({
  stats,
  streak,
  dateLine,
  askHref,
  newSubjectHref,
  subjectsHref,
  settingsHref,
  initial = '?',
  upgradeHref,
  isPro,
  quotas,
  subjects,
  subjectsUsed,
  subjectsLimit,
  onboarding,
  labels,
  recentActivity,
  continueCard = null,
  locale,
  samplePreview,
  mistakes = null,
  proOffer = null,
  scanFirst = null,
  iapMarked = false,
}: StudentHomeProps) {
  const stepsLeft = onboarding.filter((s) => !s.done).length;
  const lit = (streak ?? 0) > 0;
  const en = locale === 'en';
  const mark = en ? '?' : '؟';
  const meterGlyph = [<ClayQuestionGlyph key="q" mark={mark} />, <ClayUploadGlyph key="u" />];
  // The home's small clay icons, in the order of the stats, the "what KnowFlow
  // does" lines and the path's three steps.
  const statIcon = [<ClayBooksGlyph key="s" />, <ClayFile key="f" />, <ClayChat key="c" />];
  const whatIcon = [<ClayFile key="f" />, <ClayQuiz key="q" />, <ClayAnswer key="a" mark={mark} />];
  const stepIcon = [<ClayNewSubject key="n" width={30} height={28} />, <ClayUploadGlyph key="u" />, <ClayQuestionGlyph key="q" mark={mark} />];
  const meterTone = ['accent', 'green'] as const;
  // Activation fix 2 (`@/lib/home-order`): no material yet, so the steps card
  // leads and the Ask card follows. Only the order and each card's rise step
  // change; every element, class and line is otherwise the one rendered
  // below, so a home with a material renders exactly as before.
  const stepsFirst = homeStepsFirst(onboarding);

  // ── Ask: the dark card, the gold pill, the gold ring and bubble. ──
  const askCard = (
    <Link
      href={askHref}
      className={`kf-ask pressable rise ${stepsFirst ? 'rise-2' : 'rise-1'} group flex items-center gap-2 rounded-[1.75rem] px-[1.125rem] py-[1.375rem]`}
    >
      {/* The text has the width (the owner's review, 2026-11-04: the English
          title broke after "Ask your", the Arabic line left "الجواب." alone):
          a 76 pt picture and an 8 pt gap, and both lines balanced. The
          design-c render asserts no line of one word.
          BELOW 375 PX, ENGLISH ONLY (PR #364, 2026-12-02): "Ask your materials"
          is three words, so any break leaves one alone; at 23 px it measures
          219.7 px in a 208 px column at 360. At 21 px it is 200.6 px, one line.
          The Arabic title (125 px) and every width from 375 up keep 23 px. */}
      <div className="min-w-0 flex-1">
        <p data-kf-ask-title className={`text-[1.4375rem] font-extrabold leading-tight [text-wrap:balance]${en ? ' max-[374px]:text-[1.3125rem]' : ''}`}>{labels.askTitle}</p>
        <p data-kf-ask-desc className="mt-1.5 text-[0.9375rem] leading-normal text-[color:var(--clay-ask-muted)] [text-wrap:balance]">{labels.askDesc}</p>
        <span className="kf-gold mt-4 inline-flex min-h-[2.875rem] items-center gap-2 whitespace-nowrap rounded-full px-5 text-[0.9375rem] font-bold">
          {labels.askTitle}
          <ClayArrow className="rtl:-scale-x-100" />
        </span>
      </div>
      <ClayAskArt mark={mark} width={76} height={76} className="shrink-0" />
    </Link>
  );

  // ── The path: present at zero, gone once all three are done. ──
  const pathCard = stepsLeft > 0 && (
    <section className={`kf-card rise ${stepsFirst ? 'rise-1' : 'rise-3'} p-5`}>
      <div className="flex items-center gap-4">
        <ClaySparkBook className="shrink-0" />
        <h2 className="min-w-0 text-base font-extrabold text-foreground">{labels.startTitle}</h2>
      </div>
      <ol className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {onboarding.map((step, i) => {
          const tile = ['bg-mint-subtle', 'bg-sky-subtle', 'bg-violet-subtle'][i] ?? 'bg-accent-subtle';
          return (
            <li key={step.key}>
              <Link
                href={step.href}
                prefetch={step.key === 'subject' ? false : undefined}
                className="kf-tile pressable liftable group flex h-full items-center gap-3 p-4 sm:flex-col sm:items-start"
              >
                <span className={`kf-chip inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${step.done ? 'bg-accent-subtle' : tile}`}>
                  {step.done ? <ClayCheck /> : stepIcon[i]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-foreground">
                    <span className="me-1.5 text-faint">{i + 1}.</span>
                    {step.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{step.desc}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      {/* Audit cause 9: with no material yet (the same rule that puts this
          card first), a sample file to try with. Gone from the first material
          on, with no query of its own. */}
      {stepsFirst && <SampleFileButton locale={locale} preview={samplePreview} />}
    </section>
  );

  return (
    <div>
      {/* Every line on the home is balanced (text-wrap is inherited; the
          nowrap pieces keep nowrap), so no card ends on a word alone: the
          owner's review of 2026-11-04, asserted by the design-c render. */}
      <div data-kf-home className="max-w-6xl space-y-[1.125rem] [text-wrap:balance]">
        {/* ── Greeting: the date line, the welcome, the avatar to Settings. ── */}
        <header className="rise flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted-foreground">
              {/* U+00A0 before the dot: it stays at the end of the date's line. */}
              {dateLine ? <><bdi>{dateLine}</bdi>{'\u00a0· '}</> : null}
              {labels.welcomeLine}
            </p>
            <h1 className="mt-1 text-[2rem] font-extrabold leading-[2.5rem] text-foreground">{labels.welcome}</h1>
            {/* Apple 3.1.3(f), measured in the simulator 2026-10-08: inside the app a
                free student sees no plan name at all ("Free" names a tier that
                exists only where it can be bought). On the web, and for a Pro
                student anywhere, the pill stays. */}
            {(isPro || upgradeHref) && (
              <UntilPaid>
              <span
                {...(iapMarked && isPro ? { 'data-kf-iap': 'status' } : {})}
                className={
                  isPro
                    ? 'kf-gold-sm mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold'
                    : 'kf-plan-pill kf-pill mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-accent'
                }
              >
                <Sparkles className="h-3.5 w-3.5" />
                {labels.planName}
              </span>
              </UntilPaid>
            )}
          </div>
          {/* The student's initial on a gold clay coin, not a hamburger: the
              button opens Settings, and three lines promised a menu (the
              owner's review, 2026-11-04). Shown in BOTH shells: the web's top
              bar carries the wordmark, language, theme and sign out, but no
              Settings link. 44 pt; the initial is decoration, the name is the
              Settings label. */}
          {settingsHref && (
            <Link
              href={settingsHref}
              aria-label={labels.settings}
              className="kf-avatar pressable inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-extrabold leading-none"
            >
              <span aria-hidden="true">{initial}</span>
            </Link>
          )}
        </header>

        {/* ── Camera first: one tap from the empty home to the camera. ── */}
        {scanFirst}

        {/* ── Activation fix 2: with no material yet, the three steps come
            first and the Ask card follows them (`homeStepsFirst`). ── */}
        {stepsFirst ? <>{pathCard}{askCard}</> : askCard}

        {/* ── The two-up row: ONE structure for both cards (the owner's review,
            2026-11-04): the same padding, a 56 x 52 icon box, a title row 26 pt
            tall (the streak's count pill is 26), and one description that
            keeps two lines' room, so the titles and the lines sit at the same
            height. The streak card shows one line; the local-time hint is no
            longer drawn here. The line COUNTS can differ (the owner's choice,
            2026-11-04: with today's copy "Keep it going." is one line and
            "Add a subject and upload its materials" two in 140 pt); the room,
            the tops and the card heights match, and no line is one word.
            The design-c render asserts the alignment. ── */}
        {/* ── G3 PR 2, "Today's review": past quiz mistakes due today. Only
            with at least one due; with none (or not known) nothing is drawn
            and the home is exactly the home it was. The two-up cards' own
            structure (a 56 x 52 icon box, a 26 pt title row holding the
            title and its count pill as the streak's does, one line), across
            the whole row: beside the streak at 360 and 390 pt the title and
            its pill could not share one row (measured, 127 + 104 px in a 125
            to 140 px card), and the two-up keeps the streak and New subject.
            design-c check 36 asserts it. ── */}
        {mistakes && (
          <Link href={mistakes.href} prefetch={false} data-kf-mistakes-card="" className="kf-card pressable rise rise-2 flex min-w-0 flex-col p-4">
            <span data-kf-mistakes-icon className="flex h-[3.25rem] w-14 items-end"><ClayQuiz width={52} height={52} /></span>
            <p data-kf-mistakes-title className="mt-2 flex min-h-[1.625rem] flex-wrap items-center gap-2 text-[1.0625rem] font-extrabold leading-6 text-foreground">
              {mistakes.title}
              <span data-kf-mistakes-pill className="kf-gold-sm inline-flex h-[1.625rem] items-center whitespace-nowrap rounded-full px-2.5 text-sm font-extrabold">
                <bdi>{mistakes.count} {mistakes.unit}</bdi>
              </span>
            </p>
            <p data-kf-mistakes-line className="mt-1 text-[0.8125rem] font-medium leading-[1.125rem] text-muted-foreground">{mistakes.description}</p>
          </Link>
        )}

        {/* ── One grid for both cards (PR #364, 2026-12-02): each card spans the
            row's three rows (icon, title row, line) as a subgrid, so a title
            row is as tall as the taller of the two. When the streak's pill
            cannot share its title's row (English at 360 to 375 pt, or a long
            count at any width) it wraps to a row of its own and the New
            subject card keeps that same room empty: the titles and the lines
            stay at the same top. When the pill fits, every row is the height
            it was, so the picture is unchanged. Without subgrid (iOS 15) each
            card falls back to its own three rows, the layout before this. ── */}
        <section className="rise rise-2 grid grid-cols-2 gap-x-3.5">
          <div data-kf-streak={lit ? 'lit' : 'unlit'} data-kf-twoup className="kf-streak row-span-3 grid min-w-0 grid-rows-subgrid rounded-3xl p-4">
            <span data-kf-twoup-icon className="flex h-[3.25rem] w-14 items-end"><ClayFlame lit={lit} /></span>
            <p data-kf-twoup-title className="mt-2 flex min-h-[1.625rem] flex-wrap items-center gap-2 self-start text-[1.0625rem] font-extrabold leading-6 text-foreground">
              {labels.streakLabel}
              {streak ? (
                <span className="kf-gold-sm inline-flex h-[1.625rem] items-center rounded-full px-2.5 text-sm font-extrabold">
                  <bdi>{streak} {labels.streakUnit}</bdi>
                </span>
              ) : null}
              {streak === 0 && <span className="sr-only">0 {labels.streakUnit}</span>}
            </p>
            <p data-kf-twoup-line className="mt-1 min-h-[2.25rem] text-[0.8125rem] font-medium leading-[1.125rem] text-[color:var(--clay-streak-muted)]">{lit ? labels.streakLit : labels.streakUnlit}</p>
          </div>
          <Link href={newSubjectHref} prefetch={false} data-kf-twoup className="kf-card pressable row-span-3 grid min-w-0 grid-rows-subgrid p-4">
            <span data-kf-twoup-icon className="flex h-[3.25rem] w-14 items-end"><ClayNewSubject /></span>
            <p data-kf-twoup-title className="mt-2 flex min-h-[1.625rem] items-center self-start text-[1.0625rem] font-extrabold leading-6 text-foreground">{labels.newSubject}</p>
            <p data-kf-twoup-line className="mt-1 min-h-[2.25rem] text-[0.8125rem] font-medium leading-[1.125rem] text-muted-foreground">{labels.newSubjectDesc}</p>
          </Link>
        </section>

        {/* ── The allowance: rings, not sentences. Full at zero. ── */}
        <section className="kf-card rise rise-3 p-[1.125rem]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-foreground">{labels.planTitle}</h2>
            {!isPro && upgradeHref && (
              <UntilPaid>
              <OfferLink
                place="home"
                href={upgradeHref}
                className="kf-pill pressable inline-flex items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-accent"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {labels.upgradeCta}
              </OfferLink>
              </UntilPaid>
            )}
          </div>
          {/* ONE row of three equal columns (the owner's review, 2026-11-04: two
              columns wrapped the third ring under the first). */}
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            {quotas.map((q, i) => (
              <Meter
                key={q.key}
                value={q.total ? q.remaining / q.total : 0}
                glyph={meterGlyph[i] ?? null}
                tone={meterTone[i] ?? 'sky'}
                remaining={q.remaining}
                total={q.total}
                label={q.label}
                ofWord={labels.ofWord}
              />
            ))}
            <Meter
              value={subjectsLimit ? subjectsUsed / subjectsLimit : 0}
              glyph={<ClayBooksGlyph />}
              tone="sky"
              remaining={subjectsUsed}
              total={subjectsLimit}
              label={labels.subjectsUsed}
              ofWord={labels.ofWord}
            />
          </div>
          {/* Commercial gap, step 2: under the rings, so the first task and
              the two cards above keep their place. Nothing on the web, in
              build 8, on Android or for a Pro student. */}
          {proOffer}
        </section>

        {/* ── Pick up where you left off (register #85, 2.4). ── */}
        {continueCard && (
          <section className="kf-card rise rise-3 flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex min-w-0 items-center gap-4">
              <span className="kf-chip inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-subtle">
                <ClayChat />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-foreground">{labels.continueTitle}</h2>
                {/* #121: the subject and the date are each a <bdi>. The date has
                    its own line and no separator (the owner's review,
                    2026-11-04: the Arabic line wrapped to start with the dot). */}
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {labels.continueBody.split('{subject}')[0]}
                  <UserName inline className="font-medium text-foreground">{continueCard.subject}</UserName>
                  {labels.continueBody.split('{subject}')[1]}
                </p>
                <p className="mt-0.5 text-xs text-faint"><bdi className="whitespace-nowrap">{continueCard.date}</bdi></p>
              </div>
            </div>
            <Link
              href={continueCard.href}
              className="kf-gold pressable inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold"
            >
              {labels.continueCta}
              <ClayArrow className="rtl:-scale-x-100" />
            </Link>
          </section>
        )}

        {/* ── The path: present at zero, gone once all three are done. Here
            once a material exists; at the top before that (above). ── */}
        {!stepsFirst && pathCard}

        {/* ── The subjects: a header with two links, then clay rows. ── */}
        <section className="rise rise-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-xl font-extrabold text-foreground">{labels.subjects}</h2>
            <div className="flex items-center gap-3">
              <Link href={subjectsHref} className="kf-all-link inline-flex min-h-[2.75rem] items-center text-sm font-semibold underline underline-offset-4">
                {labels.allSubjects}
              </Link>
              <Link href={newSubjectHref} prefetch={false} className="kf-pill pressable inline-flex items-center gap-1.5 rounded-full px-3.5 text-sm font-bold text-foreground">
                <ClayPlus />
                {labels.newSubject}
              </Link>
            </div>
          </div>

          {subjects.length === 0 ? (
            <div className="kf-card flex flex-col items-center p-6 text-center">
              <ClayEmptyShelf title={labels.noSubjects} />
              <p className="mt-2 text-sm font-bold text-foreground">{labels.noSubjects}</p>
              <p className="mt-1 text-sm text-muted-foreground">{labels.noSubjectsDesc}</p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {subjects.map((s, i) => {
                // #129 (b): `materials` is the progress base (failed and no-text
                // files left out). 0 means nothing to measure: a hyphen, not 0%
                // or 100%, and no "0 of 0".
                const none = s.materials === 0;
                const pct = none ? 0 : Math.min(1, s.summarised / s.materials);
                const count = en
                  ? `${s.summarised} ${labels.ofWord} ${s.materials} ${labels.materialsWord}`
                  : `${labels.materialsWord} ${s.summarised} ${labels.ofWord} ${s.materials}`;
                return (
                  <li key={s.id}>
                    <Link href={`${subjectsHref}/${s.id}`} className="kf-row pressable flex items-center gap-3.5 px-4 py-3.5">
                      {/* Subject settings PR 2: a chosen icon on its fixed tint; null is
                          today's book on the position's tint (SubjectGlyph). */}
                      <span data-kf-subject-tile={subjectIconKey(s.icon) ?? 'book'} className={`kf-tint-${subjectTint(s.icon, i)} inline-flex h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center rounded-[1.0625rem]`}>
                        <SubjectGlyph icon={s.icon} index={i} />
                      </span>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-baseline justify-between gap-2">
                          <UserName as="p" className="truncate text-base font-bold text-foreground">{s.name}</UserName>
                          <p className="whitespace-nowrap text-[0.8125rem] font-medium text-muted-foreground">{none ? '-' : count}</p>
                        </div>
                        <div role="img" aria-label={none ? '-' : count} data-kf-progress={none ? '' : Math.round(pct * 100)} className="kf-track h-2 overflow-hidden rounded-full">
                          <div className="bar-fill h-full rounded-full bg-accent" style={{ width: `${Math.round(pct * 100)}%` }} />
                        </div>
                      </div>
                      <ClayChevron className="shrink-0 rtl:-scale-x-100" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* ── Stats as clay tiles, each with its own tint. ── */}
        <section className="rise rise-4 grid grid-cols-3 gap-3">
          {stats.map(({ label, value, desc }, i) => {
            const tile = ['bg-sky-subtle', 'bg-mint-subtle', 'bg-violet-subtle'][i] ?? 'bg-accent-subtle';
            return (
              <div key={label} className="kf-card p-4">
                <span data-kf-stat-icon="" className={`kf-chip inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tile}`}>
                  {statIcon[i]}
                </span>
                <p className="mt-3 text-2xl font-extrabold leading-none text-foreground">{value}</p>
                <p className="mt-1 text-xs font-medium text-foreground">{label}</p>
                <p className="hidden text-[11px] text-faint sm:block">{desc}</p>
              </div>
            );
          })}
        </section>

        {/* ── What KnowFlow does: three tiles with an icon each. ── */}
        <section className="kf-card rise rise-5 p-5">
          <h2 className="text-sm font-bold text-foreground">{labels.whatTitle}</h2>
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {labels.whatLines.map((line, i) => {
              const tile = ['bg-mint-subtle', 'bg-coral-subtle', 'bg-sky-subtle'][i] ?? 'bg-accent-subtle';
              return (
                <li key={line} className="kf-tile flex items-start gap-3 p-4">
                  <span className={`kf-chip inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tile}`}>
                    {whatIcon[i]}
                  </span>
                  <span className="text-sm text-muted-foreground">{line}</span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ── Recent activity ── */}
        <section className="kf-card rise rise-5 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <span className="kf-chip inline-flex h-9 w-9 items-center justify-center rounded-xl bg-coral-subtle">
              <ClayClock width={22} height={22} />
            </span>
            {labels.recentActivity}
          </h2>
          <div className="mt-4">
            <RecentActivity items={recentActivity} labels={labels.activity} locale={locale} />
          </div>
        </section>
      </div>
    </div>
  );
}
