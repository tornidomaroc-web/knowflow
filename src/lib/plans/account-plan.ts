import type { Tier } from '@/types';
import { resumeTarget, type PaddleLine, type PaddleState } from '@/lib/subscription/state';

/**
 * WHAT THE ACCOUNT PAGE SAYS ABOUT THE PLAN, AND WHOSE DATE IT PRINTS. Pure.
 *
 * `expiresAt` of the entitlement is the LATEST end over every source, which is
 * right for "is this account Pro" and wrong for a sentence about one of them:
 * a student with Pro from both Paddle and the App Store was shown Apple's date
 * as the day Paddle renews. So a Paddle line gets Paddle's own end
 * (`EntitlementSources.paddleEndsAt`) or, once set to end, the day Paddle gave.
 *
 *   Paddle alone, every subscription known
 *     one renews            "Renews {that one's day}"; if exactly one other is
 *                           ending, the Paddle card says so (`oneEndsAt`)
 *     two renew             no date, and the line that one is enough
 *     all end               "Ends on {the LAST day}"; but if Paddle may still
 *                           charge one whose period is over, "You keep Pro
 *                           until {day}", and the cancel button stays for it
 *   Paddle alone, any one unknown
 *                           "You keep Pro until {day}": true whether it renews
 *                           or ends
 *   App Store alone         no date: we do not know whether auto-renew is on
 *   both                    no date in the plan card (Pro does not end with
 *                           either one alone); the line that one is enough only
 *                           when Paddle is KNOWN to renew, or it could lead the
 *                           student to drop the only one that does
 */
export interface AccountPlan {
  isPro: boolean;
  /** Pro that is Apple's alone: no Paddle card and no Paddle round trip. */
  appleOnly: boolean;
  /** Two live subscriptions, both of them known to go on. */
  twoSubscriptions: boolean;
  /** At most one of these three is set. */
  renewsAt: string | null;
  endsAt: string | null;
  /** Paddle could not say which of the two: the day Pro is paid to. */
  untilAt: string | null;
  /** The Paddle card's "You keep Pro until": Paddle's date, never Apple's. */
  paddleUntil: string | null;
  /** All of Paddle's part together; null when there is none. Only `ends` takes the cancel button away. */
  paddleState: PaddleState | null;
  /** Of exactly two subscriptions, the day the one that is ending ends. */
  oneEndsAt: string | null;
  /** The day it would renew if its cancellation were taken back; null when that may not be offered (resumeTarget). Only the web draws it. */
  resumeAt: string | null;
}

const last = (lines: PaddleLine[]): string | null =>
  lines.map((l) => l.paidUntil).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

export function accountPlan({ tier, sources, paddle, appleClear = false }: {
  tier: Tier;
  sources: { paddle: boolean; apple: boolean; paddleEndsAt: string | null };
  /** Each Paddle subscription (readPaddleLines); empty when they could not be read. */
  paddle: PaddleLine[];
  /** readEntitlementDetail's. Left out, it is not known, and no way back is offered. */
  appleClear?: boolean;
}): AccountPlan {
  const isPro = tier === 'pro';
  const appleOnly = isPro && sources.apple && !sources.paddle;
  const none: AccountPlan = { isPro, appleOnly, twoSubscriptions: false, renewsAt: null, endsAt: null, untilAt: null, paddleUntil: null, paddleState: null, oneEndsAt: null, resumeAt: null };
  if (!isPro || appleOnly) return none;

  const live = paddle.filter((l) => !l.lapsed);
  const renewing = live.filter((l) => l.state === 'renews');
  const ending = live.filter((l) => l.state === 'ends');
  const known: PaddleState = !live.length || renewing.length + ending.length < live.length ? 'unknown' : renewing.length ? 'renews' : 'ends';
  // Over, and Paddle may still charge it: it takes "ends" away, and with it the claim that nothing is left to cancel.
  const owed = paddle.filter((l) => l.lapsed && l.state !== 'ends');
  const paddleState: PaddleState = known !== 'ends' || !owed.length ? known : owed.some((l) => l.state === 'unknown') ? 'unknown' : 'renews';
  const back = resumeTarget(paddle, appleClear);
  const resumeAt = paddleState === 'ends' && 'renews' in back && !back.renews ? back.renewsAt ?? null : null;
  const base = { ...none, resumeAt, paddleState, paddleUntil: paddleState === 'ends' ? last(ending) : sources.paddleEndsAt };

  if (paddleState === 'renews' && renewing.length + (sources.apple ? 1 : 0) > 1) return { ...base, twoSubscriptions: true };
  if (sources.apple) return base;
  if (paddleState === 'unknown') return { ...base, untilAt: sources.paddleEndsAt };
  if (paddleState === 'ends') return { ...base, endsAt: last(ending) };
  const oneEndsAt = ending.length === 1 && renewing.length + owed.length === 1 ? last(ending) : null;
  return renewing.length ? { ...base, renewsAt: last(renewing), oneEndsAt } : { ...base, untilAt: last(ending), oneEndsAt };
}
