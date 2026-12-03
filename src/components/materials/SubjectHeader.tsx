import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { buttonVariants } from '@/components/ui';
import type { ReactNode } from 'react';
import { ClayChat, ClayFile, ClayQuiz, ClaySummary } from '@/components/clay/ClayIcons';
import type { SubjectStats } from '@/lib/subject-stats';
import { UserName } from '@/components/ui/UserName';

export interface SubjectHeaderLabels {
  materials: string;
  summarised: string;
  quizzed: string;
  stillProcessing: string;
  askAbout: string;
}

/**
 * The subject page's header (register #85, SIGNED_IN_FEATURES.md 2.2): the
 * name, the description, four counts, and the one action that is the reason
 * the materials are here. Dumb; the counts come from `subjectStats`.
 *
 * Design "C", PR 2: the outline drawings are clay now (the open book, and a
 * file, a summary page and a quiz card on the three counts, the clay icons of
 * the home). The spinner beside "still processing" stays a line: it is the
 * state itself, not a picture.
 *
 * Subject settings PR 2: the picture beside the name is the subject's own
 * tile (`icon`, the SubjectSettingsControl that opens the settings sheet), at
 * every width; it replaces the open spark book, which showed from sm only.
 * The 52 px tile leaves the name 224 px at 360, where one long word at the
 * 34 px large title ("Microeconomics") ran off the card and made the page
 * wider than the phone (design-c 47179670337), and at 393 it broke mid-word
 * (redesign-built 47197852006): `kf-subject-title` sets 24 px below 375 px and
 * 28 px up to 429 px, and breaks only a word that still does not fit. A
 * name that wraps is balanced and never leaves its last word alone (the
 * Arabic preview name, "Principles of microeconomics", left its last word on
 * line 2): `keepEnd`
 * holds the last two words together, `text-wrap: balance` evens the rest.
 */
export function SubjectHeader({
  name,
  description,
  stats,
  askHref,
  labels,
  icon,
}: {
  /** The subject's tile: the settings control (SubjectSettings.tsx). */
  icon: ReactNode;
  name: string;
  description: string | null;
  stats: SubjectStats;
  askHref: string;
  labels: SubjectHeaderLabels;
}) {
  const items = [
    { Icon: ClayFile, value: stats.materials, label: labels.materials },
    { Icon: ClaySummary, value: stats.summarised, label: labels.summarised },
    { Icon: ClayQuiz, value: stats.quizzed, label: labels.quizzed },
  ];
  return (
    <header className="kf-card rise rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          {icon}
          <div className="min-w-0">
          <UserName as="h1" keepEnd className="kf-title kf-subject-title text-2xl font-bold text-foreground md:text-3xl">{name}</UserName>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
          </div>
        </div>
        {stats.ready > 0 && (
          <Link href={askHref} className={buttonVariants({ variant: 'primary' })}>
            <ClayChat width={20} height={20} />
            {labels.askAbout}
          </Link>
        )}
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-2 sm:max-w-md">
        {items.map(({ Icon, value, label }) => (
          // A column: the number is pinned to the tile's bottom (mt-auto), so the
          // numbers of one row share a baseline however many lines a label takes
          // ("لها اختبار" wrapped at 360 and dropped its number 15 px). Below sm
          // the icon sits above its label, as on the subjects list's Stat.
          <div key={label} data-kf-stat="" className="kf-tile flex flex-col rounded-xl bg-raised p-3">
            <dt className="flex flex-col items-start gap-1 text-xs sm:flex-row sm:items-center sm:gap-1.5">
              {/* A fixed box that never shrinks beside a long label (design "C", PR 3). */}
              <span data-kf-stat-icon="" className="inline-flex h-[18px] w-[18px] shrink-0"><Icon width={18} height={18} /></span>
              <span className="text-muted-foreground">{label}</span>
            </dt>
            <dd className="mt-auto pt-1 text-2xl font-bold leading-none text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      {stats.processing > 0 && (
        <p className="mt-3 inline-flex items-center gap-2 text-xs text-warning">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {stats.processing} {labels.stillProcessing}
        </p>
      )}
    </header>
  );
}
