import { NextResponse } from 'next/server';
import { platformFromRequest } from '@/lib/platform';
import { checkSignup, readSignupCheck } from '@/lib/auth/signup-pass-server';

/**
 * POST /api/signup-check. Body: `{ "email": string, "token": string | null, "blocked": boolean, "seen"?: object }`.
 *
 * Called by the sign-up page when the button is pressed, before it asks Supabase
 * for the account or beside it (src/lib/auth/human-check.ts). The rules are in signup-pass-server.ts.
 *
 * THE ANSWER SAYS NOTHING: 204 for a pass, a refusal and every fault of ours
 * alike. It never looks for the address, so it cannot say whether an account
 * exists; and a caller cannot use it to test tokens. The page does not read it:
 * Supabase's hook, not this route, decides whether the account is created.
 */
export const runtime = 'nodejs';

const MAX_BODY_BYTES = 4096;
const empty = (status: number) => new NextResponse(null, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request) {
  let body: unknown;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) return empty(413);
    body = JSON.parse(raw);
  } catch {
    return empty(400);
  }
  const input = readSignupCheck(body, request.headers.get('user-agent') ?? '');
  if (!input) return empty(400);
  await checkSignup(input, platformFromRequest(request));
  return empty(204);
}
