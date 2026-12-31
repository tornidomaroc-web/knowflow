import { after, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { funnelPlatform, readOfferPlace } from '@/lib/funnel';
import { recordOfferSeen } from '@/lib/funnel-server';

/**
 * POST /api/offer-seen. Body: `{ "place": "<one of OFFER_PLACES>" }`.
 *
 * A Pro offer was on this student's screen: one row per account, place and day
 * (src/lib/funnel.ts). The account is the session's and the platform is the
 * request's, never a field of the body. The answer is 204, sent before the row
 * is written; the client reads neither. Reads nothing back and grants nothing:
 * a forged call can add only the ten rows of the caller's own day.
 */
export const runtime = 'nodejs';

const MAX_BODY_BYTES = 256;
const empty = (status: number) => new NextResponse(null, { status, headers: { 'Cache-Control': 'no-store' } });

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
  const place = readOfferPlace(body);
  if (!place) return empty(400);

  const platform = funnelPlatform((name) => request.headers.get(name));
  after(() => recordOfferSeen(user.id, place, platform));
  return empty(204);
}
