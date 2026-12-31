import { after, NextResponse } from 'next/server';
import { countsAsPricingView } from '@/lib/funnel';
import { recordPricingView } from '@/lib/funnel-server';

/**
 * POST /api/plans-view. No body. The web's /pricing was opened: one more in
 * today's number, and nothing else (src/lib/funnel.ts).
 *
 * WHO READ IT IS NOT ASKED. The browser sends no cookie, this reads no session
 * and no address, and the table has no column for either. The answer is 204
 * whether the view was counted or not, so a program learns nothing from it.
 * What a flood can do is bounded in SQL: one row a day, which stops at 20,000.
 */
export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (countsAsPricingView((name) => request.headers.get(name))) after(() => recordPricingView());
  return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
