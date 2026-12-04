import type { Locale } from '@/lib/i18n'
import { purchaseLinksAllowed, type Platform } from '@/lib/platform'
import { pluralize, type PluralForms } from '@/lib/i18n/plural'
import type {
  OnboardingStep,
  QuotaMeter,
  SubjectProgress,
} from '@/components/dashboard/StudentHome'
import type { ActivityItem, RecentActivityLabels } from '@/components/dashboard/RecentActivity'
import { subjectStats, progressBase, type DocumentRow } from '@/lib/subject-stats'
import { isAnswerable } from '@/lib/material-text'
import { isSubjectId, subjectCreatedPath } from '@/lib/subject-create'

/**
 * The label + href assembly for <StudentHome/>, shared by the real dashboard page
 * and by `/preview/student-home`.
 *
 * WHY THIS MODULE EXISTS. StudentHome is deliberately dumb — no i18n dict, no
 * Supabase — because local dev writes to the PRODUCTION database and a component
 * that fetches its own data cannot be looked at safely. That contract means both
 * callers must do the same label resolution, and the preview would silently drift
 * from the real screen the first time a key changed. Doing it once here means the
 * screen Abo Jad judges is the screen students get, with only the DATA differing.
 *
 * It takes a translation object and returns plain strings. It never touches the
 * database and never imports a Supabase client.
 */

// The `home` slice of the dictionary, structurally. Typed from the dictionary
// itself rather than restated, so a renamed key fails `tsc` here instead of
// rendering `undefined` on the page.
type HomeDict = {
  platformWeb: string
  welcomeLine: string
  streakLit: string
  streakUnlit: string
  welcome: string
  talkAgentTitle: string
  talkAgentDesc: string
  newSubject: string
  newKbDesc: string
  streakLabel: string
  streakUnit: PluralForms
  streakZoneHint: string
  recentActivity: string
  noActivity: string
  conversation: string
  showLess: string
  viewAll: string
  unknownKb: string
  planTitle: string
  planFree: string
  planPro: string
  questionsLeft: string
  uploadsLeft: string
  ofWord: string
  subjectsUsed: string
  allSubjects: string
  materialsWord: string
  noSubjects: string
  noSubjectsDesc: string
  startTitle: string
  step1Title: string
  step1Desc: string
  step2Title: string
  step2Desc: string
  step3Title: string
  step3Desc: string
  whatTitle: string
  whatLine1: string
  whatLine2: string
  whatLine3: string
  upgradeCta: string
}

export interface HomeLabelsInput {
  home: HomeDict
  subjectsNavLabel: string
  isPro: boolean
  /** Already resolved through `pluralize` by the caller, or '' beside the ghost. */
  streakUnit: string
  /** The Continue card's three sentences (#85, `dashboard.continueCard`). */
  cont: { title: string; body: string; cta: string }
  /** The Settings tab's label, the name of the greeting's menu button (design "C"). */
  settingsLabel?: string
}

export function buildHomeLabels({ home, subjectsNavLabel, isPro, streakUnit, cont, settingsLabel }: HomeLabelsInput) {
  const activity: RecentActivityLabels = {
    platformWeb: home.platformWeb,
    noActivity: home.noActivity,
    conversation: home.conversation,
    showLess: home.showLess,
    viewAll: home.viewAll,
    unknownKb: home.unknownKb,
  }

  return {
    continueTitle: cont.title,
    continueBody: cont.body,
    continueCta: cont.cta,
    welcome: home.welcome,
    welcomeLine: home.welcomeLine,
    streakLit: home.streakLit,
    streakUnlit: home.streakUnlit,
    askTitle: home.talkAgentTitle,
    askDesc: home.talkAgentDesc,
    newSubject: home.newSubject,
    newSubjectDesc: home.newKbDesc,
    subjects: subjectsNavLabel,
    settings: settingsLabel,
    streakLabel: home.streakLabel,
    streakUnit,
    streakZoneHint: home.streakZoneHint,
    recentActivity: home.recentActivity,
    planTitle: home.planTitle,
    planName: isPro ? home.planPro : home.planFree,
    ofWord: home.ofWord,
    subjectsUsed: home.subjectsUsed,
    allSubjects: home.allSubjects,
    materialsWord: home.materialsWord,
    noSubjects: home.noSubjects,
    noSubjectsDesc: home.noSubjectsDesc,
    startTitle: home.startTitle,
    whatTitle: home.whatTitle,
    whatLines: [home.whatLine1, home.whatLine2, home.whatLine3],
    upgradeCta: home.upgradeCta,
    activity,
  }
}

/**
 * The student's initial on the home's avatar button (design "C"): the first
 * character of the email, upper-cased, '?' when there is none. The SAME rule
 * as the Account card in SettingsPanel.tsx, so the two screens show one letter.
 */
export function accountInitial(email: string | null | undefined): string {
  return ((email ?? '').trim()[0] ?? '?').toUpperCase()
}

/** The three in-app destinations, the same in both shells. */
export function appHrefs(locale: Locale) {
  return {
    askHref: `/${locale}/dashboard/agent`,
    newSubjectHref: `/${locale}/dashboard/knowledge/new`,
    subjectsHref: `/${locale}/dashboard/knowledge`,
    // Design "C": the greeting's menu button.
    settingsHref: `/${locale}/dashboard/settings`,
  }
}

export function buildHrefs(locale: Locale, platform: Platform) {
  return {
    ...appHrefs(locale),
    // Null inside the app: no purchase link there (Apple 3.1.1(a)); the page
    // reads the platform from the request (`currentPlatform()`).
    upgradeHref: purchaseLinksAllowed(platform) ? `/${locale}/pricing` : null,
  }
}

/**
 * The three-step path. `done` is derived from real counts, so the path empties
 * itself as the student works and disappears entirely once all three are true —
 * a working account does not carry onboarding forever.
 */
export function buildOnboarding(
  home: HomeDict,
  locale: Locale,
  counts: { subjects: number; materials: number; conversations: number; newestSubjectId?: string | null },
): OnboardingStep[] {
  const h = appHrefs(locale)
  // Activation fix 1: with a subject and no file yet, "Upload your materials"
  // opens the newest subject, where the upload tile is, not the list. The id
  // comes from the rows the home already loads (newest first); anything that
  // is not a subject id keeps the list link.
  const uploadHref =
    counts.subjects > 0 && counts.materials === 0 && isSubjectId(counts.newestSubjectId)
      ? subjectCreatedPath(locale, counts.newestSubjectId)
      : h.subjectsHref
  return [
    { key: 'subject', title: home.step1Title, desc: home.step1Desc, done: counts.subjects > 0, href: h.newSubjectHref },
    { key: 'upload', title: home.step2Title, desc: home.step2Desc, done: counts.materials > 0, href: uploadHref },
    { key: 'ask', title: home.step3Title, desc: home.step3Desc, done: counts.conversations > 0, href: h.askHref },
  ]
}

/**
 * The daily quotas, as REMAINING rather than used.
 *
 * `usage_counters.day` defaults to `current_date`, which is SERVER UTC. Naming a
 * day ("3 of 10 used today") is therefore false for this entire audience — a
 * student at 00:30 in Morocco is on the previous UTC day — and this project has
 * already paid for that exact bug once in the try-again-tomorrow copy. Remaining
 * counts carry no day word at all, so the copy cannot lie even though the counter
 * underneath it still buckets in UTC. Fixing the BUCKET is register #80's job.
 */
export function buildQuotas(
  home: HomeDict,
  used: { query: number; upload: number },
  caps: { query: number; upload: number },
): QuotaMeter[] {
  const clamp = (n: number) => (n < 0 ? 0 : n)
  return [
    { key: 'questions', label: home.questionsLeft, remaining: clamp(caps.query - used.query), total: caps.query },
    { key: 'uploads', label: home.uploadsLeft, remaining: clamp(caps.upload - used.upload), total: caps.upload },
  ]
}

export type { OnboardingStep, QuotaMeter, SubjectProgress, ActivityItem }

/**
 * THE HOME'S FILE COUNT AND SUBJECT PROGRESS (register #129 (a) and (b)), from
 * the same document rows, for the real page and the preview alike.
 *
 * `answerable` is the "files" stat ("ملفات جاهزة للأسئلة" / "Materials
 * processed"): files Ask can answer from (`isAnswerable`, built on #128's
 * `hasNoText`), so failed, processing and no-text files are not counted.
 *
 * Each subject's `materials` is its progress base (`progressBase`): failed and
 * no-text files are left out, processing ones stay in. 0 means there is
 * nothing to measure, and the home shows a dash for it.
 */
export function buildHomeProgress(
  rows: DocumentRow[],
  subjects: { id: string; name: string; icon?: string | null }[],
): { answerable: number; subjects: SubjectProgress[] } {
  const stats = subjectStats(rows, [], [])
  return {
    answerable: rows.filter(isAnswerable).length,
    subjects: subjects.map((s) => {
      const st = stats.get(s.id)
      return { id: s.id, name: s.name, icon: s.icon ?? null, materials: st ? progressBase(st) : 0, summarised: st?.summarised ?? 0 }
    }),
  }
}

/** The "Today's review" card (G3 PR 2): what StudentHome draws, already resolved. */
export interface MistakesCard {
  /** How many mistakes are due today; always >= 1 (otherwise there is no card). */
  count: number
  title: string
  description: string
  /** The counted noun for `count`, chosen by pluralize (all six Arabic forms). */
  unit: string
  href: string
}

/**
 * The card, or null. Null for a null count (no zone yet, a failed read) and
 * for 0: the home is then exactly the home it was before G3. Shared by the
 * real home and the preview, so the preview cannot drift from the screen.
 */
export function buildMistakesCard(
  dict: { title: string; description: string; unit: PluralForms },
  locale: Locale,
  due: number | null
): MistakesCard | null {
  if (due === null || !Number.isInteger(due) || due < 1) return null
  return {
    count: due,
    title: dict.title,
    description: dict.description,
    unit: pluralize(locale, due, dict.unit),
    href: `/${locale}/dashboard/mistakes`,
  }
}
