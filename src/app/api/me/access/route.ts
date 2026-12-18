import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { enforceFreeAccess } from '@/lib/supabase/free-access';

/**
 * The signed-in member's access: a membership, free access (and when it
 * ends), or ended. Ending free access with no membership deactivates the
 * account here, so it takes effect the next time they open the dashboard.
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const state = await enforceFreeAccess(createAdminClient(), user.id);
  return NextResponse.json(state);
}
