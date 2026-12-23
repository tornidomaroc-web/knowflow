/**
 * WHICH DOOR A VISITOR SEES FIRST (landing PR 1, 2026-12-23).
 *
 * The page is one static HTML for everybody, so the server cannot know the
 * phone. This script stands at the top of the landing and, before its first
 * paint, writes `data-kf-device` on <html>; landing2.css picks the door.
 *
 *   iphone    Apple's badge first, the browser as the quiet second way
 *   android   the browser alone (there is no Android app yet)
 *   other     the browser first, "On iPhone?" as the second way
 *   no value  (no script, a crawler): both doors, side by side
 *
 * An iPad says "Macintosh" and is `other`: the app is built for iPhone only.
 * React never renders the attribute, so React never resets it (the data-theme
 * rule, src/lib/theme.ts). A script inside a page does not run when the page
 * is reached by a client navigation; <DeviceMark> writes the same value then.
 */
export type LandingDevice = 'iphone' | 'android' | 'other';

export const DEVICE_ATTRIBUTE = 'data-kf-device';

export function landingDevice(userAgent: string): LandingDevice {
  if (/iPhone|iPod/.test(userAgent)) return 'iphone';
  return /Android/i.test(userAgent) ? 'android' : 'other';
}

/** landingDevice(), as the inline script; verify-landing.mjs runs both on the same user agents. */
export const DEVICE_BOOT_SCRIPT = `(function(){try{var u=navigator.userAgent||'';document.documentElement.setAttribute('${DEVICE_ATTRIBUTE}',/iPhone|iPod/.test(u)?'iphone':/Android/i.test(u)?'android':'other')}catch(e){}})()`;
