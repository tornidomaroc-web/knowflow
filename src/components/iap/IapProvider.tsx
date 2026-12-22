'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { storeBridge } from '@/lib/iap/bridge';
import { postVerify, syncPending, type NativeCall } from '@/lib/iap/flow';
import { useRedraw } from '@/lib/use-redraw';

/**
 * IN-APP PRO'S CONTEXT (iOS 1.1, item 4d). Mounted by the dashboard layout
 * ONLY when `iapAllowed(shell)` (src/lib/platform.ts): shell 2 on, never the
 * web or build 8, so those two render exactly the tree they rendered before.
 *
 * `offer`: the account is not Pro, so an entry point may show. `userId`
 * becomes the purchase's appAccountToken.
 *
 * Inside, every purchase control ALSO needs the native plugin
 * (`useStore()`), read after mount: the server cannot know whether this web
 * view has it (the Android shell sends `KnowFlowApp/2` and has none), so
 * every purchase control but one appears once the plugin answers. The one is
 * the home's Pro row (HomeProOffer, D3 item 1): it is in the server markup
 * and shown by CSS only under html[data-kf-store], which the head's boot
 * script sets before paint where the plugin answers (src/lib/iap/bridge.ts),
 * so it never moves the cards; elsewhere it is display:none, then removed.
 */
interface IapContextValue {
  userId: string;
  offer: boolean;
  locale: string;
  /** The refusal button's words (dashboard.iap.offerButton), so no refusal surface has to carry them. */
  offerLabel: string;
  /** Design previews only: render as if the plugin were present. */
  preview?: boolean;
}

interface IapContextShape extends IapContextValue {
  /** The server has just answered that this account is Pro (a purchase, a restore, the sync below). */
  onPro: () => void;
}

const IapContext = createContext<IapContextShape | null>(null);

/**
 * A STUDENT WHO HAS PAID NEVER SEES FREE. The plan the app shows is drawn by
 * the server in the dashboard's LAYOUT, which the router keeps from screen to
 * screen, so after a purchase it has to be asked for again. The paywall used
 * to ask, with a bare router.refresh(), and Next 15.5 throws that away in the
 * ordinary case: it marks a refresh still on its way `discarded` when the
 * student leaves, and "Home" is what a student taps next. The offer to buy Pro
 * then stayed on the home of a student who had bought it, until the app was
 * started again.
 *
 * So it is asked for HERE, where no screen change unmounts it, and asked again
 * on each screen the student opens until the layout the server drew says Pro
 * (`offer` false): one request per screen, never a loop. Until then no offer
 * is shown (`offer && !paid`). `paid` is only ever the server's own answer
 * (tier `pro`), it changes what is drawn and nothing that is allowed, and it
 * is forgotten once the layout agrees, so a later lapse shows as it should.
 */
export function IapProvider({ userId, offer, locale, offerLabel, preview, sync = true, children }: IapContextValue & {
  /** Design previews in live mode only (PreviewIap `live`): false skips the launch sync. */
  sync?: boolean;
  children: ReactNode;
}) {
  const [paid, setPaid] = useState(false);
  const onPro = useCallback(() => setPaid(true), []);
  const redraw = useRedraw();
  const pathname = usePathname();
  useEffect(() => {
    if (!paid) return;
    if (offer) redraw();
    else setPaid(false);
  }, [paid, offer, pathname, redraw]);
  const selling = offer && !paid;
  return (
    <IapContext.Provider value={{ userId, offer: selling, locale, offerLabel, preview, onPro }}>
      {!preview && sync && <IapSync onPro={onPro} offer={selling} />}
      {children}
    </IapContext.Provider>
  );
}

export function useIap(): IapContextShape | null {
  return useContext(IapContext);
}

/** The plugin's call, or null: always null on the server and before mount. */
export function useStore(): { call: NativeCall | null; ready: boolean } {
  const [state, setState] = useState<{ call: NativeCall | null; ready: boolean }>({ call: null, ready: false });
  useEffect(() => {
    setState({ call: storeBridge(), ready: true });
  }, []);
  return state;
}

/**
 * Transaction.updates and Transaction.unfinished, verified at launch: the
 * plugin's listener (started when the shell loads it) keeps what StoreKit
 * delivered; this asks for it once per dashboard load, verifies each with the
 * server and finishes it on 200 only (src/lib/iap/flow.ts). Renders nothing.
 *
 * And again whenever the app comes back to the front, for an account that is
 * not Pro: iOS keeps an app open for days, and a parent approves an Ask to Buy
 * while it is in the background. Asked only at launch, a student whose
 * purchase had been approved, or whose first verify had failed, stayed Free.
 */
function IapSync({ onPro, offer }: { onPro: () => void; offer: boolean }) {
  // Read when the app comes back, so that turning Pro does not start a sync of its own.
  const free = useRef(offer);
  free.current = offer;
  useEffect(() => {
    const call = storeBridge();
    if (!call) return;
    let busy = false;
    const sync = async () => {
      if (busy) return;
      busy = true;
      if (await syncPending({ call, verify: (jws) => postVerify(jws) })) onPro();
      busy = false;
    };
    sync();
    const front = () => {
      if (free.current && document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', front);
    return () => document.removeEventListener('visibilitychange', front);
  }, [onPro]);
  return null;
}
