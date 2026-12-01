import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { getEntitlement } from '@/lib/entitlement';

/**
 * ONE AUTH CHECK AND ONE ENTITLEMENT READ PER PAGE RENDER (perf, item 10).
 *
 * The dashboard layout and the home page each asked the auth server who the
 * student is (`getUser()`, a network round trip) and each read the
 * entitlement (two table reads), for the same request with the same cookies.
 * React's `cache()` keeps one answer per server render: the first caller
 * starts the call, every other caller in the same render gets the same
 * promise. Nothing is shared across requests or across students: React
 * scopes the cache to the one render, and a new request starts empty.
 *
 * Still the real check, never a client value: `getUser()` asks the Supabase
 * auth server to validate the session cookie, as before. A client navigation
 * that re-renders only the page (the layout is kept) makes the call itself.
 *
 * SERVER COMPONENTS ONLY. In a route handler `cache()` keeps nothing, so a
 * route must keep calling `createClient()` + `auth.getUser()` itself.
 */
export const getRequestUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/** The entitlement of `userId`, read once per render (RLS: own rows only). */
export const getRequestEntitlement = cache((userId: string) => getEntitlement(userId));
