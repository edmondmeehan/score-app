import Link from 'next/link';
import { confirmCheckout } from '@/lib/tickets';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Ticket · ScoreDate', robots: { index: false } };

/** Where Stripe Checkout returns. Public on purpose: in the iPhone app checkout runs in a Safari sheet without the app's sign-in. */
export default async function TicketDone({ searchParams }: { searchParams: Promise<{ session_id?: string; cancelled?: string; event?: string }> }) {
  const sp = await searchParams;
  const r = sp.session_id ? await confirmCheckout(sp.session_id) : { paid: false, eventId: sp.event || null };
  const eventId = r.eventId && /^[0-9a-f-]{36}$/i.test(r.eventId) ? r.eventId : null;
  return (
    <div className="phone" style={{ justifyContent: 'center', minHeight: '80vh', textAlign: 'center' }}>
      <span className="eyebrow">ScoreDate</span>
      {r.paid ? (
        <>
          <h1 className="serif" style={{ fontSize: 44, margin: 0 }}>You’re going.</h1>
          <p className="muted" style={{ margin: 0 }}>Your ticket is confirmed and a receipt is on its way. Your check-in pass is on the event page.</p>
        </>
      ) : sp.cancelled ? (
        <>
          <h1 className="serif" style={{ fontSize: 40, margin: 0 }}>No charge made.</h1>
          <p className="muted" style={{ margin: 0 }}>Checkout was cancelled. Your spot is held for a few more minutes if you change your mind.</p>
        </>
      ) : (
        <>
          <h1 className="serif" style={{ fontSize: 40, margin: 0 }}>Almost there.</h1>
          <p className="muted" style={{ margin: 0 }}>We’re confirming your payment. It usually takes a few seconds; check the event page shortly.</p>
        </>
      )}
      <p className="small muted" style={{ margin: 0 }}>In the ScoreDate app? Tap <strong>Done</strong> to go back.</p>
      {eventId && <Link href={`/app/events/${eventId}`} className="btn block">Back to the event</Link>}
    </div>
  );
}
