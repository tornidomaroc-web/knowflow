import { after, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { readConsentEvent } from '@/lib/consent-events';
import { recordConsentEvent } from '@/lib/consent-events-server';

/**
 * POST /api/consent/event (commercial gap, step 3). Body:
 * `{ "event": "<name>", "trigger": "<what opened the sheet>", "detail": "<code>" | null }`.
 *
 * One step of a signed-in student at the AI permission sheet, kept as one row
 * of public.ai_consent_events (src/lib/consent-events.ts says what a row may
 * hold). The twin of POST /api/iap/event.
 *
 *   - The account is the session's (`getUser()`), never a field of the body.
 *     No session, no row: a "save failed, signed out" event waits in the tab
 *     until the student is signed in again (src/lib/consent-events-report.ts).
 *   - The event, the trigger and the detail must each be one of their lists;
 *     anything else is refused with 400 and nothing is written.
 *   - The answer is 204 with no body, sent BEFORE the row is written
 *     (`after`). The client does not wait for it and does not read it, so a
 *     slow or failed write, or a missing table, changes nothing on screen.
 *   - Grants nothing and reads nothing back: a forged call adds at most a row
 *     about the caller's own account, about 100 a day.
 */
export const runtime = 'nodejs';

const MAX_BODY_BYTES = 1024;
const NO_STORE = { 'Cache-Control': 'no-store' };
const empty = (status: number) => new NextResponse(null, { status, headers: NO_STORE });

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return empty(401);

  let body: unknown;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) return empty(413);
    body = JSON.parse(raw);
  } catch {
    return empty(400);
  }
  const input = readConsentEvent(body);
  if (!input) return empty(400);

  const userId = user.id;
  after(() => recordConsentEvent(userId, input));
  return empty(204);
}
