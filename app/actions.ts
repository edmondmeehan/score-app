'use server';
import { clientIp, verifyHuman } from '@/lib/turnstile';
import { cookies } from 'next/headers';
import { after } from 'next/server';
import { supabaseAnon, supabaseServer } from '@/lib/supabase/server';
import { SITE_URL } from '@/lib/emails';
import { sendEmail } from '@/lib/mailer';
import { trackEvent } from '@/lib/track';
import { newEventId, recordAttribution, sendMetaLead } from '@/lib/ads';
import { saveApplication } from '@/lib/applications';

export type Joined = { eventId: string; code: string; token: string; position: number | null; total: number | null; founder: boolean; founderReason: string | null; referred: boolean };
export type WaitlistState =
  | null
  | { ok: true; message: string; joined?: Joined }
  | { ok: false; message: string; outside?: { first_name: string; email: string; zip: string } };

const EMAIL = /^\S+@\S+\.\S+$/;

export async function joinWaitlist(_: WaitlistState, form: FormData): Promise<WaitlistState> {
  const quick = form.get('quick') === '1'; // in-app "no invite code" form: email + zip only
  const first = String(form.get('first_name') || '').trim();
  const email = String(form.get('email') || '').trim().toLowerCase();
  const zip = String(form.get('zip') || '').trim();
  if (!EMAIL.test(email)) return { ok: false, message: 'Enter a valid email address.' };
  if (!quick && !first) return { ok: false, message: 'Add your first name and a valid email.' };
  if (!/^[0-9]{5}$/.test(zip)) return { ok: false, message: 'Add your 5-digit zip code.' };
  if (!quick && !(await verifyHuman(form, await clientIp(), 'waitlist'))) return { ok: false, message: 'Please confirm you’re not a bot, then try again.' };

  const supabase = await supabaseServer();
  const { data: where } = await supabase.rpc('zip_area', { p_zip: zip });
  const place: string = where?.sub || where?.area || 'your area';
  const open = Boolean(where?.open);

  // Referral: from the form, or the ?ref= link they arrived on (saved as a cookie by middleware).
  const store = await cookies();
  const ref = (String(form.get('ref') || '') || store.get('score_ref')?.value || '').trim().toUpperCase().slice(0, 12) || null;
  const { data, error } = await supabase.rpc('join_waitlist', {
    p_first: first, p_last: String(form.get('last_name') || '').trim(), p_email: email, p_zip: zip,
    p_job: String(form.get('job') || '').trim(), p_ref: ref,
  });
  if (error) return { ok: false, message: /zip/i.test(error.message) ? error.message : 'Something went wrong. Try again.' };
  const r = data as { status: 'joined' | 'exists'; resend?: boolean; share_code?: string; status_token?: string; first_name?: string | null; position?: number; total?: number; founder?: boolean; founder_reason?: string | null; referred?: boolean };
  if (r.status === 'exists') {
    // Never show someone else's place in line on screen; email the owner of the address their own link.
    if (r.resend) {
      // The link to someone's application is only ever emailed to its owner; it's looked up with the server secret,
      // so the public sign-up call can't be used to fetch another person's link.
      let token = r.status_token ?? null, firstName = r.first_name ?? null;
      if (!token) {
        const { data: link } = await supabaseAnon().rpc('waitlist_link_for', { p_secret: process.env.SCORE_SERVER_SECRET, p_email: email });
        const l = (link || {}) as { status_token?: string; first_name?: string | null };
        token = l.status_token ?? null; firstName = l.first_name ?? null;
      }
      if (token) after(() => sendEmail(email, 'waitlist_joined', { first_name: firstName, place, open, share_url: `${SITE_URL}/w/${token}`, again: true }));
    }
    return { ok: true, message: `You've already applied. We just emailed ${email} a link to your application page.` };
  }
  const shareUrl = `${SITE_URL}/w/${r.status_token}`;
  // Application details (Instagram, LinkedIn, why, photo). A problem here never undoes the sign-up: they can finish on their page.
  const appError = r.status_token ? await saveApplication(r.status_token, form).catch(() => 'Your photo didn’t upload.') : null;
  // Never show a place in line or list size: the public shouldn't be able to tell how big ScoreDate is.
  store.delete('score_ref');
  const eventId = newEventId();
  // Respond right away; the email, ad-platform ping and stats happen just after (so a surge never slows the form down).
  await recordAttribution(email);
  after(() => Promise.all([
    sendMetaLead(email, eventId),
    sendEmail(email, 'waitlist_joined', { first_name: first || null, place, open, share_url: shareUrl, founder: Boolean(r.founder) }),
    trackEvent(quick ? 'waitlist_join_app' : 'waitlist_join'),
    r.referred ? trackEvent('waitlist_join_referred') : Promise.resolve(),
    r.referred ? notifyReferrer(email) : Promise.resolve(),
  ]));
  const joined: Joined = { eventId, code: r.share_code!, token: r.status_token!, position: null, total: null, founder: Boolean(r.founder), founderReason: r.founder_reason ?? null, referred: Boolean(r.referred) };
  return {
    ok: true,
    joined,
    message: (open
      ? `Application received for ${place}. Every application is reviewed by a person, and we'll email ${email} if you're invited.`
      : `Application received. ScoreDate is opening in ${place} soon; every application is reviewed by a person, and we'll email ${email} if you're invited.`)
      + (appError ? ` (${appError} You can add it from your application page.)` : ''),
  };
}

export async function notifyMe(_: unknown, form: FormData) {
  const email = String(form.get('email') || '').trim().toLowerCase();
  const zip = String(form.get('zip') || '').trim();
  if (!EMAIL.test(email) || !/^[0-9]{5}$/.test(zip)) return { ok: false, message: 'Something went wrong. Try again.' };
  const supabase = await supabaseServer();
  const { error } = await supabase.from('area_notify').insert({
    email,
    zip,
    first_name: String(form.get('first_name') || '').trim() || null,
  });
  if (error && !error.message.includes('duplicate')) return { ok: false, message: 'Something went wrong. Try again.' };
  if (!error) await Promise.all([sendEmail(email, 'notify_area', { first_name: String(form.get('first_name') || '') || null, zip }), trackEvent('notify_outside_nyc')]);
  return { ok: true, message: "Thanks. We'll email you when ScoreDate opens near you." };
}

/** A friend joined with someone's link: email them their new spot (and the Founding Member news at 3 friends). */
async function notifyReferrer(newEmail: string) {
  try {
    const { data } = await supabaseAnon().rpc('waitlist_referral_notice', { p_secret: process.env.SCORE_SERVER_SECRET, p_email: newEmail });
    const n = data as { email: string; first_name: string | null; status_token: string; friend: string | null; position: number | null; referrals: number; referrals_needed: number; founder: boolean; unlocked_founder: boolean; spots_per_referral: number } | null;
    if (!n?.email) return;
    await sendEmail(n.email, 'waitlist_referral', {
      first_name: n.first_name, friend: n.friend, position: null, referrals: n.referrals, referrals_needed: n.referrals_needed,
      founder: n.founder, unlocked_founder: n.unlocked_founder, spots: n.spots_per_referral, share_url: `${SITE_URL}/w/${n.status_token}`,
    });
  } catch { /* never block a signup on this */ }
}
