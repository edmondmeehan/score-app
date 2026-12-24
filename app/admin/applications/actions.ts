'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase/server';
import { sendEmail } from '@/lib/mailer';

const DECISIONS = ['approved', 'hold', 'declined', 'pending'] as const;
export type Decision = (typeof DECISIONS)[number];

/** Each button binds its own decision, so it never depends on the browser sending the tapped button's value. */
export async function reviewApplication(decision: Decision, form: FormData) {
  const supabase = await supabaseServer();
  const id = String(form.get('app_id') || '');
  if (!DECISIONS.includes(decision)) redirect(`/admin/applications?error=${encodeURIComponent('Tap Approve, Hold or Decline.')}`);
  const tab = String(form.get('tab') || 'pending');
  const { data, error } = await supabase.rpc('staff_review_application', { p_id: id, p_decision: decision, p_note: String(form.get('note') || '') });
  revalidatePath('/admin/applications');
  if (error) redirect(`/admin/applications?tab=${tab}&error=${encodeURIComponent(error.message)}`);
  if (!data || typeof data !== 'object' || !('send' in (data as object))) {
    redirect(`/admin/applications?tab=${tab}&error=${encodeURIComponent('Status saved, but no invite or email went out. Run migration 0095 in Supabase, then tap the button again.')}`);
  }
  // Approve emails the invite code (plus the app link once it's set); Decline emails a kind "not right now". Once each.
  const r = (data || {}) as { send?: boolean; email?: string; first_name?: string | null; code?: string | null; days?: number };
  let note = '';
  if (r.send && r.email) {
    let sent: { ok: boolean; error?: string };
    if (decision === 'approved' && r.code) {
      const { data: cfg } = await supabase.from('app_config').select('value').eq('key', 'app_store_url').maybeSingle();
      const appUrl = typeof cfg?.value === 'string' && /^https:\/\//.test(cfg.value) ? cfg.value : null;
      sent = await sendEmail(r.email, 'application_approved', { first_name: r.first_name, code: r.code, days: r.days || 14, app_url: appUrl });
    } else {
      sent = await sendEmail(r.email, 'application_declined', { first_name: r.first_name });
    }
    // If the email didn't go out, clear the 'emailed' mark so the button can send it again.
    if (!sent.ok && !/queued to retry/i.test(sent.error || '')) await supabase.rpc('staff_application_email_failed', { p_id: id }).then(() => null, () => null);
    note = sent.ok ? `&ok=${encodeURIComponent(`${decision === 'approved' ? 'Approved' : 'Declined'}: email sent to ${r.email}.`)}`
      : `&error=${encodeURIComponent(`Saved, but the email to ${r.email} didn’t send (${sent.error || 'unknown error'}). Tap the button again to resend.`)}`;
  }
  redirect(`/admin/applications?tab=${tab}${note}#next`);
}
