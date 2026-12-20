import { after, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { readIapEvent } from '@/lib/iap/events';
import { recordIapEvent } from '@/lib/iap/events-server';

/**
 * POST /api/iap/event (commercial gap, step 2). Body:
 * `{ "event": "<name>", "source": "<screen>", "detail": "<short text>" | null }`.
 *
 * One step of a signed-in student on the paywall, kept as one row of
 * public.iap_events (src/lib/iap/events.ts says what a row may hold).
 *
 *   - The account is the session's (`getUser()`), never a field of the body.
 *   - The event must be one of the list; the place falls back to `direct`;
 *     the detail is cleaned again here (no email, no token, no identifier,
 *     120 characters), whatever the client sent.
 *   - The answer is 204 with no body, sent BEFORE the row is written
 *     (`after`). The client does not wait for it and does not read it, so a
 *     slow or failed write, or a missing table, changes nothing on screen.
 *   - Grants nothing and reads nothing back: a forged call adds at most a row
 *     about the caller's own account, about 200 a day (src/lib/iap/events-server.ts).
 */
export const runtime = 'nodejs';

const MAX_BODY_BYTES = 2 * 1024;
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
  const input = readIapEvent(body);
  if (!input) return empty(400);

  const userId = user.id;
  after(() => recordIapEvent(userId, input));
  return empty(204);
}
