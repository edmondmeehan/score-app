import { Logo } from '@/components/ui';
import { supabaseServer } from '@/lib/supabase/server';
import { saveInvite } from './actions';
import QuickWaitlist from './QuickWaitlist';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import AppFooter from '@/components/AppFooter';
import { hasInvite } from '@/lib/session';
import { getBasemap } from '@/lib/basemap';
import HeatMap, { Legend, type Spot } from '@/components/HeatMap';

export default async function Join({ searchParams }: { searchParams: Promise<{ code?: string; need?: string; error?: string; deleted?: string }> }) {
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const [{ data: { user } }, { data: heat }] = await Promise.all([supabase.auth.getUser(), supabase.rpc('public_area_heat')]);
  const spots = (heat as Spot[]) || [];
  const invited = user ? await hasInvite(supabase, user.id) : false;
  // Signed-in members (e.g. opening the iPhone app, which starts here) go straight in, with no extra tap.
  if (user && invited && !sp.code && !sp.need && !sp.error && !sp.deleted) redirect('/app');
  return (
    <div className="phone" style={{ justifyContent: 'center', paddingBottom: 'calc(24px + env(safe-area-inset-bottom))' }}>
      <Logo />
      <span className="eyebrow">Invite only · New York</span>
      <h1 className="serif" style={{ fontSize: 44, lineHeight: 1.02 }}>Someone thinks you follow through.</h1>
      {user && invited ? (
        <a href="/app" className="btn ghost block">Continue to ScoreDate{user.email ? ` as ${user.email}` : ''}</a>
      ) : user ? (
        <div className="small muted" style={{ textAlign: 'center' }}>Signed in{user.email ? ` as ${user.email}` : ''}. Enter your invite code to continue, or join the waitlist below.</div>
      ) : (
        <div className="row" style={{ gap: 10, alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderRadius: 16, border: '1px solid var(--line-soft)', background: 'var(--graphite)' }}>
          <span className="small">Already a member?</span>
          <Link href="/signin?next=/app" className="btn sm">Sign in</Link>
        </div>
      )}
      {sp.deleted && <div className="notice">Your account is being deleted. Thanks for trying ScoreDate.</div>}
      {sp.need && <div className="notice">ScoreDate is invite only. Enter the code a member sent you, or join the waitlist below.</div>}
      {sp.error && <div className="notice error">{sp.error}</div>}
      <form action={saveInvite} className="stack">
        <label className="field">Invite code
          <input className="input mono" name="code" defaultValue={sp.code || ''} placeholder="SCR-XXXX-XXX" required autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off" style={{ letterSpacing: '.18em', textAlign: 'center', fontSize: 20 }} />
        </label>
        <button className="btn block">Continue</button>
      </form>
      <QuickWaitlist email={user?.email} />
      {spots.length > 0 && (
        <section className="stack" style={{ gap: 10 }}>
          <span className="label">Where ScoreDate is growing</span>
          <HeatMap tiles={await getBasemap()} spots={spots} height={280} center={[40.85, -73.85]} zoom={9} />
          <Legend />
          <span className="small muted">New York City is open now. Other areas open as their waitlists grow. Shown by area only.</span>
        </section>
      )}
      <AppFooter meta logout={Boolean(user)} />
    </div>
  );
}
