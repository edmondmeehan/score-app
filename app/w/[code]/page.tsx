import Link from 'next/link';
import { notFound } from 'next/navigation';
import { supabaseAnon } from '@/lib/supabase/server';
import { Logo } from '@/components/ui';
import ShareInvite from '@/components/ShareInvite';
import FounderBadge from '@/components/FounderBadge';
import { SITE_URL } from '@/lib/emails';
import { getFounderOffer } from '@/lib/founderOffer';
import CompleteApplication from './CompleteApplication';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your spot · ScoreDate', robots: { index: false } };

type Status = {
  first_name: string | null; status: string; share_code: string; referrals: number;
  founder: boolean; founder_reason: string | null; referrals_needed: number; spots_per_referral: number; place: string;
  approved?: boolean; declined?: boolean; instagram?: string | null; linkedin?: string | null; why?: string | null; has_photo?: boolean;
};

export default async function Spot({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[a-f0-9]{20}$/.test(code)) notFound();
  const sb = supabaseAnon();
  const [{ data }, offer] = await Promise.all([sb.rpc('waitlist_status', { p_token: code }), getFounderOffer(sb)]);
  const s = data as Status | null;
  if (!s) notFound();
  const url = `${SITE_URL}/?ref=${s.share_code}`;
  const invited = s.status !== 'waiting';
  return (
    <div className="phone" style={{ maxWidth: 560 }}>
      <Link href="/"><Logo /></Link>
      <span className="eyebrow">{s.first_name ? `${s.first_name}'s application` : 'Your application'} · {s.place}</span>
      {invited ? (
        <div className="card gold stack">
          <p className="serif" style={{ fontSize: 34, margin: 0 }}>{s.status === 'joined' ? 'You’re in.' : 'Your invite is out.'}</p>
          <span className="muted">{s.status === 'joined' ? 'Welcome to ScoreDate.' : 'Check your email for your invite code, then sign in.'}</span>
          <Link href={s.status === 'joined' ? '/app' : '/join'} className="btn">{s.status === 'joined' ? 'Open ScoreDate' : 'Enter my code'}</Link>
        </div>
      ) : (
        <div className="card stack" style={{ gap: 6 }}>
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span className="small muted">Your application</span>
            {s.founder && <FounderBadge size="md" />}
          </div>
          <p className="serif" style={{ fontSize: 34, margin: 0, lineHeight: 1.1 }}>{s.declined ? 'Not this time.' : s.approved ? 'You’re approved.' : 'Under review.'}</p>
          <span className="small muted">{s.declined
            ? 'We aren’t able to offer you a spot right now. Spots change as ScoreDate grows, and you’re welcome to apply again in the future.'
            : s.approved
            ? 'Your invite goes out when ScoreDate opens its next drop in your neighborhood. Watch your email.'
            : 'Every application is reviewed by a person, neighborhood by neighborhood. We’ll email you if you’re invited.'} {s.referrals} friend{s.referrals === 1 ? '' : 's'} applied with your link so far.</span>
        </div>
      )}
      {!invited && !s.declined && <CompleteApplication token={code} instagram={s.instagram ?? null} linkedin={s.linkedin ?? null} why={s.why ?? null} hasPhoto={Boolean(s.has_photo)} />}

      <div className="card stack" style={{ gap: 12 }}>
        <strong>{s.founder ? 'You’re a Founding Member' : s.referrals_needed > 0 ? `${s.referrals_needed} more friend${s.referrals_needed === 1 ? '' : 's'} to become a Founding Member` : 'Founding Member'}</strong>
        {!s.founder && (
          <div style={{ height: 8, borderRadius: 4, background: 'var(--track)' }}>
            <div style={{ height: 8, borderRadius: 4, width: `${Math.min(100, (s.referrals / Math.max(1, s.referrals + s.referrals_needed)) * 100)}%`, background: 'var(--gold)' }} />
          </div>
        )}
        <span className="small muted">
          Founding Members get a badge on their profile, go first when invites go out, extra invites to bring friends, and invitations to Founding Members events{offer.enabled ? `, plus ${offer.intro.toLowerCase()} and Membership at ${offer.monthly} for as long as they stay subscribed` : ''}.
          {' '}Friends who apply with your link also count in your favor when we review.
        </span>
        {!s.founder && <span className="small" style={{ color: 'var(--gold)' }}>Early founding spots in {s.place} are limited.</span>}
        <ShareInvite url={url} />
      </div>
      <span className="small muted">This page is private to you. Send the share link above, not this page’s address. We emailed you this page’s link so you can check back.</span>
    </div>
  );
}
