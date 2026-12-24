'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase/server';

const DECISIONS = ['approved', 'hold', 'declined', 'pending'] as const;
export type Decision = (typeof DECISIONS)[number];

/** Each button binds its own decision, so it never depends on the browser sending the tapped button's value. */
export async function reviewApplication(decision: Decision, form: FormData) {
  const supabase = await supabaseServer();
  const id = String(form.get('id') || '');
  if (!DECISIONS.includes(decision)) redirect(`/admin/applications?error=${encodeURIComponent('Tap Approve, Hold or Decline.')}`);
  const tab = String(form.get('tab') || 'pending');
  const { error } = await supabase.rpc('staff_review_application', { p_id: id, p_decision: decision, p_note: String(form.get('note') || '') });
  revalidatePath('/admin/applications');
  if (error) redirect(`/admin/applications?tab=${tab}&error=${encodeURIComponent(error.message)}`);
  redirect(`/admin/applications?tab=${tab}#next`);
}
