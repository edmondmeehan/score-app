import 'server-only';
import crypto from 'node:crypto';

/**
 * Stripe, for things used in the real world (event tickets). Apple requires in-app purchase only for digital things
 * used in the app, so tickets are paid on Stripe Checkout. Vercel env vars:
 *   STRIPE_SECRET_KEY      sk_live_… on Production, sk_test_… on Preview (dev + staging)
 *   STRIPE_WEBHOOK_SECRET  whsec_… from Stripe → Developers → Webhooks (endpoint /api/billing/stripe)
 * Plain REST calls, no SDK.
 */
const KEY = () => process.env.STRIPE_SECRET_KEY || '';
export const stripeReady = () => Boolean(KEY());
export const stripeLive = () => KEY().startsWith('sk_live_');

function form(obj: Record<string, string | number | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== '') p.append(k, String(v));
  return p;
}

async function call<T>(path: string, method: 'GET' | 'POST', body?: URLSearchParams, idem?: string): Promise<T> {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${KEY()}`,
      ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      ...(idem ? { 'Idempotency-Key': idem } : {}),
    },
    body,
    cache: 'no-store',
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `Stripe error ${r.status}`);
  return j as T;
}

export type Session = { id: string; url: string | null; payment_status: string; status: string; payment_intent: string | null; amount_total: number | null; livemode: boolean; metadata: Record<string, string> };

export function createTicketCheckout(o: { ticketId: string; eventId: string; title: string; when: string; amountCents: number; email?: string | null; userId: string; site: string }) {
  return call<Session>('checkout/sessions', 'POST', form({
    mode: 'payment',
    'line_items[0][quantity]': 1,
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': o.amountCents,
    'line_items[0][price_data][product_data][name]': `${o.title} · ScoreDate`,
    'line_items[0][price_data][product_data][description]': o.when,
    customer_email: o.email || undefined,
    client_reference_id: o.ticketId,
    'metadata[ticket_id]': o.ticketId,
    'metadata[event_id]': o.eventId,
    'metadata[user_id]': o.userId,
    'payment_intent_data[metadata][ticket_id]': o.ticketId,
    'payment_intent_data[description]': `ScoreDate ticket: ${o.title}`,
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,   // Stripe's minimum is 30 minutes
    // A public page (the in-app Safari sheet has no ScoreDate sign-in); it confirms the payment and says “tap Done”.
    success_url: `${o.site}/tickets/done?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${o.site}/tickets/done?cancelled=1&event=${o.eventId}`,
  }), `ticket-${o.ticketId}-${Math.floor(Date.now() / 60000)}`);
}

export const getSession = (id: string) => call<Session>(`checkout/sessions/${encodeURIComponent(id)}`, 'GET');

export const refundPayment = (paymentIntent: string, ticketId: string) =>
  call<{ id: string; status: string }>('refunds', 'POST', form({ payment_intent: paymentIntent, 'metadata[ticket_id]': ticketId }), `refund-${ticketId}`);

/** Checks the Stripe-Signature header (HMAC-SHA256 of "timestamp.body"), with 5 minutes of clock leeway. */
export function verifyStripeSignature(body: string, header: string | null) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || '';
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(',').map((x) => x.split('=') as [string, string]).filter((x) => x.length === 2).map(([k, v]) => [k, v]));
  const sigs = header.split(',').filter((x) => x.startsWith('v1=')).map((x) => x.slice(3));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300 || !sigs.length) return false;
  const want = crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  return sigs.some((s) => s.length === want.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(want)));
}
