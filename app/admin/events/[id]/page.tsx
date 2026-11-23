import { EVENT_HEADERS } from '@/lib/eventHeaders';
import Link from 'next/link';
import PlaceFields from '@/components/PlaceFields';
import { notFound } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { BANDS } from '@/lib/types';
import type { EventRow } from '@/lib/events';
import { announceEvent, saveEvent, saveRecap } from '../actions';
import { dollars, eventImage } from '@/lib/events';
import { RefundTicket } from '@/app/app/events/[id]/TicketButtons';

export const dynamic = 'force-dynamic';

const nyLocal = (iso: string | null) => {
  if (!iso) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};

type Ticket = { id: string; user_id: string; name: string | null; status: 'paid' | 'refunded'; amount_cents: number; paid_at: string | null; refunded_at: string | null; livemode: boolean | null };
type Rsvp = { user_id: string; name: string | null; plan: string; band: keyof typeof BANDS | null; status: string; at: string };

export default async function EditEvent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string; sent?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const isNew = id === 'new';
  const { data } = isNew ? { data: null } : await supabase.from('events').select('*').eq('id', id).maybeSingle();
  const e = data as EventRow | null;
  if (!isNew && !e) notFound();
  const { data: rsvps } = e ? await supabase.rpc('staff_event_rsvps', { p_event: e.id }) : { data: [] };
  const list = (rsvps as Rsvp[]) || [];
  const going = list.filter((r) => r.status === 'going').length;
  const [{ data: tix }, { data: role }] = e ? await Promise.all([supabase.rpc('staff_event_tickets', { p_event: e.id }), supabase.rpc('staff_role')]) : [{ data: [] }, { data: null }];
  const tickets = (tix as Ticket[] | null) || [];
  const paid = tickets.filter((t) => t.status === 'paid');
  const gross = paid.reduce((n, t) => n + t.amount_cents, 0);
  const owner = role === 'owner';

  return (
    <>
      <div className="row"><Link href="/admin/events" className="small">‹ Events</Link></div>
      <h1 className="serif" style={{ fontSize: 40 }}>{isNew ? 'New event' : e!.title}</h1>
      {sp.error && <div className="notice error">{sp.error}</div>}
      {sp.saved && <div className="notice">Saved.</div>}
      {sp.sent && <div className="notice">Announcement: {sp.sent}.</div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
        <form action={saveEvent} className="card stack" style={{ flex: '2 1 420px' }}>
          <input type="hidden" name="id" value={e?.id || ''} />
          <label className="field">Title<input className="input" name="title" required maxLength={100} defaultValue={e?.title} placeholder="Rooftop supper club" /></label>
          <div className="stack" style={{ gap: 6 }}>
            <span className="small" style={{ fontWeight: 600 }}>Header image</span>
            {eventImage(e?.image_path) && <img src={eventImage(e?.image_path)!} alt="" style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', borderRadius: 12 }} />}
            <select className="input" name="image_preset" defaultValue="">
              <option value="">Choose from the image library…</option>
              {(['Scheduled', 'Night types'] as const).map((g) => (
                <optgroup key={g} label={g === 'Scheduled' ? 'Scheduled events' : 'Night types'}>
                  {EVENT_HEADERS.filter((h) => h.group === g).map((h) => <option key={h.path} value={h.path}>{h.label}</option>)}
                </optgroup>
              ))}
            </select>
            <span className="small muted">Or upload your own (an upload wins over the library pick):</span>
            <input type="file" name="image" accept="image/jpeg,image/png,image/webp" style={{ fontSize: 14 }} />
            <span className="small muted">Wide photo of the venue or the vibe, about 1600×900, JPG under 4 MB. Members see it full-width at the top of the event. No member photos without their OK.</span>
            {e?.image_path && <label className="choice small"><input type="checkbox" name="clear_image" style={{ accentColor: 'var(--gold)' }} /> Remove the current image</label>}
          </div>
          <label className="field">Description<textarea className="input" name="description" rows={5} maxLength={2000} defaultValue={e?.description || ''} placeholder="What to expect, dress code, who's hosting." /></label>
          <PlaceFields nameField="venue" nameLabel="Venue" namePlaceholder="Start typing to search places" addressLabel="Address (members see it after RSVP)"
            defaults={{ name: e?.venue, address: e?.address, place_id: e?.place_id, lat: e?.lat, lng: e?.lng }} />
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <label className="field grow">Starts (New York time)<input className="input" type="datetime-local" name="starts_at" required defaultValue={nyLocal(e?.starts_at || null)} /></label>
            <label className="field grow">Ends (optional)<input className="input" type="datetime-local" name="ends_at" defaultValue={nyLocal(e?.ends_at || null)} /></label>
          </div>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <label className="field" style={{ width: 120 }}>Capacity<input className="input" type="number" name="capacity" min={1} max={2000} defaultValue={e?.capacity ?? 40} /></label>
            <label className="field" style={{ width: 170 }}>Reserve first (hours)<input className="input" type="number" name="black_priority_hours" min={0} max={336} defaultValue={e?.black_priority_hours ?? 48} /></label>
            <label className="field grow">Price note<input className="input" name="price_note" maxLength={80} defaultValue={e?.price_note || ''} placeholder="Free for members" /></label>
          </div>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <label className="field" style={{ width: 150 }}>Ticket price ($)<input className="input" name="ticket_price" inputMode="decimal" defaultValue={e?.ticket_cents ? (e.ticket_cents / 100).toString() : ''} placeholder="Blank = free" /></label>
            <label className="field" style={{ width: 200 }}>Refunds until (hours before)<input className="input" type="number" name="refund_hours" min={0} max={336} defaultValue={e?.refund_hours ?? 48} /></label>
            <span className="small muted grow" style={{ alignSelf: 'center' }}>With a price, members buy a ticket (Stripe) instead of a free RSVP. Leave blank for a free event. The price can’t change once tickets are sold.</span>
          </div>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <label className="field grow">Hosted by (optional)<input className="input" name="host" maxLength={80} defaultValue={e?.host || ''} placeholder="The ScoreDate team" /></label>
            <label className="field grow">Dress code (optional)<input className="input" name="dress_code" maxLength={80} defaultValue={e?.dress_code || ''} placeholder="Cocktail" /></label>
          </div>
          <label className="choice" style={{ alignItems: 'flex-start' }}><input type="checkbox" name="founders_only" defaultChecked={Boolean(e?.founders_only)} style={{ accentColor: 'var(--gold)', marginTop: 4, width: 18, height: 18 }} /><span className="stack" style={{ gap: 2 }}><strong>Founding Members only</strong><span className="small muted">Only members with the Founding Member badge can RSVP. Others see it but can’t join.</span></span></label>
          <label className="field">Area<input className="input" name="area" defaultValue={e?.area || 'New York City'} /></label>
          <label className="field">Status
            <select className="input" name="status" defaultValue={e?.status || 'draft'}>
              <option value="draft">Draft (hidden)</option><option value="published">Published (members can see and RSVP)</option><option value="cancelled">Cancelled</option>
            </select>
          </label>
          <button className="btn">Save event</button>
          <span className="small muted">Reserve members can RSVP as soon as you publish. Everyone else can RSVP once the Reserve-first window ends.</span>
        </form>

        {e && (
          <section className="stack" style={{ flex: '1 1 300px', gap: 20 }}>
            <form action={announceEvent} className="card stack">
              <h2 style={{ margin: 0, fontSize: 16 }}>Announce by email</h2>
              <span className="small muted">Emails members who have event emails on. During the Reserve-first window it goes to Reserve members only; send again after it ends to reach everyone.</span>
              <input type="hidden" name="id" value={e.id} />
              <button className="btn ghost sm" disabled={e.status !== 'published'}>Send announcement</button>
            </form>
            <form action={saveRecap} className="card stack">
              <h2 style={{ margin: 0, fontSize: 16 }}>Photo recap</h2>
              <span className="small muted">After the night, add up to 12 photos. Members see them on the event and under Recent nights. Only post photos guests agreed to be in.</span>
              <input type="hidden" name="id" value={e.id} />
              {(e.recap_photos || []).length > 0 && (
                <div className="event-recap">
                  {(e.recap_photos || []).map((ph) => <label key={ph} className="stack small" style={{ gap: 4 }}><img src={eventImage(ph) || ''} alt="" /><span><input type="checkbox" name="remove" value={ph} /> Remove</span></label>)}
                </div>
              )}
              <input type="file" name="photos" multiple accept="image/jpeg,image/png,image/webp" style={{ fontSize: 14 }} />
              <label className="field">Note (optional)<input className="input" name="note" maxLength={400} defaultValue={e.recap_note || ''} placeholder="Thanks for a great night at…" /></label>
              <button className="btn ghost sm">Save recap</button>
            </form>
            {(tickets.length > 0 || (e.ticket_cents ?? 0) > 0) && (
              <div className="card stack">
                <h2 style={{ margin: 0, fontSize: 16 }}>Tickets · {paid.length} sold · {dollars(gross)}</h2>
                <span className="small muted">Before Stripe’s fee (about 2.9% + 30¢ each).{e.status === 'cancelled' && paid.length > 0 ? ' This event is cancelled: members can refund themselves from the event page, or refund them here.' : ''}</span>
                {tickets.length === 0 && <span className="small muted">No tickets sold yet.</span>}
                {tickets.map((t) => (
                  <div key={t.id} className="row small" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <Link href={`/admin/members/${t.user_id}`}>{t.name || 'Member'}</Link>
                    <span className="muted">{dollars(t.amount_cents)}{t.livemode === false ? ' · test' : ''}</span>
                    {t.status === 'refunded' ? <span className="muted">refunded</span>
                      : owner ? <RefundTicket ticketId={t.id} label="Refund" confirmText={`Refund ${dollars(t.amount_cents)} to ${t.name || 'this member'}? Their spot opens up.`} />
                      : <span style={{ color: 'var(--rise)' }}>paid</span>}
                  </div>
                ))}
              </div>
            )}
            <div className="card stack">
              <h2 style={{ margin: 0, fontSize: 16 }}>RSVPs · {going} / {e.capacity}</h2>
              {list.length === 0 && <span className="small muted">No RSVPs yet.</span>}
              {list.map((r) => (
                <div key={r.user_id} className="row small" style={{ justifyContent: 'space-between' }}>
                  <Link href={`/admin/members/${r.user_id}`}>{r.name || 'Member'}</Link>
                  <span className="muted">{r.plan}{r.band ? ` · ${BANDS[r.band].label}` : ''}</span>
                  <span style={{ color: r.status === 'going' ? 'var(--rise)' : r.status === 'waitlist' ? 'var(--gold)' : 'var(--muted)' }}>{r.status}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
