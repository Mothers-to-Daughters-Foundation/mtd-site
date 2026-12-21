import { NextRequest, NextResponse } from 'next/server';
import { expireFreeAccounts } from '@/lib/supabase/free-access';

export const dynamic = 'force-dynamic';

/**
 * Daily job (see vercel.json): deactivate accounts whose free access ended.
 * Vercel sends CRON_SECRET as a bearer token; nothing else may run it.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const result = await expireFreeAccounts();
  if (result.error) {
    console.error('[cron free-access]', result.error);
    return NextResponse.json(result, { status: 500 });
  }
  return NextResponse.json(result);
}
