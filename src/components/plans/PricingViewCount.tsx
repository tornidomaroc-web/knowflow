'use client';

import { useEffect } from 'react';
import { reportPricingView } from '@/lib/funnel-report';

/**
 * Counts one view of /pricing, once the page is in front of someone: a tab
 * opened in the background waits until it is looked at. Draws nothing, reads
 * nothing about the reader and stores nothing in the browser.
 */
export function PricingViewCount() {
  useEffect(() => {
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', look);
      reportPricingView();
    };
    document.addEventListener('visibilitychange', look);
    look();
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  return null;
}
