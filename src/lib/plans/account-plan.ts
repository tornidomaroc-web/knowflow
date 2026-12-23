import type { Tier } from '@/types';

/**
 * WHAT THE ACCOUNT PAGE SAYS ABOUT THE PLAN, AND WHOSE DATE IT PRINTS. Pure.
 *
 * `expiresAt` of the entitlement is the LATEST end over every source, which is
 * right for "is this account Pro" and wrong for a sentence about one of them:
 * a student with Pro from both Paddle and the App Store was shown Apple's date
 * as the day Paddle renews. So a Paddle line gets Paddle's own end
 * (`EntitlementSources.paddleEndsAt`) or, once set to end, the day Paddle gave.
 *
 *   Paddle alone            "Renews {Paddle's end}", or "Ends on {day}"
 *   App Store alone         no date: we do not know whether auto-renew is on
 *   both                    no date in the plan card (Pro does not end with
 *                           either one alone), and the line that one is enough,
 *                           until the Paddle one is set to end
 */
export interface AccountPlan {
  isPro: boolean;
  /** Pro that is Apple's alone: no Paddle card and no Paddle round trip. */
  appleOnly: boolean;
  /** Two live subscriptions, neither of them known to be ending. */
  twoSubscriptions: boolean;
  /** At most one of these two is set. */
  renewsAt: string | null;
  endsAt: string | null;
  /** The Paddle card's "You keep Pro until": Paddle's date, never Apple's. */
  paddleUntil: string | null;
}

export function accountPlan({ tier, sources, cancelsAt }: {
  tier: Tier;
  sources: { paddle: boolean; apple: boolean; paddleEndsAt: string | null };
  /** The day a scheduled Paddle cancellation takes effect, or null. */
  cancelsAt: string | null;
}): AccountPlan {
  const isPro = tier === 'pro';
  const appleOnly = isPro && sources.apple && !sources.paddle;
  if (!isPro || appleOnly) return { isPro, appleOnly, twoSubscriptions: false, renewsAt: null, endsAt: null, paddleUntil: null };
  const paddleUntil = cancelsAt ?? sources.paddleEndsAt;
  if (sources.apple) return { isPro, appleOnly, twoSubscriptions: !cancelsAt, renewsAt: null, endsAt: null, paddleUntil };
  return { isPro, appleOnly, twoSubscriptions: false, renewsAt: cancelsAt ? null : sources.paddleEndsAt, endsAt: cancelsAt, paddleUntil };
}
