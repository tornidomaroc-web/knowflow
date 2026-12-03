/**
 * SUBJECT SETTINGS (big item 6): the one list of subject icon keys, shared by
 * everything that names one.
 *
 * - The database: `knowledge_bases.icon` carries a CHECK on exactly these keys,
 *   in this order (supabase/migrations/20261203_subject_settings.sql);
 *   scripts/verify-subject-icons.mjs holds the two lists equal.
 * - The drawings: SUBJECT_ICON_GLYPHS in src/components/clay/SubjectIcons.tsx,
 *   a Record over these keys, so a key with no drawing is a compile error.
 * - The tile: SUBJECT_ICON_TINT, the FIXED tint of a chosen icon (the owner's
 *   decision, 2026-12-02): a chosen icon keeps its colour wherever it sits.
 *   The numbers are the existing `kf-tint-1|2|3` tiles (peach, green, blue in
 *   light; their dark twins in dark), picked so the glyph's main fill never
 *   shares its tile's hue family.
 *
 * NULL IS THE BOOK. A subject with no icon (every subject today) draws the
 * existing ClayBook on the tint of its list position, exactly as now. A value
 * this list does not know (a key removed later, anything a client forged past
 * the CHECK's history) reads as null, so it draws the book too.
 *
 * Pure TypeScript, no React: the server, the helpers and the proofs import it.
 */

export const SUBJECT_ICON_KEYS = [
  'science',
  'maths',
  'physics',
  'chemistry',
  'languages',
  'literature',
  'social',
  'islamic',
  'philosophy',
  'economics',
  'computing',
] as const;

export type SubjectIconKey = (typeof SUBJECT_ICON_KEYS)[number];

/** The tint of a chosen icon's tile: 1 peach, 2 green, 3 blue (`kf-tint-N`). */
export type SubjectTint = 1 | 2 | 3;

export const SUBJECT_ICON_TINT: Readonly<Record<SubjectIconKey, SubjectTint>> = {
  science: 1, // green leaf, blue cell: on peach
  maths: 1, // blue tile: on peach
  physics: 1, // gold nucleus, blue orbits: on peach
  chemistry: 3, // cream flask, green liquid: on blue
  languages: 2, // blue and peach bubbles: on green
  literature: 2, // cream page, gold quill: on green
  social: 2, // blue globe, gold flag: on green
  islamic: 3, // green closed book on a gold stand: on blue
  philosophy: 3, // cream bulb, gold glow: on blue
  economics: 1, // green and blue bars, gold coin: on peach
  computing: 2, // cream laptop, ink screen, gold chevrons: on green
};

/**
 * The longest subject name, in characters. The creation form's `maxLength`
 * and the database CHECK `knowledge_bases_name_length` say the same number;
 * scripts/verify-subject-icons.mjs holds them equal. (The input counts UTF-16
 * units and Postgres counts code points, so the form is never looser than the
 * database: an emoji is 2 to the form and 1 to Postgres.)
 */
export const SUBJECT_NAME_MAX = 60;

export function isSubjectIconKey(v: unknown): v is SubjectIconKey {
  return typeof v === 'string' && (SUBJECT_ICON_KEYS as readonly string[]).includes(v);
}

/** A stored value as a key, or null (the book) for null and anything unknown. */
export function subjectIconKey(v: unknown): SubjectIconKey | null {
  return isSubjectIconKey(v) ? v : null;
}
