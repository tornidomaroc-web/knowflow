import type { NativeCall } from './flow';

/**
 * THE KnowFlowStore PLUGIN, REACHED THE WAY THE REMINDER REACHES ITS PLUGIN
 * (src/components/reminder/StudyReminderCard.tsx): through the bridge the iOS
 * shell injects into every page, `window.Capacitor.nativePromise`. No
 * `@capacitor/core` import: inside the app that path is the one ios-smoke
 * proves, and on the web there is simply no bridge.
 *
 * The plugin is registered only by the iOS shell (MainViewController,
 * `registerPluginInstance`), so `isPluginAvailable('KnowFlowStore')` is false
 * on the web, in build 8 and in the Android shell (which also sends
 * `KnowFlowApp/2`): every purchase control asks this before it shows.
 */
export const IAP_PLUGIN = 'KnowFlowStore';

type NativeBridge = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  isPluginAvailable?: (name: string) => boolean;
  nativePromise?: (plugin: string, method: string, options: object) => Promise<unknown>;
};

export function storeBridge(): NativeCall | null {
  const C = (globalThis as { Capacitor?: NativeBridge }).Capacitor;
  if (!C?.isNativePlatform?.()) return null;
  if (C.getPlatform && C.getPlatform() !== 'ios') return null;
  if (!C.isPluginAvailable?.(IAP_PLUGIN) || !C.nativePromise) return null;
  const native = C.nativePromise;
  return (method, options) => native(IAP_PLUGIN, method, options ?? {});
}

/**
 * THE HOME'S PRO ROW, DECIDED BEFORE FIRST PAINT (D3 item 1).
 *
 * The iOS shell injects the Capacitor bridge and every registered plugin's
 * header at document start (WKUserScript `.atDocumentStart`; KnowFlowStore is
 * registered in MainViewController's capacitorDidLoad, before the first
 * load), so an inline script in <head> sees the same answer `storeBridge()`
 * gives after mount. This one sets `data-kf-store` on <html> when that answer
 * is yes; globals.css shows `[data-kf-home-pro]` only under it, so the row is
 * in the server markup and visible from the first frame on the iOS app, and
 * display:none from the first frame everywhere else: the cards below it never
 * move. React never renders the attribute, so it never resets it (the
 * data-theme rule, src/lib/theme.ts), and it survives in-app navigation.
 *
 * The predicate is `storeBridge`'s, test for test (scripts/verify-pro-entry.mjs
 * runs both over the same stubs and requires the same answer).
 */
export const STORE_ATTRIBUTE = 'data-kf-store';

export const STORE_BOOT_SCRIPT = `(function(){try{var C=window.Capacitor;if(C&&C.isNativePlatform&&C.isNativePlatform()&&(!C.getPlatform||C.getPlatform()==='ios')&&C.isPluginAvailable&&C.isPluginAvailable('${IAP_PLUGIN}')&&C.nativePromise){document.documentElement.setAttribute('${STORE_ATTRIBUTE}','')}}catch(e){}})()`;
