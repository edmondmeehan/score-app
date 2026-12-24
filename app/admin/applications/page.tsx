import Link from 'next/link';
import { requireStaff } from '@/lib/session';
import { applicationPhotoUrls } from '@/lib/applications';
import FounderBadge from '@/components/FounderBadge';
import { reviewApplication, type Decision } from './actions';

export const dynamic = 'force-dynamic';

type App = {
  id: string; first_name: string | null; last_name: string | null; email: string; zip: string | null; place: string | null; job: string | null;
  instagram: string | null; linkedin: string | null; why: string | null; photo_path: string | null; founder: boolean; referrals: number;
  review_status: 'pending' | 'approved' | 'hold' | 'declined'; review_note: string | null; reviewed_by: string | null; reviewed_at: string | null;
  created_at: string; referred_by: string | null; status: string; invite_code: string | null; decision_emailed: string | null;
};
const TABS = [['pending', 'To review'], ['hold', 'On hold'], ['approved', 'Approved'], ['declined', 'Declined']] as const;
const when = (d: string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
const liUrl = (s: string) => (/^https?:\/\//.test(s) ? s : `https://${s}`);

export default async function Applications({ searchParams }: { searchParams: Promise<{ tab?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'pending';
  const { supabase } = await requireStaff();
  const { data, error } = await supabase.rpc('staff_applications', { p_status: tab, p_limit: 60, p_offset: 0 });
  const res = (data as { counts: Record<string, number> | null; rows: App[] } | null) || { counts: {}, rows: [] };
  const photos = await applicationPhotoUrls(res.rows.map((r) => r.photo_path).filter(Boolean) as string[]);

  return (
    <>
      <h1 className="serif" style={{ fontSize: 44 }}>Applications</h1>
      <p className="muted" style={{ margin: 0 }}>Everyone who applies lands here. <strong>Approve</strong> creates their invite code and emails it right away. <strong>Decline</strong> emails a kind “not right now”. Hold and Back to review send nothing. Preview both emails in <Link href="/admin/emails">Emails</Link>.</p>
      {(error || sp.error) && <div className="notice error">{sp.error || error?.message}{/function|schema cache/i.test(error?.message || '') ? ' Run migrations 0092 and 0095 first.' : ''}</div>}
      {sp.ok && <div className="notice">{sp.ok}</div>}
      <div className="seg-switch">
        {TABS.map(([k, label]) => <Link key={k} href={`/admin/applications?tab=${k}`} className={k === tab ? 'on' : ''}>{label} · {res.counts?.[k] ?? 0}</Link>)}
      </div>
      <span id="next" />
      {res.rows.length === 0 && <div className="card small muted">Nothing here.</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
        {res.rows.map((a) => (
          <div key={a.id} className="card stack" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
              {a.photo_path && photos[a.photo_path]
                ? <a href={photos[a.photo_path]} target="_blank" rel="noreferrer"><img src={photos[a.photo_path]} alt="" style={{ width: 84, height: 104, objectFit: 'cover', borderRadius: 12, background: 'var(--track)' }} /></a>
                : <div style={{ width: 84, height: 104, borderRadius: 12, background: 'var(--track)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} className="small muted">No photo</div>}
              <div className="stack" style={{ gap: 3, minWidth: 0 }}>
                <strong style={{ fontSize: 17 }}>{[a.first_name, a.last_name].filter(Boolean).join(' ') || 'No name'} {a.founder && <FounderBadge />}</strong>
                <span className="small muted">{a.job || 'No job given'}</span>
                <span className="small muted">{a.place || a.zip || 'No area'} · applied {when(a.created_at)}</span>
                <span className="small" style={{ overflowWrap: 'anywhere' }}>{a.email}</span>
              </div>
            </div>
            <div className="row small" style={{ gap: 12, flexWrap: 'wrap' }}>
              {a.instagram ? <a href={`https://instagram.com/${a.instagram}`} target="_blank" rel="noreferrer">@{a.instagram} ↗</a> : <span className="muted">No Instagram</span>}
              {a.linkedin && <a href={liUrl(a.linkedin)} target="_blank" rel="noreferrer">LinkedIn ↗</a>}
              {a.referrals > 0 && <span style={{ color: 'var(--gold)' }}>{a.referrals} friend{a.referrals === 1 ? '' : 's'} applied with their link</span>}
              {a.referred_by && <span className="muted">Referred by {a.referred_by}</span>}
            </div>
            {a.why && <p className="small" style={{ margin: 0, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>“{a.why}”</p>}
            {a.reviewed_by && <span className="small muted">{a.review_status} by {a.reviewed_by}{a.reviewed_at ? ` · ${when(a.reviewed_at)}` : ''}{a.review_note ? ` · ${a.review_note}` : ''}</span>}
            {a.status === 'invited' && a.decision_emailed === 'approved' ? (
              <span className="small" style={{ color: 'var(--gold)' }}>Invite sent · code {a.invite_code}</span>
            ) : a.status === 'invited' ? (
              <form action={reviewApplication.bind(null, 'approved')} className="stack" style={{ gap: 6 }}>
                <input type="hidden" name="app_id" value={a.id} />
                <input type="hidden" name="tab" value={tab} />
                <input type="hidden" name="note" value={a.review_note || ''} />
                <span className="small" style={{ color: 'var(--gold)' }}>Invite code {a.invite_code} · the email hasn’t gone out</span>
                <div><button className="btn sm">Send invite email</button></div>
              </form>
            ) : (
            <form action={reviewApplication.bind(null, a.review_status as Decision)} className="stack" style={{ gap: 8 }}>
              {/* Enter in the note box must never trigger a decision: a disabled first submit button absorbs it. */}
              <button type="submit" disabled hidden aria-hidden="true" tabIndex={-1} />
              <input type="hidden" name="app_id" value={a.id} />
              <input type="hidden" name="tab" value={tab} />
              <input className="input" name="note" placeholder="Private note (optional)" maxLength={300} defaultValue={a.review_note || ''} style={{ fontSize: 13, padding: '8px 12px' }} />
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <button className="btn sm" formAction={reviewApplication.bind(null, 'approved')}>{a.review_status === 'approved' ? 'Send invite' : 'Approve'}</button>
                {a.review_status !== 'hold' && <button className="btn ghost sm" formAction={reviewApplication.bind(null, 'hold')}>Hold</button>}
                {(a.review_status !== 'declined' || a.decision_emailed !== 'declined') && <button className="btn ghost sm" formAction={reviewApplication.bind(null, 'declined')}>{a.review_status === 'declined' ? 'Send decline email' : 'Decline'}</button>}
                {a.review_status !== 'pending' && <button className="btn ghost sm" formAction={reviewApplication.bind(null, 'pending')}>Back to review</button>}
              </div>
            </form>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
