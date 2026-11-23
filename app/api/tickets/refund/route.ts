import { NextResponse } from 'next/server';
import { supabaseAnon, supabaseServer } from '@/lib/supabase/server';
import { refundPayment, stripeReady } from '@/lib/stripe';

/**
 * Refund a ticket. Members: their own ticket for an event, inside the refund window ({event_id}).
 * Owners: any paid ticket from Admin → Events ({ticket_id}).
 */
export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { event_id?: string; ticket_id?: string };
  const { data, error } = body.ticket_id
    ? await supabase.rpc('staff_ticket_for_refund', { p_ticket: body.ticket_id })
    : await supabase.rpc('ticket_refund_check', { p_event: body.event_id });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const t = data as { ticket_id: string; payment_intent: string | null; amount_cents: number };

  if (t.payment_intent && t.amount_cents > 0) {
    if (!stripeReady()) return NextResponse.json({ error: 'Stripe isn’t connected here, so this refund has to be made in the Stripe dashboard.' }, { status: 503 });
    try { await refundPayment(t.payment_intent, t.ticket_id); }
    catch (e) { return NextResponse.json({ error: 'Stripe couldn’t refund it: ' + (e as Error).message }, { status: 502 }); }
  }
  const r = await supabaseAnon().rpc('ticket_refunded', { p_secret: process.env.SCORE_SERVER_SECRET, p_ticket: t.ticket_id, p_payment_intent: null });
  if (r.error) return NextResponse.json({ error: r.error.message }, { status: 500 });
  return NextResponse.json({ ok: true, message: t.amount_cents > 0 ? 'Refunded. It can take 5–10 days to show on the card.' : 'Ticket cancelled.' });
}
