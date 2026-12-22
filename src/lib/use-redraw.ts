'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

/** The first wake after the redraw was asked for; each later one waits twice as long, up to the last. */
const FIRST_WAKE_MS = 100;
const LAST_WAKE_MS = 2000;

/**
 * `router.refresh()` THAT ENDS ON THE SCREEN.
 *
 * On Next 15.5 a bare `router.refresh()` can be answered, in full, and never
 * drawn: the new screen sits in the router's state, React's transition lane
 * stays suspended on data that has already arrived, and nothing wakes it
 * (pendingLanes = suspendedLanes, pingedLanes = 0; vercel/next.js#98303 and
 * #98305, answered by the maintainers with "Next 16"). It is not about a fast
 * link: on this app's home Chromium lost it at 0, 40, 150 and 400 ms, and
 * WebKit when the answer came late or in pieces. A second refresh can be lost
 * the same way.
 *
 * What frees it is any ordinary state update under the same root: React then
 * clears the suspended mark and tries the parked lane again. So while the
 * redraw is pending this hook makes one, in the component that called it. It
 * asks the server for NOTHING more (one refresh, one request), shows nothing,
 * and stops when React says the redraw is on the screen (`pending` is false).
 * The wait doubles so that a slow answer, or a slow phone still drawing it, is
 * not interrupted over and over.
 *
 * The component must stay mounted until the redraw is drawn. Delete this file
 * and call `router.refresh()` once the app is on a Next without the fault.
 */
export function useRedraw(): () => void {
  const router = useRouter();
  const [pending, startRedraw] = useTransition();
  const [, wake] = useState(0);

  useEffect(() => {
    if (!pending) return;
    let wait = FIRST_WAKE_MS;
    let timer = setTimeout(function again() {
      wake((n) => n + 1);
      wait = Math.min(wait * 2, LAST_WAKE_MS);
      timer = setTimeout(again, wait);
    }, wait);
    return () => clearTimeout(timer);
  }, [pending]);

  return useCallback(() => startRedraw(() => router.refresh()), [router]);
}
