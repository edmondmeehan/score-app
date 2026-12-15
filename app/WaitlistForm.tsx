'use client';
import { useActionState } from 'react';
import Turnstile from '@/components/Turnstile';
import { joinWaitlist, notifyMe, type WaitlistState } from './actions';
import JoinedCard from '@/components/JoinedCard';
import ZipInput from '@/components/ZipInput';

export function NotifyMe({ first_name, email, zip, message }: { first_name: string; email: string; zip: string; message: string }) {
  const [state, action, pending] = useActionState(notifyMe, null);
  if (state?.ok) return <div className="card gold"><p className="serif" style={{ fontSize: 28, margin: 0 }}>{state.message}</p></div>;
  return (
    <form action={action} className="card stack">
      <p className="serif" style={{ fontSize: 26, margin: 0 }}>Not in your area yet</p>
      <p className="muted" style={{ margin: 0 }}>{message} Want us to email you when ScoreDate opens near you?</p>
      <input type="hidden" name="first_name" value={first_name} />
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="zip" value={zip} />
      {state && !state.ok && <div className="notice error">{state.message}</div>}
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : `Email me at ${email}`}</button>
      <button type="button" className="btn ghost sm" onClick={() => location.reload()}>Wrong zip? Start over</button>
    </form>
  );
}

export default function WaitlistForm({ note = 'You’ll share your credit band, never your score.' }: { note?: string }) {
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlist, null);
  if (state?.ok && state.joined) return <JoinedCard eventId={state.joined.eventId} message={state.message} code={state.joined.code} token={state.joined.token} position={state.joined.position} founder={state.joined.founder} founderReason={state.joined.founderReason} />;
  if (state?.ok) return <div className="card gold"><p className="serif" style={{ fontSize: 28, margin: 0 }}>{state.message}</p></div>;
  return (
    <form action={action} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
      <label className="field">First name<input className="input" name="first_name" required autoComplete="given-name" /></label>
      <label className="field">Last name<input className="input" name="last_name" autoComplete="family-name" /></label>
      <label className="field" style={{ gridColumn: '1 / -1' }}>Email<input className="input" name="email" type="email" required autoComplete="email" /></label>
      <ZipInput />
      <label className="field">What you do<input className="input" name="job" /></label>
      <label className="field">Instagram<input className="input" name="instagram" placeholder="@yourhandle" autoCapitalize="none" autoCorrect="off" /></label>
      <label className="field">LinkedIn (optional)<input className="input" name="linkedin" inputMode="url" placeholder="linkedin.com/in/…" autoCapitalize="none" /></label>
      <label className="field" style={{ gridColumn: '1 / -1' }}>Why ScoreDate? (optional)<textarea className="input" name="why" rows={3} maxLength={400} placeholder="A line or two about you and what you’re looking for." /></label>
      <label className="field" style={{ gridColumn: '1 / -1' }}>A photo of you<input type="file" name="photo" accept="image/jpeg,image/png,image/heic,image/webp" style={{ fontSize: 14 }} /><span className="small muted">Just you, face visible. Only the ScoreDate team sees it.</span></label>
      <Turnstile action="waitlist" key={state?.message || 'start'} />
      {state && !state.ok && <div className="notice error" style={{ gridColumn: '1 / -1' }}>{state.message}</div>}
      <button className="btn" style={{ gridColumn: '1 / -1' }} disabled={pending}>{pending ? 'Sending…' : 'Apply to join'}</button>
      <p className="small muted" style={{ gridColumn: '1 / -1', margin: 0 }}>Every application is reviewed by a person. New York City opens first, then more areas. Members must be 25 or older. {note}</p>
    </form>
  );
}
