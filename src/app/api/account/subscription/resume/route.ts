import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { paddleClient } from '@/lib/paddle';
import { readEntitlementDetail } from '@/lib/entitlement';
import { platformFromRequest, purchaseLinksAllowed } from '@/lib/platform';
import { resumeSubscription, type ResumeResult } from '@/lib/subscription/resume';

/**
 * POST /api/account/subscription/resume: take back a cancellation that has not
 * taken effect yet (src/lib/subscription/resume.ts). It starts charges again.
 *
 * NOTHING IS READ FROM THE BODY: the user comes from the session and the
 * subscription from the user's own rows, read with the user's own client. The
 * session cookie is SameSite=Lax, so another site's POST does not carry it.
 *
 * THE WEB ONLY (Apple 3.1.1). The page and the card already keep the button out
 * of the app; this is the third lock, for a request that came some other way.
 */

/**
 * One try per student in this long. BEST EFFORT: in this server's own memory,
 * like Ask's burst guard. A durable limit would need SQL and is not worth it: a
 * repeat finds nothing to take back and sends no change.
 */
const TRY_EVERY_MS = 10_000;
const lastTry = new Map<string, number>();

function tooSoon(userId: string, now: number): boolean {
  if (now - (lastTry.get(userId) ?? -Infinity) < TRY_EVERY_MS) return true;
  if (lastTry.size >= 1000) for (const [id, at] of lastTry) if (now - at >= TRY_EVERY_MS) lastTry.delete(id);
  lastTry.set(userId, now);
  return false;
}

/** The stable code for the browser. What each may claim is ResumeSubscription.tsx's. */
const ANSWERS = {
  refused: ['ResumeRefused', 409],
  ended: ['ResumeEnded', 409],
  unread: ['ResumeUnread', 503],
  unconfirmed: ['ResumeUnconfirmed', 500],
} as const;

const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request) {
  if (!purchaseLinksAllowed(platformFromRequest(request))) return answer({ error: 'ResumeNotHere' }, 403);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return answer({ error: 'Unauthorized' }, 401);

  // The try before this one may still be under way, so this does not say that nothing was changed.
  if (tooSoon(user.id, Date.now())) return answer({ error: 'ResumeTooSoon' }, 429);

  let result: ResumeResult;
  try {
    const { appleClear } = await readEntitlementDetail(supabase, user.id);
    result = await resumeSubscription(supabase, paddleClient, user.id, appleClear);
  } catch (e) {
    // Only the reads before Paddle can throw: resumeSubscription does not.
    result = { outcome: 'unread', reason: e instanceof Error ? e.message : String(e) };
  }

  if (result.outcome === 'resumed' || result.outcome === 'already-renewing') {
    console.log(`[subscription-resume-${result.outcome}] user=${user.id} subscription=${result.reason}`);
    return answer({ resumed: true });
  }

  // The reason, which may carry Paddle's ids, stays in the log.
  const [error, status] = ANSWERS[result.outcome];
  const reference = 'KF-' + Math.random().toString(16).slice(2, 10);
  console.error(`[subscription-resume-${result.outcome}] ref=${reference} user=${user.id} reason=${result.reason}`);
  return answer({ error, reference }, status);
}
