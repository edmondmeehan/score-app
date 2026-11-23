import { NextResponse } from 'next/server';
import { supabaseAnon, supabaseServer } from '@/lib/supabase/server';
import { createTicketCheckout, stripeReady } from '@/lib/stripe';
import { SITE_URL } from '@/lib/emails';
import { when } from '@/lib/events';

/** Member taps Buy ticket: hold a spot, then return a Stripe Checkout link (or, in test mode with no Stripe, issue the ticket free). */
export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  const { event_id } = (await req.json().catch(() => ({}))) as { event_id?: string };
  if (!event_id) return NextResponse.json({ error: 'Missing event.' }, { status: 400 });

  const { data: hold, error } = await supabase.rpc('ticket_hold', { p_event: event_id });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const h = hold as { ticket_id: string; amount_cents: number; title: string; starts_at: string; venue: string; email: string | null };

  if (!stripeReady()) {
    const { data: testMode } = await supabase.rpc('test_mode');
    if (!testMode) return NextResponse.json({ error: 'Ticket sales aren’t open yet. Check back soon.' }, { status: 503 });
    await supabaseAnon().rpc('ticket_paid', { p_secret: process.env.SCORE_SERVER_SECRET, p_ticket: h.ticket_id, p_checkout: null, p_payment_intent: null, p_amount: 0, p_livemode: false });
    return NextResponse.json({ done: true, message: 'Test mode: ticket issued free. You’re going.' });
  }
  try {
    const s = await createTicketCheckout({
      ticketId: h.ticket_id, eventId: event_id, title: h.title, when: `${when(h.starts_at)} · ${h.venue}`, amountCents: h.amount_cents,
      email: h.email, userId: user.id, site: SITE_URL,
    });
    await supabaseAnon().rpc('ticket_set_checkout', { p_secret: process.env.SCORE_SERVER_SECRET, p_ticket: h.ticket_id, p_checkout: s.id });
    return NextResponse.json({ url: s.url });
  } catch (e) {
    return NextResponse.json({ error: 'Couldn’t start checkout: ' + (e as Error).message }, { status: 502 });
  }
}
