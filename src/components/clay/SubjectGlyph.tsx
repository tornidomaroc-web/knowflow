/**
 * SUBJECT SETTINGS (big item 6, PR 2): what a subject's tile draws, in one
 * place, for every screen that draws one (the home, the subjects list, the
 * subject header and its settings sheet, the Ask header).
 *
 * NULL IS TODAY'S PICTURE, EXACTLY. `<SubjectGlyph icon={null} index={i} />`
 * renders `<ClayBook index={i} />` with the same props and nothing added, and
 * `subjectTint(null, i)` is `(i % 3) + 1`, the tile each screen picked by list
 * position before this change; scripts/verify-subject-settings-ui.mjs holds
 * both byte-equal, and design-c check 22 holds the pictures. A value the key
 * list does not know is null too (subjectIconKey).
 *
 * A CHOSEN ICON keeps its FIXED tint (SUBJECT_ICON_TINT) wherever it sits, so
 * its colour no longer moves when a newer subject is added. Only a chosen
 * glyph carries `data-kf-subject-glyph` (the render checks find it by it).
 */
import type { SVGProps } from 'react';
import { ClayBook } from './ClayIcons';
import { SUBJECT_ICON_GLYPHS } from './SubjectIcons';
import { SUBJECT_ICON_TINT, subjectIconKey, type SubjectTint } from '@/lib/subject-icons';

/** The `kf-tint-N` of a subject's tile: the chosen icon's own, else the list position's. */
export function subjectTint(icon: unknown, index: number): SubjectTint {
  const key = subjectIconKey(icon);
  return key ? SUBJECT_ICON_TINT[key] : (((index % 3) + 1) as SubjectTint);
}

export function SubjectGlyph({ icon, index = 0, ...p }: SVGProps<SVGSVGElement> & { icon: unknown; index?: number }) {
  const key = subjectIconKey(icon);
  if (!key) return <ClayBook index={index} {...p} />;
  const Glyph = SUBJECT_ICON_GLYPHS[key];
  return <Glyph data-kf-subject-glyph={key} {...p} />;
}
