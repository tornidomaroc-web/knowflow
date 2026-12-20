'use client';

import { createContext, useContext, type ReactNode } from 'react';

/**
 * PREVIEW ONLY. `/[locale]/preview/new-subject?state=limit` starts the
 * new-subject form on the subject-limit refusal, so it can be looked at
 * without a session (commercial gap, step 2: what Pro holds is drawn under
 * it in the app). The preview wraps the page in this provider with the limit
 * to show; the real route never does, so the form reads `undefined` and is
 * the form it was. Nothing is sent either way. A context, not a prop: a
 * page's default export takes `params` and `searchParams` only.
 */
const NewSubjectPreviewLimit = createContext<number | undefined>(undefined);

export function NewSubjectPreviewLimitProvider({ limit, children }: { limit?: number; children: ReactNode }) {
  return <NewSubjectPreviewLimit.Provider value={limit}>{children}</NewSubjectPreviewLimit.Provider>;
}

export function useNewSubjectPreviewLimit(): number | undefined {
  return useContext(NewSubjectPreviewLimit);
}
