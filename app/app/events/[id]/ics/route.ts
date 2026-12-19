import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import type { EventRow } from '@/lib/events';
import { eventIcs, icsHeaders } from '@/lib/eventIcs';

/** Calendar file for an event you're going to (the address is only included for people going). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL('/signin', process.env.NEXT_PUBLIC_SITE_URL || 'https://www.scoredate.app'));
  const [{ data }, { data: mine }] = await Promise.all([
    supabase.from('events').select('*').eq('id', id).maybeSingle(),
    supabase.from('event_rsvps').select('status').eq('event_id', id).eq('user_id', user.id).maybeSingle(),
  ]);
  const e = data as EventRow | null;
  if (!e || mine?.status !== 'going') return new NextResponse('Not found', { status: 404 });
  return new NextResponse(eventIcs(e), { headers: icsHeaders });
}
