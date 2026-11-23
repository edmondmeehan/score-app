import { NextResponse } from 'next/server';
import { supabaseAnon } from '@/lib/supabase/server';
import { verifyStripeSignature } from '@/lib/stripe';

// Stripe → ScoreDate (event tickets). In Stripe: Developers → Webhooks → Add endpoint
//   URL: https://www.scoredate.app/api/billing/stripe  (and https://dev.scoredate.app/… in test mode)
//   Events: checkout.session.completed, checkout.session.async_payment_succeeded, charge.refunded
// Then put the endpoint's signing secret (whsec_…) in Vercel as STRIPE_WEBHOOK_SECRET.
export async function POST(req: Request) {
  const body = await req.text();
  if (!verifyStripeSignature(body, req.headers.get('stripe-signature'))) return NextResponse.json({ error: 'bad signature' }, { status: 400 });
  const evt = JSON.parse(body) as { type: string; data: { object: any } };
  const o = evt.data.object;
  const secret = process.env.SCORE_SERVER_SECRET;

  if ((evt.type === 'checkout.session.completed' || evt.type === 'checkout.session.async_payment_succeeded') && o.payment_status === 'paid') {
    const ticket = o.metadata?.ticket_id || o.client_reference_id;
    if (!ticket) return NextResponse.json({ ok: true, skipped: 'not a ticket' });
    const { data, error } = await supabaseAnon().rpc('ticket_paid', {
      p_secret: secret, p_ticket: ticket, p_checkout: o.id, p_payment_intent: o.payment_intent ?? null, p_amount: o.amount_total ?? null, p_livemode: Boolean(o.livemode),
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, result: data });
  }

  // Full refunds only (a partial refund keeps the ticket). Covers refunds made in the Stripe dashboard too.
  if (evt.type === 'charge.refunded' && o.refunded && o.payment_intent) {
    const { error } = await supabaseAnon().rpc('ticket_refunded', { p_secret: secret, p_ticket: null, p_payment_intent: o.payment_intent });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true, ignored: evt.type });
}
