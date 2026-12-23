/**
 * THE APP STORE LINK OF THE META CAMPAIGN (`/app`, 2026-12-14).
 *
 * One literal, never built from parts: App Store Connect counts an install
 * for the campaign only when `pt` (the provider) and `ct` (the campaign)
 * arrive exactly as its campaign link generator wrote them, and the ad's
 * destination page is reviewed against this address. `scripts/app-page/check.mjs`
 * holds the served `href` to these bytes; a new campaign is a new constant
 * and a new page, not an edit of this one while an ad still points here.
 */
export const APP_STORE_CAMPAIGN_URL =
  'https://apps.apple.com/app/apple-store/id6820418649?pt=129370782&ct=meta-reel7-ksa&mt=8';

/**
 * THE SAME LINK FOR THE HOME PAGE (`/ar`, `/en`; landing PR 1, 2026-12-23): its
 * own campaign, `web-landing`, so App Store Connect counts the home page's
 * installs apart from the ad's. One literal, held byte for byte by
 * scripts/verify-landing.mjs and by design-c check 55.
 */
export const APP_STORE_LANDING_URL =
  'https://apps.apple.com/app/apple-store/id6820418649?pt=129370782&ct=web-landing&mt=8';
