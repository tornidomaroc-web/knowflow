'use client';

import { useLayoutEffect } from 'react';
import { DEVICE_ATTRIBUTE, landingDevice } from './device';

/** The boot script's twin for a client navigation to the landing (device.ts). Draws nothing. */
export function DeviceMark() {
  useLayoutEffect(() => {
    document.documentElement.setAttribute(DEVICE_ATTRIBUTE, landingDevice(navigator.userAgent));
  }, []);
  return null;
}
