import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import type { EventRow } from '@/lib/events';
import { verifyCalendar } from '@/lib/calendarToken';
import { eventIcs, icsHeaders } from '@/lib/eventIcs';

export const dynamic = 'force-dynamic';

/** Signed "Add to calendar" link (works in the app's Safari sheet, which doesn't share the app's sign-in). */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const v = verifyCalendar(token);
  if (!v) return new NextResponse('This calendar link has expired. Open the event in ScoreDate and tap Add to calendar again.', { status: 404 });
  const db = supabaseAdmin();
  if (!db) return new NextResponse('Calendar links are not set up yet.', { status: 503 });
  const [{ data }, { data: mine }] = await Promise.all([
    db.from('events').select('*').eq('id', v.eventId).maybeSingle(),
    db.from('event_rsvps').select('status').eq('event_id', v.eventId).eq('user_id', v.userId).maybeSingle(),
  ]);
  const e = data as EventRow | null;
  if (!e || e.status === 'draft' || mine?.status !== 'going') return new NextResponse('Not found', { status: 404 });
  return new NextResponse(eventIcs(e), { headers: icsHeaders });
}
