import 'server-only';
import { supabaseAnon } from '@/lib/supabase/server';
import { getSession, stripeReady } from '@/lib/stripe';

/** Asks Stripe whether a Checkout session was paid and, if so, marks its ticket paid (same call the webhook makes). */
export async function confirmCheckout(sessionId: string): Promise<{ paid: boolean; eventId: string | null }> {
  if (!stripeReady() || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return { paid: false, eventId: null };
  try {
    const s = await getSession(sessionId);
    const ticket = s.metadata?.ticket_id;
    const eventId = s.metadata?.event_id || null;
    if (!ticket || s.payment_status !== 'paid') return { paid: false, eventId };
    await supabaseAnon().rpc('ticket_paid', {
      p_secret: process.env.SCORE_SERVER_SECRET, p_ticket: ticket, p_checkout: s.id, p_payment_intent: s.payment_intent, p_amount: s.amount_total, p_livemode: s.livemode,
    });
    return { paid: true, eventId };
  } catch {
    return { paid: false, eventId: null };
  }
}
