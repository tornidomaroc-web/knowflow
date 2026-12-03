/**
 * SUBJECT SETTINGS (big item 6, PR 2): the one write of a subject's name and
 * icon, and the rule it checks first.
 *
 * The write is the student's own browser client: an UPDATE of `name` and
 * `icon` only (PR 1 left `authenticated` with UPDATE on exactly those two
 * columns), under the existing owner policy, so another student's subject
 * matches no row. No route, no service role. The database still holds the
 * last word: `knowledge_bases_icon_check` (the eleven keys or null) and
 * `knowledge_bases_name_length` (1..60, not blank). This helper refuses the
 * same values first, so a refusal never costs a round trip and the sheet can
 * say which field is wrong.
 *
 * - The name is trimmed (JS `trim`, which removes every space Postgres
 *   `btrim` does and more), then 1..SUBJECT_NAME_MAX characters counted as
 *   Postgres counts them: code points, not UTF-16 units.
 * - The icon is null (the book) or one of SUBJECT_ICON_KEYS; anything else
 *   is refused, never mapped to null, so a forged value is not written as
 *   "the book".
 * - Success needs the row back: an UPDATE that matched nothing (a subject
 *   deleted meanwhile, or not the student's) is a failure, not a silent no-op.
 *
 * Pure TypeScript apart from the client's type; the sheet and
 * scripts/verify-subject-settings-ui.mjs import it.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUBJECT_NAME_MAX, isSubjectIconKey, type SubjectIconKey } from './subject-icons';

export type SubjectSettingsInput = { name: unknown; icon: unknown };
export type SubjectSettingsValue = { name: string; icon: SubjectIconKey | null };
export type SubjectSettingsRefusal = 'nameEmpty' | 'nameLong' | 'icon';

/** The name as it is stored: trimmed. Exported for the creation form. */
export function trimSubjectName(name: string): string {
  return name.trim();
}

/** Characters as Postgres `char_length` counts them (code points). */
export function nameLength(name: string): number {
  return Array.from(name).length;
}

export function validateSubjectSettings(
  input: SubjectSettingsInput,
): { ok: true; value: SubjectSettingsValue } | { ok: false; reason: SubjectSettingsRefusal } {
  const icon = input.icon === null ? null : isSubjectIconKey(input.icon) ? input.icon : undefined;
  if (icon === undefined) return { ok: false, reason: 'icon' };
  if (typeof input.name !== 'string') return { ok: false, reason: 'nameEmpty' };
  const name = trimSubjectName(input.name);
  if (name.length === 0) return { ok: false, reason: 'nameEmpty' };
  if (nameLength(name) > SUBJECT_NAME_MAX) return { ok: false, reason: 'nameLong' };
  return { ok: true, value: { name, icon } };
}

export type SaveSubjectSettingsResult =
  | { ok: true; row: { id: string; name: string; icon: SubjectIconKey | null } }
  | { ok: false; reason: SubjectSettingsRefusal | 'failed' };

/**
 * Validate, then write `{ name, icon }` to the student's own subject. Every
 * database or network failure is `failed`; the caller keeps what was typed.
 */
export async function saveSubjectSettings(
  // The client is any Supabase client; the call below is the whole surface.
  client: SupabaseClient<any, any, any>,
  subjectId: string,
  input: SubjectSettingsInput,
): Promise<SaveSubjectSettingsResult> {
  const checked = validateSubjectSettings(input);
  if ('reason' in checked) return { ok: false, reason: checked.reason };
  try {
    const { data, error } = await client
      .from('knowledge_bases')
      .update({ name: checked.value.name, icon: checked.value.icon })
      .eq('id', subjectId)
      .select('id, name, icon')
      .single();
    if (error || !data) return { ok: false, reason: 'failed' };
    const row = data as { id: string; name: string; icon: unknown };
    return { ok: true, row: { id: row.id, name: row.name, icon: isSubjectIconKey(row.icon) ? row.icon : null } };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
