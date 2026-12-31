/**
 * IN-APP PRO, THE APP HALF: WHAT A PURCHASE OR A RESTORE BECOMES ON SCREEN
 * (iOS 1.1, item 4d; the server half is #337, `/api/apple/iap/verify`).
 *
 * Pure of React and of the network: the native plugin and `fetch` are handed
 * in (`IapDeps`), so scripts/verify-iap-app.mjs drives every path with fakes.
 *
 * THE ONE RULE THIS FILE EXISTS TO HOLD: `finish()` is called on a transaction
 * ONLY after the server answered 200 for it. Until then StoreKit keeps it
 * unfinished and hands it back (`Transaction.unfinished` and
 * `Transaction.updates`, read by the plugin's `pending`), so a purchase whose
 * verify failed, or whose app was killed between paying and verifying, is
 * verified again at the next launch (`syncPending`) instead of being lost.
 *
 * A permanent refusal (409 other-account, 403 not-this-account) also leaves the
 * transaction unfinished, as the owner's rule says. The cost, stated: such a
 * transaction is sent again at every launch, and each time a free account's app
 * comes back to the front (IapSync), and refused again (one POST each time,
 * nothing granted, no message shown by the background sync). The same holds for
 * 409 already-pro (a purchase that names no account, sent by an account that is
 * Pro already): kept waiting, it turns Pro on by itself once that Pro has ended.
 * The alternative, finishing it, would make StoreKit stop reporting a purchase
 * the student did pay for.
 */

import { failureMessage, type IapClientEvent } from './events';

/** The one product (src/lib/apple-iap/rules.ts, APPLE_PRO_PRODUCT_ID; same bytes). */
export const IAP_PRODUCT_ID = 'com.knowflow.app.pro.monthly';

/** The server route of #337. */
export const IAP_VERIFY_PATH = '/api/apple/iap/verify';

export type PaywallState =
  | 'loading'
  | 'unavailable'
  | 'ready'
  | 'purchasing'
  | 'pending'
  | 'success'
  | 'failed'
  | 'purchase-unknown'
  | 'verify-failed'
  | 'restoring'
  | 'restore-none'
  | 'restore-failed'
  | 'other-account'
  | 'not-this-account'
  | 'pro-apple'
  | 'pro-web';

export const PAYWALL_STATES: readonly PaywallState[] = [
  'loading', 'unavailable', 'ready', 'purchasing', 'pending', 'success', 'failed', 'purchase-unknown', 'verify-failed',
  'restoring', 'restore-none', 'restore-failed', 'other-account', 'not-this-account', 'pro-apple', 'pro-web',
];

/** One transaction as the plugin reports it: its JWS and its id. */
export interface NativeTransaction {
  jws: string;
  transactionId: string;
}

export type PurchaseOutcome =
  | ({ outcome: 'purchased' } & NativeTransaction)
  | { outcome: 'pending' }
  | { outcome: 'cancelled' }
  | { outcome: 'failed'; message?: string };

export interface StoreProduct {
  id: string;
  /** StoreKit's own localized price ("$9.99", "9,99 €", "٣٫٦٧ ر.س."). Never computed here. */
  displayPrice: string;
}

/** The calls the plugin answers (ios/App/App/KnowFlowStore.swift). */
export type NativeCall = (method: string, options?: Record<string, unknown>) => Promise<unknown>;

/** What a POST to the verify route answered. */
export interface VerifyReply {
  status: number;
  body: { error?: string; tier?: string; applied?: boolean } | null;
}

export interface IapDeps {
  call: NativeCall;
  /** `pressed`: this transaction is the answer to a press on Subscribe, not a waiting or restored one. */
  verify: (jws: string, pressed?: boolean) => Promise<VerifyReply>;
  /**
   * Commercial gap, step 2: tells the server what happened (src/lib/iap/events.ts).
   * Optional, never awaited and never allowed to throw into a flow: a purchase
   * runs exactly as it did whether or not a report is sent or kept.
   */
  report?: IapReport;
}

/** One paywall event and its short detail (a code, or StoreKit's failure message). */
export type IapReport = (event: IapClientEvent, detail?: string | null) => void;

/** `report`, swallowing anything it throws: an event is never a reason for a flow to fail. */
function say(report: IapReport | undefined, event: IapClientEvent, detail?: string | null): void {
  if (!report) return;
  try {
    report(event, detail ?? null);
  } catch {
    // Nothing: the flow goes on.
  }
}

/**
 * The verify route, through the page's own session cookie (same origin).
 * `pressed` tells the server that this transaction answers a press on
 * Subscribe, for its count of purchases alone (src/lib/apple-iap/handlers.ts,
 * isPurchase); it grants nothing and changes no answer.
 */
export async function postVerify(jws: string, pressed = false, fetcher: typeof fetch = fetch): Promise<VerifyReply> {
  try {
    const res = await fetcher(IAP_VERIFY_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pressed ? { signedTransaction: jws, pressed: true } : { signedTransaction: jws }),
      credentials: 'same-origin',
    });
    let body: VerifyReply['body'] = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    return { status: res.status, body };
  } catch {
    return { status: 0, body: null };
  }
}

/** The price, or null when the product cannot be offered (no agreement yet, no network, not this store). */
export async function loadProduct(call: NativeCall, report?: IapReport): Promise<StoreProduct | null> {
  try {
    const reply = (await call('products', { ids: [IAP_PRODUCT_ID] })) as { products?: StoreProduct[]; message?: unknown } | null;
    const p = reply?.products?.find((x) => x?.id === IAP_PRODUCT_ID);
    const product = p && typeof p.displayPrice === 'string' && p.displayPrice.trim() ? p : null;
    // Told apart: the App Store answered without this product (no agreement
    // yet, not this storefront, not approved), or StoreKit failed and the
    // plugin handed back its message beside an empty list.
    const why = typeof reply?.message === 'string' && reply.message ? `failed: ${reply.message}` : 'no-product';
    say(report, product ? 'products_loaded' : 'products_unavailable', product ? null : why);
    return product;
  } catch (e) {
    say(report, 'products_unavailable', `failed: ${failureMessage(e) ?? 'no message'}`);
    return null;
  }
}

/**
 * One transaction to the server, and `finish` only on 200. Returns the state
 * the answer means. A 200 whose tier is not Pro (an expired subscription
 * restored) is still finished: the server has recorded it, or it is an ended
 * one that names no account and is nobody's, which gives nothing.
 */
export async function verifyThenFinish(tx: NativeTransaction, deps: IapDeps, pressed = false): Promise<PaywallState> {
  const reply = await deps.verify(tx.jws, pressed);
  if (reply.status === 200) {
    try {
      await deps.call('finish', { transactionId: tx.transactionId });
    } catch {
      // Unfinished is safe: StoreKit hands it back and the next sync finishes it.
    }
    return reply.body?.tier === 'pro' ? 'success' : 'restore-none';
  }
  if (reply.status === 409 && reply.body?.error === 'other-account') return 'other-account';
  // This account is Pro already, seen here only from a paywall drawn before it
  // was: "Pro is active.", and no buying, whatever the source of that Pro.
  if (reply.status === 409 && reply.body?.error === 'already-pro') return 'pro-web';
  if (reply.status === 403 && reply.body?.error === 'not-this-account') return 'not-this-account';
  // 0 (no network), 401, 403 environment-not-allowed, 400, 422, 500: the App
  // Store took the payment and Pro is not on yet. Unfinished, so it is retried.
  return 'verify-failed';
}

/**
 * THE FAILURES THAT PROVE NO PAYMENT WAS STARTED, whole message by whole
 * message, and the only ones after which the student reads "you were not
 * charged". The first two are KnowFlowStore.swift's own, sent before it calls
 * `Product.purchase()`. The others are StoreKit refusing to open a purchase at
 * all (Product.PurchaseError and StoreKitError, as Swift prints the case).
 * StoreKit's `notEntitled` is left out on purpose: developers report it from
 * students' phones beside real charges, and Apple does not say when it comes.
 *
 * Everything else is 'purchase-unknown': "We could not confirm this purchase.
 * Check your subscriptions...". `unverified transaction` is a purchase the App
 * Store COMPLETED and this phone could not verify. A network or system error
 * can come after the student confirmed; the same error also comes when the
 * phone was offline from the start, and builds up to 10 do not say which, so
 * that student reads the careful line too. Telling the two apart, and sending
 * the server a transaction the phone could not verify, need a new iOS build.
 */
export const NEVER_STARTED: ReadonlySet<string> = new Set([
  'no account token',
  'product unavailable',
  'productUnavailable',
  'purchaseNotAllowed',
  'notAvailableInStorefront',
]);

const notCompleted = (message: string): PaywallState => (NEVER_STARTED.has(message.trim()) ? 'failed' : 'purchase-unknown');

/** Subscribe. `userId` becomes the transaction's appAccountToken: the server refuses one that names another account. */
export async function purchaseFlow(userId: string, deps: IapDeps): Promise<PaywallState> {
  say(deps.report, 'subscribe_pressed');
  let r: PurchaseOutcome;
  try {
    r = (await deps.call('purchase', { productId: IAP_PRODUCT_ID, appAccountToken: userId })) as PurchaseOutcome;
  } catch (e) {
    // The message the plugin rejected with, which this file used to drop.
    const message = failureMessage(e) ?? 'rejected, no message';
    say(deps.report, 'purchase_failed', message);
    return notCompleted(message);
  }
  switch (r?.outcome) {
    case 'purchased': {
      if (typeof r.jws !== 'string' || !r.jws || typeof r.transactionId !== 'string') {
        say(deps.report, 'purchase_unverified', 'no-transaction');
        return 'verify-failed';
      }
      // The App Store took the payment. What the server then answered is the
      // detail: its status beside the state, never the transaction.
      let status = -1;
      const answer = await verifyThenFinish(r, {
        ...deps,
        verify: async (jws, pressed) => {
          const reply = await deps.verify(jws, pressed);
          status = reply.status;
          return reply;
        },
      }, true);
      // A success is written by the server, which knows every way a purchase is saved (events.ts, IapClientEvent).
      if (answer !== 'success') say(deps.report, 'purchase_unverified', `${answer} ${status}`);
      // Saved, yet not Pro (the plan could not be read back, or it had ended): "No active subscription" is a
      // restore's answer, never the one to a student whose payment the App Store has just taken.
      return answer === 'restore-none' ? 'purchase-unknown' : answer;
    }
    case 'pending':
      say(deps.report, 'purchase_pending');
      return 'pending';
    case 'cancelled':
      say(deps.report, 'purchase_cancelled');
      return 'ready';
    default: {
      const message = (typeof r?.message === 'string' && r.message) || `outcome: ${String(r?.outcome ?? 'none')}`;
      say(deps.report, 'purchase_failed', message);
      return notCompleted(message);
    }
  }
}

/** Restore Purchases: AppStore.sync, then every current Pro entitlement to the server. */
export async function restoreFlow(deps: IapDeps): Promise<PaywallState> {
  say(deps.report, 'restore_pressed');
  let txs: NativeTransaction[];
  try {
    const reply = (await deps.call('restore')) as { transactions?: NativeTransaction[] } | null;
    txs = (reply?.transactions ?? []).filter((t) => typeof t?.jws === 'string' && t.jws);
  } catch (e) {
    // Its own state: 'failed' is the purchase's ("you were not charged"), wrong after a restore.
    say(deps.report, 'restore_result', `restore-failed: ${failureMessage(e) ?? 'no message'}`);
    return 'restore-failed';
  }
  const result = await restoreResult(txs, deps);
  // The result is the state's own name: success, pro-web, restore-none,
  // other-account, not-this-account or verify-failed.
  say(deps.report, 'restore_result', result);
  return result;
}

/**
 * What the paywall shows after `unsure`, a purchase of this visit it could not
 * confirm. Restore then finds nothing when this phone cannot verify that same
 * purchase (KnowFlowStore.swift, `restore`, leaves it out and does not say so),
 * so "No active subscription" would deny a payment that may have gone through:
 * the careful line stays. The event keeps the restore's own result.
 */
export function shownAfter(next: PaywallState, unsure: boolean): PaywallState {
  return unsure && next === 'restore-none' ? 'purchase-unknown' : next;
}

async function restoreResult(txs: NativeTransaction[], deps: IapDeps): Promise<PaywallState> {
  if (!txs.length) return 'restore-none';
  // The most telling answer wins: Pro on, else Pro already, else the account mismatch, else none.
  const results: PaywallState[] = [];
  for (const tx of txs) results.push(await verifyThenFinish(tx, deps));
  for (const s of ['success', 'pro-web', 'other-account', 'not-this-account', 'verify-failed'] as PaywallState[]) {
    if (results.includes(s)) return s;
  }
  return 'restore-none';
}

/**
 * At every app launch, and when the app comes back to the front (IapSync, in
 * the dashboard of shell 2): the
 * transactions StoreKit holds unfinished or delivered since (renewals,
 * Ask to Buy approvals, a purchase made on another device), each verified and
 * finished on 200. Returns whether any of them made the account Pro, so the
 * page can refresh. Never throws, shows nothing.
 */
export async function syncPending(deps: IapDeps): Promise<boolean> {
  let txs: NativeTransaction[] = [];
  try {
    const reply = (await deps.call('pending')) as { transactions?: NativeTransaction[] } | null;
    txs = (reply?.transactions ?? []).filter((t) => typeof t?.jws === 'string' && t.jws);
  } catch {
    return false;
  }
  let pro = false;
  for (const tx of txs) {
    if ((await verifyThenFinish(tx, deps)) === 'success') pro = true;
  }
  return pro;
}
