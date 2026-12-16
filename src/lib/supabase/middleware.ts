import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '../../../supabase/database.types';
import { SESSION_COOKIE_OPTIONS } from './cookie-options';
import { installLogGuard } from '@/lib/log-guard';

// Before any client reads a cookie: src/lib/log-guard.ts says why here.
installLogGuard();

/**
 * A signed-out request for the dashboard goes to LOGIN, in the app and on the
 * web alike (login first, after activation fix 3's sign-up-first rule and its
 * `kf-seen` mark were removed). Login carries a visible way to sign up.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: SESSION_COOKIE_OPTIONS,
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  const { pathname } = request.nextUrl;

  // Match /<locale>/dashboard[/...]
  const dashboardMatch = pathname.match(/^\/([a-z]{2})\/dashboard(\/|$)/);
  if (!user && dashboardMatch) {
    const locale = dashboardMatch[1];
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/login`;
    // The redirect is a NEW response, so it must carry what `getUser()` just
    // wrote through `setAll`: for a dead refresh token or a session GoTrue no
    // longer knows, the clearing of every session chunk (value '', Max-Age=0);
    // after a refresh whose user read then failed, the rotated session. Without
    // them the browser sends the dead token again to /login, which asks GoTrue
    // once more and logs "Invalid Refresh Token" a second time. Held by
    // scripts/verify-middleware-cookies.mjs.
    const redirect = NextResponse.redirect(url);
    for (const c of supabaseResponse.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }

  return supabaseResponse;
}
