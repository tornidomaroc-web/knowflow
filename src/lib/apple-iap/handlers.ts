import type { X509Certificate } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AppleJwsError, verifyAppleSignedData } from './jws';
import type { IapPurchase } from '@/lib/iap/events';
import {
  APPLE_APP_APPLE_ID,
  APPLE_BUNDLE_ID,
  APPLE_ENTITLED_STATUSES,
  UUID,
  environmentAllowed,
  isHandledNotificationType,
  periodEndFor,
  proTransactionProblem,
  readRenewalInfo,
  readTransaction,
  statusFromNotification,
  statusFromTransaction,
  type AppleStatus,
  type AppleTransaction,
} from './rules';
import { readEntitlement, sourcesFromRows, type EntitlementSources } from '@/lib/entitlement';

/**
 * THE TWO APPLE ENDPOINTS' LOGIC, with every dependency passed in (iOS 1.1,
 * item 4d). The routes under src/app/api/apple/ are thin: they read the
 * session and the environment and pass the PINNED Apple root
 * (./apple-root.ts). The proofs call these functions with a test root, a
 * fixed clock and a real PostgREST, and separately prove that the routes,
 * which cannot be handed a root, refuse the test chain.
 *
 * Nothing here returns user-visible text: every answer is a status and a
 * code the app maps to its own copy in the UI PR.
 */

export interface AppleDeps {
  /** Service-role client: the only writer of public.apple_subscriptions. */
  admin: SupabaseClient;
  roots: readonly X509Certificate[];
  sandboxUserIds: ReadonlySet<string>;
  now: () => number;
  /**
   * A purchase has just been saved: the routes write its `purchase_succeeded`
   * row after the answer is sent (src/lib/iap/events-server.ts, recordPurchase).
   */
  onPurchase: (purchase: IapPurchase) => void;
}

/**
 * IS THIS SAVED TRANSACTION A PURCHASE, or only a renewal of one? A purchase
 * when it is what first told this server of the subscription, whichever
 * request brought it: the press on Subscribe, the app's next opening, Restore,
 * Apple's notification. When the row was there already, Apple's signed
 * `transactionReason` says: a student who subscribes again after a lapse keeps
 * their row, and so does a purchase whose save was answered too late to be
 * counted the first time. An older iOS that names no reason: only a press.
 *
 * Every request that brings the purchase may say yes, at once or days apart:
 * one transaction is one row (purchaseEventId).
 */
const isPurchase = (tx: AppleTransaction, inserted: boolean, pressed: boolean): boolean =>
  inserted || (tx.reason ? tx.reason === 'PURCHASE' : pressed);

/** Counts it. Never a reason for a purchase to fail. */
function bought(deps: AppleDeps, tx: AppleTransaction, userId: string, how: IapPurchase['how']): void {
  try {
    deps.onPurchase({ userId, environment: tx.environment, transactionId: tx.transactionId, purchasedAt: tx.purchaseDate, how });
  } catch {
    // Nothing: Pro is on, and the count is only a count.
  }
}

export interface HandlerResult {
  status: number;
  body: Record<string, unknown>;
}

const TABLE = 'apple_subscriptions';
/** Postgres foreign_key_violation: the user this event names no longer exists. */
const FK_VIOLATION = '23503';

interface AppleRow {
  product_id: string;
  environment: string;
  status: AppleStatus;
  expires_at: string | null;
  last_transaction_id: string;
  last_signed_at: string;
  last_notification_uuid: string | null;
  updated_at: string;
}

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

type DbError = { code?: string; message: string };

/**
 * Step 2 alone: one INSERT … ON CONFLICT (original_transaction_id) DO NOTHING.
 * `inserted` is true for exactly ONE caller however many arrive at once: the
 * UNIQUE constraint decides, not a read that came before.
 */
async function insertIfAbsent(
  admin: SupabaseClient,
  originalTransactionId: string,
  row: AppleRow,
  userId: string
): Promise<{ inserted: boolean; error: DbError | null }> {
  const { data, error } = await admin
    .from(TABLE)
    .upsert(
      { user_id: userId, original_transaction_id: originalTransactionId, ...row },
      { onConflict: 'original_transaction_id', ignoreDuplicates: true }
    )
    .select('id');
  if (error) return { inserted: false, error };
  return { inserted: !!(data && data.length > 0), error: null };
}

/**
 * WRITE ONLY IF NEWER, the #325 shape on Apple's clock. Apple does not
 * promise delivery order, and the app may send a cached transaction older
 * than a notification already applied, so a write lands only on a row whose
 * last_signed_at is older than this one's signedDate:
 *
 *   1. UPDATE … WHERE original_transaction_id = $id AND last_signed_at < $signed
 *   2. if nothing updated and a user is known: INSERT … ON CONFLICT
 *      (original_transaction_id) DO NOTHING
 *   3. if that inserted nothing either (a row appeared meanwhile): repeat 1.
 *
 * The same signedDate again (a redelivery, a resent JWS) is not older, so it
 * changes nothing: idempotent. user_id is never part of an UPDATE, so no
 * event can move a subscription to another account.
 *
 * `onlyOwner` (the verify route) also keeps the UPDATE off a row that became
 * another account's after the caller read "nobody's": a student's request
 * never writes on somebody else's subscription. Apple's notifications pass
 * none, because they speak about the subscription, whoever owns it.
 */
async function writeIfNewer(
  admin: SupabaseClient,
  originalTransactionId: string,
  row: AppleRow,
  insertUserId: string | null,
  onlyOwner: string | null = null
): Promise<{ applied: boolean; inserted: boolean; error: DbError | null }> {
  const updateIfOlder = () => {
    const older = admin
      .from(TABLE)
      .update(row)
      .eq('original_transaction_id', originalTransactionId)
      .lt('last_signed_at', row.last_signed_at);
    return (onlyOwner ? older.eq('user_id', onlyOwner) : older).select('id');
  };

  const first = await updateIfOlder();
  if (first.error) return { applied: false, inserted: false, error: first.error };
  if (first.data && first.data.length > 0) return { applied: true, inserted: false, error: null };
  if (!insertUserId) return { applied: false, inserted: false, error: null };

  const added = await insertIfAbsent(admin, originalTransactionId, row, insertUserId);
  if (added.error) return { applied: false, inserted: false, error: added.error };
  if (added.inserted) return { applied: true, inserted: true, error: null };

  const second = await updateIfOlder();
  if (second.error) return { applied: false, inserted: false, error: second.error };
  return { applied: !!(second.data && second.data.length > 0), inserted: false, error: null };
}

/** The account that owns this subscription today, if a row exists. */
async function ownerOf(
  admin: SupabaseClient,
  originalTransactionId: string
): Promise<{ userId: string | null; error: DbError | null }> {
  const { data, error } = await admin
    .from(TABLE)
    .select('user_id')
    .eq('original_transaction_id', originalTransactionId)
    .limit(1);
  if (error) return { userId: null, error };
  const row = (data as { user_id: string }[] | null)?.[0];
  return { userId: row ? String(row.user_id).toLowerCase() : null, error: null };
}

function verifyOrNull(jws: unknown, deps: AppleDeps): { payload: Record<string, unknown> | null; reason: string | null } {
  try {
    return { payload: verifyAppleSignedData(jws, deps.roots, { now: deps.now() }), reason: null };
  } catch (error) {
    if (error instanceof AppleJwsError) return { payload: null, reason: error.code };
    throw error;
  }
}

// ---------------------------------------------------------------------------
// POST /api/apple/iap/verify
// ---------------------------------------------------------------------------

/**
 * The app sends the StoreKit 2 transaction it just bought or restored
 * (`Transaction.jwsRepresentation`) while signed in as `userId`.
 *
 * Granted only when, in this order: the JWS verifies to the pinned root; it
 * is the Pro product of this bundle, auto-renewable, PURCHASED; its
 * environment is Production (Sandbox only for an allowlisted account); its
 * appAccountToken, when it has one, is THIS account's id (the app sets it at
 * purchase), so a transaction bought by another account grants nothing; the
 * subscription is not already another account's. Then the transaction's own
 * state is written if newer, and the answer is the account's whole
 * entitlement (Paddle or Apple), read back.
 *
 * NO TOKEN AT ALL is not another account's token. The App Store sets none on
 * a purchase our app did not start (an offer code, a win-back offer, a
 * promoted purchase, the App Store's own page), and this used to answer
 * "not this account" to the student who had paid. Such a transaction is
 * applied when the subscription is already this account's, and bound to this
 * account by `bindUnowned` when it is nobody's.
 *
 * `pressed`: the app says this transaction answers a press on Subscribe. It
 * decides only whether the purchase is counted (`bought`), never what is
 * granted or answered.
 */
export async function verifyPurchase(
  input: { signedTransaction: unknown; userId: string; pressed?: boolean },
  deps: AppleDeps
): Promise<HandlerResult> {
  const userId = input.userId.toLowerCase();
  const { payload, reason } = verifyOrNull(input.signedTransaction, deps);
  if (!payload) {
    console.warn('Apple verify: transaction JWS refused', { userId, reason });
    return { status: 400, body: { error: 'unverified', reason } };
  }
  const tx = readTransaction(payload);
  if (!tx) return { status: 400, body: { error: 'unverified', reason: 'transaction-fields' } };
  const where = { userId, originalTransactionId: tx.originalTransactionId, transactionId: tx.transactionId };

  const problem = proTransactionProblem(tx);
  if (problem) {
    console.warn('Apple verify: not the Pro subscription; nothing granted', { ...where, reason: problem });
    return { status: 422, body: { error: 'not-pro-product' } };
  }
  if (!environmentAllowed(tx.environment, userId, deps.sandboxUserIds)) {
    console.warn('Apple verify: environment not allowed for this account; nothing granted', { ...where, environment: tx.environment });
    return { status: 403, body: { error: 'environment-not-allowed' } };
  }
  const noToken = tx.appAccountToken === null;
  if (!noToken && tx.appAccountToken !== userId) {
    console.warn('Apple verify: appAccountToken is not this account; nothing granted', { ...where, hasToken: true });
    return { status: 403, body: { error: 'not-this-account' } };
  }

  const owner = await ownerOf(deps.admin, tx.originalTransactionId);
  if (owner.error) {
    if (noToken) logBind('kf-iap-bind-failed', { step: 'owner-read', code: owner.error.code ?? null });
    else console.error('Apple verify: owner read failed', { ...where, code: owner.error.code, message: owner.error.message });
    return { status: 500, body: { error: 'write-failed' } };
  }
  if (owner.userId && owner.userId !== userId) {
    if (noToken) logBind('kf-iap-bind-other-account', { race: false });
    else console.warn('Apple verify: this subscription already belongs to another account; nothing granted', where);
    return { status: 409, body: { error: 'other-account' } };
  }

  const now = deps.now();
  const status = statusFromTransaction(tx, now);
  const row = rowFor(tx, status, periodEndFor(status, tx, { gracePeriodExpiresDate: null }), null, now);
  const how = input.pressed ? 'press' : 'later';
  if (noToken && !owner.userId) return bindUnowned(tx, status, row, userId, how, deps);

  const result = await writeIfNewer(deps.admin, tx.originalTransactionId, row, userId, userId);
  if (result.error) {
    if (noToken) logBind('kf-iap-bind-failed', { step: 'write', code: result.error.code ?? null });
    else console.error('Apple verify: write failed', { ...where, code: result.error.code, message: result.error.message });
    return { status: 500, body: { error: 'write-failed' } };
  }

  if (!result.applied && !owner.userId) {
    // Nobody's a moment ago, and nothing written: a purchase with no token may
    // have been bound to another account in between (bindUnowned).
    const after = await ownerOf(deps.admin, tx.originalTransactionId);
    if (after.error) {
      console.error('Apple verify: owner read failed', { ...where, code: after.error.code, message: after.error.message });
      return { status: 500, body: { error: 'write-failed' } };
    }
    if (after.userId && after.userId !== userId) {
      logBind('kf-iap-bind-other-account', { race: true });
      return { status: 409, body: { error: 'other-account' } };
    }
  }
  if (status === 'active' && isPurchase(tx, result.inserted, input.pressed === true)) bought(deps, tx, userId, how);
  if (noToken) logBind('kf-iap-bind-own', { applied: result.applied });
  return answerWithEntitlement(result.applied, userId, deps);
}

async function answerWithEntitlement(applied: boolean, userId: string, deps: AppleDeps): Promise<HandlerResult> {
  const entitlement = await readEntitlement(deps.admin, userId);
  return { status: 200, body: { applied, tier: entitlement.tier, expiresAt: entitlement.expiresAt } };
}

/**
 * What became of a transaction with no appAccountToken, one line each. Codes
 * only: never the account, the transaction, or a database message (which can
 * quote a row).
 */
type BindTag =
  | 'kf-iap-bind-done' // nobody's subscription, now this account's
  | 'kf-iap-bind-own' // already this account's: applied as usual
  | 'kf-iap-bind-not-live' // nobody's, but expired or revoked: left unowned
  | 'kf-iap-bind-already-pro' // this account is Pro already: left unowned
  | 'kf-iap-bind-other-account' // another account's (`race`: it became so a moment ago)
  | 'kf-iap-bind-failed'; // the database did not answer: nothing decided, the app sends it again

function logBind(tag: BindTag, codes: Record<string, string | boolean | null> = {}): void {
  const line = JSON.stringify({ tag, ...codes });
  if (tag === 'kf-iap-bind-failed') console.error(line);
  else console.log(line);
}

/**
 * Whether the account is Pro now, from either source, or that it could not be
 * told. Not `readEntitlement`: that one answers `free` when a read fails,
 * which here would hand a subscription to an account that may not need it,
 * for good (user_id never moves).
 */
async function proNow(admin: SupabaseClient, userId: string): Promise<{ sources: EntitlementSources | null; error: DbError | null }> {
  const [paddle, apple] = await Promise.all([
    admin.from('subscriptions').select('status, current_period_end').eq('user_id', userId),
    admin.from(TABLE).select('status, expires_at').eq('user_id', userId),
  ]);
  const error = paddle.error ?? apple.error;
  return error ? { sources: null, error } : { sources: sourcesFromRows(paddle.data, apple.data), error: null };
}

/**
 * A genuine Pro transaction that names no account, for a subscription no
 * account owns: it becomes the signed-in account's, unless
 *
 *   - it gives nothing now (expired, revoked). A binding is for good, so an
 *     old transaction left on a phone must not claim the subscription for
 *     whoever signs in first: a student who subscribes again usually keeps
 *     the originalTransactionId (Apple does not promise it). The answer is
 *     the ordinary 200, not applied. A subscription in Apple's billing grace
 *     period reads as expired here, since a transaction alone cannot show
 *     grace; the renewal that ends it is a new transaction and binds;
 *   - the account is Pro already (`already-pro`). On a shared phone the
 *     subscription may be somebody else's, and here it would add nothing. The app
 *     keeps the transaction unfinished, so it is sent again at each launch
 *     and binds once a Free account sends it.
 *
 * ATOMIC: `insertIfAbsent` lets one account in. The one that lost reads the
 * owner again and is told the truth, and has written nothing.
 *
 * Not atomic, and stated: one account sending two DIFFERENT subscriptions at
 * the same instant may be given both. It takes two Apple Accounts, and both
 * were paid for.
 *
 * KNOWN LIMIT: Apple's refund of a subscription nobody owned wrote nothing
 * (handleNotification), so a transaction signed before the refund and sent by
 * hand after it still gives Pro until its own end, one period at most. Only
 * Apple's server API could tell, and this server has no key for it.
 */
async function bindUnowned(tx: AppleTransaction, status: AppleStatus, row: AppleRow, userId: string, how: IapPurchase['how'], deps: AppleDeps): Promise<HandlerResult> {
  const failed = (step: string, code: string | undefined): HandlerResult => {
    logBind('kf-iap-bind-failed', { step, code: code ?? null });
    return { status: 500, body: { error: 'write-failed' } };
  };

  if (status !== 'active') {
    logBind('kf-iap-bind-not-live', { status });
    return answerWithEntitlement(false, userId, deps);
  }

  const { sources, error } = await proNow(deps.admin, userId);
  if (!sources) return failed('pro-read', error?.code);
  if (sources.paddle || sources.apple) {
    logBind('kf-iap-bind-already-pro', { paddle: sources.paddle, apple: sources.apple });
    return { status: 409, body: { error: 'already-pro' } };
  }

  const added = await insertIfAbsent(deps.admin, tx.originalTransactionId, row, userId);
  if (added.error) return failed('insert', added.error.code);
  if (!added.inserted) {
    const owner = await ownerOf(deps.admin, tx.originalTransactionId);
    if (owner.error || !owner.userId) return failed('owner-reread', owner.error?.code);
    if (owner.userId !== userId) {
      logBind('kf-iap-bind-other-account', { race: true });
      return { status: 409, body: { error: 'other-account' } };
    }
    // This account's own request, sent twice at once: the other one bound it.
    logBind('kf-iap-bind-own', { applied: false });
    return answerWithEntitlement(false, userId, deps);
  }
  bought(deps, tx, userId, how);
  logBind('kf-iap-bind-done', { environment: row.environment });
  return answerWithEntitlement(true, userId, deps);
}

function rowFor(
  tx: AppleTransaction,
  status: AppleStatus,
  periodEnd: number | null,
  notificationUuid: string | null,
  now: number
): AppleRow {
  return {
    product_id: tx.productId,
    environment: tx.environment,
    status,
    expires_at: iso(periodEnd),
    last_transaction_id: tx.transactionId,
    last_signed_at: new Date(tx.signedDate).toISOString(),
    last_notification_uuid: notificationUuid,
    updated_at: new Date(now).toISOString(),
  };
}

// ---------------------------------------------------------------------------
// POST /api/apple/notifications (App Store Server Notifications V2)
// ---------------------------------------------------------------------------

/**
 * Apple's server tells us what happened to a subscription: bought, renewed,
 * failed to renew (grace or billing retry), expired, refunded, revoked.
 *
 * Answers: 200 for everything applied or deliberately not applied (Apple
 * stops retrying); 400 for a payload that does not verify (a forgery is not
 * worth a retry); 500 only when the database write failed, so Apple
 * redelivers (it retries a non-2xx answer).
 *
 * Unknown types, and handled types that say nothing about access, are logged
 * and acknowledged and NEVER write, so they can never grant Pro.
 */
export async function handleNotification(signedPayload: unknown, deps: AppleDeps): Promise<HandlerResult> {
  const outer = verifyOrNull(signedPayload, deps);
  if (!outer.payload) {
    console.warn('Apple notification: signedPayload refused', { reason: outer.reason });
    return { status: 400, body: { error: 'unverified', reason: outer.reason } };
  }
  const n = outer.payload;
  const type = typeof n.notificationType === 'string' ? n.notificationType : '';
  const subtype = typeof n.subtype === 'string' ? n.subtype : null;
  const notificationUuid = typeof n.notificationUUID === 'string' && UUID.test(n.notificationUUID.toLowerCase()) ? n.notificationUUID.toLowerCase() : null;
  const signedDate = n.signedDate as number; // verified finite by verifyAppleSignedData
  const data = (n.data && typeof n.data === 'object' ? n.data : {}) as Record<string, unknown>;
  const where = { type, subtype, notificationUuid };

  if (n.version !== '2.0') {
    console.warn('Apple notification: not version 2.0; ignored', { ...where, version: n.version });
    return { status: 200, body: { received: true, applied: false } };
  }
  if (data.bundleId !== APPLE_BUNDLE_ID) {
    console.warn('Apple notification: another bundle; ignored', { ...where, bundleId: data.bundleId });
    return { status: 200, body: { received: true, applied: false } };
  }
  const environment = data.environment;
  if (environment !== 'Production' && environment !== 'Sandbox') {
    console.warn('Apple notification: environment not handled; ignored', { ...where, environment });
    return { status: 200, body: { received: true, applied: false } };
  }
  if (environment === 'Production' && data.appAppleId !== APPLE_APP_APPLE_ID) {
    console.warn('Apple notification: Production notification for another app id; ignored', { ...where, appAppleId: data.appAppleId });
    return { status: 200, body: { received: true, applied: false } };
  }
  if (type === 'TEST') {
    console.log('Apple notification: TEST received', { ...where, environment });
    return { status: 200, body: { received: true, applied: false } };
  }
  if (!isHandledNotificationType(type)) {
    console.warn('Apple notification: type not handled; logged, nothing written, nothing granted', { ...where, environment });
    return { status: 200, body: { received: true, applied: false } };
  }

  const inner = verifyOrNull(data.signedTransactionInfo, deps);
  if (!inner.payload) {
    console.warn('Apple notification: signedTransactionInfo refused', { ...where, reason: inner.reason });
    return { status: 400, body: { error: 'unverified', reason: `transaction-${inner.reason}` } };
  }
  const tx = readTransaction(inner.payload);
  if (!tx) return { status: 400, body: { error: 'unverified', reason: 'transaction-fields' } };
  let renewalPayload: Record<string, unknown> | null = null;
  if (data.signedRenewalInfo !== undefined && data.signedRenewalInfo !== null) {
    const renewal = verifyOrNull(data.signedRenewalInfo, deps);
    if (!renewal.payload) {
      console.warn('Apple notification: signedRenewalInfo refused', { ...where, reason: renewal.reason });
      return { status: 400, body: { error: 'unverified', reason: `renewal-${renewal.reason}` } };
    }
    if (renewal.payload.originalTransactionId !== tx.originalTransactionId) {
      console.warn('Apple notification: renewal info names another subscription', where);
      return { status: 400, body: { error: 'unverified', reason: 'renewal-mismatch' } };
    }
    renewalPayload = renewal.payload;
  }
  const at = { ...where, originalTransactionId: tx.originalTransactionId, transactionId: tx.transactionId, environment };

  const problem = proTransactionProblem(tx);
  if (problem) {
    console.warn('Apple notification: not the Pro subscription; nothing written', { ...at, reason: problem });
    return { status: 200, body: { received: true, applied: false } };
  }
  if (tx.environment !== environment) {
    console.warn('Apple notification: transaction environment differs from the notification; ignored', { ...at, txEnvironment: tx.environment });
    return { status: 200, body: { received: true, applied: false } };
  }

  const status = statusFromNotification(type, subtype, data.status, tx);
  if (status === null) {
    console.log('Apple notification: says nothing about access; nothing written', at);
    return { status: 200, body: { received: true, applied: false } };
  }

  // Whose subscription: the row's owner when the row exists (user_id never
  // moves), else the appAccountToken the app set at purchase. No token and no
  // row: there is nobody to grant to, and nothing is inserted.
  const owner = await ownerOf(deps.admin, tx.originalTransactionId);
  if (owner.error) {
    console.error('Apple notification: owner read failed', { ...at, code: owner.error.code, message: owner.error.message });
    return { status: 500, body: { error: 'write-failed' } };
  }
  const token = tx.appAccountToken && UUID.test(tx.appAccountToken) ? tx.appAccountToken : null;
  const userId = owner.userId ?? token;
  if (!userId) {
    console.warn('Apple notification: no row and no appAccountToken; nothing written', at);
    return { status: 200, body: { received: true, applied: false } };
  }
  if (owner.userId && token && token !== owner.userId) {
    console.warn('Apple notification: appAccountToken differs from the row owner; applied to the row owner', at);
  }
  if (!environmentAllowed(environment, userId, deps.sandboxUserIds)) {
    console.warn('Apple notification: Sandbox for an account not on the allowlist; ignored', { ...at, userId });
    return { status: 200, body: { received: true, applied: false } };
  }

  const periodEnd = periodEndFor(status, tx, readRenewalInfo(renewalPayload));
  const row = rowFor(tx, status, periodEnd, notificationUuid, deps.now());
  // Ordered by the NOTIFICATION's signedDate, Apple's clock for the event.
  row.last_signed_at = new Date(signedDate).toISOString();

  const result = await writeIfNewer(deps.admin, tx.originalTransactionId, row, owner.userId ? null : userId);
  if (result.error && result.error.code === FK_VIOLATION) {
    console.warn('Apple notification: event for a deleted account; acknowledged without write', { ...at, userId });
    return { status: 200, body: { received: true, applied: false } };
  }
  if (result.error) {
    console.error('Apple notification: write failed; answered 500 so Apple redelivers', {
      ...at,
      code: result.error.code,
      message: result.error.message,
    });
    return { status: 500, body: { error: 'write-failed' } };
  }
  if (APPLE_ENTITLED_STATUSES.has(status) && isPurchase(tx, result.inserted, false)) bought(deps, tx, userId, 'apple');
  if (!result.applied) {
    console.warn('Apple notification: older than the state already applied; not applied', { ...at, signedDate });
  }
  return { status: 200, body: { received: true, applied: result.applied, state: status } };
}
