'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase/server';

export async function reviewApplication(form: FormData) {
  const supabase = await supabaseServer();
  const id = String(form.get('id') || '');
  const decision = String(form.get('decision') || '');
  const tab = String(form.get('tab') || 'pending');
  const { error } = await supabase.rpc('staff_review_application', { p_id: id, p_decision: decision, p_note: String(form.get('note') || '') });
  revalidatePath('/admin/applications');
  if (error) redirect(`/admin/applications?tab=${tab}&error=${encodeURIComponent(error.message)}`);
  redirect(`/admin/applications?tab=${tab}#next`);
}
